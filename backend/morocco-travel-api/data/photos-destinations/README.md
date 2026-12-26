# Photos des destinations (Wikimedia Commons)

Une photographie réelle par destination du catalogue national. Seul le champ existant `destinations.image_url`
(V1) est renseigné : aucune migration, aucun code backend modifié.

| Fichier | Rôle |
|---|---|
| `photos-destinations.json` | 15 photos : destination (nom, ville), URL directe, description, auteur, licence, lien de licence, page source Commons, tailles |
| `set-destination-images.ps1` | Renseigne `imageUrl` par l'API d'administration, uniquement s'il est vide |
| `frontend/src/app/features/destinations/photo-credits.ts` | Les mêmes crédits, affichés sur les cartes et en tête des pages de détail |

## Utilisation

```powershell
cd D:\MoroccoTravelAI\backend\morocco-travel-api\data\photos-destinations

# 1. Aperçu (par défaut) : lectures GET uniquement, aucune connexion, aucune écriture
.\set-destination-images.ps1

# 2. Mise à jour réelle, après une sauvegarde mysqldump de morocco_travel_db de moins de 2 heures
.\set-destination-images.ps1 -Apply -BackupFile <chemin de la sauvegarde .sql>
```

Le mode `-Apply` refuse de démarrer si l'API n'est pas `http://localhost:8088/api`, si une variable
`SPRING_PROFILES_ACTIVE` (autre que `dev`) ou `SPRING_DATASOURCE_URL` est définie, si `application-dev.properties` ne
cible pas `morocco_travel_db`, ou si la sauvegarde est absente, ancienne, incomplète ou d'une autre base. Il demande
ensuite l'email et le mot de passe ADMIN (saisie masquée), affiche le plan et un récapitulatif, puis attend que l'on
tape exactement `IMAGES`.

## Garanties

- `imageUrl` n'est renseigné que s'il est vide ; une image déjà présente est conservée (`CONSERVE`), la même photo
  déjà en place est ignorée (`DEJA`) : une seconde exécution ne fait rien.
- `PUT /api/destinations/{id}` exige tous les champs : ils sont relus juste avant l'envoi et renvoyés à l'identique.
  Refus si la destination a changé depuis l'aperçu, ou si le serveur modifierait une valeur (espaces en début ou fin,
  nombre mal restitué en JSON). Après chaque PUT, relecture : tous les autres champs doivent être inchangés.
- Les médias (table `media`, dont celui de Marrakech) ne sont jamais modifiés ; ils sont comparés avant et après.
- Chaque photo doit avoir un crédit identique dans `photo-credits.ts` et une URL directe qui répond par une image.
  Une seule photo rejetée suffit à bloquer toute la mise à jour.
- Méthodes possibles : GET, `POST /auth/login`, `PUT /destinations/{id}`. Arrêt à la première erreur, sans autre
  écriture ni correction automatique.

## Sources et licences

Photos de [Wikimedia Commons](https://commons.wikimedia.org/), sous licences CC BY ou CC BY-SA (versions 2.0 à 4.0),
choisies et vérifiées visuellement le 2026-12-25. Les licences imposent d'afficher l'auteur, la licence avec son lien
et la source : le frontend affiche « Photo : auteur · licence » (liens vers la page Commons et le texte de la
licence) sur chaque carte et en tête de chaque page de détail. Les images ne sont pas copiées : l'URL pointe vers la
miniature 1280 px servie par Wikimedia (`thumb.wikimedia.org`, sans paramètres de suivi).

Pour changer une photo : modifier l'entrée dans `photos-destinations.json` **et** dans `photo-credits.ts` (le script
refuse toute différence), puis la remplacer à la main depuis l'administration, car le script ne remplace jamais une
image existante.
