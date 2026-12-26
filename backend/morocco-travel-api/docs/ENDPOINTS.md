# Endpoints REST – MoroccoTravelAI (backend, port 8088)

Accès : **Public** = sans token ; **Auth** = `Authorization: Bearer <access token>` ; **Admin** = rôle `ADMIN`.
Erreurs : toujours au format `ApiError` (`timestamp, status, error, message, path, fieldErrors`), messages en français.
Listes paginées : `?page=0&size=10&sort=champ,asc|desc` (taille max 100, champs de tri autorisés par ressource,
sinon 400) → `PageResponse { content, number, size, totalElements, totalPages, first, last }`.

Codes usuels : 400 données invalides · 401 non authentifié · 403 rôle insuffisant · 404 introuvable (y compris une
ressource personnelle d'un autre utilisateur) · 409 doublon ou contrainte · 422 règle métier · 503 service externe.

Token sur une route publique : un token malformé, mal signé, expiré ou d'un compte désactivé donne **401** même sur
une lecture publique (le token est vérifié dès qu'il est présent). Le client ne doit pas joindre un token périmé :
il le rafraîchit d'abord, ou appelle la route sans token.

### Méthode HEAD

`HEAD` est traité par le même handler que `GET` (mêmes statut et en-têtes ; le corps n'est pas émis par le serveur).
Règle d'accès : sur le catalogue (`/api/accommodations|restaurants|activities|events/**`, `/api/listings/**`,
`/api/media/**`), `HEAD` est public comme `GET`. Ailleurs (`/api/destinations/**`, `/api/reviews/**`…), `HEAD` n'a pas
de règle propre et exige un utilisateur authentifié.

### CORS

Configuration (`CorsConfig`, chemins `/api/**`) : origines = liste explicite `CORS_ALLOWED_ORIGINS`
(`app.cors.allowed-origins`, défaut `http://localhost:4200`, jamais `*`) ; méthodes `GET, HEAD, POST, PUT, DELETE,
OPTIONS` ; en-têtes `Authorization, Content-Type, Accept` ; en-tête exposé `Location` ; cache du preflight 3600 s ;
pas d'identifiants (cookies) car l'authentification passe par l'en-tête `Authorization`. Les preflights `OPTIONS` sont
traités avant l'authentification ; une origine non autorisée reçoit 403. Autoriser une méthode en CORS ne donne aucun
droit : l'accès reste décidé par les règles ci-dessous.

## Authentification et comptes

| Méthode | Chemin | Accès | Rôle |
|---------|--------|-------|------|
| POST | `/api/auth/register` | Public | Inscription, renvoie les tokens |
| POST | `/api/auth/login` | Public | Connexion |
| POST | `/api/auth/refresh` | Public | Rotation du refresh token ; 401 si le token est invalide, expiré ou révoqué (seule la réutilisation d'un token déjà consommé par rotation révoque aussi toutes les sessions, une seule fois par token) |
| POST | `/api/auth/logout` | Public | Révocation du refresh token (204, idempotent) |
| GET / PUT | `/api/users/me` | Auth | Profil |
| PUT | `/api/users/me/password` | Auth | Changement de mot de passe (ferme les sessions) |
| GET | `/api/admin/users`, `/api/admin/users/{id}` | Admin | Comptes |
| PUT | `/api/admin/users/{id}/roles`, `/api/admin/users/{id}/status` | Admin | Rôles, activation |

## Destinations

| Méthode | Chemin | Accès |
|---------|--------|-------|
| GET | `/api/destinations`, `/api/destinations/search?name=&city=&region=&category=`, `/api/destinations/{id}` | Public |
| POST / PUT / DELETE | `/api/destinations`, `/api/destinations/{id}` | Admin |

## Catalogue touristique

Même structure pour les 4 types ; lecture publique limitée aux services `ACTIVE` (un admin voit aussi les `INACTIVE`
et peut filtrer `?status=`). Corps d'écriture : champs communs `destinationId`, `name`, `description`, `address`,
`latitude`, `longitude`, `imageUrl` (http/https), `status` (facultatif) + champs du type. PUT = remplacement complet.

| Ressource | Chemin | Filtres propres | Tri autorisé (en plus de id, name, createdAt, updatedAt) |
|-----------|--------|-----------------|------|
| Hébergements | `/api/accommodations` | `accommodationType`, `minStars`, `maxPrice` | `pricePerNight`, `starRating` |
| Restaurants | `/api/restaurants` | `priceRange`, `cuisine` | `averagePrice` |
| Activités et attractions | `/api/activities` | `activityCategory`, `maxPrice` | `price`, `durationMinutes` |
| Événements | `/api/events` | `eventCategory`, `from`, `to` (yyyy-MM-dd, chevauchement) | `startDate`, `endDate`, `price` (défaut : `startDate`) |

Filtres communs : `destinationId`, `name` (partiel), `city`, `region` (ceux de la destination).

| Méthode | Chemin | Accès | Réponse |
|---------|--------|-------|---------|
| GET / HEAD | `/api/{type}` | Public | 200 page |
| GET / HEAD | `/api/{type}/{id}` | Public | 200, 404 si inexistant ou inactif (hors admin) |
| POST | `/api/{type}` | Admin | 201 + `Location` ; 404 destination ; 409 nom déjà pris |
| PUT | `/api/{type}/{id}` | Admin | 200 |
| DELETE | `/api/{type}/{id}` | Admin | 204 ; 422 s'il existe des réservations |
| GET | `/api/admin/listings?type=&status=&destinationId=` | Admin | Vue globale, tous statuts |
| PUT | `/api/admin/listings/{id}/status` `{"status":"INACTIVE"}` | Admin | Activer / désactiver |

Exemple (restaurant) :
```json
{
  "destinationId": 1, "name": "Dar Yacout", "description": "Cuisine marocaine traditionnelle",
  "cuisine": "Marocaine", "priceRange": "EXPENSIVE", "averagePrice": 450.00,
  "openingHours": [
    {"dayOfWeek": "MONDAY", "opensAt": "12:00", "closesAt": "15:00"},
    {"dayOfWeek": "MONDAY", "opensAt": "19:00", "closesAt": "01:00"}
  ]
}
```

## Médias (URL uniquement)

| Méthode | Chemin | Accès |
|---------|--------|-------|
| GET | `/api/destinations/{id}/media`, `/api/listings/{id}/media` | Public (HEAD public sur `/api/listings/{id}/media` uniquement) |
| POST | `/api/destinations/{id}/media`, `/api/listings/{id}/media` | Admin (201) |
| PUT / DELETE | `/api/media/{id}` | Admin |

Corps : `{"mediaType": "IMAGE|VIDEO", "url": "https://...", "caption": "...", "position": 0}` (50 médias max par cible).

## Météo

| Méthode | Chemin | Accès | Réponse |
|---------|--------|-------|---------|
| GET | `/api/destinations/{id}/weather` | Public | 200 conditions actuelles + prévisions quotidiennes ; 422 sans coordonnées GPS ; 503 fournisseur indisponible ou désactivé |
| GET | `/api/weather?latitude=&longitude=` | Public (GET sur ce chemin exact uniquement) | 200 même format, `destinationId` et `destinationName` à `null`, coordonnées renvoyées arrondies à 0,01° ; 400 paramètre absent, non numérique, non fini (`NaN`, `Infinity`) ou position hors du Maroc ; 503 fournisseur indisponible ou désactivé |

Météo par position (accueil) : coordonnées arrondies à 0,01° (~1 km) **avant** tout usage (appel Open-Meteo, clé du cache partagé avec la météo des destinations, réponse) ; ni stockées ni journalisées. Emprise acceptée : rectangle `MoroccoBounds` (latitude 20,5 à 36,0, longitude −17,5 à −0,9, bornes incluses, provinces du Sud comprises), qui déborde sur des zones frontalières voisines.

## Lieux à proximité

| Méthode | Chemin | Accès | Réponse |
|---------|--------|-------|---------|
| GET | `/api/nearby?latitude=&longitude=&radiusKm=&limit=&types=` | Public (GET sur ce chemin exact uniquement) | 200 `{latitude, longitude, radiusKm, limit, truncated, places[]}` ; 400 coordonnées absentes, non numériques, non finies ou hors du Maroc, rayon hors 1–50, limite hors 1–50, type inconnu |

- `radiusKm` : entier de 1 à 50 (défaut 10) ; `limit` : 1 à 50 (défaut 20) ; `types` : liste séparée par des virgules
  parmi `DESTINATION, ACCOMMODATION, RESTAURANT, ACTIVITY, EVENT` (défaut : tous).
- Position arrondie à 0,001° (~100 m) avant usage (validation partagée `geo.GeoPositions`, emprise `MoroccoBounds`) ;
  ni stockée ni journalisée.
- Lieux réels uniquement : destinations géolocalisées, services `ACTIVE` géolocalisés, événements `ACTIVE` non
  terminés (date du Maroc). Rectangle englobant en SQL (500 candidats au plus par source), puis distance exacte
  (Haversine, rayon terrestre moyen 6 371 008,8 m) calculée par le serveur, filtre au rayon, tri par distance.
- `places[]` : `type, id, name, category` (valeur d'enum propre au type, null pour un restaurant), `cuisine`
  (restaurant), `city, region, latitude, longitude, distanceMeters, imageUrl, startDate, endDate` (événement), `price`
  (MAD, null si inconnu ou pour une destination : prix par nuit d'un hébergement, prix par personne d'une activité ou
  d'un événement, prix moyen par personne d'un restaurant). Utilisé aussi par « Réserver à proximité » d'un monument
  (frontend), qui interroge cet endpoint avec les coordonnées du monument.
- `truncated` : d'autres lieux du rayon existent (limite atteinte ou plafond de candidats).

## Avis et notes

| Méthode | Chemin | Accès |
|---------|--------|-------|
| GET | `/api/reviews?destinationId=` ou `?listingId=` | Public (avis visibles ; `mine=true` si token joint) |
| GET | `/api/reviews/summary?destinationId=` ou `?listingId=` | Public (`averageRating`, `reviewCount`) |
| POST | `/api/reviews` `{"destinationId"|"listingId", "rating": 1..5, "comment"}` | Auth (201 ; 409 si déjà noté) |
| PUT / DELETE | `/api/reviews/{id}` | Auth, auteur uniquement (DELETE d'un avis masqué `HIDDEN` → 422) |
| GET | `/api/users/me/reviews` | Auth (y compris masqués) |
| GET | `/api/admin/reviews?status=&sentiment=` | Admin (`sentiment` : `POSITIVE`, `NEUTRAL`, `NEGATIVE` ; valeur inconnue → 400) |
| POST | `/api/admin/reviews/sentiment/backfill?limit=` | Admin — analyse les avis commentés pas encore classés, les plus anciens d'abord, par lots de 10 (`limit` 1 à 50, défaut 20 ; hors bornes → 400). Réponse `{processed, analyzed, remaining, model, message}`. 503 si Gemini n'est pas configuré ou indisponible au premier lot (échec d'un lot suivant : résultat partiel), 422 si un rattrapage est déjà en cours |
| PUT | `/api/admin/reviews/{id}/status` `{"status":"HIDDEN"}` | Admin (l'auteur est notifié) |
| DELETE | `/api/admin/reviews/{id}` | Admin |

## Favoris

| Méthode | Chemin | Accès |
|---------|--------|-------|
| GET | `/api/users/me/favorites` | Auth |
| POST | `/api/users/me/favorites` `{"destinationId"}` ou `{"listingId"}` | Auth (201 ; 409 doublon) |
| DELETE | `/api/users/me/favorites/{id}` | Auth |

## Itinéraires

| Méthode | Chemin | Accès |
|---------|--------|-------|
| GET / POST | `/api/itineraries` `{"title", "description", "startDate", "endDate", "travelerProfile", "travelerCount", "budget", "mainDestinationId", "preferences":[...], "currency", "standing", "theme", "stopDestinationIds":[...]}` | Auth (50 max par utilisateur) |
| GET / PUT / DELETE | `/api/itineraries/{id}` | Auth, propriétaire |
| POST | `/api/itineraries/{id}/items` `{"destinationId"|"listingId", "visitDate", "startTime":"HH:mm", "durationMinutes", "mealType", "notes"}` | Auth (100 étapes max) |
| PUT / DELETE | `/api/itineraries/{id}/items/{itemId}` | Auth |
| PUT | `/api/itineraries/{id}/items/order` `{"itemIds":[...]}` | Auth (ordre complet) |

Champs du planificateur (V11), tous facultatifs : `travelerProfile` (`SOLO`, `COUPLE`, `FAMILY`, `FRIENDS`),
`travelerCount` (1 à 20 ; déduit pour `SOLO` = 1 et `COUPLE` = 2, 400 si incohérent), `budget` (≥ 0, 2 décimales, dans la `currency` de la requête : MAD si absente),
`mainDestinationId` (404 si inconnue), `preferences` (catégories d'activités, 10 max) ; étape : `startTime`, `mealType`
(`BREAKFAST`, `LUNCH`, `DINNER`, 400 hors restaurant). `PUT /api/itineraries/{id}` remplace tout : un champ absent est
remis à vide (sauf champs V12 ci-dessous). Le `target` des réponses (étapes, favoris, avis, réservations) porte aussi `latitude`, `longitude`,
`price` et `priceUnit` (`PER_PERSON`, `PER_NIGHT`) : valeurs publiées au catalogue, nulles si non renseignées.

Durée et champs V12 (planificateur F3) :
- Durée : 1 à 14 jours, début et fin inclus, quand les deux dates sont données (400 « La durée d'un itinéraire ne peut
  pas dépasser 14 jours »). Création : toujours vérifiée ; modification : vérifiée seulement si `startDate` ou
  `endDate` change (un itinéraire plus long créé avant la règle reste consultable et modifiable sur ses autres champs).
  Un itinéraire sans dates (ou avec une seule date) reste autorisé.
- `currency` (`MAD`, `EUR`, `USD`, `GBP`, `SAR`, `AED`), `standing` (`STANDARD`, `LUXURY_RIAD`), `theme`
  (`COMPLETE_EXPERIENCE`, `HISTORY_HERITAGE`, `CULINARY_SAFARI`, `CULTURE_CRAFT`, `NATURE_HIKING`, `SAHARA_DESERT`,
  `LUXURY_SPA`) : facultatifs, valeur inconnue → 400. En PUT : **champ absent = valeur conservée**, `null` = effacée,
  valeur = remplacée. `currency` NULL = MAD.
- Devises (phase 3) : le `budget` reçu est exprimé dans la `currency` **de la requête** (absente ou `null` = MAD, ce
  qui garde le comportement des clients existants) et stocké en MAD (`budget ÷ taux`, au centime). Le taux de la devise
  de l'itinéraire est figé (instantané `exchangeRate`, `exchangeRateDate`, `exchangeRateSource`) à la création, à chaque
  changement de devise, ou s'il manque ; il n'est **jamais actualisé quand seul le budget change**. MAD (ou `null`) :
  taux effacé, aucun appel externe. Aucun taux de moins de 3 jours disponible → **503** `ApiError` « Taux de change
  indisponible pour le moment : réessayez plus tard ou choisissez le dirham (MAD) », rien n'est enregistré. Budget
  converti au-delà de 9 999 999 999,99 MAD → 400. Aucun endpoint public n'expose les taux (conditions du fournisseur).
- `stopDestinationIds` : étapes facultatives (destinations secondaires) dans l'ordre ; 10 au plus (400), sans doublon
  (400), différentes de la destination principale (400), destinations existantes (404). En PUT : absent ou `null` =
  conservées, `[]` = toutes supprimées, liste = remplacement dans cet ordre.
- Réponses : `currency`, `standing`, `theme` (aussi dans la liste paginée), `exchangeRate` (1 MAD = taux × devise),
  `exchangeRateDate` (date de publication du fournisseur, UTC), `exchangeRateSource` (lecture seule ; nuls pour MAD),
  `budget` (toujours en MAD), `budgetAmount` et `budgetCurrency` (le même budget dans la devise des montants du
  budget : celle de l'itinéraire si son taux est figé, sinon MAD), et `stops`
  `[{position, destination:{id, name, city, region}}]` triées par position.

Budget (calculé par le serveur à chaque réponse d'itinéraire, rien n'est stocké ; montants au centime dans
`budgetBreakdown.currency` = `budgetCurrency`) :
- `budgetBreakdown` : `currency` (`MAD`, ou la devise de l'itinéraire quand son taux est figé), `budget`, `estimatedSpent`, `remaining` (négatif = dépassement ; majorant si
  `complete` est faux), `overBudget`, `complete`, `unknownPriceCount`, `travelers`, `dayCount`, `nightCount`,
  `dailyAverage` (budget ÷ jours), `envelopes[]` (`category` `ACCOMMODATION` 40 % | `FOOD` 30 % |
  `TRANSPORT_AND_VISITS` 30 %, `sharePercent`, `planned`, `estimated`, `remaining`, `over`,
  `includesTransportProvision`), `daily[]` (`dayNumber`, `date`, `planned`, `estimated` : montants par enveloppe et
  `total`, `over`), `unscheduled` (étapes sans date, « À planifier »), `warnings[]` (textes en français).
- Sans budget : `planned`, `remaining`, `dailyAverage` nuls, dépenses estimées seules. Budget 0 : valide, toute dépense
  est un dépassement.
- Étapes (`items[]`) : `costCategory`, `estimatedCost` (pour le groupe ; nul si prix non publié ou destination),
  `unitPrice` (prix publié converti, par nuit ou par personne ; `estimatedCost` = `unitPrice` × nuits ou voyageurs),
  `nightsCounted` (hébergement), `priceUnknown`.
- Devise : chaque prix publié (MAD) est converti au centime avec le taux figé, puis multiplié, additionné et réparti
  dans la devise : toutes les sommes restent exactes. Le budget stocké redonne exactement le montant saisi (taux < 1).
  Devise enregistrée sans taux (avant la phase 3) : montants en MAD et avertissement « Taux de change EUR non fixé… ».
- Règles : prix publiés seulement ; prix par personne × voyageurs (1 si non renseigné) ; hébergement = prix par nuit pour
  le groupe ; nuits = jours − 1, chaque nuit au prix de l'hébergement daté du jour ou du dernier daté avant (sans dates
  ou sans date d'étape : une nuit par étape, avec avertissement) ; événement compté une fois par étape ; transport jamais
  estimé (provision). Enveloppes : 40 % et 30 % arrondis au centime, la troisième = le reste ; part par jour :
  hébergement ÷ nuits, restauration et transport-visites ÷ jours, centimes restants sur le dernier jour.

## Demandes de réservation (sans paiement)

| Méthode | Chemin | Accès |
|---------|--------|-------|
| POST | `/api/reservations` `{"listingId", "startDate", "endDate", "guests", "message"}` | Auth (201) |
| GET | `/api/reservations?status=` , `/api/reservations/{id}` | Auth, demandeur |
| POST | `/api/reservations/{id}/cancel` | Auth, demandeur |
| GET | `/api/admin/reservations?status=&listingId=`, `/api/admin/reservations/{id}` | Admin |
| POST | `/api/admin/reservations/{id}/confirm`, `/api/admin/reservations/{id}/reject` `{"adminNote"}` (facultatif) | Admin |

## Notifications

| Méthode | Chemin | Accès |
|---------|--------|-------|
| GET | `/api/users/me/notifications?unreadOnly=true` | Auth |
| GET | `/api/users/me/notifications/unread-count` | Auth |
| POST | `/api/users/me/notifications/{id}/read`, `/api/users/me/notifications/read-all` | Auth |

Chaque `ReviewResponse` porte `sentiment` (`POSITIVE`, `NEUTRAL`, `NEGATIVE`, ou `null` : pas encore analysé ou
sans commentaire). L'analyse (Google Gemini) est lancée **après le commit**, en tâche de fond, à la création d'un avis
commenté et quand son commentaire change (le sentiment précédent est alors effacé) ; un échec n'affecte jamais
l'enregistrement de l'avis.

## Reconnaissance de monuments (IA)

| Méthode | Chemin | Accès |
|---------|--------|-------|
| POST | `/api/vision/landmarks` (multipart, partie `image`) | Auth — JPEG, PNG ou WebP vérifiés par leur signature (type déclaré ignoré), 5 Mo au plus. Image jamais stockée. Quota par utilisateur (`app.vision.rate-limit-*`, défaut 20 par heure glissante) |

Réponse : `status` `RECOGNIZED` ou `UNKNOWN`, `name`, `city`, `confidence` (0 à 1), `description` (français),
`catalogMatch` (`listingId`, `name`, `destinationId`, `destinationName`, ou `null`), `provider`, `model`. `UNKNOWN`
(nom, ville et description nuls) si Gemini ne reconnaît rien, si le monument n'est pas au Maroc ou si la confiance est
inférieure à `app.vision.min-confidence` (0,6). `catalogMatch` est calculé par le serveur sur les seules activités
`ACTIVE` de catégorie `MONUMENT` ou `CULTURAL_SITE` (nom normalisé, ville en appoint, aucun identifiant proposé par
l'IA) ; absent si aucune correspondance sûre ou si deux candidats sont trop proches. Erreurs : 400 (fichier vide ou
partie absente), 413 (trop volumineux), 415 (format refusé), 429 (quota, `Retry-After`), 503 (Gemini non configuré,
injoignable, saturé, ou réponse inexploitable).

## Assistant de voyage IA

| Méthode | Chemin | Accès |
|---------|--------|-------|
| GET | `/api/assistant/status` | Auth — `available`, fournisseur, modèle, message (jamais de clé) |
| POST | `/api/assistant/plan` | Auth — `destinationId`, `startDate` (pas dans le passé), `days` (1 à 14, même limite que les itinéraires : `TripLimits.MAX_DAYS`) obligatoires ; `travelerProfile`, `travelerCount`, `budget` (dans `currency`, transport compris), `currency` (`MAD` par défaut, `EUR`, `USD`, `GBP`, `SAR`, `AED` ; inconnue → 400), `theme` (7 valeurs de `TravelTheme`) et `standing` (`STANDARD`, `LUXURY_RIAD`) facultatifs (valeur inconnue → 400 ; ajoutés au prompt seulement s'ils sont donnés, conservés dans `parameters` et enregistrés avec l'itinéraire), `preferences`, `message` (≤ 1000) facultatifs. Quota par utilisateur (`app.ai.rate-limit.*`, défaut 10 par heure glissante) : 429 `ApiError` + en-tête `Retry-After` (secondes) |
| POST | `/api/assistant/estimate` | Auth — plan modifié par le voyageur `{ parameters: AssistantPlanRequest, summary, rationale, days: [{ dayNumber, title, steps: [{ listingId, startTime, durationMinutes, mealType, note }] }] }` (14 jours, numéros 1 à 14, 30 étapes par jour, 100 au total) → même réponse que `/plan`, revérifiée sur le catalogue actuel, **sans appel à l'IA ni quota** |
| POST | `/api/assistant/itineraries` | Auth — `{ itinerary: ItineraryRequest, items: ItineraryItemRequest[] }` → 201, une transaction (étapes ajoutées en lot : une écriture, un calcul du budget) |

Réponse de `/plan` et `/estimate` : `status` `PLAN` ou `NEEDS_INFO` (+ `questions`), un jour par jour du séjour
(daté par le serveur, vide s'il manque), étapes issues du catalogue ACTIF uniquement. Montants dans `currency` (calcul
en MAD sur les prix du catalogue, un seul taux par réponse : `exchangeRate`, `exchangeRateDate`, `exchangeRateSource`,
nuls pour MAD, aucun appel au fournisseur pour MAD ; budget plafonné après conversion comme un itinéraire), calculés par
`BudgetCalculator`, la règle des itinéraires enregistrés : `budgetBreakdown` (même forme que celui d'un itinéraire :
40/30/30, nuits, jours, avertissements), `estimatedCost`, `unitPrice` et `nightsCounted` par étape, `estimatedCost`
par jour, `estimatedTotal`, `costComplete`, `withinBudget`. Catalogue : `/plan` transmet à l'IA au plus 150 services
éligibles (événements pendant le séjour uniquement), choisis par thème et standing s'ils sont donnés, sinon les premiers
par id, et vérifie le plan sur ces services ; `/estimate` vérifie les étapes sur tous les services éligibles (jusqu'à 1 000). `advisories` (toujours
présent, vide si rien à signaler et pour NEEDS_INFO) : informations non bloquantes `{code, message}` recalculées par le
serveur à chaque réponse, jamais enregistrées : `CATALOG_TRUNCATED` (N exact), `CATALOG_CAP_REACHED` (plus de 1 000
éligibles), `PREFERENCE_UNAVAILABLE` (préférences, thème ou riad sans service), `PREFERENCE_UNVERIFIABLE` (luxe et spa,
données manquantes) ; indépendantes de `warnings`, `issues` et `complete`. `parameters` : paramètres réellement utilisés (à reprendre
pour `/estimate` et l'enregistrement). Contrôles non bloquants (rien n'est supprimé) : `issues` (`code`
`MISSING_DAY`, `EMPTY_DAY`, `UNCOVERED_NIGHTS`, `DUPLICATE_ACTIVITY`, `dayNumber` ou null, `message`) et `complete`
(faux si `issues` n'est pas vide) ; `warnings` : étapes écartées ou ajustées, limites de l'estimation. Erreurs
bloquantes : 400 (requête invalide, date passée, budget trop élevé une fois converti), 404 (destination), 429 (quota), 503 (`ApiError`) si le taux de change est indisponible (avant le quota et l'appel à l'IA), si l'assistant n'est pas configuré
(`ANTHROPIC_API_KEY` absente, ou `GEMINI_API_KEY` avec `AI_PROVIDER=gemini` ; `AI_ENABLED=false`), si le fournisseur est injoignable, saturé, refuse la demande ou
renvoie une réponse inexploitable.

