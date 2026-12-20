package ma.moroccotravel.api.repository;

import ma.moroccotravel.api.TestDatabaseGuard;
import ma.moroccotravel.api.dto.PriceUnit;
import ma.moroccotravel.api.dto.TargetSummary;
import ma.moroccotravel.api.dto.TargetType;
import ma.moroccotravel.api.entity.Accommodation;
import ma.moroccotravel.api.entity.AccommodationType;
import ma.moroccotravel.api.entity.Activity;
import ma.moroccotravel.api.entity.ActivityCategory;
import ma.moroccotravel.api.entity.Destination;
import ma.moroccotravel.api.entity.DestinationCategory;
import ma.moroccotravel.api.entity.Event;
import ma.moroccotravel.api.entity.EventCategory;
import ma.moroccotravel.api.entity.Itinerary;
import ma.moroccotravel.api.entity.ItineraryItem;
import ma.moroccotravel.api.entity.Listing;
import ma.moroccotravel.api.entity.ListingStatus;
import ma.moroccotravel.api.entity.ListingType;
import ma.moroccotravel.api.entity.MealType;
import ma.moroccotravel.api.entity.Media;
import ma.moroccotravel.api.entity.MediaKind;
import ma.moroccotravel.api.entity.Notification;
import ma.moroccotravel.api.entity.NotificationType;
import ma.moroccotravel.api.entity.OpeningHours;
import ma.moroccotravel.api.entity.Reservation;
import ma.moroccotravel.api.entity.ReservationStatus;
import ma.moroccotravel.api.entity.Restaurant;
import ma.moroccotravel.api.entity.Review;
import ma.moroccotravel.api.entity.ReviewStatus;
import ma.moroccotravel.api.entity.TravelerProfile;
import ma.moroccotravel.api.entity.User;
import ma.moroccotravel.api.service.TargetMapper;
import org.hibernate.exception.ConstraintViolationException.ConstraintKind;
import org.hibernate.exception.ConstraintViolationException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.boot.jpa.test.autoconfigure.TestEntityManager;
import org.springframework.context.annotation.Import;
import org.springframework.core.io.ClassPathResource;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.test.context.ActiveProfiles;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Vérifie sur la vraie base MySQL de test le schéma posé par les migrations V4 à V11 et son mapping JPA :
 * héritage JOINED, horaires, contraintes d'unicité et de clés étrangères, cascades, requêtes.
 * Le démarrage du contexte prouve à lui seul que Flyway et la validation Hibernate (ddl-auto=validate) passent.
 * <p>
 * Sécurité des données : transaction annulée après chaque test (rollback), base morocco_travel_db_test uniquement
 * ({@link TestDatabaseGuard}), données isolées par une région et un email uniques.
 */
@DataJpaTest
@ActiveProfiles("test")
@Import(TestDatabaseGuard.class)
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
class CatalogIntegrationTest {

    private final String unique = UUID.randomUUID().toString();
    private final String region = "TEST-" + unique;

    @Autowired
    private TestEntityManager em;
    @Autowired
    private ListingRepository listingRepository;
    @Autowired
    private AccommodationRepository accommodationRepository;
    @Autowired
    private DestinationRepository destinationRepository;
    @Autowired
    private MediaRepository mediaRepository;
    @Autowired
    private ReviewRepository reviewRepository;
    @Autowired
    private ReservationRepository reservationRepository;
    @Autowired
    private NotificationRepository notificationRepository;
    @Autowired
    private ItineraryItemRepository itineraryItemRepository;
    @Autowired
    private ItineraryRepository itineraryRepository;

    private Destination destination;
    private User user;

    @BeforeEach
    void setUp() {
        destination = new Destination();
        destination.setName("Médina " + unique);
        destination.setDescription("Destination de test");
        destination.setCity("Marrakech");
        destination.setRegion(region);
        destination.setCategory(DestinationCategory.MEDINA);
        em.persist(destination);

        user = new User();
        user.setEmail("catalog-" + unique + "@example.ma");
        user.setPasswordHash("non-utilise");
        user.setFirstName("Test");
        user.setLastName("Catalogue");
        em.persist(user);
        em.flush();
    }

    private Accommodation accommodation(String name, ListingStatus status) {
        Accommodation accommodation = new Accommodation();
        accommodation.setDestination(destination);
        accommodation.setName(name);
        accommodation.setDescription("Hébergement de test");
        accommodation.setStatus(status);
        accommodation.setAccommodationType(AccommodationType.RIAD);
        accommodation.setStarRating(4);
        accommodation.setPricePerNight(new BigDecimal("850.50"));
        accommodation.setCheckInTime(LocalTime.of(14, 0));
        return em.persist(accommodation);
    }

    @Test
    void joinedInheritance_roundTrip_withOpeningHoursAndTypedColumns() {
        Restaurant restaurant = new Restaurant();
        restaurant.setDestination(destination);
        restaurant.setName("Dar Yacout");
        restaurant.setDescription("Cuisine marocaine");
        restaurant.setAveragePrice(new BigDecimal("400.00"));
        restaurant.getOpeningHours().add(new OpeningHours(DayOfWeek.MONDAY, LocalTime.of(19, 0), LocalTime.of(1, 0)));
        restaurant.getOpeningHours().add(new OpeningHours(DayOfWeek.MONDAY, LocalTime.of(12, 0), LocalTime.of(15, 0)));
        Long id = em.persistAndFlush(restaurant).getId();
        em.clear();

        Listing loaded = listingRepository.findWithDestinationById(id).orElseThrow();

        assertThat(loaded).isInstanceOf(Restaurant.class);
        assertThat(loaded.getType()).isEqualTo(ListingType.RESTAURANT);
        assertThat(loaded.getStatus()).isEqualTo(ListingStatus.ACTIVE);
        assertThat(loaded.getDestination().getRegion()).isEqualTo(region);
        assertThat(((Restaurant) loaded).getAveragePrice()).isEqualByComparingTo("400.00");
        assertThat(((Restaurant) loaded).getOpeningHours()).extracting(OpeningHours::getClosesAt)
                .containsExactlyInAnyOrder(LocalTime.of(1, 0), LocalTime.of(15, 0));
    }

    @Test
    void typedSearch_filtersOnDestinationRegion_activeStatus_andPrice() {
        accommodation("Riad Actif", ListingStatus.ACTIVE);
        accommodation("Riad Inactif", ListingStatus.INACTIVE);
        Accommodation expensive = accommodation("Palais", ListingStatus.ACTIVE);
        expensive.setPricePerNight(new BigDecimal("5000.00"));
        em.flush();
        em.clear();

        Specification<Accommodation> spec = Specification.allOf(List.of(
                ListingSpecifications.regionEquals(region.toLowerCase()),
                ListingSpecifications.isActive(),
                ListingSpecifications.attributeAtMost("pricePerNight", new BigDecimal("1000"))));
        Page<Accommodation> page = accommodationRepository.findAll(spec, PageRequest.of(0, 10, Sort.by("name")));

        assertThat(page.getContent()).extracting(Listing::getName).containsExactly("Riad Actif");
        assertThat(page.getContent().getFirst().getDestination().getCity()).isEqualTo("Marrakech");
    }

    @Test
    void nameSearch_treatsLikeWildcardsLiterally() {
        accommodation("Riad 100% Zen", ListingStatus.ACTIVE);
        accommodation("Riad 1000 Zen", ListingStatus.ACTIVE);
        em.flush();

        Specification<Accommodation> spec = Specification.allOf(List.of(
                ListingSpecifications.regionEquals(region), ListingSpecifications.nameContains("100%")));

        assertThat(accommodationRepository.findAll(spec, PageRequest.of(0, 10)).getContent())
                .extracting(Listing::getName).containsExactly("Riad 100% Zen");
    }

    @Test
    void duplicateCheck_isCaseInsensitive_perDestinationAndType() {
        Accommodation riad = accommodation("Riad Yasmine", ListingStatus.ACTIVE);
        em.flush();

        assertThat(listingRepository.existsDuplicate(destination.getId(), ListingType.ACCOMMODATION, "riad yasmine", null))
                .isTrue();
        assertThat(listingRepository.existsDuplicate(destination.getId(), ListingType.ACCOMMODATION, "riad yasmine",
                riad.getId())).isFalse();
        assertThat(listingRepository.existsDuplicate(destination.getId(), ListingType.RESTAURANT, "Riad Yasmine", null))
                .isFalse();
    }

    @Test
    void eventDates_checkConstraint_rejectsEndBeforeStart() {
        Event event = new Event();
        event.setDestination(destination);
        event.setName("Festival inversé");
        event.setDescription("Dates incohérentes");
        event.setEventCategory(EventCategory.FESTIVAL);
        event.setStartDate(LocalDate.of(2027, 6, 20));
        event.setEndDate(LocalDate.of(2027, 6, 19));

        // Id IDENTITY : Hibernate exécute les INSERT (listings puis events) dès persist(), pas au flush. L'insertion
        // passe donc par le dépôt Spring Data, dont le proxy traduit l'exception Hibernate (MySQL 3819 → CHECK).
        assertThatThrownBy(() -> listingRepository.saveAndFlush(event))
                .isInstanceOf(DataIntegrityViolationException.class)
                .cause()
                .isInstanceOfSatisfying(ConstraintViolationException.class, violation -> {
                    assertThat(violation.getKind()).isEqualTo(ConstraintKind.CHECK);
                    assertThat(violation.getConstraintName()).isEqualTo("chk_event_dates");
                });
    }

    @Test
    void reviews_statsCountVisibleOnly_andOneReviewPerUserAndTarget() {
        Accommodation riad = accommodation("Riad Noté", ListingStatus.ACTIVE);
        review(riad, 4, ReviewStatus.VISIBLE, user);
        review(riad, 1, ReviewStatus.HIDDEN, otherUser("b"));
        review(riad, 5, ReviewStatus.VISIBLE, otherUser("c"));
        em.flush();

        RatingStats stats = reviewRepository.statsForListing(riad.getId());
        assertThat(stats.count()).isEqualTo(2);
        assertThat(stats.average()).isEqualTo(4.5);
        assertThat(reviewRepository.existsByUserIdAndListingId(user.getId(), riad.getId())).isTrue();

        // Second avis du même auteur sur le même service. Id IDENTITY : l'INSERT part dès persist() ; l'insertion
        // passe donc par le dépôt (traduction Spring) à l'intérieur de l'assertion. Dernière opération du test :
        // la transaction, marquée rollback-only, est annulée à la fin du test.
        Review duplicate = newReview(riad, 3, ReviewStatus.VISIBLE, user);
        assertThatThrownBy(() -> reviewRepository.saveAndFlush(duplicate))
                .isInstanceOf(DataIntegrityViolationException.class)
                .cause()
                .isInstanceOfSatisfying(ConstraintViolationException.class, violation -> {
                    assertThat(violation.getKind()).isEqualTo(ConstraintKind.UNIQUE);
                    // MySQL ≥ 8.0.19 préfixe le nom de la clé par la table dans le message 1062
                    assertThat(violation.getConstraintName())
                            .isIn("uk_review_user_listing", "reviews.uk_review_user_listing");
                });
    }

    @Test
    void deletingListing_cascadesMedia_butDestinationWithListingsCannotBeDeleted() {
        Accommodation riad = accommodation("Riad Média", ListingStatus.ACTIVE);
        Media media = new Media();
        media.setListing(riad);
        media.setMediaType(MediaKind.IMAGE);
        media.setUrl("https://img.example.com/riad.jpg");
        media.setPosition(0);
        em.persist(media);
        Accommodation kept = accommodation("Riad Conservé", ListingStatus.ACTIVE);
        em.flush();
        em.clear();

        listingRepository.delete(listingRepository.findById(riad.getId()).orElseThrow());
        listingRepository.flush();
        assertThat(mediaRepository.countByListingId(riad.getId())).isZero();
        assertThat(listingRepository.findById(kept.getId())).isPresent();

        destinationRepository.delete(destinationRepository.findById(destination.getId()).orElseThrow());
        assertThatThrownBy(() -> destinationRepository.flush()).isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void reservations_activeDuplicateQuery_lock_andAdminFilter() {
        Accommodation riad = accommodation("Riad Réservé", ListingStatus.ACTIVE);
        Reservation reservation = new Reservation();
        reservation.setUser(user);
        reservation.setListing(riad);
        reservation.setStartDate(LocalDate.of(2027, 1, 10));
        reservation.setEndDate(LocalDate.of(2027, 1, 12));
        reservation.setGuests(2);
        em.persistAndFlush(reservation);

        EnumSet<ReservationStatus> active = EnumSet.of(ReservationStatus.PENDING, ReservationStatus.CONFIRMED);
        assertThat(reservationRepository.existsByUserIdAndListingIdAndStartDateAndStatusIn(
                user.getId(), riad.getId(), LocalDate.of(2027, 1, 10), active)).isTrue();
        assertThat(reservationRepository.findForUpdate(reservation.getId())).isPresent();
        assertThat(reservationRepository.findForAdmin(ReservationStatus.PENDING, riad.getId(), PageRequest.of(0, 10))
                .getContent()).extracting(Reservation::getId).containsExactly(reservation.getId());
        assertThat(reservationRepository.existsByListingId(riad.getId())).isTrue();
    }

    @Test
    void notifications_markAllAsRead_onlyForTheirOwner() {
        User other = otherUser("n");
        notification(user);
        notification(user);
        Notification othersNotification = notification(other);
        em.flush();

        assertThat(notificationRepository.markAllAsRead(user.getId(), Instant.parse("2026-12-10T12:00:00Z")))
                .isEqualTo(2);
        assertThat(notificationRepository.countByUserIdAndReadAtIsNull(user.getId())).isZero();
        assertThat(notificationRepository.findByIdAndUserId(othersNotification.getId(), other.getId())
                .orElseThrow().getReadAt()).isNull();
    }

    @Test
    void itineraryItems_areReturnedInPositionOrder_withTheirTargets() {
        Accommodation riad = accommodation("Riad Étape", ListingStatus.ACTIVE);
        Itinerary itinerary = new Itinerary();
        itinerary.setUser(user);
        itinerary.setTitle("Circuit");
        em.persist(itinerary);
        item(itinerary, 1, riad, null);
        item(itinerary, 0, null, destination);
        em.flush();
        em.clear();

        List<ItineraryItem> items = itineraryItemRepository.findByItineraryIdOrderByPositionAscIdAsc(itinerary.getId());

        assertThat(items).extracting(ItineraryItem::getPosition).containsExactly(0, 1);
        assertThat(items.getFirst().getDestination().getName()).isEqualTo(destination.getName());
        assertThat(items.get(1).getListing().getName()).isEqualTo("Riad Étape");
    }

    // ---------- Planificateur de voyage (V11) ----------

    @Test
    void plannerFields_roundTrip_andTargetSummaryReadsPriceThroughTheLazyProxy() {
        Restaurant restaurant = restaurant("Dar Test");
        Itinerary itinerary = new Itinerary();
        itinerary.setUser(user);
        itinerary.setTitle("Séjour");
        itinerary.setStartDate(LocalDate.of(2027, 4, 3));
        itinerary.setEndDate(LocalDate.of(2027, 4, 5));
        itinerary.setTravelerProfile(TravelerProfile.FAMILY);
        itinerary.setTravelerCount(4);
        itinerary.setBudget(new BigDecimal("6000.50"));
        itinerary.setMainDestination(destination);
        itinerary.getPreferences().addAll(Set.of(ActivityCategory.NATURE, ActivityCategory.MUSEUM));
        em.persist(itinerary);
        ItineraryItem lunch = item(itinerary, 0, restaurant, null);
        lunch.setStartTime(LocalTime.of(12, 30));
        lunch.setMealType(MealType.LUNCH);
        em.flush();
        em.clear();

        Itinerary loaded = em.find(Itinerary.class, itinerary.getId());
        assertThat(loaded.getTravelerProfile()).isEqualTo(TravelerProfile.FAMILY);
        assertThat(loaded.getTravelerCount()).isEqualTo(4);
        assertThat(loaded.getBudget()).isEqualByComparingTo("6000.50");
        assertThat(loaded.getMainDestination().getId()).isEqualTo(destination.getId());
        assertThat(loaded.getPreferences()).containsExactlyInAnyOrder(ActivityCategory.NATURE, ActivityCategory.MUSEUM);

        // Chargé sans graphe : le service est un proxy de Listing, le prix est dans la sous-classe Restaurant.
        ItineraryItem item = em.find(ItineraryItem.class, lunch.getId());
        assertThat(item.getStartTime()).isEqualTo(LocalTime.of(12, 30));
        assertThat(item.getMealType()).isEqualTo(MealType.LUNCH);
        TargetSummary target = new TargetMapper().toSummary(item.getDestination(), item.getListing());
        assertThat(target.type()).isEqualTo(TargetType.RESTAURANT);
        assertThat(target.price()).isEqualByComparingTo("180");
        assertThat(target.priceUnit()).isEqualTo(PriceUnit.PER_PERSON);
        assertThat(target.latitude()).isEqualTo(31.51);
    }

    @Test
    void plannerFields_checkConstraint_rejectsTooManyTravelers() {
        Itinerary itinerary = new Itinerary();
        itinerary.setUser(user);
        itinerary.setTitle("Groupe");
        itinerary.setTravelerCount(25);

        assertThatThrownBy(() -> itineraryRepository.saveAndFlush(itinerary))
                .isInstanceOf(DataIntegrityViolationException.class)
                .cause()
                .isInstanceOfSatisfying(ConstraintViolationException.class, violation -> {
                    assertThat(violation.getKind()).isEqualTo(ConstraintKind.CHECK);
                    assertThat(violation.getConstraintName()).isEqualTo("chk_itinerary_traveler_count");
                });
    }

    @Test
    void deletingTheMainDestination_keepsTheItinerary() {
        Destination other = new Destination();
        other.setName("Autre " + unique);
        other.setDescription("À supprimer");
        other.setCity("Fès");
        other.setRegion(region);
        other.setCategory(DestinationCategory.CITY);
        em.persist(other);
        Itinerary itinerary = new Itinerary();
        itinerary.setUser(user);
        itinerary.setTitle("Séjour");
        itinerary.setMainDestination(other);
        em.persist(itinerary);
        em.flush();

        em.getEntityManager().createNativeQuery("DELETE FROM destinations WHERE id = :id")
                .setParameter("id", other.getId())
                .executeUpdate();
        em.clear();

        assertThat(em.find(Itinerary.class, itinerary.getId()).getMainDestination()).isNull();
    }

    /**
     * Reprise V11 des métadonnées provisoires du frontend : la section 4 du script est rejouée (idempotente)
     * sur des données au format `[mt-planner]` / `[mt]` ; les textes d'origine ne sont pas modifiés.
     */
    @Test
    void v11Backfill_recoversValidLegacyBlocks_ignoresInvalidOnes_andKeepsTheTexts() throws IOException {
        Restaurant restaurant = restaurant("Dar Reprise");
        Activity activity = new Activity();
        activity.setDestination(destination);
        activity.setName("Balade Reprise");
        activity.setDescription("Activité de test");
        activity.setActivityCategory(ActivityCategory.NATURE);
        em.persist(activity);

        String legacy = "Vacances\n\n[mt-planner]{\"v\":1,\"p\":\"FAMILY\",\"n\":4,\"b\":6000,\"d\":%d,\"pr\":[\"NATURE\",\"MUSEUM\",\"BAD\"]}"
                .formatted(destination.getId());
        Itinerary recovered = legacyItinerary(legacy);
        Itinerary broken = legacyItinerary("Texte [mt-planner]{oops");
        Itinerary inconsistent = legacyItinerary("[mt-planner]{\"v\":1,\"p\":\"ALIEN\",\"n\":50,\"b\":-3,\"d\":999999999,\"pr\":\"NATURE\"}");
        Itinerary plain = legacyItinerary("Un itinéraire ordinaire");

        String lunchNotes = "[mt]{\"k\":\"restaurant\",\"t\":\"12:30\",\"m\":\"LUNCH\"}\nTerrasse";
        ItineraryItem lunch = item(recovered, 0, restaurant, null);
        lunch.setNotes(lunchNotes);
        ItineraryItem walk = item(recovered, 1, activity, null);
        walk.setNotes("[mt]{\"k\":\"activity\",\"t\":\"09:30\",\"m\":\"LUNCH\"}");
        ItineraryItem visit = item(recovered, 2, null, destination);
        visit.setNotes("[mt]{\"t\":\"25:00\"}");
        ItineraryItem note = item(recovered, 3, null, destination);
        note.setNotes("Note libre");
        em.flush();

        runV11Backfill();
        runV11Backfill(); // idempotente
        em.clear();

        Itinerary loaded = em.find(Itinerary.class, recovered.getId());
        assertThat(loaded.getTravelerProfile()).isEqualTo(TravelerProfile.FAMILY);
        assertThat(loaded.getTravelerCount()).isEqualTo(4);
        assertThat(loaded.getBudget()).isEqualByComparingTo("6000");
        assertThat(loaded.getMainDestination().getId()).isEqualTo(destination.getId());
        assertThat(loaded.getPreferences()).containsExactlyInAnyOrder(ActivityCategory.NATURE, ActivityCategory.MUSEUM);
        assertThat(loaded.getDescription()).isEqualTo(legacy);

        for (Itinerary untouched : List.of(broken, inconsistent, plain)) {
            Itinerary other = em.find(Itinerary.class, untouched.getId());
            assertThat(other.getTravelerProfile()).isNull();
            assertThat(other.getTravelerCount()).isNull();
            assertThat(other.getBudget()).isNull();
            assertThat(other.getMainDestination()).isNull();
            assertThat(other.getPreferences()).isEmpty();
            assertThat(other.getDescription()).isEqualTo(untouched.getDescription());
        }

        assertThat(em.find(ItineraryItem.class, lunch.getId()))
                .extracting(ItineraryItem::getStartTime, ItineraryItem::getMealType, ItineraryItem::getNotes)
                .containsExactly(LocalTime.of(12, 30), MealType.LUNCH, lunchNotes);
        assertThat(em.find(ItineraryItem.class, walk.getId()))
                .extracting(ItineraryItem::getStartTime, ItineraryItem::getMealType)
                .containsExactly(LocalTime.of(9, 30), null);
        assertThat(em.find(ItineraryItem.class, visit.getId()).getStartTime()).isNull();
        assertThat(em.find(ItineraryItem.class, note.getId()))
                .extracting(ItineraryItem::getStartTime, ItineraryItem::getNotes)
                .containsExactly(null, "Note libre");
    }

    private Itinerary legacyItinerary(String description) {
        Itinerary itinerary = new Itinerary();
        itinerary.setUser(user);
        itinerary.setTitle("Ancien format");
        itinerary.setDescription(description);
        return em.persist(itinerary);
    }

    /** Rejoue la section 4 (reprise) de V11 ; les sections 1 à 3 (schéma) sont déjà appliquées par Flyway. */
    private void runV11Backfill() throws IOException {
        String script = new ClassPathResource("db/migration/V11__add_travel_planner_fields.sql")
                .getContentAsString(StandardCharsets.UTF_8);
        String backfill = script.substring(script.indexOf("-- 4. Reprise"));
        for (String statement : backfill.split(";\\s*\\n")) {
            String sql = statement.lines()
                    .filter(line -> !line.stripLeading().startsWith("--"))
                    .collect(Collectors.joining("\n"))
                    .strip();
            if (!sql.isEmpty()) {
                em.getEntityManager().createNativeQuery(sql).executeUpdate();
            }
        }
    }

    private Restaurant restaurant(String name) {
        Restaurant restaurant = new Restaurant();
        restaurant.setDestination(destination);
        restaurant.setName(name);
        restaurant.setDescription("Restaurant de test");
        restaurant.setAveragePrice(new BigDecimal("180.00"));
        restaurant.setLatitude(31.51);
        restaurant.setLongitude(-9.77);
        return em.persist(restaurant);
    }

    // ---------- Données ----------

    private User otherUser(String suffix) {
        User other = new User();
        other.setEmail("catalog-" + suffix + "-" + unique + "@example.ma");
        other.setPasswordHash("non-utilise");
        other.setFirstName("Autre");
        other.setLastName("Utilisateur");
        return em.persist(other);
    }

    private void review(Listing listing, int rating, ReviewStatus status, User author) {
        em.persist(newReview(listing, rating, status, author));
    }

    /** Avis non persisté (l'appelant choisit comment et où l'insérer). */
    private static Review newReview(Listing listing, int rating, ReviewStatus status, User author) {
        Review review = new Review();
        review.setUser(author);
        review.setListing(listing);
        review.setRating(rating);
        review.setStatus(status);
        return review;
    }

    private Notification notification(User recipient) {
        Notification notification = new Notification();
        notification.setUser(recipient);
        notification.setType(NotificationType.RESERVATION_CONFIRMED);
        notification.setTitle("Réservation confirmée");
        notification.setMessage("Message de test");
        return em.persist(notification);
    }

    private ItineraryItem item(Itinerary itinerary, int position, Listing listing, Destination target) {
        ItineraryItem item = new ItineraryItem();
        item.setItinerary(itinerary);
        item.setPosition(position);
        item.setListing(listing);
        item.setDestination(target);
        return em.persist(item);
    }
}
