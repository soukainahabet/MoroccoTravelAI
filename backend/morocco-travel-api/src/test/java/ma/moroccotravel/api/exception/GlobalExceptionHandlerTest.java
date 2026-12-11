package ma.moroccotravel.api.exception;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.core.MethodParameter;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.HttpMediaTypeNotAcceptableException;
import org.springframework.web.bind.MissingRequestHeaderException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Tests directs (sans contexte Spring) des traductions d'erreurs en {@link ApiError} :
 * statut conservé, message français, aucun détail technique renvoyé ni journalisé.
 */
class GlobalExceptionHandlerTest {

    private static final String PATH = "/api/reviews";
    /** Valeurs « sensibles » envoyées par le client ou portées par l'exception : ne doivent apparaître nulle part. */
    private static final String SECRET_QUERY = "token=valeur-secrete";
    private static final String INTERNAL_DETAIL = "SELECT * FROM users WHERE password_hash='x'";

    private final GlobalExceptionHandler handler = new GlobalExceptionHandler();
    private final Logger logger = (Logger) LoggerFactory.getLogger(GlobalExceptionHandler.class);
    private final ListAppender<ILoggingEvent> logs = new ListAppender<>();
    private Level previousLevel;
    private MockHttpServletRequest request;

    @BeforeEach
    void setUp() {
        request = new MockHttpServletRequest("GET", PATH);
        request.setQueryString(SECRET_QUERY);
        previousLevel = logger.getLevel();
        logger.setLevel(Level.DEBUG);
        logs.start();
        logger.addAppender(logs);
    }

    @AfterEach
    void tearDown() {
        logger.detachAppender(logs);
        logger.setLevel(previousLevel);
    }

    /** Format ApiError complet : timestamp, status, error, message, path ; pas de fieldErrors. */
    private static void assertApiError(ResponseEntity<ApiError> response, HttpStatus status, String message) {
        assertThat(response.getStatusCode()).isEqualTo(status);
        ApiError body = response.getBody();
        assertThat(body).isNotNull();
        assertThat(body.timestamp()).isNotNull();
        assertThat(body.status()).isEqualTo(status.value());
        assertThat(body.error()).isEqualTo(status.getReasonPhrase());
        assertThat(body.message()).isEqualTo(message);
        assertThat(body.path()).isEqualTo(PATH);
        assertThat(body.fieldErrors()).isNull();
    }

    @Test
    void missingRequestParameter_returns400() {
        ResponseEntity<ApiError> response = handler.handleMissingParameter(
                new MissingServletRequestParameterException("destinationId", "Long"), request);

        assertApiError(response, HttpStatus.BAD_REQUEST, "Paramètre obligatoire manquant : 'destinationId'");
    }

    @Test
    void missingRequestHeader_returns400() throws NoSuchMethodException {
        MethodParameter parameter = new MethodParameter(
                SampleController.class.getDeclaredMethod("handle", String.class), 0);

        ResponseEntity<ApiError> response = handler.handleMissingHeader(
                new MissingRequestHeaderException("X-Request-Id", parameter), request);

        assertApiError(response, HttpStatus.BAD_REQUEST, "En-tête obligatoire manquant : 'X-Request-Id'");
    }

    @Test
    void responseStatusException404_keepsStatus_withoutLeakingReason() {
        ResponseEntity<ApiError> response = handler.handleUnexpected(
                new ResponseStatusException(HttpStatus.NOT_FOUND, INTERNAL_DETAIL), request);

        assertApiError(response, HttpStatus.NOT_FOUND, "Ressource introuvable");
    }

    @Test
    void externalServiceException_returns503() {
        ResponseEntity<ApiError> response = handler.handleExternalService(
                new ExternalServiceException("Service météo momentanément indisponible"), request);

        assertApiError(response, HttpStatus.SERVICE_UNAVAILABLE, "Service météo momentanément indisponible");
    }

    /**
     * Niveau HANDLER uniquement : la méthode produit un 406 et un ApiError en français. En HTTP réel, si le client
     * n'accepte que du XML, cet ApiError JSON ne peut pas être sérialisé : Spring renvoie alors un 406 sans ce corps.
     * Le comportement HTTP réel (statut 406, pas de 500) est vérifié par
     * UserFeaturesControllerTest#notAcceptableMediaType_isA406_notA500.
     */
    @Test
    void notAcceptable_handlerBuilds406ApiError_withFrenchMessage() {
        ResponseEntity<ApiError> response = handler.handleUnexpected(
                new HttpMediaTypeNotAcceptableException(List.of(MediaType.APPLICATION_JSON)), request);

        assertApiError(response, HttpStatus.NOT_ACCEPTABLE,
                "Format de réponse demandé non disponible (seul JSON est proposé)");
    }

    @Test
    void clientErrors_areLoggedAtDebugOnly_withoutSensitiveData() {
        handler.handleUnexpected(new ResponseStatusException(HttpStatus.BAD_REQUEST, INTERNAL_DETAIL), request);
        handler.handleMissingParameter(new MissingServletRequestParameterException("listingId", "Long"), request);

        assertThat(logs.list).hasSize(2).allSatisfy(event -> {
            assertThat(event.getLevel()).isEqualTo(Level.DEBUG);
            assertThat(event.getFormattedMessage())
                    .contains("400", "GET", PATH)
                    .doesNotContain("valeur-secrete", "token=", "password_hash", "SELECT");
            assertThat(event.getThrowableProxy()).isNull();
        });
        assertThat(logs.list.getFirst().getFormattedMessage()).contains("ResponseStatusException");
    }

    @Test
    void serverSideErrorResponse_isNotTreatedAsClientError() {
        ResponseEntity<ApiError> response = handler.handleUnexpected(
                new ResponseStatusException(HttpStatus.BAD_GATEWAY, INTERNAL_DETAIL), request);

        assertApiError(response, HttpStatus.INTERNAL_SERVER_ERROR, "Une erreur interne est survenue");
        assertThat(logs.list).singleElement().satisfies(event -> assertThat(event.getLevel()).isEqualTo(Level.ERROR));
    }

    /** Méthode de contrôleur fictive : fournit le MethodParameter requis par MissingRequestHeaderException. */
    @SuppressWarnings("unused")
    private static final class SampleController {
        void handle(String requestId) {
        }
    }
}
