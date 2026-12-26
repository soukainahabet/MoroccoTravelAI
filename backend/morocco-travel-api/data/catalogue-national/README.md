# Catalogue national (données de démonstration)

Enrichissement **additif** du catalogue : 15 villes, 56 monuments / sites / musées / sites naturels (activités) et
13 restaurants réels, tous géolocalisés et publiés (`ACTIVE`). Rien d'existant n'est modifié ni supprimé.

| Fichier | Rôle |
|---|---|
| `catalogue-national.json` | Jeu de données (sources et provenance des coordonnées pour chaque lieu) |
| `import-catalogue.ps1` | Import par l'API REST d'administration existante (GET et POST uniquement) |

## Utilisation

Backend démarré (profil dev, port 8088) :

```powershell
# 1. Aperçu (par défaut) : lectures publiques seulement, aucune écriture, aucun mot de passe
.\import-catalogue.ps1

# 2. Import réel : compte ADMIN (mot de passe saisi masqué), nouvel aperçu, confirmation « IMPORTER »
.\import-catalogue.ps1 -Apply
```

Un rapport texte est écrit dans `%TEMP%` (`catalogue-national-<mode>-<date>.txt`).

## Règles appliquées

- **Doublons ignorés et signalés, jamais modifiés** : même nom + ville (destination), même nom ou nom proche dans la
  même destination, ou service du même type à moins de 25 m. Les comparaisons ignorent la casse et les accents. Une
  destination déjà présente (ex. Marrakech) est réutilisée telle quelle. Le serveur refuse aussi les doublons (409).
- **Idempotent** : une seconde exécution n'ajoute rien.
- **Validation avant envoi** : champs obligatoires et longueurs des DTO, catégories lues dans les enums Java,
  coordonnées dans l'emprise `MoroccoBounds`, lieu à moins de 60 km de sa ville, sources en `https`.
- **Transactions** : chaque création est une transaction du serveur. L'import n'est pas atomique dans son ensemble :
  à la première erreur inattendue, le script s'arrête ; le relancer reprend sans créer de doublon.
- **Non renseigné** (non vérifié) : prix, gamme de prix, durée, horaires, téléphone, images.

## Sources et licences

- **Wikidata** (CC0) : identification, coordonnées des villes et de certains lieux.
- **OpenStreetMap** (ODbL 1.0, © les contributeurs d'OpenStreetMap) : coordonnées de la plupart des lieux,
  restaurants (nom, position, cuisine, adresse). L'attribution OpenStreetMap doit rester visible dans l'application.
- **Wikipédia en français** (CC BY-SA 4.0) : faits utilisés pour rédiger les descriptions (aucun texte copié).

Collecte du 2026-12-25. Les coordonnées Wikidata et OSM ont été comparées : écart médian de quelques dizaines de
mètres ; pour Volubilis (3,8 km), le cap Spartel (2 km) et le lac Daït Aoua (1,1 km), la position OSM a été retenue.
