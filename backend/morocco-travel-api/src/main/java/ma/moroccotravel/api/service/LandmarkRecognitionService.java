package ma.moroccotravel.api.service;

import ma.moroccotravel.api.ai.LandmarkRecognizer;
import ma.moroccotravel.api.ai.LandmarkRecognizer.Candidate;
import ma.moroccotravel.api.ai.VisionProperties;
import ma.moroccotravel.api.dto.LandmarkRecognitionResponse;
import ma.moroccotravel.api.dto.LandmarkRecognitionResponse.LandmarkCatalogMatch;
import ma.moroccotravel.api.exception.ExternalServiceException;
import ma.moroccotravel.api.exception.InvalidRequestException;
import ma.moroccotravel.api.exception.PayloadTooLargeException;
import ma.moroccotravel.api.exception.UnsupportedFileTypeException;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;

/**
 * Reconnaissance d'un monument sur une photo. Ordre : image présente, 5 Mo au plus, signature JPEG/PNG/WebP (aucun
 * appel ni quota consommé en cas d'erreur), fournisseur configuré (503), quota de l'utilisateur (429), appel à l'IA
 * hors transaction, puis seuil de confiance et rapprochement avec le catalogue réel. L'image n'est jamais écrite sur
 * disque ni en base : elle n'existe qu'en mémoire le temps de la requête.
 */
@Service
public class LandmarkRecognitionService {

    public static final long MAX_IMAGE_BYTES = 5L * 1024 * 1024;
    static final String RECOGNIZED = "RECOGNIZED";
    static final String UNKNOWN = "UNKNOWN";
    static final String NOT_CONFIGURED = "La reconnaissance de monuments n'est pas configurée sur le serveur. "
            + "L'administrateur doit définir la variable d'environnement GEMINI_API_KEY puis redémarrer l'API.";
    private static final int MAX_TEXT = 1_000;
    private static final int MAX_NAME = 200;

    private final LandmarkRecognizer recognizer;
    private final LandmarkCatalogMatcher matcher;
    private final VisionRateLimiter rateLimiter;
    private final VisionProperties properties;

    public LandmarkRecognitionService(LandmarkRecognizer recognizer, LandmarkCatalogMatcher matcher,
                                      VisionRateLimiter rateLimiter, VisionProperties properties) {
        this.recognizer = recognizer;
        this.matcher = matcher;
        this.rateLimiter = rateLimiter;
        this.properties = properties;
    }

    public LandmarkRecognitionResponse recognize(Long userId, MultipartFile image) {
        if (image == null || image.isEmpty()) {
            throw new InvalidRequestException("Aucune image reçue : joignez une photo (JPEG, PNG ou WebP)");
        }
        if (image.getSize() > MAX_IMAGE_BYTES) {
            throw new PayloadTooLargeException("Image trop volumineuse : 5 Mo au plus");
        }
        byte[] bytes = read(image);
        if (bytes.length > MAX_IMAGE_BYTES) {
            throw new PayloadTooLargeException("Image trop volumineuse : 5 Mo au plus");
        }
        ImageFormat format = ImageFormat.detect(bytes).orElseThrow(() -> new UnsupportedFileTypeException(
                "Format d'image non pris en charge : seuls JPEG, PNG et WebP sont acceptés"));
        if (!recognizer.isConfigured()) {
            throw new ExternalServiceException(NOT_CONFIGURED);
        }
        rateLimiter.acquire(userId);
        Candidate candidate = recognizer.recognize(bytes, format.mimeType());
        return toResponse(candidate);
    }

    private static byte[] read(MultipartFile image) {
        try {
            return image.getBytes();
        } catch (IOException e) {
            throw new InvalidRequestException("Image illisible : renvoyez le fichier");
        }
    }

    /** RECOGNIZED seulement si l'IA l'affirme, au Maroc, avec un nom et une confiance suffisante ; sinon UNKNOWN. */
    LandmarkRecognitionResponse toResponse(Candidate candidate) {
        double confidence = clamp(candidate.confidence());
        String name = trim(candidate.name(), MAX_NAME);
        boolean recognized = RECOGNIZED.equalsIgnoreCase(trim(candidate.status(), 20))
                && candidate.inMorocco()
                && name != null
                && confidence >= properties.minConfidence();
        if (!recognized) {
            return new LandmarkRecognitionResponse(UNKNOWN, null, null, confidence, null, null,
                    recognizer.providerName(), recognizer.model());
        }
        String city = trim(candidate.city(), MAX_NAME);
        LandmarkCatalogMatch match = matcher.match(name, city).orElse(null);
        return new LandmarkRecognitionResponse(RECOGNIZED, name, city, confidence,
                trim(candidate.description(), MAX_TEXT), match, recognizer.providerName(), recognizer.model());
    }

    private static double clamp(double value) {
        if (Double.isNaN(value) || value < 0) {
            return 0;
        }
        return Math.min(1, Math.round(value * 100) / 100.0);
    }

    private static String trim(String value, int max) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.length() > max ? trimmed.substring(0, max) : trimmed;
    }
}
