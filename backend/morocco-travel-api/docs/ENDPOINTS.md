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

## Avis et notes

| Méthode | Chemin | Accès |
|---------|--------|-------|
| GET | `/api/reviews?destinationId=` ou `?listingId=` | Public (avis visibles ; `mine=true` si token joint) |
| GET | `/api/reviews/summary?destinationId=` ou `?listingId=` | Public (`averageRating`, `reviewCount`) |
| POST | `/api/reviews` `{"destinationId"|"listingId", "rating": 1..5, "comment"}` | Auth (201 ; 409 si déjà noté) |
| PUT / DELETE | `/api/reviews/{id}` | Auth, auteur uniquement (DELETE d'un avis masqué `HIDDEN` → 422) |
| GET | `/api/users/me/reviews` | Auth (y compris masqués) |
| GET | `/api/admin/reviews?status=` | Admin |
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
| GET / POST | `/api/itineraries` `{"title", "description", "startDate", "endDate", "travelerProfile", "travelerCount", "budget", "mainDestinationId", "preferences":[...]}` | Auth (50 max par utilisateur) |
| GET / PUT / DELETE | `/api/itineraries/{id}` | Auth, propriétaire |
| POST | `/api/itineraries/{id}/items` `{"destinationId"|"listingId", "visitDate", "startTime":"HH:mm", "durationMinutes", "mealType", "notes"}` | Auth (100 étapes max) |
| PUT / DELETE | `/api/itineraries/{id}/items/{itemId}` | Auth |
| PUT | `/api/itineraries/{id}/items/order` `{"itemIds":[...]}` | Auth (ordre complet) |

Champs du planificateur (V11), tous facultatifs : `travelerProfile` (`SOLO`, `COUPLE`, `FAMILY`, `FRIENDS`),
`travelerCount` (1 à 20 ; déduit pour `SOLO` = 1 et `COUPLE` = 2, 400 si incohérent), `budget` (MAD, ≥ 0, 2 décimales),
`mainDestinationId` (404 si inconnue), `preferences` (catégories d'activités, 10 max) ; étape : `startTime`, `mealType`
(`BREAKFAST`, `LUNCH`, `DINNER`, 400 hors restaurant). `PUT /api/itineraries/{id}` remplace tout : un champ absent est
remis à vide. Le `target` des réponses (étapes, favoris, avis, réservations) porte aussi `latitude`, `longitude`,
`price` et `priceUnit` (`PER_PERSON`, `PER_NIGHT`) : valeurs publiées au catalogue, nulles si non renseignées.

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

## Assistant de voyage IA

| Méthode | Chemin | Accès |
|---------|--------|-------|
| GET | `/api/assistant/status` | Auth — `available`, fournisseur, modèle, message (jamais de clé) |
| POST | `/api/assistant/plan` | Auth — `destinationId`, `startDate` (pas dans le passé), `days` (1 à 10) obligatoires ; `travelerProfile`, `travelerCount`, `budget`, `preferences`, `message` (≤ 1000) facultatifs |
| POST | `/api/assistant/itineraries` | Auth — `{ itinerary: ItineraryRequest, items: ItineraryItemRequest[] }` → 201, une transaction |

Réponse de `/plan` : `status` `PLAN` ou `NEEDS_INFO` (+ `questions`), jours datés par le serveur, étapes issues du
catalogue ACTIF uniquement, `estimatedCost` par étape calculé avec les prix du catalogue, `estimatedTotal`,
`costComplete`, `withinBudget`, `warnings`. 503 (`ApiError`) si l'assistant n'est pas configuré
(`ANTHROPIC_API_KEY` absente, `AI_ENABLED=false`), si le fournisseur est injoignable, saturé, refuse la demande ou
renvoie une réponse inexploitable.

