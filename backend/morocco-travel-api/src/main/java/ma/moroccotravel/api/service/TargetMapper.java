package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.DestinationSummary;
import ma.moroccotravel.api.dto.TargetSummary;
import ma.moroccotravel.api.dto.TargetType;
import ma.moroccotravel.api.entity.Destination;
import ma.moroccotravel.api.entity.Listing;
import org.springframework.stereotype.Component;

/** Résumés d'affichage d'une destination ou d'un service touristique (appelé dans une transaction). */
@Component
public class TargetMapper {

    public TargetSummary toSummary(Destination destination, Listing listing) {
        if (listing != null) {
            Destination parent = listing.getDestination();
            return new TargetSummary(TargetType.valueOf(listing.getType().name()), listing.getId(), listing.getName(),
                    parent.getCity(), parent.getRegion(), listing.getImageUrl(), parent.getId());
        }
        return new TargetSummary(TargetType.DESTINATION, destination.getId(), destination.getName(),
                destination.getCity(), destination.getRegion(), destination.getImageUrl(), destination.getId());
    }

    public DestinationSummary toDestinationSummary(Destination destination) {
        return new DestinationSummary(destination.getId(), destination.getName(), destination.getCity(),
                destination.getRegion());
    }
}
