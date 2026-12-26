# MoroccoTravelAI – Backend API

API REST Spring Boot de la plateforme MoroccoTravelAI (découverte de destinations touristiques au Maroc).
Le frontend Angular (à venir) est prévu dans `D:\MoroccoTravelAI\frontend` (dossier non créé à ce jour).
Documentation du backend, dans `backend/morocco-travel-api/docs/` : `docs/MODELE_DONNEES.md` (ERD, tables),
`docs/ENDPOINTS.md`, `docs/DECISIONS.md` (choix métier, modules en attente).

## Stack

Java 23 · Spring Boot 4.2.0 (WebMVC, Data JPA, Security + OAuth2 Resource Server/JWT, Validation) · Hibernate 7 · MySQL 8 ·
Flyway 12 · Lombok · Maven wrapper.
Spring Boot 4 : Jackson 3 (`tools.jackson.*`), annotations de test dans de nouveaux packages
(`org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest`, `org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest`).

## Commandes

`JAVA_HOME` n'est pas défini globalement : le préfixer dans le shell.

```bash
export JAVA_HOME="C:/Program Files/Java/jdk-23"
# Tests unitaires et web (sans base) : sélection explicite, sans DB_PASSWORD
./mvnw test -Dtest=DestinationControllerTest,CatalogServiceTest -Dsurefire.failIfNoSpecifiedTests=true
# Démarrage : réservé à l'utilisateur (voir ci-dessous)
DB_PASSWORD=<...> ADMIN_EMAIL=<...> ADMIN_PASSWORD=<...> ./mvnw spring-boot:run
```

- Port : **8088** (ne pas modifier). Ne jamais lancer une seconde instance ni utiliser un autre port (ex. 8099) :
  l'utilisateur démarre lui-même l'application (IntelliJ ou `run_backend.ps1`).
- Deux familles de tests :
  - **sans base** (Mockito, `@WebMvcTest`, tests de configuration) : lançables seuls avec `-Dtest=<classes>`, sans
    `DB_PASSWORD` ;
  - **intégration MySQL** (5 classes : `DestinationPaginationIntegrationTest`, `UserAuthIntegrationTest`,
    `AuthRefreshReuseIntegrationTest`, `CatalogIntegrationTest`, `MoroccoTravelApiApplicationTests`) : profil `test`,
    base `morocco_travel_db_test`, `TestDatabaseGuard`. Uniquement via le script `run_tests.ps1` de l'utilisateur
    (mot de passe saisi masqué, contrôles d'isolation, nombre attendu de classes et de tests à mettre à jour quand on
    en ajoute ; au 2026-12-20, avec la météo par position : 32 classes, 372 tests dont 325 sans base et 47 MySQL). Ne pas
    lancer directement `./mvnw test` sans sélection : la suite complète inclut ces tests MySQL.
- `run_tests.ps1` et `run_backend.ps1` sont des scripts **locaux et temporaires** de l'utilisateur, **non versionnés** :
  ils ne font pas partie du dépôt et leur présence n'est pas garantie.
- Variables d'environnement : `DB_PASSWORD` (obligatoire), `DB_USERNAME` (défaut `root`), `JWT_SECRET` (≥ 32 octets ;
  absente hors prod → clé aléatoire, sessions perdues au redémarrage), `ADMIN_EMAIL` / `ADMIN_PASSWORD` (création du
  premier admin au démarrage s'il n'existe pas), `CORS_ALLOWED_ORIGINS`, `WEATHER_ENABLED` (défaut `true`),
  `WEATHER_BASE_URL` (défaut `https://api.open-meteo.com`, aucune clé d'API).
- Profils (`spring.profiles.default=dev`) :
  - `dev` → base `morocco_travel_db`, SQL dans les logs, `baseline-on-migrate` (base créée avant Flyway) ;
  - `test` → base dédiée `morocco_travel_db_test` construite par Flyway (`@ActiveProfiles("test")` sur les tests Spring) ;
  - `prod` → `DB_HOST`, `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD`, `JWT_SECRET`, `CORS_ALLOWED_ORIGINS`
    obligatoires, SSL MySQL requis, aucune création automatique de base.
- Schéma : géré **uniquement par Flyway** (`src/main/resources/db/migration/V<n>__<description>.sql`),
  Hibernate en `ddl-auto=validate`. Ne jamais modifier une migration déjà appliquée : en créer une nouvelle.
  `clean` interdit (`spring.flyway.clean-disabled=true`). Ajouter une valeur à un enum JPA = migration `ALTER … ENUM`.

## Architecture (`ma.moroccotravel.api`)

Couches strictes : `controller` → `service` → `repository`. Pas de logique métier dans les contrôleurs,
jamais d'entité JPA exposée (DTO records + `…Mapper`). Pagination : `PageableSupport.withValidatedSort` + `PageResponse`.

- `entity` – entités JPA (`Destination`, `User`, `Role`, `RefreshToken` ; catalogue : `Listing` abstraite en héritage JOINED
  → `Accommodation`, `Restaurant` (+ `OpeningHours` embarqué), `Activity`, `Event` ; `Media`, `Review`, `Favorite`,
  `Itinerary`/`ItineraryItem`, `Reservation`, `Notification` ; enums en `EnumType.STRING` → `ENUM` MySQL).
- `dto` – records d'entrée validés (`Create…Request`, `Update…Request`), de sortie (`…Response`), `PageResponse<T>`.
- `repository` – Spring Data JPA + `DestinationSpecifications` / `ListingSpecifications` (filtres combinables, motifs
  LIKE échappés) ; `ListingTypeRepository<E>` (`@NoRepositoryBean`) commun aux 4 types du catalogue.
- `service` – logique métier, `@Transactional(readOnly = true)` par défaut, écriture explicite. Catalogue :
  `ListingCatalogService<E, Q, R>` (règles communes) étendu par `AccommodationService`, `RestaurantService`,
  `ActivityService`, `EventService`. Cibles « destination OU service » : `TargetResolver` / `TargetMapper`.
- `weather` – intégration Open-Meteo (`OpenMeteoClient` sur `RestClient` + `HttpClient` du JDK, délais bornés,
  `WeatherProperties`) ; `WeatherService` (package `service`) garde les prévisions en mémoire, rien en base.
- `exception` – exceptions métier (`BusinessException` et sous-classes) + `GlobalExceptionHandler` → format `ApiError`.
- `config` – `SecurityConfig` (stateless, JWT HS256 Bearer, BCrypt, CSRF off), `CorsConfig`, `ProductionConfigValidator`,
  `AdminAccountInitializer`, `ClockConfig`.
- `security` – `JwtTokenService` (émission), `JwtProperties`, `RefreshTokenCodec`, `RestSecurityErrorHandler`
  (401/403 en JSON `ApiError`, sans `WWW-Authenticate`).

Règles d'accès : `POST /api/auth/**` public ; `GET` public sur `/api/destinations/**` (dont médias et météo), sur `/api/weather` (chemin exact, météo par position au Maroc), le catalogue
(`/api/accommodations|restaurants|activities|events/**`, `/api/listings/**`, `/api/media/**` ; `HEAD` aussi public sur ces
chemins du catalogue uniquement) et `/api/reviews/**` ; CORS (`CorsConfig`) : origines explicites, méthodes
`GET, HEAD, POST, PUT, DELETE, OPTIONS` (n'accorde aucun droit) ; un token invalide, expiré ou d'un compte désactivé → 401
même sur une route publique ;
écriture des destinations et du catalogue, `/api/admin/**` → rôle `ADMIN` ; le reste authentifié. Un service `INACTIVE`
n'est visible que d'un ADMIN (`CurrentUser.isAdmin(Authentication)`). Ressources personnelles (avis, favoris,
itinéraires, réservations, notifications) : propriétaire vérifié dans le service, sinon 404. Utilisateur courant : `@AuthenticationPrincipal Jwt` → `CurrentUser.id(jwt)` (claim `sub`).
Auth : access token JWT 15 min (claims `sub`, `email`, `roles`) + refresh token opaque 7 j, à usage unique (rotation),
stocké haché SHA-256, avec une cause de révocation (`RevocationReason`, V10). Seule la réutilisation d'un token déjà
consommé par `ROTATION` est traitée comme un vol : toutes les sessions révoquées (`REUSE_DETECTED`), une seule fois par
token (`RefreshTokenRepository.markReuseDetected`, UPDATE conditionnel → `reuse_detected_at`) ; toute autre cause
(logout, mot de passe, rôles, désactivation, `LEGACY_UNKNOWN`) ou une réutilisation déjà détectée → 401 simple.
Chaque requête revérifie le compte en base (`JwtUserAuthenticationConverter`) : compte actif, claim `ver` égal à
`users.token_version`, autorités = rôles en base. `UserRepository.incrementTokenVersion` (UPDATE atomique ; colonne
`updatable = false` dans l'entité) invalide immédiatement les access tokens déjà émis (mot de passe, rôles, désactivation,
réutilisation de refresh token). Rotation atomique : `RefreshTokenRepository.revokeIfActive` (0 ligne → la cause
enregistrée par la requête concurrente décide). Avis : un avis `HIDDEN` n'est pas supprimable par son auteur (422).
`AuthService.refresh` garde `noRollbackFor = AuthenticationFailedException.class` : révocations validées avant la 401.
`/api/auth/**` ignore l'en-tête Bearer. `AuthRefreshReuseIntegrationTest` n'est volontairement pas transactionnel
(vrais commits dans `morocco_travel_db_test`, données conservées).
Pagination : `page` (0), `size` (10, max 100), `sort` limité au `SORTABLE_FIELDS` de chaque service (400 sinon).
Réservations : demandes SANS paiement ni stock (hébergement : arrivée/départ, 30 nuits max ; activité : une date),
`PENDING → CONFIRMED | REJECTED` (admin, ligne verrouillée, notification) et `PENDING | CONFIRMED → CANCELLED` (demandeur).
Les notifications sont créées dans la transaction de l'événement (`Propagation.MANDATORY`).

## Conventions

- Injection par constructeur ; Lombok seulement sur les entités (`@Getter/@Setter/@NoArgsConstructor`, jamais `@Data`).
- Toute erreur renvoyée au client utilise `ApiError` (`timestamp, status, error, message, path, fieldErrors`).
- Messages d'erreur et de validation en français.
- Tests : unitaires Mockito (service), `@WebMvcTest` + `@Import({SecurityConfig, CorsConfig, RestSecurityErrorHandler})`
  (couche web ; `SecurityConfig` exige un `JwtUserAuthenticationConverter` : soit `@MockitoBean` quand aucun vrai JWT
  n'est vérifié (`jwt()` de spring-security-test), soit l'ajouter à `@Import` avec `@MockitoBean UserRepository` pour
  tester le vrai flux avec un token émis par `JwtTokenService`, comme `CatalogSecurityTest` et `UserControllerTest`),
  `@DataJpaTest` sur MySQL (profil `test`, base `morocco_travel_db_test`), rollback et données isolées
  par une valeur unique (région, email), `@Import(TestDatabaseGuard.class)` obligatoire. **Ne jamais utiliser `create`/`create-drop`** ni pointer les tests vers la base de développement.

## Règles du projet

- Aucun secret en dur (mots de passe via variables d'environnement uniquement).
- Ne pas modifier `pom.xml` ni ajouter de dépendance sans accord explicite.
- Ne pas modifier la sécurité, créer de commit ou pousser sans autorisation explicite.
- Ne pas démarrer un nouveau module sans demande ; analyser `docs/` et demander les règles métier manquantes.
  En attente de décision (non implémentés) : paiement, transport, statistiques admin (côté serveur).
- Assistant IA (`ai` + `AssistantService`) : SDK `com.anthropic:anthropic-java` (ajout validé le 2026-12-19),
  clé `ANTHROPIC_API_KEY` lue côté serveur uniquement (`app.ai.*`, `AI_ENABLED`, `AI_MODEL`) ; sans clé → 503 explicite.
  Tests sans réseau : `AssistantServiceTest`, `AssistantControllerTest`, `ClaudeTravelPlanGeneratorTest`.
- Ne pas arrêter l'instance de l'utilisateur lancée depuis IntelliJ.
