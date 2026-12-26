package ma.moroccotravel.api.ai;

import com.fasterxml.jackson.annotation.JsonPropertyDescription;

/**
 * Reconnaissance d'un monument sur une photo, indépendante du fournisseur. Le résultat n'est qu'une proposition :
 * le service applique le seuil de confiance et ne rapproche le nom que du catalogue réel (jamais d'id venu de l'IA).
 */
public interface LandmarkRecognizer {

    /** Proposition brute du modèle (schéma JSON dérivé de ce record). */
    record Candidate(
            @JsonPropertyDescription("RECOGNIZED si un monument ou site précis est identifié, UNKNOWN sinon")
            String status,
            @JsonPropertyDescription("Nom usuel du monument en français (vide si UNKNOWN)")
            String name,
            @JsonPropertyDescription("Ville ou localité du monument (vide si inconnue)")
            String city,
            @JsonPropertyDescription("Vrai seulement si le monument se trouve au Maroc")
            boolean inMorocco,
            @JsonPropertyDescription("Confiance dans l'identification, de 0 (aucune) à 1 (certitude)")
            double confidence,
            @JsonPropertyDescription("Description courte en français (2 à 3 phrases) : histoire, intérêt pour un visiteur")
            String description
    ) {
    }

    boolean isConfigured();

    /** Nom affichable du fournisseur. */
    String providerName();

    String model();

    /**
     * @param image    octets de l'image (déjà vérifiée : JPEG, PNG ou WebP, 5 Mo au plus)
     * @param mimeType type réel de l'image
     */
    Candidate recognize(byte[] image, String mimeType);
}
