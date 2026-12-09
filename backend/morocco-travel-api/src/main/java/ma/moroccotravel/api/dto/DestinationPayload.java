package ma.moroccotravel.api.dto;

import ma.moroccotravel.api.entity.DestinationCategory;

/**
 * Contrat commun aux DTO d'écriture (création / modification).
 * Permet d'avoir un seul code de mapping DTO -> entité.
 */
public interface DestinationPayload {
    String name();
    String description();
    String city();
    String region();
    DestinationCategory category();
    String imageUrl();
    Double latitude();
    Double longitude();
}
