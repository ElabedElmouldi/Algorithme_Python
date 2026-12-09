# Algorithmique et programmation Python – 3ème année

Cours proposé par Elabed Elmouldi – Classe 3 Sc – A.S. 2026/2027.

Ouvrir `index.html` (ou le site GitHub Pages) pour accéder au sommaire.

## Espace élève et espace professeur

Le bouton « Espace élève / professeur » ouvre la fenêtre de connexion.
Le bouton « Contact » ouvre un email vers elabed.elmouldi@gmail.com.

Élève : créer un compte avec nom, email et mot de passe (8 caractères minimum).
La progression est calculée à partir des exercices faits et des quiz.
Le bouton « Télécharger mon CSV » crée un fichier à envoyer au professeur.

Professeur : le mot de passe est créé à la première ouverture.
Il importe les fichiers CSV des élèves, voit la progression de chacun,
envoie un email à un élève et exporte la liste complète en CSV.

Limites :
- Tout fonctionne dans le navigateur. Les comptes élèves restent sur l'appareil de l'élève.
- Le mot de passe professeur est vérifié dans le navigateur. Ce n'est pas une sécurité forte.
- Le site doit être ouvert en https (GitHub Pages) pour les mots de passe.

Fichiers : `assets/espace.js` (espace élève et professeur), mis en cache dans `sw.js` (version v4).

## Mise à jour : sécurité, alertes, impression

- Le mode professeur demande le mot de passe professeur (il faut l'avoir créé dans l'espace professeur).
- Au rechargement de la page, le mode professeur n'est pas restauré sans mot de passe.
- L'espace professeur marque « (à relancer) » les élèves à 0 % ou sans mise à jour depuis 7 jours.
- Le bouton « Imprimer / enregistrer en PDF » imprime le rapport de progression de l'élève.
- Pour un PDF d'un chapitre, utilisez l'impression du navigateur sur la page du chapitre.

## Mise à jour : lycée, niveau, photo et animations

- L'inscription demande le lycée et le niveau. Ils apparaissent dans le CSV et dans l'espace professeur.
- La fenêtre affiche la photo de couverture (img/couverture.jpg).
- Les animations sont en CSS (apparition, bouton Contact, barre de progression). Elles sont désactivées si le téléphone demande moins d'animations.

## Mise à jour : examens, corrections et envois

Professeur : enregistrer un examen (titre, consignes, fichier de 2 Mo maximum), enregistrer une correction, puis publier chaque élément sous forme de paquet .json à envoyer aux élèves. Importer les paquets d'envoi des élèves et répondre par email.

Élève : importer les paquets du professeur (.json), télécharger le sujet et la correction, puis envoyer une question, un exercice ou un travail (texte et fichier joint). Le bouton « Télécharger mon paquet d'envoi » crée un fichier .json à remettre au professeur.

Limites : sans serveur, l'examen ne se publie pas automatiquement. Le professeur envoie le paquet (par email, clé USB ou plateforme de l'école). Le corrigé n'est visible qu'après réception du paquet de correction. Un fichier est limité à 2 Mo, et le stockage du navigateur est limité à environ 5 Mo.

## Mise à jour : visites et mot de passe

- L'espace affiche le nombre de visites enregistrées sur cet appareil. Ce n'est pas un compteur mondial.
- L'élève et le professeur peuvent changer leur mot de passe (ancien mot de passe demandé, 8 caractères minimum).
