# Modèle de données – MoroccoTravelAI (backend)

Schéma MySQL 8 (InnoDB, `utf8mb4_unicode_ci`) géré **uniquement par Flyway** (`src/main/resources/db/migration`),
vérifié au démarrage par Hibernate (`ddl-auto=validate`).

| Migration | Contenu |
|-----------|---------|
| V1 | `destinations` |
| V2 | `roles`, `users`, `user_roles`, `refresh_tokens` |
| V3 | `users.token_version` |
| V4 | `listings` + `accommodations`, `restaurants`, `restaurant_opening_hours`, `activities`, `events` |
| V5 | `media` |
| V6 | `reviews`, `favorites` |
| V7 | `itineraries`, `itinerary_items` |
| V8 | `reservations` |
| V9 | `notifications` |
| V10 | `refresh_tokens.revocation_reason`, `refresh_tokens.reuse_detected_at` |
| V11 | planificateur : `itineraries.traveler_profile|traveler_count|budget|main_destination_id`, `itinerary_preferences`, `itinerary_items.start_time|meal_type` |
| V12 | planificateur F3 : `itineraries.currency|standing|theme|exchange_rate|exchange_rate_date|exchange_rate_source`, `itinerary_stops` |
| V13 | sentiment des avis : `reviews.sentiment|sentiment_model|sentiment_analyzed_at`, index `idx_review_sentiment` |

V4 à V9 sont **uniquement additives** : aucune table existante n'est modifiée, aucune donnée n'est insérée.
V10 est **additive** : deux colonnes facultatives et deux contraintes `CHECK` sur `refresh_tokens` ; les tokens déjà
révoqués reçoivent la cause `LEGACY_UNKNOWN` (seule la nouvelle colonne est renseignée, aucune ligne supprimée).

`refresh_tokens` après V10 : `revocation_reason` (enum `ROTATION`, `LOGOUT`, `PASSWORD_CHANGE`, `ROLE_CHANGE`,
`ACCOUNT_DISABLED`, `REUSE_DETECTED`, `LEGACY_UNKNOWN`) est renseignée si et seulement si `revoked_at` l'est
(`chk_refresh_token_reason`) ; `reuse_detected_at` (date de la première détection de réutilisation) n'est possible que
pour la cause `ROTATION` (`chk_refresh_token_reuse`).

V13 est **additive** (trois colonnes facultatives et un index, aucune ligne modifiée) : `reviews.sentiment` (enum
`POSITIVE`, `NEUTRAL`, `NEGATIVE`, NULL = pas encore analysé ou sans commentaire), `sentiment_model` (varchar(100),
modèle Gemini utilisé) et `sentiment_analyzed_at` (datetime(6)). Les avis existants restent à NULL : le rattrapage se
fait à la demande d'un admin (`POST /api/admin/reviews/sentiment/backfill`). L'écriture du résultat ne modifie pas
`updated_at` et n'a lieu que si le commentaire analysé est toujours celui de l'avis.

V11 est **additive** (colonnes facultatives, une table, aucune ligne supprimée ni texte modifié) :
- `itineraries` : `traveler_profile` (enum `SOLO`, `COUPLE`, `FAMILY`, `FRIENDS`), `traveler_count` (1 à 20,
  `chk_itinerary_traveler_count`), `budget` (decimal(12,2) ≥ 0 en MAD, `chk_itinerary_budget`), `main_destination_id`
  (FK `destinations`, `ON DELETE SET NULL` : l'itinéraire est conservé) ;
- `itinerary_preferences (itinerary_id, preference)` : catégories d'activités (`ActivityCategory`), PK composite,
  `ON DELETE CASCADE` ;
- `itinerary_items` : `start_time` (time), `meal_type` (enum `BREAKFAST`, `LUNCH`, `DINNER`, restaurants seulement).
- Reprise : les métadonnées que le frontend rangeait provisoirement dans le texte (`[mt-planner]{json}` en fin de
  `description`, `[mt]{json}` + saut de ligne en tête de `notes`) sont recopiées dans ces colonnes quand elles sont
  valides ; les textes restent inchangés (le frontend retire le bloc au prochain enregistrement).

V12 est **additive** (colonnes facultatives, une table, aucune reprise ni ligne modifiée) :
- `itineraries` : `currency` (enum `MAD`, `EUR`, `USD`, `GBP`, `SAR`, `AED` ; NULL = MAD), `standing` (enum `STANDARD`,
  `LUXURY_RIAD`), `theme` (enum des 7 thèmes), `exchange_rate` (decimal(18,8) > 0, `chk_itinerary_exchange_rate` :
  1 MAD = taux × devise), `exchange_rate_date` (date), `exchange_rate_source` (varchar(100)). Toutes NULL pour les
  itinéraires existants ; `budget` reste en MAD. Depuis la phase 3 (sans migration), `exchange_rate` est l'instantané
  du taux ExchangeRate-API au moment de la création ou du changement de devise (jusqu'à 6 décimales publiées, au plus
  8 stockées), `exchange_rate_date` sa date de publication (UTC), `exchange_rate_source`
  « ExchangeRate-API (open.er-api.com) » ; tous NULL pour MAD. Le budget saisi dans une devise est stocké en MAD
  (`budget ÷ taux`, au centime) : avec un taux < 1, la reconversion redonne exactement le montant saisi.
- `itinerary_stops (id, itinerary_id, destination_id, position)` : étapes facultatives ordonnées ;
  `uk_itinerary_stop_position (itinerary_id, position)`, `uk_itinerary_stop_destination (itinerary_id, destination_id)`,
  `chk_itinerary_stop_position` (≥ 0), FK `itineraries` et `destinations` en `ON DELETE CASCADE`. Contrairement à
  `itinerary_items`, la position est UNIQUE : l'application remplace la liste par suppression (flush) puis insertion.
- La durée maximale (14 jours) est une règle applicative, sans contrainte SQL : des itinéraires plus longs créés
  auparavant restent valides en base.
- Budget 40/30/30 : **aucune colonne**. Il est recalculé à chaque réponse à partir de `itineraries.budget` (MAD), des
  dates, de `traveler_count` et des prix publiés des services (`BudgetCalculator`).

## Diagramme entité-relation

Diagramme **simplifié** : certaines colonnes sont omises (dates techniques `created_at` / `updated_at`, descriptions,
etc.), et les tables `users`, `roles`, `user_roles`, `refresh_tokens` et `flyway_schema_history` n'y sont pas détaillées.
La référence exacte du schéma reste le contenu des migrations Flyway.

```mermaid
erDiagram
    destinations ||--o{ listings : "rattache (RESTRICT)"
    listings ||--o| accommodations : "JOINED (CASCADE)"
    listings ||--o| restaurants : "JOINED (CASCADE)"
    listings ||--o| activities : "JOINED (CASCADE)"
    listings ||--o| events : "JOINED (CASCADE)"
    restaurants ||--o{ restaurant_opening_hours : "horaires (CASCADE)"

    destinations ||--o{ media : "CASCADE"
    listings ||--o{ media : "CASCADE"

    users ||--o{ reviews : "CASCADE"
    destinations ||--o{ reviews : "CASCADE"
    listings ||--o{ reviews : "CASCADE"

    users ||--o{ favorites : "CASCADE"
    destinations ||--o{ favorites : "CASCADE"
    listings ||--o{ favorites : "CASCADE"

    users ||--o{ itineraries : "CASCADE"
    itineraries ||--o{ itinerary_items : "CASCADE"
    itineraries ||--o{ itinerary_stops : "CASCADE"
    destinations ||--o{ itinerary_stops : "CASCADE"
    destinations ||--o{ itinerary_items : "CASCADE"
    listings ||--o{ itinerary_items : "CASCADE"

    users ||--o{ reservations : "RESTRICT"
    listings ||--o{ reservations : "RESTRICT"

    users ||--o{ notifications : "CASCADE"
    reservations ||--o{ notifications : "CASCADE"

    users }o--o{ roles : "user_roles"
    users ||--o{ refresh_tokens : ""

    destinations {
        bigint id PK
        varchar name
        varchar city
        varchar region
        enum category
        double latitude
        double longitude
    }
    listings {
        bigint id PK
        bigint destination_id FK
        enum type "ACCOMMODATION RESTAURANT ACTIVITY EVENT"
        varchar name
        text description
        varchar address
        double latitude
        double longitude
        varchar image_url
        enum status "ACTIVE INACTIVE"
        datetime created_at
        datetime updated_at
    }
    accommodations {
        bigint id PK,FK
        enum accommodation_type
        int star_rating "1..5"
        decimal price_per_night "10,2 MAD"
        time check_in_time
        time check_out_time
    }
    restaurants {
        bigint id PK,FK
        varchar cuisine
        enum price_range
        decimal average_price "10,2 MAD"
    }
    restaurant_opening_hours {
        bigint restaurant_id PK,FK
        enum day_of_week PK
        time opens_at PK
        time closes_at
    }
    activities {
        bigint id PK,FK
        enum activity_category
        int duration_minutes
        decimal price "10,2 MAD"
    }
    events {
        bigint id PK,FK
        enum event_category
        date start_date
        date end_date
        time start_time
        decimal price "10,2 MAD"
    }
    media {
        bigint id PK
        bigint destination_id FK "ou listing_id"
        bigint listing_id FK
        enum media_type "IMAGE VIDEO"
        varchar url
        varchar caption
        int position
    }
    reviews {
        bigint id PK
        bigint user_id FK
        bigint destination_id FK "ou listing_id"
        bigint listing_id FK
        int rating "1..5"
        varchar comment
        enum status "VISIBLE HIDDEN"
        enum sentiment "POSITIVE NEUTRAL NEGATIVE (V13)"
    }
    favorites {
        bigint id PK
        bigint user_id FK
        bigint destination_id FK "ou listing_id"
        bigint listing_id FK
    }
    itineraries {
        bigint id PK
        bigint user_id FK
        varchar title
        date start_date
        date end_date
        enum traveler_profile
        int traveler_count
        decimal budget
        bigint main_destination_id FK
        enum currency
        enum standing
        enum theme
        decimal exchange_rate
        date exchange_rate_date
        varchar exchange_rate_source
    }
    itinerary_stops {
        bigint id PK
        bigint itinerary_id FK
        bigint destination_id FK
        int position
    }
    itinerary_items {
        bigint id PK
        bigint itinerary_id FK
        int position
        bigint destination_id FK "ou listing_id"
        bigint listing_id FK
        date visit_date
        time start_time
        int duration_minutes
        enum meal_type
        varchar notes
    }
    reservations {
        bigint id PK
        bigint user_id FK
        bigint listing_id FK
        enum status "PENDING CONFIRMED REJECTED CANCELLED"
        date start_date
        date end_date
        int guests "1..20"
        varchar message
        varchar admin_note
        datetime decided_at
    }
    notifications {
        bigint id PK
        bigint user_id FK
        enum type
        varchar title
        varchar message
        bigint reservation_id FK
        datetime read_at
    }
```

## Choix de modélisation

- **Catalogue en héritage JOINED** : `listings` porte les champs communs (nom, description, adresse, coordonnées,
  image, statut, dates) ; chaque type a sa table de détails dont la clé primaire est aussi la clé étrangère vers
  `listings`. Aucune colonne dupliquée, contraintes `NOT NULL` propres à chaque type, et une seule clé étrangère pour
  les tables qui visent « n'importe quel service » (médias, avis, favoris, étapes, réservations).
- **Ville et région** ne sont pas recopiées dans `listings` : elles sont celles de la destination
  (les réponses JSON les exposent via `destination`).
- **Prix** : indicatifs, en dirhams, `DECIMAL(10,2)` (≥ 0, contrainte `CHECK`).
- **Horaires** : `TIME` ; plusieurs plages par jour possibles ; une fermeture antérieure à l'ouverture signifie
  après minuit. **Dates d'événement** : `DATE` locales, fin incluse (`CHECK end_date >= start_date`).
- **Cibles polymorphes** (avis, favoris, médias, étapes) : deux colonnes `destination_id` / `listing_id` nullables avec
  de vraies clés étrangères ; « exactement une des deux » est vérifié par l'application
  (MySQL refuse un `CHECK` sur une colonne de clé étrangère avec `ON DELETE CASCADE`).
- **Unicité** : un service par (destination, type, nom) ; un avis et un favori par (utilisateur, cible). Un avis masqué
  n'étant pas supprimable par son auteur, cette unicité l'empêche aussi d'en publier un nouveau sur la même cible.
- **Moyennes des notes** : calculées à la demande, jamais stockées.

## Règles de suppression

| Suppression de… | Effet |
|-----------------|-------|
| une destination ayant des services | **refusée** par la base (FK `RESTRICT`, vérifié par un test d'intégration) ; réponse HTTP attendue 409, non vérifiée de bout en bout ; supprimer ou déplacer les services d'abord |
| une destination sans service | ses médias, avis, favoris, étapes et étapes facultatives d'itinéraire sont supprimés (CASCADE) |
| un service ayant des réservations | **refusée** par l'API (422) : le désactiver (`INACTIVE`) pour conserver l'historique |
| un service sans réservation | détails du type, horaires, médias, avis, favoris, étapes supprimés (CASCADE) |
| un utilisateur | aucun endpoint de suppression ; en base, refusée s'il a des réservations (RESTRICT) |
| un itinéraire | ses étapes, étapes facultatives et préférences (CASCADE) |
| une destination étape facultative d'un itinéraire | l'étape facultative est supprimée (CASCADE, V12) ; positions renumérotées au prochain enregistrement |
| la destination principale d'un itinéraire | l'itinéraire est conservé, `main_destination_id` remis à NULL (V11) |

## Données externes non stockées

- **Météo** (Open-Meteo) : calculée à la demande à partir des coordonnées de la destination, gardée en mémoire
  (`app.weather.cache-ttl`, 30 min par défaut) ; rien n'est écrit en base.
- **Médias** : seules l'URL (http/https) et des métadonnées sont stockées, jamais de fichier.
