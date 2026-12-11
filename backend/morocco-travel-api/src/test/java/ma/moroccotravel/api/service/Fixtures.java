package ma.moroccotravel.api.service;

import ma.moroccotravel.api.entity.Accommodation;
import ma.moroccotravel.api.entity.AccommodationType;
import ma.moroccotravel.api.entity.Activity;
import ma.moroccotravel.api.entity.ActivityCategory;
import ma.moroccotravel.api.entity.Destination;
import ma.moroccotravel.api.entity.DestinationCategory;
import ma.moroccotravel.api.entity.Listing;
import ma.moroccotravel.api.entity.ListingStatus;
import ma.moroccotravel.api.entity.Restaurant;
import ma.moroccotravel.api.entity.User;

/** Entités en mémoire pour les tests unitaires (aucun accès base). */
final class Fixtures {

    private Fixtures() {
    }

    static Destination destination(Long id) {
        Destination destination = new Destination();
        destination.setId(id);
        destination.setName("Destination " + id);
        destination.setDescription("Description");
        destination.setCity("Marrakech");
        destination.setRegion("Marrakech-Safi");
        destination.setCategory(DestinationCategory.MEDINA);
        return destination;
    }

    static Accommodation accommodation(Long id) {
        Accommodation accommodation = new Accommodation();
        init(accommodation, id);
        accommodation.setAccommodationType(AccommodationType.RIAD);
        return accommodation;
    }

    static Activity activity(Long id) {
        Activity activity = new Activity();
        init(activity, id);
        activity.setActivityCategory(ActivityCategory.EXCURSION);
        return activity;
    }

    static Restaurant restaurant(Long id) {
        Restaurant restaurant = new Restaurant();
        init(restaurant, id);
        return restaurant;
    }

    static User user(Long id) {
        User user = new User();
        user.setId(id);
        user.setEmail("user" + id + "@example.ma");
        user.setFirstName("Amina");
        user.setLastName("Benali");
        return user;
    }

    private static void init(Listing listing, Long id) {
        listing.setId(id);
        listing.setName("Service " + id);
        listing.setDescription("Description");
        listing.setDestination(destination(1L));
        listing.setStatus(ListingStatus.ACTIVE);
    }
}
