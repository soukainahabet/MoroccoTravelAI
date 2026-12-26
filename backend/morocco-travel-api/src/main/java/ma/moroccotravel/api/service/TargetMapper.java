package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.DestinationSummary;
import ma.moroccotravel.api.dto.PriceUnit;
import ma.moroccotravel.api.dto.TargetSummary;
import ma.moroccotravel.api.dto.TargetType;
import ma.moroccotravel.api.entity.Accommodation;
import ma.moroccotravel.api.entity.Activity;
import ma.moroccotravel.api.entity.Destination;
import ma.moroccotravel.api.entity.Event;
import ma.moroccotravel.api.entity.Listing;
import ma.moroccotravel.api.entity.Restaurant;
import org.hibernate.Hibernate;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;

/** Résumés d'affichage d'une destination ou d'un service touristique (appelé dans une transaction). */
@Component
public class TargetMapper {

    public TargetSummary toSummary(Destination destination, Listing listing) {
        if (listing != null) {
            // Un service chargé paresseusement est un proxy de Listing : le prix est dans la sous-classe.
            Listing actual = (Listing) Hibernate.unproxy(listing);
            Destination parent = actual.getDestination();
            Price price = price(actual);
            return new TargetSummary(TargetType.valueOf(actual.getType().name()), actual.getId(), actual.getName(),
                    parent.getCity(), parent.getRegion(), actual.getImageUrl(), parent.getId(),
                    actual.getLatitude(), actual.getLongitude(), price.amount(), price.unit());
        }
        return new TargetSummary(TargetType.DESTINATION, destination.getId(), destination.getName(),
                destination.getCity(), destination.getRegion(), destination.getImageUrl(), destination.getId(),
                destination.getLatitude(), destination.getLongitude(), null, null);
    }

    public DestinationSummary toDestinationSummary(Destination destination) {
        return new DestinationSummary(destination.getId(), destination.getName(), destination.getCity(),
                destination.getRegion());
    }

    /** Prix publié et son unité ; unité nulle quand le prix n'est pas communiqué. */
    static Price price(Listing listing) {
        BigDecimal amount = switch (listing) {
            case Accommodation accommodation -> accommodation.getPricePerNight();
            case Restaurant restaurant -> restaurant.getAveragePrice();
            case Activity activity -> activity.getPrice();
            case Event event -> event.getPrice();
            default -> null;
        };
        if (amount == null) {
            return new Price(null, null);
        }
        return new Price(amount, listing instanceof Accommodation ? PriceUnit.PER_NIGHT : PriceUnit.PER_PERSON);
    }

    record Price(BigDecimal amount, PriceUnit unit) {
    }
}
