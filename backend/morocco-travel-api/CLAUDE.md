# MoroccoTravelAI – Backend API

API REST Spring Boot de la plateforme MoroccoTravelAI (découverte de destinations touristiques au Maroc).
Le frontend Angular (à venir) se trouve dans `D:\MoroccoTravelAI\frontend`, la documentation dans `D:\MoroccoTravelAI\docs`.

## Stack

Java 23 · Spring Boot 4.2.0 (WebMVC, Data JPA, Security, Validation) · Hibernate 7 · MySQL 8 · Lombok · Maven wrapper.
Spring Boot 4 : Jackson 3 (`tools.jackson.*`), annotations de test dans de nouveaux packages
(`org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest`, `org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest`).

## Commandes

`JAVA_HOME` n'est pas défini globalement : le préfixer dans le shell.

```bash
export JAVA_HOME="C:/Program Files/Java/jdk-23"
DB_PASSWORD=<mot de passe MySQL> ./mvnw test                         # tous les tests (MySQL requis)
DB_PASSWORD=<...> ./mvnw test -Dtest=DestinationControllerTest       # une classe
DB_PASSWORD=<...> SPRING_SECURITY_USER_PASSWORD=<...> ./mvnw spring-boot:run
```

- Port : **8088** (ne pas modifier). Si IntelliJ occupe déjà 8088, lancer une instance de vérification avec
  `-Dspring-boot.run.arguments=--server.port=8099` et l'arrêter ensuite.
- Variables d'environnement : `DB_PASSWORD` (obligatoire), `SPRING_SECURITY_USER_PASSWORD` (admin ; sinon mot de passe
  généré dans les logs), `ADMIN_USERNAME` (défaut `admin`).

## Architecture (`ma.moroccotravel.api`)

Couches strictes : `controller` → `service` → `repository`. Pas de logique métier dans les contrôleurs,
jamais d'entité JPA exposée (DTO records + `DestinationMapper`).

- `entity` – entités JPA (`Destination`, enum `DestinationCategory` en `EnumType.STRING`).
- `dto` – records d'entrée validés (`Create…Request`, `Update…Request`), de sortie (`…Response`), `PageResponse<T>`.
- `repository` – Spring Data JPA + `DestinationSpecifications` (filtres combinables, pas de SQL manuel).
- `service` – logique métier, `@Transactional(readOnly = true)` par défaut, écriture explicite.
- `exception` – exceptions métier (`BusinessException` et sous-classes) + `GlobalExceptionHandler` → format `ApiError`.
- `config` – `SecurityConfig` (stateless, HTTP Basic, CSRF off), `CorsConfig` (`app.cors.allowed-origins`).
- `security` – `RestSecurityErrorHandler` : 401/403 en JSON `ApiError`, sans `WWW-Authenticate: Basic`.

Règles d'accès : `GET /api/destinations/**` public ; `POST/PUT/DELETE` → rôle `ADMIN` ; le reste authentifié.
Pagination : `page` (0), `size` (10, max 100), `sort` limité à `DestinationService.SORTABLE_FIELDS`, tri par défaut `name`.

## Conventions

- Injection par constructeur ; Lombok seulement sur les entités (`@Getter/@Setter/@NoArgsConstructor`, jamais `@Data`).
- Toute erreur renvoyée au client utilise `ApiError` (`timestamp, status, error, message, path, fieldErrors`).
- Messages d'erreur et de validation en français.
- Tests : unitaires Mockito (service), `@WebMvcTest` + `@Import({SecurityConfig, CorsConfig, RestSecurityErrorHandler})`
  (couche web), `@DataJpaTest` sur MySQL avec `ddl-auto=update`, rollback et données isolées par une région unique.
  **Ne jamais utiliser `create-drop`** : les tests tournent sur la base de développement.

## Règles du projet

- Aucun secret en dur (mots de passe via variables d'environnement uniquement).
- Ne pas modifier `pom.xml` ni ajouter de dépendance sans accord explicite.
- Ne pas modifier la sécurité, créer de commit ou pousser sans autorisation explicite.
- Ne pas démarrer un nouveau module sans demande ; analyser `docs/` et demander les règles métier manquantes.
- Ne pas arrêter l'instance de l'utilisateur lancée depuis IntelliJ.
