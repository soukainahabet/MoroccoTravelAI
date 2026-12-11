package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.TargetReference;
import ma.moroccotravel.api.entity.Destination;
import ma.moroccotravel.api.entity.Listing;
import ma.moroccotravel.api.exception.InvalidRequestException;
import ma.moroccotravel.api.exception.ResourceNotFoundException;
import ma.moroccotravel.api.repository.DestinationRepository;
import ma.moroccotravel.api.repository.ListingRepository;
import org.springframework.stereotype.Component;

/**
 * Résout la cible (destination ou service touristique) désignée par une requête.
 * Un service désactivé est traité comme introuvable : on ne peut ni le noter, ni l'ajouter aux favoris
 * ou à un itinéraire, ni le réserver.
 */
@Component
public class TargetResolver {

    static final String DESTINATION = "Destination";
    static final String LISTING = "Service touristique";

    private final DestinationRepository destinationRepository;
    private final ListingRepository listingRepository;

    public TargetResolver(DestinationRepository destinationRepository, ListingRepository listingRepository) {
        this.destinationRepository = destinationRepository;
        this.listingRepository = listingRepository;
    }

    Target resolve(TargetReference reference) {
        Long destinationId = reference.destinationId();
        Long listingId = reference.listingId();
        if ((destinationId == null) == (listingId == null)) {
            throw new InvalidRequestException(
                    "Indiquez exactement une cible : destinationId ou listingId");
        }
        return destinationId != null
                ? new Target(destination(destinationId), null)
                : new Target(null, activeListing(listingId));
    }

    Destination destination(Long id) {
        return destinationRepository.findById(id).orElseThrow(() -> new ResourceNotFoundException(DESTINATION, id));
    }

    Listing activeListing(Long id) {
        return listingRepository.findWithDestinationById(id)
                .filter(Listing::isActive)
                .orElseThrow(() -> new ResourceNotFoundException(LISTING, id));
    }

    /** Service visible : actif, ou quel que soit son statut pour un administrateur. */
    Listing visibleListing(Long id, boolean admin) {
        return listingRepository.findWithDestinationById(id)
                .filter(listing -> admin || listing.isActive())
                .orElseThrow(() -> new ResourceNotFoundException(LISTING, id));
    }
}
