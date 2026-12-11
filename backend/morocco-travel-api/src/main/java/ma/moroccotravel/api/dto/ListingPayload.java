package ma.moroccotravel.api.dto;

import ma.moroccotravel.api.entity.ListingStatus;

/**
 * Champs communs aux requêtes d'écriture des services touristiques (un seul code de mapping).
 * {@code status} facultatif : ACTIVE à la création, inchangé à la modification s'il est absent.
 */
public interface ListingPayload {
    Long destinationId();
    String name();
    String description();
    String address();
    Double latitude();
    Double longitude();
    String imageUrl();
    ListingStatus status();
}
