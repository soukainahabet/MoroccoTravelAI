package ma.moroccotravel.api.repository;

import ma.moroccotravel.api.TestDatabaseGuard;
import ma.moroccotravel.api.ai.AiProperties;
import ma.moroccotravel.api.ai.TravelPlanGenerator;
import ma.moroccotravel.api.dto.AssistantEstimateRequest;
import ma.moroccotravel.api.dto.AssistantPlanRequest;
import ma.moroccotravel.api.dto.AssistantPlanResponse;
import ma.moroccotravel.api.dto.AssistantSaveRequest;
import ma.moroccotravel.api.dto.ItineraryItemRequest;
import ma.moroccotravel.api.dto.ItineraryItemResponse;
import ma.moroccotravel.api.dto.ItineraryRequest;
import ma.moroccotravel.api.dto.ItineraryResponse;
import ma.moroccotravel.api.dto.PriceUnit;
import ma.moroccotravel.api.dto.TargetSummary;
import ma.moroccotravel.api.dto.TargetType;
import ma.moroccotravel.api.entity.Accommodation;
import ma.moroccotravel.api.entity.AccommodationType;
import ma.moroccotravel.api.entity.Activity;
import ma.moroccotravel.api.entity.ActivityCategory;
import ma.moroccotravel.api.entity.CurrencyCode;
import ma.moroccotravel.api.entity.Destination;
import ma.moroccotravel.api.entity.DestinationCategory;
import ma.moroccotravel.api.entity.Event;
import ma.moroccotravel.api.entity.EventCategory;
import ma.moroccotravel.api.entity.Itinerary;
import ma.moroccotravel.api.entity.ItineraryItem;
import ma.moroccotravel.api.entity.ItineraryStop;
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
import ma.moroccotravel.api.entity.ReviewSentiment;
import ma.moroccotravel.api.entity.ReviewStatus;
import ma.moroccotravel.api.entity.Standing;
import ma.moroccotravel.api.entity.TravelTheme;
import ma.moroccotravel.api.entity.TravelerProfile;
import ma.moroccotravel.api.entity.User;
import ma.moroccotravel.api.exception.OperationNotAllowedException;
import ma.moroccotravel.api.service.AssistantCatalogLoader;
import ma.moroccotravel.api.service.AssistantRateLimiter;
import ma.moroccotravel.api.service.AssistantService;
import ma.moroccotravel.api.service.DestinationMapper;
import ma.moroccotravel.api.service.DestinationService;
import ma.moroccotravel.api.service.ExchangeRateService;
import ma.moroccotravel.api.service.ItineraryCommandService;
import ma.moroccotravel.api.service.ItineraryService;
import ma.moroccotravel.api.service.TargetMapper;
import ma.moroccotravel.api.service.TargetResolver;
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
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneOffset;
import java.util.EnumSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;

/**
 * Vérifie sur la vraie base MySQL de test le schéma posé par les migrations V4 à V13 et son mapping JPA :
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
    @Autowired
    private EventRepository eventRepository;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private ActivityRepository activityRepository;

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

    // ---------- Sentiment des avis (V13) et monuments du catalogue ----------

    private Review commentedReview(Listing listing, ReviewStatus status, User author, String comment) {
        Review review = newReview(listing, 4, status, author);
        review.setComment(comment);
        return em.persist(review);
    }

    @Test
    void reviewSentiment_V13_isSavedOnlyForTheAnalyzedComment_once_withoutTouchingUpdatedAt() {
        Accommodation riad = accommodation("Riad Sentiment", ListingStatus.ACTIVE);
        Review commented = commentedReview(riad, ReviewStatus.VISIBLE, user, "Accueil chaleureux");
        Review silent = commentedReview(riad, ReviewStatus.VISIBLE, otherUser("s"), null);
        em.flush();
        Instant updatedAt = em.find(Review.class, commented.getId()).getUpdatedAt();
        em.clear();

        List<Long> pending = reviewRepository.findPendingSentiment(PageRequest.of(0, 10_000)).stream()
                .map(Review::getId).toList();
        assertThat(pending).contains(commented.getId()).doesNotContain(silent.getId());
        assertThat(reviewRepository.countPendingSentiment()).isGreaterThanOrEqualTo(1);

        Instant analyzedAt = Instant.parse("2026-12-22T10:00:00Z");
        // Commentaire modifié entre-temps : résultat périmé ignoré.
        assertThat(reviewRepository.saveSentiment(commented.getId(), "Autre texte", ReviewSentiment.NEGATIVE,
                "sentiment-model", analyzedAt)).isZero();
        assertThat(reviewRepository.saveSentiment(commented.getId(), "Accueil chaleureux", ReviewSentiment.POSITIVE,
                "sentiment-model", analyzedAt)).isEqualTo(1);
        // Déjà analysé : aucune seconde écriture.
        assertThat(reviewRepository.saveSentiment(commented.getId(), "Accueil chaleureux", ReviewSentiment.NEUTRAL,
                "autre-model", analyzedAt)).isZero();
        em.clear();

        Review stored = em.find(Review.class, commented.getId());
        assertThat(stored.getSentiment()).isEqualTo(ReviewSentiment.POSITIVE);
        assertThat(stored.getSentimentModel()).isEqualTo("sentiment-model");
        assertThat(stored.getSentimentAnalyzedAt()).isEqualTo(analyzedAt);
        assertThat(stored.getUpdatedAt()).isEqualTo(updatedAt);
        assertThat(reviewRepository.findPendingSentiment(PageRequest.of(0, 10_000))).extracting(Review::getId)
                .doesNotContain(commented.getId());
    }

    @Test
    void adminReviews_filterBySentiment_andStatus() {
        Accommodation riad = accommodation("Riad Filtre", ListingStatus.ACTIVE);
        Review negative = commentedReview(riad, ReviewStatus.VISIBLE, user, "Très bruyant");
        Review negativeHidden = commentedReview(riad, ReviewStatus.HIDDEN, otherUser("h"), "Sale");
        Review positive = commentedReview(riad, ReviewStatus.VISIBLE, otherUser("p"), "Parfait");
        em.flush();
        reviewRepository.saveSentiment(negative.getId(), "Très bruyant", ReviewSentiment.NEGATIVE, "m", Instant.now());
        reviewRepository.saveSentiment(negativeHidden.getId(), "Sale", ReviewSentiment.NEGATIVE, "m", Instant.now());
        reviewRepository.saveSentiment(positive.getId(), "Parfait", ReviewSentiment.POSITIVE, "m", Instant.now());
        em.clear();
        List<Long> ours = List.of(negative.getId(), negativeHidden.getId(), positive.getId());

        List<Long> negatives = reviewRepository.findForAdmin(null, ReviewSentiment.NEGATIVE, PageRequest.of(0, 10_000))
                .map(Review::getId).filter(ours::contains).toList();
        List<Long> visibleNegatives = reviewRepository.findForAdmin(ReviewStatus.VISIBLE, ReviewSentiment.NEGATIVE,
                PageRequest.of(0, 10_000)).map(Review::getId).filter(ours::contains).toList();
        List<Long> all = reviewRepository.findForAdmin(null, null, PageRequest.of(0, 10_000))
                .map(Review::getId).filter(ours::contains).toList();

        assertThat(negatives).containsExactlyInAnyOrder(negative.getId(), negativeHidden.getId());
        assertThat(visibleNegatives).containsExactly(negative.getId());
        assertThat(all).containsExactlyInAnyOrderElementsOf(ours);
    }

    @Test
    void landmarks_onlyActiveMonumentsAndCulturalSites_withTheirDestination() {
        Activity monument = activityOfCategory("Koutoubia", ActivityCategory.MONUMENT, ListingStatus.ACTIVE);
        Activity site = activityOfCategory("Palais Bahia", ActivityCategory.CULTURAL_SITE, ListingStatus.ACTIVE);
        activityOfCategory("Monument fermé", ActivityCategory.MONUMENT, ListingStatus.INACTIVE);
        activityOfCategory("Excursion", ActivityCategory.EXCURSION, ListingStatus.ACTIVE);
        em.flush();
        em.clear();

        List<Activity> found = activityRepository.findLandmarks(ListingStatus.ACTIVE,
                        EnumSet.of(ActivityCategory.MONUMENT, ActivityCategory.CULTURAL_SITE), PageRequest.of(0, 10_000))
                .stream().filter(a -> region.equals(a.getDestination().getRegion())).toList();

        assertThat(found).extracting(Activity::getId).containsExactly(monument.getId(), site.getId());
        assertThat(found).extracting(a -> a.getDestination().getName()).containsOnly(destination.getName());
    }

    private Activity activityOfCategory(String name, ActivityCategory category, ListingStatus status) {
        Activity activity = new Activity();
        activity.setDestination(destination);
        activity.setName(name + " " + unique);
        activity.setDescription("Activité de test");
        activity.setActivityCategory(category);
        activity.setStatus(status);
        return em.persist(activity);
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

    // ---------- Lieux à proximité (V12 non requise : requêtes sur les colonnes existantes) ----------

    /** Rectangle de test autour de Figuig ; les résultats sont en plus filtrés par la région unique du test. */
    private static final double MIN_LAT = 32.0;
    private static final double MAX_LAT = 32.2;
    private static final double MIN_LON = -1.4;
    private static final double MAX_LON = -1.1;

    private <L extends Listing> L at(L listing, String name, ListingStatus status, Double latitude, Double longitude) {
        listing.setDestination(destination);
        listing.setName(name);
        listing.setDescription("Lieu de test");
        listing.setStatus(status);
        listing.setLatitude(latitude);
        listing.setLongitude(longitude);
        return listing;
    }

    private <T> List<T> ofThisTest(List<T> places, java.util.function.Function<T, String> regionOf) {
        return places.stream().filter(p -> region.equals(regionOf.apply(p))).toList();
    }

    @Test
    void nearby_destinationsInBox_requireCoordinatesInsideTheBox() {
        Destination inside = new Destination();
        inside.setName("Figuig " + unique);
        inside.setDescription("Oasis");
        inside.setCity("Figuig");
        inside.setRegion(region);
        inside.setCategory(DestinationCategory.NATURE);
        inside.setLatitude(32.11);
        inside.setLongitude(-1.23);
        em.persist(inside);
        Destination outside = new Destination();
        outside.setName("Oujda " + unique);
        outside.setDescription("Ville");
        outside.setCity("Oujda");
        outside.setRegion(region);
        outside.setCategory(DestinationCategory.CITY);
        outside.setLatitude(34.68);
        outside.setLongitude(-1.91);
        em.persist(outside);
        em.flush();
        em.clear();

        // La destination du setUp n'a pas de coordonnées : exclue par le BETWEEN (NULL).
        List<Destination> found = ofThisTest(destinationRepository.findInBox(MIN_LAT, MAX_LAT, MIN_LON, MAX_LON,
                PageRequest.of(0, 500)), Destination::getRegion);

        assertThat(found).extracting(Destination::getName).containsExactly("Figuig " + unique);
    }

    @Test
    void nearby_listingsInBox_keepActiveRequestedTypesWithCoordinates_andFetchTheDestination() {
        Accommodation active = at(new Accommodation(), "Ksar actif", ListingStatus.ACTIVE, 32.10, -1.22);
        active.setAccommodationType(AccommodationType.GUEST_HOUSE);
        em.persist(active);
        Accommodation hidden = at(new Accommodation(), "Ksar inactif", ListingStatus.INACTIVE, 32.10, -1.22);
        hidden.setAccommodationType(AccommodationType.GUEST_HOUSE);
        em.persist(hidden);
        Accommodation noGps = at(new Accommodation(), "Ksar sans GPS", ListingStatus.ACTIVE, null, null);
        noGps.setAccommodationType(AccommodationType.GUEST_HOUSE);
        em.persist(noGps);
        Accommodation far = at(new Accommodation(), "Ksar lointain", ListingStatus.ACTIVE, 31.00, -4.00);
        far.setAccommodationType(AccommodationType.GUEST_HOUSE);
        em.persist(far);
        Restaurant restaurant = at(new Restaurant(), "Table de l'oasis", ListingStatus.ACTIVE, 32.12, -1.24);
        restaurant.setAveragePrice(new BigDecimal("120.00"));
        em.persist(restaurant);
        Activity activity = at(new Activity(), "Palmeraie", ListingStatus.ACTIVE, 32.11, -1.23);
        activity.setActivityCategory(ActivityCategory.NATURE);
        em.persist(activity);
        em.flush();
        em.clear();

        List<Listing> found = ofThisTest(listingRepository.findInBox(ListingStatus.ACTIVE,
                EnumSet.of(ListingType.ACCOMMODATION, ListingType.ACTIVITY), MIN_LAT, MAX_LAT, MIN_LON, MAX_LON,
                PageRequest.of(0, 500)), l -> l.getDestination().getRegion());

        assertThat(found).extracting(Listing::getName).containsExactly("Ksar actif", "Palmeraie");
        assertThat(found.get(0)).isInstanceOf(Accommodation.class);
        assertThat(((Accommodation) found.get(0)).getAccommodationType()).isEqualTo(AccommodationType.GUEST_HOUSE);
        assertThat(found.get(1)).isInstanceOf(Activity.class);
        assertThat(found.get(0).getDestination().getCity()).isEqualTo("Marrakech");
    }

    @Test
    void nearby_upcomingEventsInBox_excludeEndedAndInactiveEvents() {
        LocalDate today = LocalDate.of(2027, 3, 10);
        Event ongoing = at(new Event(), "Fête des dattes", ListingStatus.ACTIVE, 32.11, -1.23);
        ongoing.setEventCategory(EventCategory.FESTIVAL);
        ongoing.setStartDate(today.minusDays(2));
        ongoing.setEndDate(today);
        em.persist(ongoing);
        Event ended = at(new Event(), "Fête passée", ListingStatus.ACTIVE, 32.11, -1.23);
        ended.setEventCategory(EventCategory.FESTIVAL);
        ended.setStartDate(today.minusDays(5));
        ended.setEndDate(today.minusDays(1));
        em.persist(ended);
        Event inactive = at(new Event(), "Fête masquée", ListingStatus.INACTIVE, 32.11, -1.23);
        inactive.setEventCategory(EventCategory.FESTIVAL);
        inactive.setStartDate(today);
        inactive.setEndDate(today.plusDays(1));
        em.persist(inactive);
        em.flush();
        em.clear();

        List<Event> found = ofThisTest(eventRepository.findUpcomingInBox(ListingStatus.ACTIVE, today, MIN_LAT,
                MAX_LAT, MIN_LON, MAX_LON, PageRequest.of(0, 500)), e -> e.getDestination().getRegion());

        assertThat(found).extracting(Event::getName).containsExactly("Fête des dattes");
        assertThat(found.getFirst().getEventCategory()).isEqualTo(EventCategory.FESTIVAL);
    }

    // ---------- V12 : devise, standing, thème, taux, étapes facultatives ----------

    /**
     * Service réel sur les dépôts réels (sans proxy : la transaction du test l'englobe). Il ne lit aucun taux (E-3) :
     * création et modification passent par {@link #commands}, avec des taux simulés : aucun appel réseau ;
     * 1 MAD = 0,090582 EUR (taux réel du 20 décembre 2026). L'absence de transaction pendant la lecture du taux est
     * vérifiée avec les vrais proxys par {@code ItineraryTransactionBoundaryTest}.
     */
    private ItineraryService itineraryService() {
        return new ItineraryService(itineraryRepository, itineraryItemRepository, userRepository,
                new TargetResolver(destinationRepository, listingRepository), new TargetMapper());
    }

    /** Création et modification comme le contrôleur : taux éventuel obtenu entre deux essais (E-3). */
    private static ItineraryCommandService commands(ItineraryService service) {
        return new ItineraryCommandService(service, exchangeRates());
    }

    private static ExchangeRateService exchangeRates() {
        ExchangeRateService exchangeRates = mock(ExchangeRateService.class);
        lenient().when(exchangeRates.currentRate(CurrencyCode.EUR)).thenReturn(new ExchangeRateService.Snapshot(
                CurrencyCode.EUR, new BigDecimal("0.090582"), LocalDate.of(2026, 12, 20), ExchangeRateService.SOURCE));
        return exchangeRates;
    }

    private Destination otherDestination(String name) {
        Destination other = new Destination();
        other.setName(name + " " + unique);
        other.setDescription("Étape");
        other.setCity(name);
        other.setRegion(region);
        other.setCategory(DestinationCategory.CITY);
        return em.persist(other);
    }

    private ItineraryRequest stopsRequest(String title, LocalDate start, LocalDate end, List<Long> stops) {
        return new ItineraryRequest(title, null, start, end, null, null, null, destination.getId(), null, null, null,
                null, stops);
    }

    private Number stopCount(Long itineraryId) {
        return (Number) em.getEntityManager()
                .createNativeQuery("SELECT COUNT(*) FROM itinerary_stops WHERE itinerary_id = :id")
                .setParameter("id", itineraryId)
                .getSingleResult();
    }

    /**
     * Phase 4 P0 : un plan de l'assistant revérifié sur le vrai catalogue, puis enregistré en lot (une écriture),
     * donne exactement le même budget une fois relu depuis MySQL (même règle des nuits, même 40/30/30).
     */
    @Test
    void assistantPlan_savedInOneBatch_hasExactlyTheBudgetEstimatedBeforeSaving() {
        Accommodation riad = accommodation("Riad assistant", ListingStatus.ACTIVE);
        Restaurant restaurant = new Restaurant();
        restaurant.setDestination(destination);
        restaurant.setName("Table assistant");
        restaurant.setDescription("Cuisine marocaine");
        restaurant.setAveragePrice(new BigDecimal("400.00"));
        em.persistAndFlush(restaurant);
        ItineraryService itineraries = itineraryService();
        AssistantService assistant = new AssistantService(mock(TravelPlanGenerator.class),
                new AssistantCatalogLoader(new AiProperties(true, "", "claude-opus-5-5", "medium", 16000,
                        Duration.ofSeconds(120), 150), destinationRepository, listingRepository),
                itineraries, mock(AssistantRateLimiter.class), mock(ExchangeRateService.class),
                Clock.fixed(Instant.parse("2026-12-20T10:00:00Z"), ZoneOffset.UTC));
        LocalDate start = LocalDate.of(2027, 3, 1);
        BigDecimal budget = new BigDecimal("6000");
        AssistantPlanRequest parameters = new AssistantPlanRequest(destination.getId(), start, 3,
                TravelerProfile.COUPLE, 2, budget, null, null, null, null, null);
        // Riad le jour 1 (2 nuits) et de nouveau le dernier jour (aucune nuit).
        AssistantPlanResponse estimate = assistant.estimate(new AssistantEstimateRequest(parameters, "", "", List.of(
                new AssistantEstimateRequest.Day(1, "Arrivée", List.of(
                        new AssistantEstimateRequest.Step(riad.getId(), LocalTime.of(15, 0), 60, null, null),
                        new AssistantEstimateRequest.Step(restaurant.getId(), LocalTime.of(20, 0), 90, MealType.DINNER, null))),
                new AssistantEstimateRequest.Day(2, "Médina", List.of(
                        new AssistantEstimateRequest.Step(restaurant.getId(), LocalTime.of(13, 0), 60, MealType.LUNCH, null))),
                new AssistantEstimateRequest.Day(3, "Départ", List.of(
                        new AssistantEstimateRequest.Step(riad.getId(), LocalTime.of(10, 0), 30, null, null))))));
        // 2 nuits × 850,50 + 2 repas × 400 × 2 voyageurs.
        assertThat(estimate.estimatedTotal()).isEqualByComparingTo("3301.00");

        List<ItineraryItemRequest> items = List.of(
                new ItineraryItemRequest(null, riad.getId(), start, LocalTime.of(15, 0), 60, null, null),
                new ItineraryItemRequest(null, restaurant.getId(), start, LocalTime.of(20, 0), 90, MealType.DINNER, null),
                new ItineraryItemRequest(null, restaurant.getId(), start.plusDays(1), LocalTime.of(13, 0), 60,
                        MealType.LUNCH, null),
                new ItineraryItemRequest(null, riad.getId(), start.plusDays(2), LocalTime.of(10, 0), 30, null, null));
        ItineraryResponse saved = assistant.save(user.getId(), new AssistantSaveRequest(new ItineraryRequest(
                "Plan de l'assistant", null, start, start.plusDays(2), TravelerProfile.COUPLE, 2, budget,
                destination.getId(), null, null, null, null, null), items));
        em.flush();
        em.clear();

        ItineraryResponse read = itineraries.findMine(user.getId(), saved.id());
        assertThat(read.items()).extracting(ItineraryItemResponse::position).containsExactly(0, 1, 2, 3);
        assertThat(read.items()).extracting(ItineraryItemResponse::nightsCounted).containsExactly(2, null, null, 0);
        assertThat(read.budgetBreakdown()).isEqualTo(estimate.budgetBreakdown());
    }

    /**
     * P1.b : plan de l'assistant en euros, estimé puis enregistré avec le même taux simulé : budget stocké en MAD,
     * devise et taux figés dans l'itinéraire, et budget relu identique à celui de l'estimation.
     */
    @Test
    void assistantPlanInEuros_estimatedThenSaved_isStoredInDirhams_withTheSameBudgetReadBack() {
        Accommodation riad = accommodation("Riad euros", ListingStatus.ACTIVE);
        ExchangeRateService rates = exchangeRates();
        ItineraryService itineraries = itineraryService();
        AssistantService assistant = new AssistantService(mock(TravelPlanGenerator.class),
                new AssistantCatalogLoader(new AiProperties(true, "", "claude-opus-5-5", "medium", 16000,
                        Duration.ofSeconds(120), 150), destinationRepository, listingRepository),
                itineraries, mock(AssistantRateLimiter.class), rates,
                Clock.fixed(Instant.parse("2026-12-20T10:00:00Z"), ZoneOffset.UTC));
        LocalDate start = LocalDate.of(2027, 3, 1);
        BigDecimal budget = new BigDecimal("1000");
        AssistantPlanRequest parameters = new AssistantPlanRequest(destination.getId(), start, 2,
                TravelerProfile.COUPLE, 2, budget, null, null, CurrencyCode.EUR, null, null);
        AssistantPlanResponse estimate = assistant.estimate(new AssistantEstimateRequest(parameters, "", "", List.of(
                new AssistantEstimateRequest.Day(1, "Arrivée", List.of(
                        new AssistantEstimateRequest.Step(riad.getId(), LocalTime.of(15, 0), 60, null, null))),
                new AssistantEstimateRequest.Day(2, "Départ", List.of()))));
        assertThat(estimate.currency()).isEqualTo(CurrencyCode.EUR);
        assertThat(estimate.exchangeRate()).isEqualByComparingTo("0.090582");
        assertThat(estimate.budgetBreakdown().currency()).isEqualTo("EUR");
        assertThat(estimate.budgetBreakdown().budget()).isEqualTo(new BigDecimal("1000.00"));

        ItineraryResponse saved = assistant.save(user.getId(), new AssistantSaveRequest(new ItineraryRequest(
                "Plan en euros", null, start, start.plusDays(1), TravelerProfile.COUPLE, 2, budget,
                destination.getId(), null, Optional.of(CurrencyCode.EUR), null, null, null),
                List.of(new ItineraryItemRequest(null, riad.getId(), start, LocalTime.of(15, 0), 60, null, null))));
        em.flush();
        em.clear();

        Object[] row = (Object[]) em.getEntityManager().createNativeQuery(
                        "SELECT budget, currency, exchange_rate, exchange_rate_date, exchange_rate_source"
                                + " FROM itineraries WHERE id = :id")
                .setParameter("id", saved.id())
                .getSingleResult();
        assertThat((BigDecimal) row[0]).isEqualByComparingTo("11039.72");
        assertThat(row[1]).isEqualTo("EUR");
        assertThat((BigDecimal) row[2]).isEqualByComparingTo("0.090582");
        assertThat(row[3].toString()).isEqualTo("2026-12-20");
        assertThat(row[4]).isEqualTo(ExchangeRateService.SOURCE);
        ItineraryResponse read = itineraries.findMine(user.getId(), saved.id());
        assertThat(read.budgetCurrency()).isEqualTo(CurrencyCode.EUR);
        assertThat(read.budgetAmount()).isEqualTo(new BigDecimal("1000.00"));
        assertThat(read.budgetBreakdown()).isEqualTo(estimate.budgetBreakdown());
    }

    // ---------- P1.c.2 : services éligibles de l'assistant (requête réelle, héritage JOINED) ----------

    private Activity assistantActivity(String name, ActivityCategory category, ListingStatus status, Destination where) {
        Activity activity = new Activity();
        activity.setDestination(where);
        activity.setName(name + " " + unique);
        activity.setDescription("Activité de test");
        activity.setStatus(status);
        activity.setActivityCategory(category);
        return em.persist(activity);
    }

    private Event assistantEvent(String name, LocalDate start, LocalDate end) {
        Event event = new Event();
        event.setDestination(destination);
        event.setName(name + " " + unique);
        event.setDescription("Événement de test");
        event.setEventCategory(EventCategory.FESTIVAL);
        event.setStartDate(start);
        event.setEndDate(end);
        return em.persist(event);
    }

    /**
     * Filtre de dates des événements appliqué en SQL avant la limite, services ACTIFS de la destination seulement,
     * ordre par id, sous-classes JOINED correctement chargées. (Dates d'événement obligatoires en base : les cas sans
     * date sont couverts par {@code AssistantCatalogLoaderTest}.)
     */
    @Test
    void assistantEligible_filtersEventsByStayDatesBeforeTheLimit_activeServicesOfTheDestinationOnly_byId() {
        LocalDate start = LocalDate.of(2027, 5, 10);
        LocalDate end = LocalDate.of(2027, 5, 12);
        Event before = assistantEvent("Avant", start.minusDays(10), start.minusDays(1));
        Activity visit = assistantActivity("Musée", ActivityCategory.MUSEUM, ListingStatus.ACTIVE, destination);
        Event oneDay = assistantEvent("Un seul jour", start.plusDays(1), start.plusDays(1));
        Event startedBefore = assistantEvent("Commencé avant", start.minusDays(3), start);
        Event endsAfter = assistantEvent("Finit après", end, end.plusDays(5));
        Event after = assistantEvent("Après", end.plusDays(1), end.plusDays(2));
        assistantActivity("Inactive", ActivityCategory.MUSEUM, ListingStatus.INACTIVE, destination);
        assistantActivity("Ailleurs", ActivityCategory.MUSEUM, ListingStatus.ACTIVE, otherDestination("Ailleurs"));
        Restaurant table = restaurant("Table éligible " + unique);
        Accommodation riad = accommodation("Riad éligible " + unique, ListingStatus.ACTIVE);
        em.flush();
        em.clear();

        List<Listing> eligible = listingRepository.findAssistantEligible(destination.getId(), ListingStatus.ACTIVE,
                ListingType.EVENT, start, end, PageRequest.of(0, 1001));

        List<Long> expected = java.util.stream.Stream.of(visit, oneDay, startedBefore, endsAfter, table, riad)
                .map(Listing::getId).sorted().toList();
        assertThat(eligible).extracting(Listing::getId).containsExactlyElementsOf(expected)
                .doesNotContain(before.getId(), after.getId());
        assertThat(eligible).filteredOn(l -> l.getId().equals(oneDay.getId())).singleElement()
                .isInstanceOfSatisfying(Event.class, e -> assertThat(e.getStartDate()).isEqualTo(start.plusDays(1)));
        assertThat(eligible).filteredOn(l -> l.getId().equals(riad.getId())).singleElement()
                .isInstanceOf(Accommodation.class);
        assertThat(listingRepository.findAssistantEligible(destination.getId(), ListingStatus.ACTIVE, ListingType.EVENT,
                start, end, PageRequest.of(0, 2))).extracting(Listing::getId).containsExactlyElementsOf(expected.subList(0, 2));
    }

    /**
     * Chargement réel de plus de 150 services : les événements expirés (ids les plus bas) ne prennent plus de place,
     * 150 services retenus sur 151 éligibles (décompte exact), classement par thème, présentation par id.
     */
    @Test
    void assistantLoader_onMySql_retains150Of151EligibleServices_andRanksThemThemeFirst() {
        LocalDate start = LocalDate.of(2027, 5, 10);
        LocalDate end = LocalDate.of(2027, 5, 12);
        for (int i = 1; i <= 5; i++) {
            assistantEvent("Expiré " + i, start.minusDays(20), start.minusDays(10));
        }
        List<Long> excursions = new java.util.ArrayList<>();
        for (int i = 1; i <= 150; i++) {
            excursions.add(assistantActivity("Excursion " + i, ActivityCategory.EXCURSION, ListingStatus.ACTIVE,
                    destination).getId());
        }
        Long museum = assistantActivity("Musée classé", ActivityCategory.MUSEUM, ListingStatus.ACTIVE, destination).getId();
        em.flush();
        em.clear();
        AssistantCatalogLoader loader = new AssistantCatalogLoader(new AiProperties(true, "", "claude-opus-5-5",
                "medium", 16000, Duration.ofSeconds(120), 150), destinationRepository, listingRepository);

        AssistantCatalogLoader.Context neutral = loader.load(destination.getId(), start, end, null, null);
        assertThat(neutral.eligibleCount()).isEqualTo(151);
        assertThat(neutral.eligibleCapReached()).isFalse();
        assertThat(neutral.truncated()).isTrue();
        assertThat(neutral.catalog().keySet()).containsExactlyElementsOf(excursions);
        assertThat(neutral.eligible()).containsKey(museum);

        AssistantCatalogLoader.Context themed = loader.load(destination.getId(), start, end,
                ma.moroccotravel.api.entity.TravelTheme.HISTORY_HERITAGE, null);
        assertThat(themed.catalog()).hasSize(150).containsKey(museum).doesNotContainKey(excursions.getLast());
        assertThat(List.copyOf(themed.catalog().keySet())).isSorted();
    }

    /**
     * P1.c.3 : informations calculées sur un chargement réel. 151 services éligibles (les événements expirés ne
     * comptent pas) : un seul avis, CATALOG_TRUNCATED avec le total exact lu en base ; préférence absente signalée.
     */
    @Test
    void assistantAdvisories_onMySql_reportTheRealTruncation_andAMissingPreference() {
        LocalDate start = LocalDate.of(2027, 6, 10);
        LocalDate end = LocalDate.of(2027, 6, 12);
        for (int i = 1; i <= 3; i++) {
            assistantEvent("Passé " + i, start.minusDays(30), start.minusDays(20));
        }
        for (int i = 1; i <= 151; i++) {
            assistantActivity("Visite " + i, ActivityCategory.EXCURSION, ListingStatus.ACTIVE, destination);
        }
        em.flush();
        em.clear();
        AssistantCatalogLoader.Context context = new AssistantCatalogLoader(new AiProperties(true, "", "claude-opus-5-5",
                "medium", 16000, Duration.ofSeconds(120), 150), destinationRepository, listingRepository)
                .load(destination.getId(), start, end, null, null);
        ma.moroccotravel.api.dto.AssistantPlanRequest request = new ma.moroccotravel.api.dto.AssistantPlanRequest(
                destination.getId(), start, 3, ma.moroccotravel.api.entity.TravelerProfile.COUPLE, 2, null,
                java.util.Set.of(ActivityCategory.MUSEUM), null, null, null, null);

        var advisories = ma.moroccotravel.api.service.AssistantAdvisories.of(context, request);

        assertThat(context.eligibleCount()).isEqualTo(151);
        assertThat(advisories).extracting(a -> a.code()).containsExactly("CATALOG_TRUNCATED", "PREFERENCE_UNAVAILABLE");
        assertThat(advisories.getFirst().message())
                .isEqualTo("L'assistant a sélectionné parmi 150 des 151 services disponibles pour votre séjour.");
    }

    /**
     * P1.c.1 : thème et standing d'un plan de l'assistant, conservés par l'estimation puis enregistrés avec
     * l'itinéraire (comme les envoie le frontend, depuis les paramètres du plan) et relus depuis MySQL.
     */
    @Test
    void assistantPlanThemeAndStanding_areKeptByTheEstimate_andStoredWithTheItinerary() {
        Accommodation riad = accommodation("Riad thème", ListingStatus.ACTIVE);
        ItineraryService itineraries = itineraryService();
        AssistantService assistant = new AssistantService(mock(TravelPlanGenerator.class),
                new AssistantCatalogLoader(new AiProperties(true, "", "claude-opus-5-5", "medium", 16000,
                        Duration.ofSeconds(120), 150), destinationRepository, listingRepository),
                itineraries, mock(AssistantRateLimiter.class), mock(ExchangeRateService.class),
                Clock.fixed(Instant.parse("2026-12-20T10:00:00Z"), ZoneOffset.UTC));
        LocalDate start = LocalDate.of(2027, 3, 1);
        AssistantPlanRequest parameters = new AssistantPlanRequest(destination.getId(), start, 2,
                TravelerProfile.COUPLE, 2, new BigDecimal("4000"), null, null, null, TravelTheme.CULINARY_SAFARI,
                Standing.LUXURY_RIAD);
        AssistantPlanResponse estimate = assistant.estimate(new AssistantEstimateRequest(parameters, "", "", List.of(
                new AssistantEstimateRequest.Day(1, "Arrivée", List.of(
                        new AssistantEstimateRequest.Step(riad.getId(), LocalTime.of(15, 0), 60, null, null))))));
        AssistantPlanRequest used = estimate.parameters();
        assertThat(used.theme()).isEqualTo(TravelTheme.CULINARY_SAFARI);
        assertThat(used.standing()).isEqualTo(Standing.LUXURY_RIAD);

        ItineraryResponse saved = assistant.save(user.getId(), new AssistantSaveRequest(new ItineraryRequest(
                "Plan à thème", null, start, start.plusDays(1), used.travelerProfile(), used.travelerCount(),
                used.budget(), used.destinationId(), null, Optional.of(CurrencyCode.MAD),
                Optional.ofNullable(used.standing()), Optional.ofNullable(used.theme()), null),
                List.of(new ItineraryItemRequest(null, riad.getId(), start, LocalTime.of(15, 0), 60, null, null))));
        em.flush();
        em.clear();

        Object[] row = (Object[]) em.getEntityManager().createNativeQuery(
                        "SELECT theme, standing FROM itineraries WHERE id = :id")
                .setParameter("id", saved.id())
                .getSingleResult();
        assertThat(row[0]).isEqualTo("CULINARY_SAFARI");
        assertThat(row[1]).isEqualTo("LUXURY_RIAD");
        ItineraryResponse read = itineraries.findMine(user.getId(), saved.id());
        assertThat(read.theme()).isEqualTo(TravelTheme.CULINARY_SAFARI);
        assertThat(read.standing()).isEqualTo(Standing.LUXURY_RIAD);
    }

    @Test
    void currency_budgetTypedInEuros_isStoredInDirhams_withItsRateSnapshot_andReadBackExactly() {
        ItineraryService service = itineraryService();
        ItineraryCommandService commands = commands(service);
        ItineraryResponse created = commands.create(user.getId(), new ItineraryRequest("Séjour en euros", null, null,
                null, null, null, new BigDecimal("1000"), null, null, Optional.of(CurrencyCode.EUR), null, null, null));
        em.flush();
        em.clear();

        Object[] row = (Object[]) em.getEntityManager().createNativeQuery(
                        "SELECT budget, currency, exchange_rate, exchange_rate_date, exchange_rate_source"
                                + " FROM itineraries WHERE id = :id")
                .setParameter("id", created.id())
                .getSingleResult();
        // 1 000 EUR ÷ 0,090582 = 11 039,72 MAD ; taux stocké en decimal(18,8).
        assertThat((BigDecimal) row[0]).isEqualByComparingTo("11039.72");
        assertThat(row[1]).isEqualTo("EUR");
        assertThat((BigDecimal) row[2]).isEqualByComparingTo("0.090582");
        assertThat(row[3].toString()).isEqualTo("2026-12-20");
        assertThat(row[4]).isEqualTo("ExchangeRate-API (open.er-api.com)");

        ItineraryResponse read = service.findMine(user.getId(), created.id());
        assertThat(read.budget()).isEqualByComparingTo("11039.72");
        assertThat(read.budgetAmount()).isEqualTo(new BigDecimal("1000.00"));
        assertThat(read.budgetCurrency()).isEqualTo(CurrencyCode.EUR);
        assertThat(read.budgetBreakdown().currency()).isEqualTo("EUR");
        assertThat(read.budgetBreakdown().budget()).isEqualTo(new BigDecimal("1000.00"));

        // Retour au dirham : le taux est effacé.
        commands.update(user.getId(), created.id(), new ItineraryRequest("Séjour en euros", null, null, null, null,
                null, new BigDecimal("5000"), null, null, Optional.of(CurrencyCode.MAD), null, null, null));
        em.flush();
        em.clear();
        Object[] mad = (Object[]) em.getEntityManager().createNativeQuery(
                        "SELECT budget, exchange_rate, exchange_rate_date, exchange_rate_source FROM itineraries WHERE id = :id")
                .setParameter("id", created.id())
                .getSingleResult();
        assertThat((BigDecimal) mad[0]).isEqualByComparingTo("5000");
        assertThat(java.util.Arrays.copyOfRange(mad, 1, 4)).containsOnlyNulls();
    }

    @Test
    void v12_legacyItinerary_keepsNullColumns_andALongOneStaysEditableWithoutChangingItsDates() {
        Itinerary legacy = legacyItinerary("Créé avant V12");
        LocalDate start = LocalDate.of(2027, 4, 1);
        legacy.setStartDate(start);
        legacy.setEndDate(start.plusDays(19)); // 20 jours : autorisé avant la règle des 14 jours
        em.flush();
        em.clear();

        Object[] row = (Object[]) em.getEntityManager().createNativeQuery(
                        "SELECT currency, standing, theme, exchange_rate, exchange_rate_date, exchange_rate_source"
                                + " FROM itineraries WHERE id = :id")
                .setParameter("id", legacy.getId())
                .getSingleResult();
        assertThat(row).containsOnlyNulls();

        ItineraryService service = itineraryService();
        ItineraryCommandService commands = commands(service);
        ItineraryResponse read = service.findMine(user.getId(), legacy.getId());
        assertThat(read.currency()).isNull();
        assertThat(read.theme()).isNull();
        assertThat(read.stops()).isEmpty();

        ItineraryResponse updated = commands.update(user.getId(), legacy.getId(), new ItineraryRequest("Renommé",
                null, start, start.plusDays(19), null, null, null, null, null, null, null, null, null));
        assertThat(updated.title()).isEqualTo("Renommé");
        assertThat(updated.endDate()).isEqualTo(start.plusDays(19));
        assertThatThrownBy(() -> commands.update(user.getId(), legacy.getId(), new ItineraryRequest("Renommé",
                null, start, start.plusDays(15), null, null, null, null, null, null, null, null, null)))
                .hasMessage("La durée d'un itinéraire ne peut pas dépasser 14 jours");
    }

    @Test
    void v12_currencyStandingThemeAndExchangeRate_roundTrip() {
        Itinerary itinerary = new Itinerary();
        itinerary.setUser(user);
        itinerary.setTitle("Séjour");
        itinerary.setCurrency(CurrencyCode.AED);
        itinerary.setStanding(Standing.LUXURY_RIAD);
        itinerary.setTheme(TravelTheme.COMPLETE_EXPERIENCE);
        itinerary.setExchangeRate(new BigDecimal("0.36712345"));
        itinerary.setExchangeRateDate(LocalDate.of(2026, 12, 20));
        itinerary.setExchangeRateSource("Source de test");
        Long id = em.persistAndFlush(itinerary).getId();
        em.clear();

        Itinerary loaded = em.find(Itinerary.class, id);
        assertThat(loaded.getCurrency()).isEqualTo(CurrencyCode.AED);
        assertThat(loaded.getStanding()).isEqualTo(Standing.LUXURY_RIAD);
        assertThat(loaded.getTheme()).isEqualTo(TravelTheme.COMPLETE_EXPERIENCE);
        assertThat(loaded.getExchangeRate()).isEqualByComparingTo("0.36712345");
        assertThat(loaded.getExchangeRateDate()).isEqualTo(LocalDate.of(2026, 12, 20));
        assertThat(loaded.getExchangeRateSource()).isEqualTo("Source de test");

        loaded.setExchangeRate(BigDecimal.ZERO);
        assertThatThrownBy(() -> itineraryRepository.saveAndFlush(loaded))
                .isInstanceOf(DataIntegrityViolationException.class)
                .cause()
                .isInstanceOfSatisfying(ConstraintViolationException.class, violation ->
                        assertThat(violation.getConstraintName()).isEqualTo("chk_itinerary_exchange_rate"));
    }

    @Test
    void v12_stops_areStoredInOrder_andReplacedWithoutColliding() {
        Long fes = otherDestination("Fès").getId();
        Long rabat = otherDestination("Rabat").getId();
        Long essaouira = otherDestination("Essaouira").getId();
        LocalDate start = LocalDate.of(2027, 5, 1);
        ItineraryService service = itineraryService();
        ItineraryCommandService commands = commands(service);

        ItineraryResponse created = commands.create(user.getId(),
                stopsRequest("Circuit", start, start.plusDays(13), List.of(fes, rabat)));
        em.flush();
        em.clear();
        // Permutation (Rabat, Fès) + ajout : positions et destinations UNIQUE, remplacement par suppression puis insertion.
        commands.update(user.getId(), created.id(), stopsRequest("Circuit", start, start.plusDays(13),
                List.of(rabat, fes, essaouira)));
        em.flush();
        em.clear();

        ItineraryResponse reloaded = service.findMine(user.getId(), created.id());
        assertThat(reloaded.stops()).extracting(s -> s.position(), s -> s.destination().id())
                .containsExactly(tuple(0, rabat), tuple(1, fes), tuple(2, essaouira));
        assertThat(stopCount(created.id()).intValue()).isEqualTo(3);

        // Champ absent : étapes conservées ; liste vide : toutes supprimées.
        commands.update(user.getId(), created.id(), stopsRequest("Circuit", start, start.plusDays(13), null));
        em.flush();
        assertThat(stopCount(created.id()).intValue()).isEqualTo(3);
        commands.update(user.getId(), created.id(), stopsRequest("Circuit", start, start.plusDays(13), List.of()));
        em.flush();
        assertThat(stopCount(created.id()).intValue()).isZero();
    }

    @Test
    void v12_stops_uniquePositionAndDestination_areEnforcedByMySql() {
        Destination fes = otherDestination("Fès");
        Destination rabat = otherDestination("Rabat");
        Itinerary samePosition = legacyItinerary("Positions");
        for (Destination d : List.of(fes, rabat)) {
            ItineraryStop stop = new ItineraryStop();
            stop.setItinerary(samePosition);
            stop.setDestination(d);
            stop.setPosition(0);
            samePosition.getStops().add(stop);
        }

        assertThatThrownBy(() -> itineraryRepository.saveAndFlush(samePosition))
                .isInstanceOf(DataIntegrityViolationException.class)
                .cause()
                .isInstanceOfSatisfying(ConstraintViolationException.class, violation -> {
                    assertThat(violation.getKind()).isEqualTo(ConstraintKind.UNIQUE);
                    assertThat(violation.getConstraintName())
                            .isIn("uk_itinerary_stop_position", "itinerary_stops.uk_itinerary_stop_position");
                });
    }

    @Test
    void v12_stops_sameDestinationTwice_isRefusedByMySql() {
        Destination fes = otherDestination("Fès");
        Itinerary itinerary = legacyItinerary("Doublon");
        for (int position = 0; position < 2; position++) {
            ItineraryStop stop = new ItineraryStop();
            stop.setItinerary(itinerary);
            stop.setDestination(fes);
            stop.setPosition(position);
            itinerary.getStops().add(stop);
        }

        assertThatThrownBy(() -> itineraryRepository.saveAndFlush(itinerary))
                .isInstanceOf(DataIntegrityViolationException.class)
                .cause()
                .isInstanceOfSatisfying(ConstraintViolationException.class, violation -> {
                    assertThat(violation.getKind()).isEqualTo(ConstraintKind.UNIQUE);
                    assertThat(violation.getConstraintName())
                            .isIn("uk_itinerary_stop_destination", "itinerary_stops.uk_itinerary_stop_destination");
                });
    }

    @Test
    void v12_deletingTheItinerary_deletesItsStops_inTheServiceAndInMySql() {
        Long fes = otherDestination("Fès").getId();
        Long rabat = otherDestination("Rabat").getId();
        ItineraryService service = itineraryService();
        ItineraryCommandService commands = commands(service);
        ItineraryResponse byService = commands.create(user.getId(), stopsRequest("A", null, null, List.of(fes)));
        ItineraryResponse byFk = commands.create(user.getId(), stopsRequest("B", null, null, List.of(fes, rabat)));
        em.flush();
        em.clear();

        service.delete(user.getId(), byService.id());
        em.flush();
        // Clé étrangère seule (ON DELETE CASCADE), sans passer par Hibernate.
        em.getEntityManager().createNativeQuery("DELETE FROM itineraries WHERE id = :id")
                .setParameter("id", byFk.id())
                .executeUpdate();

        assertThat(stopCount(byService.id()).intValue()).isZero();
        assertThat(stopCount(byFk.id()).intValue()).isZero();
        assertThat(destinationRepository.findById(fes)).isPresent(); // la destination reste
    }

    // ---------- Suppression d'une destination utilisée par des itinéraires (P1.c.4.c.4.4) ----------

    /** Service réel sur le dépôt réel (sans proxy : la transaction du test l'englobe, rollback à la fin). */
    private DestinationService destinationService() {
        return new DestinationService(destinationRepository, new DestinationMapper());
    }

    private ItineraryRequest tripRequest(String title, Long mainDestinationId, List<Long> stops) {
        return new ItineraryRequest(title, null, null, null, null, null, null, mainDestinationId, null, null, null,
                null, stops);
    }

    /** Étapes facultatives telles que stockées : (destination, position) dans l'ordre des positions. */
    private List<org.assertj.core.groups.Tuple> storedStops(Long itineraryId) {
        List<?> rows = em.getEntityManager()
                .createNativeQuery("SELECT destination_id, position FROM itinerary_stops WHERE itinerary_id = :id "
                        + "ORDER BY position")
                .setParameter("id", itineraryId)
                .getResultList();
        return rows.stream()
                .map(row -> (Object[]) row)
                .map(row -> tuple(((Number) row[0]).longValue(), ((Number) row[1]).intValue()))
                .toList();
    }

    private List<Long> storedStopIds(Long itineraryId) {
        List<?> rows = em.getEntityManager()
                .createNativeQuery("SELECT id FROM itinerary_stops WHERE itinerary_id = :id ORDER BY position")
                .setParameter("id", itineraryId)
                .getResultList();
        return rows.stream().map(id -> ((Number) id).longValue()).toList();
    }

    private long countWhere(String table, String column, Long value) {
        return ((Number) em.getEntityManager()
                .createNativeQuery("SELECT COUNT(*) FROM " + table + " WHERE " + column + " = :value")
                .setParameter("value", value)
                .getSingleResult()).longValue();
    }

    @Test
    void deletingADestinationUsedAsAMiddleStop_removesItFromEveryTrip_keepsTheOrder_andReturnsRanks() {
        Long fes = otherDestination("Fès").getId();
        Long merzouga = otherDestination("Merzouga").getId();
        Long rabat = otherDestination("Rabat").getId();
        Long tanger = otherDestination("Tanger").getId();
        ItineraryService service = itineraryService();
        ItineraryCommandService commands = commands(service);
        Long south = commands.create(user.getId(), stopsRequest("Sud", null, null, List.of(fes, merzouga, rabat))).id();
        Long north = commands.create(user.getId(),
                stopsRequest("Nord", null, null, List.of(tanger, merzouga, fes, rabat))).id();
        em.flush();
        em.clear();

        destinationService().delete(merzouga);
        em.flush();
        em.clear();

        // Les deux itinéraires restent ; MySQL a supprimé les étapes Merzouga (FK V12 en CASCADE).
        assertThat(destinationRepository.findById(merzouga)).isEmpty();
        assertThat(itineraryRepository.findById(south)).isPresent();
        assertThat(itineraryRepository.findById(north)).isPresent();
        assertThat(countWhere("itinerary_stops", "destination_id", merzouga)).isZero();
        // Positions stockées : ordre relatif conservé, trou laissé là où était Merzouga (aucun compactage en base).
        assertThat(storedStops(south)).containsExactly(tuple(fes, 0), tuple(rabat, 2));
        assertThat(storedStops(north)).containsExactly(tuple(tanger, 0), tuple(fes, 2), tuple(rabat, 3));
        // Réponse de l'API : même ordre, rangs 0..n-1 ; destination principale inchangée.
        ItineraryResponse southRead = service.findMine(user.getId(), south);
        assertThat(southRead.stops()).extracting(s -> s.position(), s -> s.destination().id())
                .containsExactly(tuple(0, fes), tuple(1, rabat));
        assertThat(southRead.mainDestination().id()).isEqualTo(destination.getId());
        assertThat(service.findMine(user.getId(), north).stops()).extracting(s -> s.position(), s -> s.destination().id())
                .containsExactly(tuple(0, tanger), tuple(1, fes), tuple(2, rabat));
        // La lecture n'a rien réécrit.
        em.flush();
        assertThat(storedStops(south)).containsExactly(tuple(fes, 0), tuple(rabat, 2));
    }

    @Test
    void deletingTheMainDestination_setsItToNull_andKeepsTheTripAndItsStops() {
        Long main = otherDestination("Ouarzazate").getId();
        Long fes = otherDestination("Fès").getId();
        Long rabat = otherDestination("Rabat").getId();
        ItineraryService service = itineraryService();
        Long trip = commands(service).create(user.getId(), tripRequest("Circuit", main, List.of(fes, rabat))).id();
        em.flush();
        em.clear();

        destinationService().delete(main);
        em.flush();
        em.clear();

        // FK V11 en SET NULL : l'itinéraire reste, sans destination principale.
        assertThat(em.getEntityManager()
                .createNativeQuery("SELECT main_destination_id FROM itineraries WHERE id = :id")
                .setParameter("id", trip)
                .getSingleResult()).isNull();
        ItineraryResponse reloaded = service.findMine(user.getId(), trip);
        assertThat(reloaded.title()).isEqualTo("Circuit");
        assertThat(reloaded.mainDestination()).isNull();
        assertThat(reloaded.stops()).extracting(s -> s.position(), s -> s.destination().id())
                .containsExactly(tuple(0, fes), tuple(1, rabat));
        assertThat(stopCount(trip).intValue()).isEqualTo(2);
    }

    @Test
    void deletingADestinationWithAService_isRefusedWithTheExactMessage_andDeletesNothing() {
        Restaurant attached = restaurant("Dar Refus " + unique); // service rattaché : FK V4 sans ON DELETE
        Long fes = otherDestination("Fès").getId();
        ItineraryService service = itineraryService();
        ItineraryCommandService commands = commands(service);
        Long asMain = commands.create(user.getId(), tripRequest("Principale", destination.getId(), List.of(fes))).id();
        Long asStop = commands.create(user.getId(), tripRequest("Étape", fes, List.of(destination.getId()))).id();
        item(em.find(Itinerary.class, asMain), 0, null, destination); // étape du programme visant la destination
        Review review = new Review();
        review.setUser(user);
        review.setDestination(destination);
        review.setRating(5);
        em.persist(review);
        em.flush();
        em.clear();

        assertThatThrownBy(() -> destinationService().delete(destination.getId()))
                .isInstanceOf(OperationNotAllowedException.class) // 422 via GlobalExceptionHandler (BusinessException)
                .hasMessage("Impossible de supprimer cette destination : des services (hébergements, restaurants, activités ou événements) y sont encore rattachés. Supprimez-les ou rattachez-les à une autre destination d'abord.");
        // La suppression refusée reste dans la session : on l'abandonne. MySQL a annulé toute l'instruction DELETE,
        // cascades comprises : rien n'a disparu.
        em.clear();
        assertThat(countWhere("destinations", "id", destination.getId())).isEqualTo(1);
        assertThat(countWhere("listings", "id", attached.getId())).isEqualTo(1);
        assertThat(countWhere("reviews", "destination_id", destination.getId())).isEqualTo(1);
        assertThat(countWhere("itinerary_items", "destination_id", destination.getId())).isEqualTo(1);
        assertThat(countWhere("itinerary_stops", "destination_id", destination.getId())).isEqualTo(1);
        assertThat(countWhere("itineraries", "main_destination_id", destination.getId())).isEqualTo(1);
        assertThat(service.findMine(user.getId(), asStop).stops()).extracting(s -> s.destination().id())
                .containsExactly(destination.getId());
    }

    @Test
    void afterAGapLeftByADeletion_theSameListRewritesNothing_andAnotherListIsRenumberedFromZero() {
        Long fes = otherDestination("Fès").getId();
        Long merzouga = otherDestination("Merzouga").getId();
        Long rabat = otherDestination("Rabat").getId();
        Long tanger = otherDestination("Tanger").getId();
        ItineraryService service = itineraryService();
        ItineraryCommandService commands = commands(service);
        Long trip = commands.create(user.getId(), stopsRequest("Circuit", null, null, List.of(fes, merzouga, rabat))).id();
        em.flush();
        em.clear();
        destinationService().delete(merzouga);
        em.flush();
        em.clear();
        assertThat(storedStops(trip)).containsExactly(tuple(fes, 0), tuple(rabat, 2));
        List<Long> rows = storedStopIds(trip);

        // Même liste : rien n'est réécrit (mêmes lignes, trou conservé).
        commands.update(user.getId(), trip, stopsRequest("Circuit", null, null, List.of(fes, rabat)));
        em.flush();
        em.clear();
        assertThat(storedStops(trip)).containsExactly(tuple(fes, 0), tuple(rabat, 2));
        assertThat(storedStopIds(trip)).isEqualTo(rows);

        // Autre liste : remplacement complet, positions 0..n-1, sans violer les contraintes UNIQUE.
        commands.update(user.getId(), trip, stopsRequest("Circuit", null, null, List.of(rabat, fes, tanger)));
        em.flush();
        em.clear();
        assertThat(storedStops(trip)).containsExactly(tuple(rabat, 0), tuple(fes, 1), tuple(tanger, 2));
        assertThat(service.findMine(user.getId(), trip).stops()).extracting(s -> s.position(), s -> s.destination().id())
                .containsExactly(tuple(0, rabat), tuple(1, fes), tuple(2, tanger));
    }
}
