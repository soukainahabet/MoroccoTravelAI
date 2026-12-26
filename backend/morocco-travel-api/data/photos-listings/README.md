# Photos des activités et restaurants (Wikimedia Commons et Flickr)

Une photographie réelle pour les 71 fiches publiées du catalogue national : 57 activités et 14 restaurants (66 photos
Wikimedia Commons, 5 photos Flickr, toutes ajoutées le 2026-12-25). Pour 8 fiches dont aucune photo libre n'existe,
la photo est **représentative** (ville, environs, cuisine ou paysage de l'activité) et annoncée comme « Photo
d'illustration ». Seul le champ existant
`listings.image_url` (V4) est renseigné : aucune migration, aucun code backend modifié.

| Fichier | Rôle |
|---|---|
| `photos-listings.json` | 71 photos : type (`ACTIVITY` ou `RESTAURANT`), nom, destination (nom, ville), URL directe, description, auteur, licence, lien de licence, page source (Commons ou Flickr), fichier, tailles |
| `set-listing-images.ps1` | Renseigne `imageUrl` par l'API d'administration, uniquement s'il est vide |
| `frontend/src/app/features/catalog/shared/listing-photo-credits.ts` | Les mêmes crédits, affichés sur les cartes, les fiches, les vignettes, les favoris, les itinéraires, la carte et les réservations |

Aucune fiche publiée ne garde le motif zellige. Photos d'illustration (`"representative": true`, crédit « Photo
d'illustration ») : Balade en quad à Agafay (le désert d'Agafay), Dar Naji (un tajine), Le Dhow (l'embouchure du
Bouregreg), El Morocco Club (Bab Kasbah, place du Tabor), The Ruined Garden (un jardin de restaurant de la médina de
Fès), Nomad (la place Rahba Kedima), Le Jardin de Marrakech (thé à la menthe) et Restaurant Test Marrakech (plats à
tajine ; fiche qui semble être une donnée de test). Aucune photo Google ni sans licence vérifiable n'est utilisée.

## Utilisation

```powershell
cd D:\MoroccoTravelAI\backend\morocco-travel-api\data\photos-listings

# 1. Aperçu (par défaut) : lectures GET uniquement, aucune connexion, aucune écriture.
#    Affiche chaque enregistrement concerné avec son imageUrl actuelle et la nouvelle.
.\set-listing-images.ps1

# 2. Mise à jour réelle, après une sauvegarde mysqldump complète de morocco_travel_db de moins de 2 heures
.\set-listing-images.ps1 -Apply -BackupFile <chemin de la sauvegarde .sql>
```

L'aperçu, sans connexion, ne voit que les enregistrements actifs ; le mode `-Apply` refait le plan avec la vue
administrateur avant toute écriture.

Le mode `-Apply` refuse de démarrer si l'API n'est pas `http://localhost:8088/api`, si une variable
`SPRING_PROFILES_ACTIVE` (autre que `dev`) ou `SPRING_DATASOURCE_URL` est définie, si `application-dev.properties` ne
cible pas `morocco_travel_db`, ou si la sauvegarde est absente, de plus de 2 heures, incomplète (sans
`-- Dump completed`), d'une autre base, ou sans les tables `listings`, `activities`, `restaurants`,
`restaurant_opening_hours` et `media`. Il demande ensuite l'email et le mot de passe ADMIN (saisie masquée), affiche
le plan et un récapitulatif, puis attend que l'on tape exactement `PHOTOS-LIEUX` (toute autre réponse arrête sans
écriture). Chaque exécution laisse un rapport horodaté dans `%TEMP%` (`photos-listings-dry-run-…` ou
`photos-listings-apply-…`).

## Garanties

- `imageUrl` n'est renseigné que s'il est vide (null ou blanc). Une image déjà présente, quelle qu'elle soit, est
  conservée (`CONSERVE`) ; la même photo déjà en place est ignorée (`DEJA`) : une seconde exécution ne fait rien.
  Juste avant chaque écriture, l'enregistrement est relu : s'il a changé depuis l'aperçu ou si son image n'est plus
  vide, arrêt.
- `PUT /api/activities/{id}` et `PUT /api/restaurants/{id}` remplacent tout l'enregistrement : tous les champs sont
  relus et renvoyés à l'identique (destination, nom, description, adresse, coordonnées, statut, catégorie, durée,
  prix ; cuisine, gamme de prix, prix moyen et horaires pour un restaurant). Refus si le serveur modifierait une
  valeur (espaces en début ou fin, chaîne vide, nombre mal restitué en JSON) ou refuserait les horaires. Après chaque
  PUT, relecture : tous les autres champs doivent être inchangés ; à la fin, contrôle de tous les enregistrements.
- Les médias (table `media`) ne sont jamais modifiés ; ils sont comparés avant et après chaque écriture.
- Chaque photo doit avoir un crédit identique dans `listing-photo-credits.ts`, une licence CC BY, CC BY-SA ou CC0 avec
  le lien correspondant et une URL directe qui répond par une image : Wikimedia Commons (page source Commons) ou
  Flickr (`live.staticflickr.com`, taille `_b`, page source Flickr de la même photo). Une licence CC BY-NC n'est
  acceptée que pour une photo marquée `"nonCommercialOnly": true`, signalée dans l'aperçu. L'URL d'une photo déjà en place
  n'est pas re-testée. Une seule photo rejetée bloque toute la mise à jour.
- Méthodes possibles : GET, `POST /auth/login`, `PUT /activities/{id}`, `PUT /restaurants/{id}`. Arrêt à la première
  erreur, sans autre écriture ni correction automatique.

## Sources et licences

Photos de [Wikimedia Commons](https://commons.wikimedia.org/), sous licences CC BY, CC BY-SA (versions 2.0 à 4.0) ou
CC0, choisies et vérifiées visuellement le 2026-12-25 ; auteur, licence, page source et correspondance avec le lieu
(titre, description et catégories Commons) relus par l'API Commons le même jour. Le frontend affiche
« Photo : auteur · licence » (liens vers la page Commons et le texte de la licence). Les images ne sont pas copiées :
l'URL pointe vers la miniature 1280 px servie par Wikimedia (`thumb.wikimedia.org`, ou `upload.wikimedia.org` pour
l'unique original de 1280 px), sans paramètres de suivi.

Trois restaurants ont une photo [Flickr](https://www.flickr.com/) sous CC BY 2.0, auteur et licence relus dans les
métadonnées publiées par Flickr (oEmbed) et photo vérifiée visuellement le 2026-12-25 : Café Clock (nathalie_r),
La Sqala (agharass), Dar Yacout (David Berkowitz). L'URL est le fichier 1024 px servi par Flickr
(`live.staticflickr.com`, suffixe `_b`), affiché tel quel : le redimensionnement des miniatures Wikimedia ne
s'applique pas. Le crédit renvoie vers la page Flickr de la photo, comme Flickr le demande.

**Usage non commercial uniquement — Bab Ssour et Église du Sacré-Cœur.** Leurs photos Flickr (Leng Cheng, CC BY-NC 2.0 ; Anita363, CC BY-NC 4.0) sont non commerciales. Elles ne sont
retenues que parce que MoroccoTravelAI est un projet exclusivement académique et non commercial (confirmé le
2026-12-25) ; elles sont marquées `nonCommercialOnly` et portent une note dans `photos-listings.json` et dans
`listing-photo-credits.ts`. Avant tout usage commercial, les retirer ou obtenir l'autorisation des auteurs.

Pour changer une photo : modifier l'entrée dans `photos-listings.json` **et** dans `listing-photo-credits.ts` (le
script refuse toute différence), puis la remplacer à la main depuis l'administration, car le script ne remplace
jamais une image existante.
