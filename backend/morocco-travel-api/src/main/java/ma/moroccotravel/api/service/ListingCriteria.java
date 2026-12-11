package ma.moroccotravel.api.service;

import ma.moroccotravel.api.entity.ListingStatus;

/**
 * Critères communs de recherche dans le catalogue (tous facultatifs, combinés en ET).
 *
 * @param status filtre de statut, pris en compte uniquement pour un administrateur
 *               (le public ne voit que les services actifs)
 */
public record ListingCriteria(Long destinationId, String name, String city, String region, ListingStatus status) {
}
