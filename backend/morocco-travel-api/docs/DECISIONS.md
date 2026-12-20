# Décisions métier et points ouverts – backend

Aucun cahier des charges MoroccoTravelAI n'a été trouvé (`D:\MoroccoTravelAI\docs` absent, copies OLD/BACKUP vides,
`Cahier_des_Charges_TravelApp.docx` concerne un autre projet). Le périmètre a été **confirmé par l'utilisateur** :

- catalogue : hébergements, restaurants, activités et attractions (une seule table), événements, tous rattachés à une
  destination ;
- avis et notes, favoris, itinéraires, notifications ;
- demandes de réservation **sans paiement** (hébergement ou activité, validées par un administrateur) ;
- intégrations : météo (Open-Meteo), médias par URL.

## Règles retenues (modifiables sur demande)

| Sujet | Règle implémentée | Alternative possible |
|-------|-------------------|----------------------|
| Visibilité du catalogue | Le public ne voit que les services `ACTIVE` ; un admin voit tout | Statut `DRAFT` supplémentaire |
| Unicité d'un service | (destination, type, nom), insensible à la casse | — |
| Avis | Un avis par utilisateur et par cible ; aucune réservation préalable exigée ; modifiable, supprimable par l'auteur ; masquable par un admin (auteur notifié) ; un avis masqué (`HIDDEN`) reste modifiable (toujours masqué) mais ne peut pas être supprimé par son auteur (422), pour ne pas contourner la modération en le republiant ; l'admin peut toujours le supprimer | Avis réservé aux clients ayant une réservation confirmée |
| Auteur d'un avis | Affiché « Prénom N. » (ni email, ni identifiant) | — |
| Favoris | 500 au maximum par utilisateur ; un service désactivé reste dans les favoris | — |
| Itinéraires | 50 par utilisateur, 100 étapes par itinéraire ; dates de visite comprises dans les dates de l'itinéraire | Partage public d'un itinéraire |
| Planificateur (V11) | Profil `SOLO` / `COUPLE` / `FAMILY` / `FRIENDS`, 1 à 20 voyageurs (déduits pour seul et couple), budget total en MAD, destination principale, préférences = catégories d'activités ; heure de début et repas par étape, repas réservé aux restaurants. Aucun prix ni coordonnée inventés : ceux du catalogue (`TargetSummary`), nuls s'ils ne sont pas publiés. Les blocs provisoires `[mt-planner]` / `[mt]` sont repris par V11 sans modifier le texte | Budget par personne ; repas sur une adresse hors catalogue |
| Réservation : types | Hébergements et activités uniquement (restaurants et événements : non) | Réservation de table / billets |
| Réservation : dates | Début entre aujourd'hui (heure du Maroc) et +365 j ; hébergement : départ obligatoire, 1 à 30 nuits ; activité : une seule date | — |
| Réservation : volume | 1 à 20 personnes ; 10 demandes `PENDING` max par utilisateur ; pas deux demandes actives même service / même date | — |
| Réservation : disponibilité | **Aucune gestion de stock** : l'admin décide manuellement | Capacité par service |
| Réservation : annulation | Par le demandeur, si `PENDING` ou `CONFIRMED`, jusqu'au jour de début inclus (heure du Maroc) | Délai minimal d'annulation |
| Notifications | Internes (en base) : réservation confirmée / refusée, avis masqué | Email, push |
| Médias | 50 par destination ou service, URL http/https uniquement | Téléversement de fichiers |
| Météo | Cache mémoire 30 min par position (~1 km), 7 jours de prévision ; 503 si indisponible | Cache distribué |
| Météo par position (2026-12-20) | `GET /api/weather`, public, demandé par l'accueil après un clic explicite de l'utilisateur. Coordonnées arrondies à 0,01° avant usage, jamais stockées ni journalisées (le client Open-Meteo ne journalise plus que le type d'erreur, l'URL contenant les coordonnées). Maroc uniquement : rectangle englobant `MoroccoBounds` (20,5–36,0° N, −17,5 à −0,9°), provinces du Sud comprises ; 400 hors emprise | Contour précis des frontières (polygone) |
| Suppression d'une destination ayant des services | Refusée par la base (FK `RESTRICT`, vérifié par un test d'intégration) ; le service force l'écriture (`flush`) et répond 422 avec un message explicite (services, avis, favoris ou itinéraires rattachés) | Suppression en cascade |
| Refresh token révoqué présenté de nouveau | Cause de révocation enregistrée (V10) : `ROTATION`, `LOGOUT`, `PASSWORD_CHANGE`, `ROLE_CHANGE`, `ACCOUNT_DISABLED`, `REUSE_DETECTED`, `LEGACY_UNKNOWN` (révocations antérieures à V10). Seul un token consommé par `ROTATION` est suspect : à sa première réutilisation, toutes les sessions sont révoquées (`REUSE_DETECTED`), `token_version` est incrémenté et la date de détection est conservée (`reuse_detected_at`) ; ensuite, ce même token ne produit plus qu'une 401. Toute autre cause → 401 simple, les autres sessions restent actives | Délai de tolérance pour deux rafraîchissements simultanés (aujourd'hui traités comme une réutilisation) |

| Assistant IA (2026-12-19) | Fournisseur Anthropic Claude (SDK officiel `anthropic-java`, modèle `claude-opus-5-5`), appelé uniquement par le serveur ; clé `ANTHROPIC_API_KEY` côté serveur (absente → 503 explicite, jamais de réponse simulée). Le modèle ne reçoit que le catalogue ACTIF de la destination choisie (événements limités aux dates du séjour) et aucune donnée personnelle (ni nom ni e-mail). Le serveur vérifie la réponse : identifiants hors catalogue écartés, dates recalculées, repas réservés aux restaurants, coûts recalculés avec les prix du catalogue (nuit : prix par nuit ; activité, événement, restaurant : prix × voyageurs). Aucune disponibilité ni réservation garantie. Enregistrement : itinéraire + étapes en une transaction, mêmes règles que les itinéraires | Conversation multi-tours, autre fournisseur, quotas par utilisateur |
## Modules en attente de décision (non implémentés)

| Module | Raison | Décision à prendre |
|--------|--------|--------------------|
| Paiement | Non confirmé ; aucun paiement ne doit être simulé | Prestataire (CMI, Stripe...), conformité, remboursements |
| Transport | Non confirmé | Modèle (trajets, horaires, partenaires) |
| Statistiques d'administration | Non demandé explicitement | Indicateurs souhaités |

## Points techniques restants

- **Tests MySQL** (5 classes, 36 tests) : exécutés avec succès le 2026-12-11 par l'utilisateur via `run_tests.ps1`, sur
  `morocco_travel_db_test` uniquement : 279 tests réussis sur 279 (243 sans base + 36 MySQL), schéma V1 à V9 posé par
  Flyway sur cette base de test et validé par Hibernate. `run_tests.ps1` et `run_backend.ps1` sont des scripts locaux
  et temporaires de l'utilisateur, non versionnés : leur présence n'est pas garantie.
- **V10 et corrections M1 / M2** (branche `fix/auth-refresh-review`) : exécutés avec succès le 2026-12-11 par
  l'utilisateur via `run_tests.ps1`, sur `morocco_travel_db_test` uniquement : 301 tests réussis sur 301 (29 classes ;
  258 sans base + 43 MySQL, dont 7 nouveaux), aucun échec ni erreur. V10 appliquée sur la base de test : ses
  contraintes `CHECK` sont vérifiées par `UserAuthIntegrationTest` et ses colonnes validées par Hibernate.
- **Premier démarrage en dev** : Flyway appliquera V2 à V10 sur `morocco_travel_db` → **sauvegarder la base avant**.
- Limitation de débit sur `/api/auth/**` non implémentée (nécessite un choix : filtre maison en mémoire ou dépendance
  type Bucket4j, gestion des adresses IP derrière un proxy).
- Purge des refresh tokens expirés non planifiée.
- Deux demandes de réservation identiques envoyées exactement en même temps peuvent passer la vérification de doublon
  (pas de contrainte unique en base, car un même utilisateur peut refaire une demande après annulation ou refus).
