# Hébergements (données de démonstration)

Enrichissement **additif** du catalogue : 20 hébergements réels répartis dans les 15 villes déjà présentes, tous
géolocalisés, publiés (`ACTIVE`) et accompagnés d'une photo sous licence libre. LallaBaya (id 1) et toutes les
autres données restent inchangés : le catalogue passe de 1 à 21 hébergements.

| Fichier | Rôle |
|---|---|
| `hebergements.json` | Jeu de données : champs du DTO `AccommodationRequest`, sources de chaque information, photo et crédit |
| `import-hebergements.ps1` | Import par l'API REST d'administration existante (GET et POST uniquement) |
| `import-hebergements.tests.ps1` | Tests hors ligne du script (API simulée, aucune écriture) : `powershell -NoProfile -ExecutionPolicy Bypass -File .\import-hebergements.tests.ps1` |
| `frontend/…/catalog/accommodations/accommodation-photo-credits.ts` | Crédits affichés sous chaque photo (identiques au jeu de données, vérifiés par le script) |

## Utilisation

Backend démarré (profil dev, port 8088) :

```powershell
# 1. Aperçu (par défaut) : lectures publiques seulement, aucune écriture, aucun mot de passe
.\import-hebergements.ps1

# 2. Import réel : sauvegarde mysqldump de morocco_travel_db de moins de 2 heures, compte ADMIN (mot de passe saisi
#    masqué), nouvel aperçu avec la vue administrateur, confirmation « HEBERGEMENTS »
.\import-hebergements.ps1 -Apply -BackupFile "C:\Users\hp\MoroccoTravelAI-sauvegardes\morocco_travel_db-AAAAMMJJ-HHMMSS.sql"
```

Un rapport texte est écrit dans `%TEMP%` (`hebergements-<mode>-<date>.txt`).

## Règles appliquées

- **Aucune modification** : le script n'envoie que des GET et des POST (il refuse PUT, PATCH et DELETE). Aucune
  destination n'est créée : chaque hébergement est rattaché à sa ville existante. Après l'import, chaque hébergement
  présent avant (LallaBaya compris) et chaque destination sont relus : ils doivent être identiques.
- **Doublons ignorés et signalés** : même nom dans la même destination, nom proche dans la même destination, ou
  hébergement à moins de 25 m. Le serveur refuse aussi les doublons (contrainte unique destination + type + nom, 409).
- **Idempotent** : une seconde exécution n'ajoute rien.
- **Validation avant envoi** : longueurs et bornes du DTO, type lu dans l'enum Java `AccommodationType`, coordonnées
  dans l'emprise `MoroccoBounds`, distance à la ville ≤ 60 km, sources en `https`.
- **Rien d'inventé** : les étoiles, le prix et les horaires restent à `null`, sauf quand une source fiable est citée
  (`starSource`, `priceSource`). L'adresse reste à `null` quand les sources divergent (Casa Hassan) ou manquent
  (Riad Kalaa).
  - Étoiles renseignées : La Mamounia (5, Wikipédia), Dawliz (5, site officiel), Riu Tikida Dunas (4, site
    officiel). Les étoiles indiquées seulement par OpenStreetMap ou par des sites de réservation ne sont pas reprises.
  - Prix renseigné : L'Iglesia, 1 500 MAD, prix de départ affiché sur le site officiel. L'application l'affiche comme
    « dès … / nuit, prix indicatif ». Le prix de Melliber, publié en euros, n'est pas converti.
- **Photos** :
  - la licence doit être libre : CC BY, CC BY-SA ou CC0, sans NC ni ND ;
  - le fichier doit venir de Wikimedia Commons et son URL doit répondre avec une image ;
  - le crédit doit être identique dans le frontend : URL, auteur, licence, lien, source, description et marque
    « Photo d'illustration ».
- **Transactions** : chaque création est une transaction du serveur. L'import n'est pas atomique dans son ensemble :
  à la première erreur inattendue, le script s'arrête. Le relancer reprend sans créer de doublon.

## Les 20 établissements

| Ville | Établissement | Type | Photo |
|---|---|---|---|
| Marrakech | La Mamounia | HOTEL | l'établissement (martinvarsavsky, CC BY 2.0) |
| Marrakech | Agafay Luxury Camp | DESERT_CAMP | illustration : désert d'Agafay (Jakub Hałun, CC BY 4.0) |
| Fès | Palais Faraj | HOTEL | illustration : médina de Fès (Gabi from Alicante, CC BY-SA 2.0) |
| Fès | Riad Fes Maya Suite & Spa | RIAD | illustration : cour d'un riad de Fès (Yair Haklai, CC BY-SA 4.0) |
| Rabat | Hôtel La Tour Hassan Palace | HOTEL | illustration : avenue Mohammed V (Herbert wie, CC BY-SA 4.0) |
| Rabat | Riad Kalaa | RIAD | illustration : ruelle de la médina (Yamen, CC BY-SA 4.0) |
| Salé | Dawliz Art & Spa | HOTEL | illustration : marina du Bouregreg (Herbert wie, CC BY-SA 4.0) |
| Casablanca | Hyatt Regency Casablanca | HOTEL | l'établissement (UggBoy♥UggGirl, CC BY 2.0) |
| Casablanca | Melliber Appart Hotel | APARTMENT | illustration : immeuble Art déco (Oumaima Loudini, CC BY 4.0) |
| Tanger | Hôtel Continental | HOTEL | l'établissement (Diego Delso, CC BY-SA 4.0) |
| Tétouan | Blanco Riad | GUEST_HOUSE | l'établissement, enseigne (Rachidourkia, CC BY-SA 4.0) |
| Chefchaouen | Casa Hassan | GUEST_HOUSE | illustration : ruelle bleue (Alexey Komarov, CC BY-SA 4.0) |
| Essaouira | Villa Maroc | RIAD | l'établissement, terrasse (Patrick Nouhailler, CC BY-SA 3.0) |
| Essaouira | Atlantic Hostel | HOSTEL | illustration : ruelle de la médina (Patrick Nouhailler, CC BY-SA 3.0) |
| Agadir | Hotel Riu Tikida Dunas | HOTEL | l'établissement (Elmschrat, CC BY-SA 3.0) |
| El Jadida | L'Iglesia | HOTEL | illustration : remparts, bastion Saint-Antoine (R Prazeres, CC BY-SA 4.0) |
| Ifrane | Le Chamonix | HOTEL | l'établissement (Marokistorique, CC0) |
| Meknès | Hôtel Transatlantique | HOTEL | illustration : demeure de la médina (Ben Bender, CC BY-SA 3.0) |
| Ouarzazate | Dar Daïf | HOTEL | l'établissement, entrée (mcfr, CC BY 3.0) |
| Oujda | Hôtel Atlas Terminus & Spa | HOTEL | illustration : gare d'Oujda (Moonik, CC BY-SA 3.0) |

Bilan des photos : 8 montrent l'établissement lui-même et 12 sont des photos d'illustration de la ville. Aucune fiche
n'est sans photo. Aucune photo d'illustration ne montre un autre établissement nommé ni une personne
reconnaissable. Les photos Flickr trouvées pour les autres établissements ont été écartées : tous droits réservés,
ND, ou NC avec une identification incertaine.

## Sources et licences

- **OpenStreetMap** (ODbL 1.0, © les contributeurs d'OpenStreetMap) : existence, coordonnées GPS (référence de
  chaque fiche dans `coordinates`) et une partie des adresses.
- **Sites officiels** des établissements : adresses, descriptions, étoiles et prix, quand ils les publient.
  - Le site inscrit dans OpenStreetMap pour Dar Echchaouen redirigeait vers un site sans rapport. Cet établissement
    n'a donc pas été retenu.
- **Wikidata** (CC0) et **Wikipédia** (CC BY-SA 4.0) : faits utilisés pour La Mamounia, le Hyatt Regency et l'hôtel
  Continental. Aucun texte n'est copié : les descriptions sont rédigées en français.
- **Annuaires et guides** (Booking.com, Hostelworld, Michelin, Fodor's…) : uniquement pour confirmer l'existence,
  l'adresse ou la situation quand il n'existe pas de site officiel joignable. Chaque cas est signalé dans `sources`.
- **Wikimedia Commons** : les 20 photos, avec l'auteur et la licence de chacune (champ `photo`).

Collecte du 2026-12-25.
