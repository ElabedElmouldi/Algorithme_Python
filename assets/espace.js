/* Espace élève et espace professeur – Cours 3 Sc
   Proposé par Elabed Elmouldi.
   Tout fonctionne dans le navigateur (pas de serveur).
   Limites : les comptes élèves sont enregistrés sur l'appareil de l'élève.
   Le professeur reçoit la progression sous forme de fichiers CSV
   et les importe dans son espace. */
(function () {
  'use strict';

  const CLE_ELEVES = 'c3e_eleves';
  const CLE_SESSION = 'c3e_session';
  const CLE_PROF = 'c3e_prof';
  const CLE_LISTE = 'c3e_liste_prof';
  const EMAIL_CONTACT = 'elabed.elmouldi@gmail.com';
  const SIGNATURE = 'Cours proposé par Elabed Elmouldi – Classe 3 Sc – A.S. 2026/2027';
  const SEP = ';';
  const ENTETE = [
    'Date', 'Nom', 'Email', 'Lycée', 'Niveau', 'Progression (%)', 'Variation (%)',
    'Exercices faits', 'Exercices total', 'Quiz faits', 'Quiz total',
    'Score quiz', 'Score quiz max'
  ];
  const MAX_HISTORIQUE = 100;
  const CLE_EXAMENS_PROF = 'c3e_examens_prof';
  const CLE_ENVOIS_PROF = 'c3e_envois_prof';
  const CLE_EXAMENS_RECUS = 'c3e_examens_recus';
  const CLE_CORRECTIONS_RECUES = 'c3e_corrections_recues';
  const TAILLE_MAX = 2 * 1024 * 1024;
  const cleEnvois = email => 'c3e_envois_eleve_' + email;
  const NIVEAUX = ['1ère année secondaire', '2ème année secondaire', '3ème année secondaire', '4ème année secondaire', 'Autre'];

  /* ---------- Outils de base ---------- */

  function lire(cle, defaut) {
    try {
      const v = localStorage.getItem(cle);
      return v === null ? defaut : JSON.parse(v);
    } catch (e) {
      return defaut;
    }
  }

  function ecrire(cle, valeur) {
    try {
      localStorage.setItem(cle, JSON.stringify(valeur));
      return true;
    } catch (e) {
      return false;
    }
  }

  function el(tag, props, ...enfants) {
    const e = document.createElement(tag);
    if (props) {
      for (const k of Object.keys(props)) {
        if (k === 'on') {
          for (const ev of Object.keys(props.on)) e.addEventListener(ev, props.on[ev]);
        } else if (k === 'class') {
          e.className = props[k];
        } else if (k === 'text') {
          e.textContent = props[k];
        } else {
          e.setAttribute(k, props[k]);
        }
      }
    }
    for (const x of enfants) {
      if (x === null || x === undefined) continue;
      e.append(typeof x === 'string' ? document.createTextNode(x) : x);
    }
    return e;
  }

  function emailValide(s) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
  }

  function cryptoDisponible() {
    return !!(window.crypto && window.crypto.subtle);
  }

  function sel() {
    const a = new Uint8Array(16);
    window.crypto.getRandomValues(a);
    return Array.from(a, b => b.toString(16).padStart(2, '0')).join('');
  }

  /* Hachage du mot de passe : PBKDF2-SHA256, 100 000 itérations, sel aléatoire */
  async function hacher(mdp, selSel) {
    const enc = new TextEncoder();
    const cle = await window.crypto.subtle.importKey(
      'raw', enc.encode(mdp), 'PBKDF2', false, ['deriveBits']
    );
    const bits = await window.crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: enc.encode(selSel), iterations: 100000, hash: 'SHA-256' },
      cle, 256
    );
    return btoa(String.fromCharCode(...new Uint8Array(bits)));
  }

  /* ---------- Progression (lue dans les données existantes du cours) ---------- */

  function progres() {
    const P = lire('c3p', {});
    const D = lire('c3ex_done', {});
    const chapitres = typeof C !== 'undefined' ? C : [];
    let exTotal = 0, exFaits = 0, quizTotal = 0, quizFaits = 0, score = 0, scoreMax = 0;
    chapitres.forEach(c => {
      const n = c.ex ? c.ex.length / 2 : 0;
      exTotal += n;
      exFaits += Math.min(n, (D[c.id] || []).length);
      if (c.q && c.q.length) {
        quizTotal++;
        if (P[c.id]) {
          quizFaits++;
          score += P[c.id][0];
          scoreMax += P[c.id][1];
        }
      }
    });
    const total = exTotal + quizTotal;
    const fait = exFaits + quizFaits;
    return {
      pct: total ? Math.round((100 * fait) / total) : 0,
      exFaits, exTotal, quizFaits, quizTotal, score, scoreMax
    };
  }

  /* ---------- CSV ---------- */

  function echapperCSV(v) {
    const s = String(v === undefined || v === null ? '' : v);
    return /[";\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function ligneCSV(valeurs) {
    return valeurs.map(echapperCSV).join(SEP);
  }

  function telecharger(nomFichier, lignes) {
    const contenu = '\uFEFF' + lignes.join('\r\n');
    const blob = new Blob([contenu], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = el('a', { href: url, download: nomFichier });
    document.body.append(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
  }

  function decoderLigne(ligne, sepCourant) {
    const champs = [];
    let cur = '', dansGuillemets = false;
    for (let i = 0; i < ligne.length; i++) {
      const c = ligne[i];
      if (dansGuillemets) {
        if (c === '"' && ligne[i + 1] === '"') { cur += '"'; i++; }
        else if (c === '"') dansGuillemets = false;
        else cur += c;
      } else if (c === '"') {
        dansGuillemets = true;
      } else if (c === sepCourant) {
        champs.push(cur); cur = '';
      } else {
        cur += c;
      }
    }
    champs.push(cur);
    return champs;
  }

  function analyserCSV(texte) {
    const lignes = texte.replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim() !== '');
    if (lignes.length < 2) return [];
    const premiere = lignes[0];
    const sepCourant = premiere.split(SEP).length >= premiere.split(',').length ? SEP : ',';
    const entete = decoderLigne(premiere, sepCourant).map(h => h.trim());
    return lignes.slice(1).map(l => {
      const v = decoderLigne(l, sepCourant);
      const obj = {};
      entete.forEach((h, i) => { obj[h] = (v[i] || '').trim(); });
      return obj;
    }).filter(o => o['Email']);
  }

  /* ---------- Élèves ---------- */

  function eleves() { return lire(CLE_ELEVES, []); }
  function sauverEleves(liste) { return ecrire(CLE_ELEVES, liste); }
  function session() { return lire(CLE_SESSION, null); }

  function eleveConnecte() {
    const s = session();
    if (!s || s.role !== 'eleve') return null;
    return eleves().find(e => e.email === s.email) || null;
  }

  function enregistrerSnapshot(eleve, pr, forcer) {
    eleve.historique = eleve.historique || [];
    const dernier = eleve.historique[eleve.historique.length - 1];
    if (forcer || !dernier || dernier.pct !== pr.pct) {
      eleve.historique.push({
        date: new Date().toISOString(),
        pct: pr.pct,
        exFaits: pr.exFaits,
        quizFaits: pr.quizFaits
      });
      if (eleve.historique.length > MAX_HISTORIQUE) {
        eleve.historique = eleve.historique.slice(-MAX_HISTORIQUE);
      }
    }
  }

  function lignesEleve(eleve, pr) {
    const h = eleve.historique || [];
    const precedent = h.length ? h[h.length - 1].pct : pr.pct;
    const date = new Date().toISOString();
    return [
      ENTETE.join(SEP),
      ligneCSV([
        date, eleve.nom, eleve.email, eleve.lycee || '', eleve.niveau || '', pr.pct, pr.pct - precedent,
        pr.exFaits, pr.exTotal, pr.quizFaits, pr.quizTotal, pr.score, pr.scoreMax
      ])
    ];
  }

  /* ---------- Interface ---------- */

  let overlay, corps, message, vue = 'connexion';

  function dire(texte, ok) {
    message.textContent = texte || '';
    message.className = 'c3e-msg ' + (ok ? 'c3e-ok' : 'c3e-err');
  }

  function champ(libelle, type, id, auto) {
    const input = el('input', { type, id, autocomplete: auto || 'off', required: 'required' });
    return { input, bloc: el('label', { class: 'c3e-champ' }, libelle, input) };
  }

  function bouton(texte, on, classe) {
    return el('button', { type: 'button', class: classe || 'c3e-btn', on: { click: on } }, texte);
  }

  function lien(texte, on) {
    return el('button', { type: 'button', class: 'c3e-lien', on: { click: on } }, texte);
  }

  function rendre() {
    corps.replaceChildren();
    dire('');
    if (!cryptoDisponible()) {
      dire('Ouvrez cette page en https (GitHub Pages) pour utiliser les comptes.', false);
    }
    const s = session();
    if (s && s.role === 'prof') return vueProf();
    if (s && s.role === 'eleve') return vueEleve();
    if (vue === 'inscription') return vueInscription();
    if (vue === 'prof') return vueProfConnexion();
    return vueConnexion();
  }

  function vueConnexion() {
    corps.append(el('h2', { text: 'Espace élève' }));
    const email = champ('Email', 'email', 'c3e-email', 'email');
    const mdp = champ('Mot de passe', 'password', 'c3e-mdp', 'current-password');
    const valider = async () => {
      if (!cryptoDisponible()) return;
      const adresse = email.input.value.trim().toLowerCase();
      const e = eleves().find(x => x.email === adresse);
      if (!e) return dire('Email ou mot de passe incorrect.', false);
      const h = await hacher(mdp.input.value, e.sel);
      if (h !== e.hash) return dire('Email ou mot de passe incorrect.', false);
      ecrire(CLE_SESSION, { role: 'eleve', email: e.email });
      vue = 'connexion';
      enregistrerSnapshot(e, progres(), false);
      sauverEleves(eleves().map(x => (x.email === e.email ? e : x)));
      rendre();
    };
    corps.append(email.bloc, mdp.bloc);
    corps.append(el('div', { class: 'c3e-actions' },
      bouton('Se connecter', valider),
      lien('Créer un compte élève', () => { vue = 'inscription'; rendre(); })));
    corps.append(el('p', { class: 'c3e-note' },
      'Le professeur ? ',
      lien('Accéder à l’espace professeur', () => { vue = 'prof'; rendre(); })));
  }

  function vueInscription() {
    corps.append(el('h2', { text: 'Créer un compte élève' }));
    const nom = champ('Nom et prénom', 'text', 'c3e-nom');
    const email = champ('Email', 'email', 'c3e-email', 'email');
    const lycee = champ('Lycée', 'text', 'c3e-lycee');
    const selectNiveau = el('select', { id: 'c3e-niveau', required: 'required' },
      el('option', { value: '' }, 'Choisissez votre niveau'),
      ...NIVEAUX.map(n => el('option', { value: n }, n)));
    const niveau = { bloc: el('label', { class: 'c3e-champ' }, 'Niveau', selectNiveau), input: selectNiveau };
    const mdp = champ('Mot de passe (8 caractères minimum)', 'password', 'c3e-mdp', 'new-password');
    const conf = champ('Confirmer le mot de passe', 'password', 'c3e-conf', 'new-password');
    const creer = async () => {
      if (!cryptoDisponible()) return;
      const n = nom.input.value.trim();
      const adresse = email.input.value.trim().toLowerCase();
      if (!n) return dire('Indiquez votre nom.', false);
      if (!emailValide(adresse)) return dire('Email non valide.', false);
      if (!lycee.input.value.trim()) return dire('Indiquez votre lycée.', false);
      if (!niveau.input.value) return dire('Choisissez votre niveau.', false);
      if (mdp.input.value.length < 8) return dire('Le mot de passe doit contenir au moins 8 caractères.', false);
      if (mdp.input.value !== conf.input.value) return dire('Les deux mots de passe ne sont pas identiques.', false);
      if (eleves().some(x => x.email === adresse)) return dire('Un compte existe déjà avec cet email.', false);
      const selSel = sel();
      const h = await hacher(mdp.input.value, selSel);
      const liste = eleves();
      liste.push({
        nom: n, email: adresse, lycee: lycee.input.value.trim(), niveau: niveau.input.value,
        sel: selSel, hash: h, cree: new Date().toISOString(), historique: []
      });
      sauverEleves(liste);
      ecrire(CLE_SESSION, { role: 'eleve', email: adresse });
      vue = 'connexion';
      rendre();
    };
    corps.append(nom.bloc, email.bloc, lycee.bloc, niveau.bloc, mdp.bloc, conf.bloc);
    corps.append(el('div', { class: 'c3e-actions' },
      bouton('Créer mon compte', creer),
      lien('J’ai déjà un compte', () => { vue = 'connexion'; rendre(); })));
  }

  function vueEleve() {
    const e = eleveConnecte();
    if (!e) { ecrire(CLE_SESSION, null); return rendre(); }
    const pr = progres();
    enregistrerSnapshot(e, pr, false);
    sauverEleves(eleves().map(x => (x.email === e.email ? e : x)));

    corps.append(el('h2', { text: 'Bonjour ' + e.nom }));
    corps.append(el('p', { class: 'c3e-note', text: 'Votre progression :' }));
    corps.append(el('div', { class: 'c3e-barre' },
      el('div', { class: 'c3e-barre-fill', style: 'width:' + pr.pct + '%' })));
    corps.append(el('p', { class: 'c3e-stat', text:
      pr.pct + ' %  ·  Exercices : ' + pr.exFaits + '/' + pr.exTotal +
      '  ·  Quiz : ' + pr.quizFaits + '/' + pr.quizTotal +
      '  ·  Score quiz : ' + pr.score + '/' + pr.scoreMax }));

    corps.append(el('div', { class: 'c3e-actions' },
      bouton('Télécharger mon CSV', () => {
        const lignes = lignesEleve(e, pr);
        enregistrerSnapshot(e, pr, true);
        sauverEleves(eleves().map(x => (x.email === e.email ? e : x)));
        telecharger('progression_' + e.email.replace(/[^a-z0-9]/gi, '_') + '.csv', lignes);
        dire('Fichier CSV téléchargé. Envoyez-le à votre professeur.', true);
      })));

    corps.append(el('div', { class: 'c3e-actions' },
      bouton('Imprimer / enregistrer en PDF', () => window.print(), 'c3e-btn secondaire')));

    const h = (e.historique || []).slice(-10);
    if (h.length) {
      corps.append(el('h3', { text: 'Évolution' }));
      const tb = el('table', { class: 'c3e-table' },
        el('tr', null, el('th', { text: 'Date' }), el('th', { text: 'Progression' })));
      h.forEach(x => tb.append(el('tr', null,
        el('td', { text: new Date(x.date).toLocaleString('fr-FR') }),
        el('td', { text: x.pct + ' %' }))));
      corps.append(tb);
    }

    sectionExamensEleve(e);
    sectionMotDePasseEleve(e);

    corps.append(el('div', { class: 'c3e-actions' },
      lien('Se déconnecter', () => { ecrire(CLE_SESSION, null); vue = 'connexion'; rendre(); })));
  }

  function vueProfConnexion() {
    const existe = !!lire(CLE_PROF, null);
    corps.append(el('h2', { text: 'Espace professeur' }));
    const mdp = champ(existe ? 'Mot de passe professeur' : 'Créez le mot de passe professeur (8 caractères minimum)',
      'password', 'c3e-mdp-prof', existe ? 'current-password' : 'new-password');
    let conf = null;
    if (!existe) conf = champ('Confirmer le mot de passe', 'password', 'c3e-conf-prof', 'new-password');
    const valider = async () => {
      if (!cryptoDisponible()) return;
      if (!existe) {
        if (mdp.input.value.length < 8) return dire('Le mot de passe doit contenir au moins 8 caractères.', false);
        if (mdp.input.value !== conf.input.value) return dire('Les deux mots de passe ne sont pas identiques.', false);
        const selSel = sel();
        const h = await hacher(mdp.input.value, selSel);
        ecrire(CLE_PROF, { sel: selSel, hash: h });
      } else {
        const p = lire(CLE_PROF, null);
        const h = await hacher(mdp.input.value, p.sel);
        if (h !== p.hash) return dire('Mot de passe incorrect.', false);
      }
      ecrire(CLE_SESSION, { role: 'prof' });
      vue = 'connexion';
      rendre();
    };
    corps.append(mdp.bloc);
    if (conf) corps.append(conf.bloc);
    corps.append(el('div', { class: 'c3e-actions' },
      bouton(existe ? 'Se connecter' : 'Créer et entrer', valider),
      lien('Retour espace élève', () => { vue = 'connexion'; rendre(); })));
  }

  function vueProf() {
    corps.append(el('h2', { text: 'Espace professeur' }));
    corps.append(el('p', { class: 'c3e-note', text:
      'Importez les fichiers CSV envoyés par les élèves. Chaque élève apparaît une seule fois, avec sa dernière progression.' }));

    const fichiers = el('input', { type: 'file', accept: '.csv,text/csv', multiple: 'multiple' });
    fichiers.addEventListener('change', async () => {
      const liste = lire(CLE_LISTE, {});
      let n = 0;
      for (const f of fichiers.files) {
        const texte = await lireTexte(f);
        for (const o of analyserCSV(texte)) {
          const cle = o['Email'].toLowerCase();
          const ancien = liste[cle];
          if (!ancien || String(o['Date']) >= String(ancien['Date'])) {
            liste[cle] = o;
            n++;
          }
        }
      }
      ecrire(CLE_LISTE, liste);
      rendre();
      dire(n + ' ligne(s) importée(s).', true);
    });
    corps.append(el('label', { class: 'c3e-champ' }, 'Importer des fichiers CSV', fichiers));

    const liste = lire(CLE_LISTE, {});
    const lignes = Object.keys(liste).map(k => liste[k])
      .sort((a, b) => String(a['Nom']).localeCompare(String(b['Nom'])));
    if (!lignes.length) {
      corps.append(el('p', { class: 'c3e-note', text: 'Aucun élève importé pour le moment.' }));
    } else {
      const tb = el('table', { class: 'c3e-table' },
        el('tr', null,
          el('th', { text: 'Nom' }), el('th', { text: 'Email' }),
          el('th', { text: 'Lycée' }), el('th', { text: 'Niveau' }),
          el('th', { text: 'Progression' }), el('th', { text: 'Exercices' }),
          el('th', { text: 'Quiz' }), el('th', { text: 'Mise à jour' }),
          el('th', { text: 'Actions' })));
      lignes.forEach(o => {
        const pct = Number(o['Progression (%)']) || 0;
        const dateMaj = new Date(o['Date']).getTime();
        const relancer = pct === 0 || !(Date.now() - dateMaj < 7 * 24 * 3600 * 1000);
        const sujet = 'Cours 3 Sc – votre progression';
        const corpsMail = 'Bonjour ' + o['Nom'] + ',\n\nVotre progression actuelle : ' + pct +
          ' %.\n\nCordialement,\nElabed Elmouldi';
        const mailto = 'mailto:' + o['Email'] + '?subject=' + encodeURIComponent(sujet) +
          '&body=' + encodeURIComponent(corpsMail);
        tb.append(el('tr', null,
          el('td', { text: o['Nom'] + (relancer ? ' (à relancer)' : '') }),
          el('td', { text: o['Email'] }),
          el('td', { text: o['Lycée'] || '' }),
          el('td', { text: o['Niveau'] || '' }),
          el('td', null, el('div', { class: 'c3e-barre petit' },
            el('div', { class: 'c3e-barre-fill', style: 'width:' + pct + '%' })), pct + ' %'),
          el('td', { text: o['Exercices faits'] + '/' + o['Exercices total'] }),
          el('td', { text: o['Quiz faits'] + '/' + o['Quiz total'] }),
          el('td', { text: new Date(o['Date']).toLocaleDateString('fr-FR') }),
          el('td', null,
            el('a', { class: 'c3e-lien', href: mailto }, 'Envoyer un email'), ' ',
            lien('Retirer', () => {
              const l2 = lire(CLE_LISTE, {});
              delete l2[o['Email'].toLowerCase()];
              ecrire(CLE_LISTE, l2);
              rendre();
            }))));
      });
      corps.append(tb);
    }

    sectionExamensProf();
    sectionEnvoisProf();
    sectionMotDePasseProf();

    corps.append(el('div', { class: 'c3e-actions' },
      bouton('Exporter la liste (CSV)', () => {
        const l = lire(CLE_LISTE, {});
        const rows = [ENTETE.join(SEP)];
        Object.keys(l).sort().forEach(k => {
          const o = l[k];
          rows.push(ligneCSV(ENTETE.map(h => o[h] !== undefined ? o[h] : '')));
        });
        telecharger('liste_progression_eleves.csv', rows);
      }),
      bouton('Vider la liste', () => {
        if (confirm('Supprimer toute la liste importée ?')) {
          ecrire(CLE_LISTE, {});
          rendre();
        }
      }, 'c3e-btn secondaire'),
      lien('Se déconnecter', () => { ecrire(CLE_SESSION, null); vue = 'connexion'; rendre(); })));
  }

  /* ---------- Examens, corrections et envois (paquets JSON) ---------- */

  function idUnique() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function lireFichier(f) {
    return new Promise((res, rej) => {
      if (f.size > TAILLE_MAX) return rej(new Error('Fichier trop grand : 2 Mo maximum.'));
      const r = new FileReader();
      r.onload = () => res({ nom: f.name, type: f.type || 'application/octet-stream', taille: f.size, data: r.result });
      r.onerror = () => rej(new Error('Lecture du fichier impossible.'));
      r.readAsDataURL(f);
    });
  }

  function lireTexte(f) {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result));
      r.onerror = () => rej(new Error('Lecture impossible.'));
      r.readAsText(f);
    });
  }

  function lienFichier(f, texte) {
    return el('a', { class: 'c3e-lien', href: f.data, download: f.nom }, texte || ('Télécharger ' + f.nom));
  }

  function telechargerPaquet(nomFichier, objet) {
    const blob = new Blob([JSON.stringify(objet, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = el('a', { href: url, download: nomFichier });
    document.body.append(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
  }

  function nomSur(texte) {
    const propre = String(texte || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/gi, '_').replace(/^_+|_+$/g, '').toLowerCase();
    return propre || 'paquet';
  }

  function enregistrerOuErreur(cle, valeur) {
    if (ecrire(cle, valeur)) return true;
    dire('Stockage plein : utilisez des fichiers plus petits ou supprimez des éléments.', false);
    return false;
  }

  function sectionExamensProf() {
    corps.append(el('h3', { text: 'Examens' }));
    const titre = el('input', { type: 'text', id: 'c3e-ex-titre' });
    const desc = el('textarea', { id: 'c3e-ex-desc', rows: '3' });
    const fichier = el('input', { type: 'file', id: 'c3e-ex-fichier', accept: '.pdf,.doc,.docx,.png,.jpg,.jpeg' });
    corps.append(
      el('label', { class: 'c3e-champ' }, 'Titre de l’examen', titre),
      el('label', { class: 'c3e-champ' }, 'Consignes (durée, barème, instructions)', desc),
      el('label', { class: 'c3e-champ' }, 'Fichier de l’examen (2 Mo maximum)', fichier),
      el('div', { class: 'c3e-actions' }, bouton('Enregistrer l’examen', async () => {
        if (!titre.value.trim()) return dire('Indiquez le titre de l’examen.', false);
        let sujet = null;
        try { if (fichier.files[0]) sujet = await lireFichier(fichier.files[0]); }
        catch (err) { return dire(err.message, false); }
        const liste = lire(CLE_EXAMENS_PROF, []);
        liste.push({ id: idUnique(), titre: titre.value.trim(), description: desc.value.trim(),
          sujet, correction: null, date: new Date().toISOString() });
        if (!enregistrerOuErreur(CLE_EXAMENS_PROF, liste)) return;
        rendre();
        dire('Examen enregistré.', true);
      })));

    lire(CLE_EXAMENS_PROF, []).forEach(ex => {
      const fichierCorr = el('input', { type: 'file', accept: '.pdf,.doc,.docx,.png,.jpg,.jpeg' });
      corps.append(el('div', { class: 'c3e-carte' },
        el('h4', { text: ex.titre }),
        el('p', { class: 'c3e-note', text: ex.description || 'Pas de consignes.' }),
        el('p', { class: 'c3e-note', text: ex.sujet ? 'Fichier joint : ' + ex.sujet.nom : 'Aucun fichier joint.' }),
        el('div', { class: 'c3e-actions' },
          bouton('Publier l’examen (paquet pour les élèves)', () => {
            telechargerPaquet(nomSur(ex.titre) + '_examen.c3e.json', {
              c3e: 'examen', version: 1,
              contenu: { id: ex.id, titre: ex.titre, description: ex.description, sujet: ex.sujet, date: ex.date }
            });
            dire('Paquet de l’examen créé. Envoyez-le aux élèves.', true);
          }, 'c3e-btn secondaire')),
        el('label', { class: 'c3e-champ' }, 'Fichier de la correction', fichierCorr),
        el('div', { class: 'c3e-actions' },
          bouton('Enregistrer la correction', async () => {
            if (!fichierCorr.files[0]) return dire('Choisissez le fichier de la correction.', false);
            try { ex.correction = await lireFichier(fichierCorr.files[0]); }
            catch (err) { return dire(err.message, false); }
            const liste = lire(CLE_EXAMENS_PROF, []).map(x => (x.id === ex.id ? ex : x));
            if (!enregistrerOuErreur(CLE_EXAMENS_PROF, liste)) return;
            rendre();
            dire('Correction enregistrée.', true);
          }, 'c3e-btn secondaire'),
          ex.correction ? bouton('Publier la correction (paquet)', () => {
            telechargerPaquet(nomSur(ex.titre) + '_correction.c3e.json', {
              c3e: 'correction', version: 1,
              contenu: { examenId: ex.id, titre: ex.titre, fichier: ex.correction, date: new Date().toISOString() }
            });
            dire('Paquet de la correction créé. Envoyez-le aux élèves après l’examen.', true);
          }) : null,
          lien('Supprimer l’examen', () => {
            if (!confirm('Supprimer cet examen ?')) return;
            ecrire(CLE_EXAMENS_PROF, lire(CLE_EXAMENS_PROF, []).filter(x => x.id !== ex.id));
            rendre();
          }))));
    });
  }

  function sectionEnvoisProf() {
    corps.append(el('h3', { text: 'Questions et exercices reçus' }));
    const paquets = el('input', { type: 'file', accept: '.json,application/json', multiple: 'multiple' });
    paquets.addEventListener('change', async () => {
      const liste = lire(CLE_ENVOIS_PROF, []);
      let nb = 0;
      for (const f of paquets.files) {
        try {
          const p = JSON.parse(await lireTexte(f));
          if (p.c3e !== 'envoi' || !Array.isArray(p.envois) || !p.eleve) continue;
          p.envois.forEach(x => {
            const cle = p.eleve.email + '|' + x.id;
            if (!liste.some(y => y.cle === cle)) {
              liste.push({ cle, eleve: p.eleve, id: x.id, date: x.date, type: x.type,
                examenTitre: x.examenTitre, texte: x.texte, fichier: x.fichier || null });
              nb++;
            }
          });
        } catch (err) { /* paquet illisible : ignoré */ }
      }
      enregistrerOuErreur(CLE_ENVOIS_PROF, liste);
      rendre();
      dire(nb + ' envoi(s) importé(s).', nb > 0);
    });
    corps.append(el('label', { class: 'c3e-champ' }, 'Importer les paquets d’envoi des élèves (.json)', paquets));

    const liste = lire(CLE_ENVOIS_PROF, []);
    if (!liste.length) {
      corps.append(el('p', { class: 'c3e-note', text: 'Aucun envoi pour le moment.' }));
      return;
    }
    liste.slice().reverse().forEach(x => {
      const sujet = 'Réponse du professeur – ' + (x.type === 'Exercice' ? 'exercice' : 'question');
      corps.append(el('div', { class: 'c3e-carte' },
        el('h4', { text: x.eleve.nom + ' – ' + (x.eleve.lycee || '') + ' – ' + (x.eleve.niveau || '') }),
        el('p', { class: 'c3e-note', text: x.type + (x.examenTitre ? ' · ' + x.examenTitre : '') +
          ' · ' + new Date(x.date).toLocaleString('fr-FR') }),
        el('p', { text: x.texte || '(pas de texte)' }),
        x.fichier ? lienFichier(x.fichier) : null,
        el('div', { class: 'c3e-actions' },
          el('a', { class: 'c3e-lien', href: 'mailto:' + x.eleve.email + '?subject=' +
            encodeURIComponent(sujet) }, 'Répondre par email'),
          lien('Retirer', () => {
            ecrire(CLE_ENVOIS_PROF, lire(CLE_ENVOIS_PROF, []).filter(y => y.cle !== x.cle));
            rendre();
          }))));
    });
  }

  function sectionExamensEleve(e) {
    corps.append(el('h3', { text: 'Examens reçus du professeur' }));
    const paquets = el('input', { type: 'file', accept: '.json,application/json', multiple: 'multiple' });
    paquets.addEventListener('change', async () => {
      const examens = lire(CLE_EXAMENS_RECUS, []);
      const corrections = lire(CLE_CORRECTIONS_RECUES, []);
      let nb = 0;
      for (const f of paquets.files) {
        try {
          const p = JSON.parse(await lireTexte(f));
          if (p.c3e === 'examen' && p.contenu) {
            const i = examens.findIndex(x => x.id === p.contenu.id);
            if (i >= 0) examens[i] = p.contenu; else examens.push(p.contenu);
            nb++;
          } else if (p.c3e === 'correction' && p.contenu) {
            const i = corrections.findIndex(x => x.examenId === p.contenu.examenId);
            if (i >= 0) corrections[i] = p.contenu; else corrections.push(p.contenu);
            nb++;
          }
        } catch (err) { /* paquet illisible : ignoré */ }
      }
      enregistrerOuErreur(CLE_EXAMENS_RECUS, examens);
      enregistrerOuErreur(CLE_CORRECTIONS_RECUES, corrections);
      rendre();
      dire(nb + ' paquet(s) importé(s).', nb > 0);
    });
    corps.append(el('label', { class: 'c3e-champ' }, 'Importer les paquets du professeur (.json)', paquets));

    const examens = lire(CLE_EXAMENS_RECUS, []);
    const corrections = lire(CLE_CORRECTIONS_RECUES, []);
    if (!examens.length) corps.append(el('p', { class: 'c3e-note', text: 'Aucun examen reçu pour le moment.' }));
    examens.forEach(ex => {
      const corr = corrections.find(c => c.examenId === ex.id);
      corps.append(el('div', { class: 'c3e-carte' },
        el('h4', { text: ex.titre }),
        el('p', { class: 'c3e-note', text: ex.description || '' }),
        el('div', { class: 'c3e-actions' },
          ex.sujet ? lienFichier(ex.sujet, 'Télécharger le sujet') : el('span', { class: 'c3e-note', text: 'Pas de fichier joint.' })),
        el('div', { class: 'c3e-actions' },
          corr ? lienFichier(corr.fichier, 'Télécharger la correction')
            : el('span', { class: 'c3e-note', text: 'Correction non publiée.' }))));
    });

    corps.append(el('h3', { text: 'Envoyer une question, un exercice ou un travail' }));
    const type = el('select', { id: 'c3e-env-type' },
      el('option', { value: 'Question' }, 'Question'),
      el('option', { value: 'Exercice' }, 'Exercice / travail'));
    const exSel = el('select', { id: 'c3e-env-examen' },
      el('option', { value: '' }, '— aucun examen —'),
      ...examens.map(x => el('option', { value: x.titre }, x.titre)));
    const texte = el('textarea', { id: 'c3e-env-texte', rows: '4' });
    const fichier = el('input', { type: 'file', id: 'c3e-env-fichier' });
    corps.append(
      el('label', { class: 'c3e-champ' }, 'Type', type),
      el('label', { class: 'c3e-champ' }, 'Examen concerné', exSel),
      el('label', { class: 'c3e-champ' }, 'Votre question ou votre réponse', texte),
      el('label', { class: 'c3e-champ' }, 'Fichier joint (2 Mo maximum, facultatif)', fichier),
      el('div', { class: 'c3e-actions' }, bouton('Ajouter à mon envoi', async () => {
        if (!texte.value.trim() && !fichier.files[0]) return dire('Écrivez un texte ou joignez un fichier.', false);
        let joint = null;
        try { if (fichier.files[0]) joint = await lireFichier(fichier.files[0]); }
        catch (err) { return dire(err.message, false); }
        const boite = lire(cleEnvois(e.email), []);
        boite.push({ id: idUnique(), date: new Date().toISOString(), type: type.value,
          examenTitre: exSel.value, texte: texte.value.trim(), fichier: joint, envoye: false });
        if (!enregistrerOuErreur(cleEnvois(e.email), boite)) return;
        rendre();
        dire('Ajouté à votre envoi.', true);
      })));

    const boite = lire(cleEnvois(e.email), []);
    const attente = boite.filter(x => !x.envoye);
    corps.append(el('p', { class: 'c3e-note', text: attente.length + ' élément(s) prêt(s) à envoyer.' }));
    attente.forEach(x => corps.append(el('div', { class: 'c3e-carte' },
      el('p', { text: x.type + (x.examenTitre ? ' · ' + x.examenTitre : '') + ' – ' + (x.texte || '(fichier seul)') }),
      el('div', { class: 'c3e-actions' }, lien('Retirer', () => {
        ecrire(cleEnvois(e.email), lire(cleEnvois(e.email), []).filter(y => y.id !== x.id));
        rendre();
      })))));
    corps.append(el('div', { class: 'c3e-actions' },
      bouton('Télécharger mon paquet d’envoi (.json)', () => {
        const a = lire(cleEnvois(e.email), []).filter(x => !x.envoye);
        if (!a.length) return dire('Rien à envoyer.', false);
        telechargerPaquet(nomSur(e.nom) + '_envoi.c3e.json', {
          c3e: 'envoi', version: 1,
          eleve: { nom: e.nom, email: e.email, lycee: e.lycee || '', niveau: e.niveau || '' },
          envois: a.map(x => ({ id: x.id, date: x.date, type: x.type, examenTitre: x.examenTitre,
            texte: x.texte, fichier: x.fichier }))
        });
        ecrire(cleEnvois(e.email), lire(cleEnvois(e.email), []).map(x => Object.assign(x, { envoye: true })));
        rendre();
        dire('Envoyez ce fichier à votre professeur.', true);
      })));
  }

  /* ---------- Changer le mot de passe ---------- */

  function formulaireMotDePasse(titre, onValider) {
    const actuel = el('input', { type: 'password', autocomplete: 'current-password' });
    const nouveau = el('input', { type: 'password', autocomplete: 'new-password' });
    const confirme = el('input', { type: 'password', autocomplete: 'new-password' });
    corps.append(el('h3', { text: titre }),
      el('label', { class: 'c3e-champ' }, 'Mot de passe actuel', actuel),
      el('label', { class: 'c3e-champ' }, 'Nouveau mot de passe (8 caractères minimum)', nouveau),
      el('label', { class: 'c3e-champ' }, 'Confirmer le nouveau mot de passe', confirme),
      el('div', { class: 'c3e-actions' }, bouton('Changer le mot de passe', async () => {
        if (!cryptoDisponible()) return dire('Ouvrez le site en https pour changer le mot de passe.', false);
        if (nouveau.value.length < 8) return dire('Le nouveau mot de passe doit contenir au moins 8 caractères.', false);
        if (nouveau.value !== confirme.value) return dire('Les deux nouveaux mots de passe ne sont pas identiques.', false);
        await onValider(actuel.value, nouveau.value);
      })));
  }

  function sectionMotDePasseEleve(e) {
    formulaireMotDePasse('Changer mon mot de passe', async (ancien, nouveauMdp) => {
      const h = await hacher(ancien, e.sel);
      if (h !== e.hash) return dire('Mot de passe actuel incorrect.', false);
      const selNouveau = sel();
      const hNouveau = await hacher(nouveauMdp, selNouveau);
      const liste = eleves().map(x => (x.email === e.email ? Object.assign(x, { sel: selNouveau, hash: hNouveau }) : x));
      if (!sauverEleves(liste)) return dire('Enregistrement impossible.', false);
      rendre();
      dire('Mot de passe modifié.', true);
    });
  }

  function sectionMotDePasseProf() {
    formulaireMotDePasse('Changer le mot de passe professeur', async (ancien, nouveauMdp) => {
      const p = lire(CLE_PROF, null);
      if (!p) return dire('Aucun mot de passe professeur n’est créé.', false);
      const h = await hacher(ancien, p.sel);
      if (h !== p.hash) return dire('Mot de passe actuel incorrect.', false);
      const selNouveau = sel();
      const hNouveau = await hacher(nouveauMdp, selNouveau);
      if (!ecrire(CLE_PROF, { sel: selNouveau, hash: hNouveau })) return dire('Enregistrement impossible.', false);
      rendre();
      dire('Mot de passe professeur modifié.', true);
    });
  }

  /* ---------- Ossature : boutons, fenêtre, style ---------- */

  function ouvrir() {
    overlay.style.display = 'flex';
    rendre();
  }

  function creer() {
    ecrire('c3e_visites', lire('c3e_visites', 0) + 1);
    const visites = lire('c3e_visites', 0);
    const style = el('style', null, `
      .c3e-float{position:fixed;right:16px;bottom:16px;z-index:9000;display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end}
      .c3e-float a,.c3e-float button{font:600 14px system-ui,sans-serif;padding:10px 14px;border-radius:999px;border:0;
        background:#0b2a6b;color:#fff;text-decoration:none;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.25)}
      .c3e-float .c3e-contact{background:#f5b400;color:#10213f}
      .c3e-overlay{position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:9001;display:none;align-items:center;justify-content:center;padding:12px}
      .c3e-panel{background:#fff;color:#10213f;max-width:640px;width:100%;max-height:90vh;overflow:auto;border-radius:12px;padding:20px;position:relative;font:15px system-ui,sans-serif}
      .c3e-close{position:absolute;right:10px;top:8px;background:none;border:0;font-size:22px;cursor:pointer;color:#10213f}
      .c3e-panel h2{margin:0 0 12px;color:#0b2a6b;font-size:20px}
      .c3e-panel h3{margin:16px 0 8px;color:#0b2a6b;font-size:16px}
      .c3e-champ{display:block;margin:10px 0}
      .c3e-champ input{display:block;width:100%;box-sizing:border-box;padding:9px;margin-top:4px;border:1px solid #b9c6e0;border-radius:8px;font:inherit}
      .c3e-actions{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:14px 0}
      .c3e-btn{background:#0b2a6b;color:#fff;border:0;border-radius:8px;padding:9px 16px;font:600 14px system-ui,sans-serif;cursor:pointer}
      .c3e-btn.secondaire{background:#e3ecf9;color:#0b2a6b}
      .c3e-lien{background:none;border:0;color:#0b2a6b;text-decoration:underline;cursor:pointer;font:inherit;padding:0}
      .c3e-note{color:#384c70;font-size:14px}
      .c3e-msg{min-height:1.2em;margin:8px 0;font-weight:600}
      .c3e-ok{color:#166534}.c3e-err{color:#b91c1c}
      .c3e-barre{background:#e3ecf9;border-radius:999px;height:14px;overflow:hidden;margin:6px 0}
      .c3e-barre.petit{height:8px;min-width:80px}
      .c3e-barre-fill{background:#0b2a6b;height:100%}
      .c3e-stat{font-size:14px}
      .c3e-table{width:100%;border-collapse:collapse;font-size:13px;margin-top:8px}
      .c3e-table th,.c3e-table td{border:1px solid #dbe5f6;padding:6px;text-align:left;vertical-align:middle}
      .c3e-table th{background:#eef3fb}
      .c3e-bandeau{width:100%;height:150px;object-fit:cover;border-radius:10px;margin-bottom:12px}
      .c3e-panel select{display:block;width:100%;box-sizing:border-box;padding:9px;margin-top:4px;border:1px solid #b9c6e0;border-radius:8px;font:inherit}
      @keyframes c3e-entree{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
      @keyframes c3e-pulse{0%,100%{box-shadow:0 0 0 0 rgba(245,180,0,.6)}50%{box-shadow:0 0 0 10px rgba(245,180,0,0)}}
      .c3e-panel{animation:c3e-entree .35s ease-out}
      .c3e-float .c3e-contact{animation:c3e-pulse 2.4s ease-in-out infinite}
      .c3e-float a,.c3e-float button{transition:transform .15s ease,background .2s}
      .c3e-float a:hover,.c3e-float button:hover{transform:translateY(-2px)}
      .c3e-barre-fill{transition:width 1s ease-out}
      .c3e-carte{border:1px solid #dbe5f6;border-radius:10px;padding:12px;margin:10px 0;background:#fbfdff}
      .c3e-carte h4{margin:0 0 6px;color:#0b2a6b}
      .c3e-panel textarea{display:block;width:100%;box-sizing:border-box;padding:9px;margin-top:4px;border:1px solid #b9c6e0;border-radius:8px;font:inherit}
      @media (prefers-reduced-motion:reduce){.c3e-panel,.c3e-float .c3e-contact,.c3e-barre-fill{animation:none;transition:none}}
      @media print{.c3e-float{display:none!important}
        .c3e-overlay{position:static;display:block!important;background:none;padding:0}
        .c3e-panel{box-shadow:none;max-height:none;overflow:visible}
        .c3e-close,.c3e-actions,.c3e-msg{display:none!important}
        body>*:not(.c3e-overlay):not(.c3e-float){display:none!important}}
    `);
    document.head.append(style);

    const float = el('div', { class: 'c3e-float' },
      el('a', { class: 'c3e-contact', href: 'mailto:' + EMAIL_CONTACT + '?subject=' +
        encodeURIComponent('Cours 3 Sc – contact') }, 'Contact'),
      el('button', { type: 'button', on: { click: ouvrir } }, 'Espace élève / professeur'));
    document.body.append(float);

    const bandeau = el('img', { class: 'c3e-bandeau', src: 'img/couverture.jpg', alt: 'Cours d’algorithmique et Python, 3ème Sciences' });
    message = el('div', { class: 'c3e-msg', role: 'status', 'aria-live': 'polite' });
    corps = el('div', null);
    const fermer = el('button', { type: 'button', class: 'c3e-close', 'aria-label': 'Fermer',
      on: { click: () => { overlay.style.display = 'none'; } } }, '×');
    const panneau = el('div', { class: 'c3e-panel' }, fermer, bandeau, corps, message,
      el('p', { class: 'c3e-note', text: 'Visites enregistrées sur cet appareil : ' + visites }),
      el('p', { class: 'c3e-note', text: SIGNATURE }));
    overlay = el('div', { class: 'c3e-overlay', on: { click: e => { if (e.target === overlay) overlay.style.display = 'none'; } } }, panneau);
    document.body.append(overlay);
  }

  /* ---------- Corrigés protégés : mode professeur avec mot de passe ---------- */

  function passerModeEleve() {
    ecrire('c3m', 'eleve');
    document.body.classList.add('eleve');
    if (typeof window.toolbar === 'function') window.toolbar();
  }

  function demanderModeProf() {
    const p = lire(CLE_PROF, null);
    if (!p) {
      alert('Créez d’abord le mot de passe professeur dans « Espace élève / professeur ».');
      return;
    }
    if (!cryptoDisponible()) return;
    const mdp = window.prompt('Mot de passe professeur :');
    if (mdp === null) return;
    hacher(mdp, p.sel).then(h => {
      if (h !== p.hash) {
        alert('Mot de passe incorrect.');
        return;
      }
      ecrire('c3m', 'prof');
      document.body.classList.remove('eleve');
      if (typeof window.toolbar === 'function') window.toolbar();
    });
  }

  window.setMode = function () {
    if (document.body.classList.contains('eleve')) demanderModeProf();
    else passerModeEleve();
  };

  /* Au chargement, le mode professeur n'est jamais restauré sans mot de passe */
  if (lire('c3m', null) === 'prof') {
    ecrire('c3m', 'eleve');
    document.body.classList.add('eleve');
    if (typeof window.toolbar === 'function') window.toolbar();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', creer);
  } else {
    creer();
  }
})();
