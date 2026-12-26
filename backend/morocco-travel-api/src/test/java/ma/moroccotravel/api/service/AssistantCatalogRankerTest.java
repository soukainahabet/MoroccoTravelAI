package ma.moroccotravel.api.service;

import ma.moroccotravel.api.entity.Accommodation;
import ma.moroccotravel.api.entity.AccommodationType;
import ma.moroccotravel.api.entity.Activity;
import ma.moroccotravel.api.entity.ActivityCategory;
import ma.moroccotravel.api.entity.Event;
import ma.moroccotravel.api.entity.EventCategory;
import ma.moroccotravel.api.entity.Listing;
import ma.moroccotravel.api.entity.PriceRange;
import ma.moroccotravel.api.entity.Restaurant;
import ma.moroccotravel.api.entity.Standing;
import ma.moroccotravel.api.entity.TravelTheme;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Random;
import java.util.stream.LongStream;

import static org.assertj.core.api.Assertions.assertThat;

/** Classement et sélection du catalogue de l'assistant (décisions P1.c), sans Spring ni base. */
class AssistantCatalogRankerTest {

    private static final int LIMIT = 150;

    // ---------- Fabrique de services ----------

    private static Activity activity(long id, ActivityCategory category) {
        Activity activity = Fixtures.activity(id);
        activity.setActivityCategory(category);
        return activity;
    }

    private static Event event(long id, EventCategory category) {
        Event event = new Event();
        event.setId(id);
        event.setName("Événement " + id);
        event.setEventCategory(category);
        event.setStartDate(LocalDate.of(2027, 1, 10));
        event.setEndDate(LocalDate.of(2027, 1, 10));
        return event;
    }

    private static Accommodation accommodation(long id, AccommodationType type, Integer stars) {
        Accommodation accommodation = Fixtures.accommodation(id);
        accommodation.setAccommodationType(type);
        accommodation.setStarRating(stars);
        return accommodation;
    }

    private static Restaurant restaurant(long id, PriceRange range) {
        Restaurant restaurant = Fixtures.restaurant(id);
        restaurant.setPriceRange(range);
        return restaurant;
    }

    /** Service décrit par son type et sa catégorie (colonne {@code kind} des tests paramétrés). */
    private static Listing listing(String kind, String category) {
        return switch (kind) {
            case "ACTIVITY" -> activity(1, ActivityCategory.valueOf(category));
            case "EVENT" -> event(1, EventCategory.valueOf(category));
            case "ACCOMMODATION" -> accommodation(1, AccommodationType.valueOf(category), null);
            case "RESTAURANT" -> restaurant(1, null);
            default -> throw new IllegalArgumentException(kind);
        };
    }

    private static List<Long> ids(List<Listing> listings) {
        return listings.stream().map(Listing::getId).toList();
    }

    private static List<Listing> activities(long fromId, long toId, ActivityCategory category) {
        return LongStream.rangeClosed(fromId, toId).<Listing>mapToObj(id -> activity(id, category)).toList();
    }

    @SafeVarargs
    private static List<Listing> concat(List<? extends Listing>... parts) {
        List<Listing> all = new ArrayList<>();
        for (List<? extends Listing> part : parts) {
            all.addAll(part);
        }
        return all;
    }

    // ---------- Scores des thèmes ----------

    @ParameterizedTest(name = "{0} : {1} {2} = {3}")
    @CsvSource({
            // Expérience complète : aucun bonus de catégorie.
            "COMPLETE_EXPERIENCE, ACTIVITY, MUSEUM, 0",
            "COMPLETE_EXPERIENCE, RESTAURANT, -, 0",
            "COMPLETE_EXPERIENCE, ACCOMMODATION, RIAD, 0",
            "COMPLETE_EXPERIENCE, EVENT, FESTIVAL, 0",
            // Histoire et patrimoine.
            "HISTORY_HERITAGE, ACTIVITY, MONUMENT, 3",
            "HISTORY_HERITAGE, ACTIVITY, CULTURAL_SITE, 3",
            "HISTORY_HERITAGE, ACTIVITY, MUSEUM, 3",
            "HISTORY_HERITAGE, ACTIVITY, GUIDED_TOUR, 1",
            "HISTORY_HERITAGE, EVENT, MOUSSEM, 1",
            "HISTORY_HERITAGE, EVENT, EXHIBITION, 1",
            "HISTORY_HERITAGE, ACTIVITY, NATURE, 0",
            "HISTORY_HERITAGE, EVENT, FESTIVAL, 0",
            "HISTORY_HERITAGE, RESTAURANT, -, 0",
            // Safari culinaire.
            "CULINARY_SAFARI, RESTAURANT, -, 3",
            "CULINARY_SAFARI, EVENT, FESTIVAL, 1",
            "CULINARY_SAFARI, EVENT, FAIR, 1",
            "CULINARY_SAFARI, ACTIVITY, WORKSHOP, 0",
            "CULINARY_SAFARI, EVENT, CONCERT, 0",
            // Culture et artisanat : moyen uniquement.
            "CULTURE_CRAFT, ACTIVITY, WORKSHOP, 1",
            "CULTURE_CRAFT, ACTIVITY, CULTURAL_SITE, 1",
            "CULTURE_CRAFT, ACTIVITY, MUSEUM, 1",
            "CULTURE_CRAFT, ACTIVITY, GUIDED_TOUR, 1",
            "CULTURE_CRAFT, EVENT, FESTIVAL, 1",
            "CULTURE_CRAFT, EVENT, MOUSSEM, 1",
            "CULTURE_CRAFT, EVENT, EXHIBITION, 1",
            "CULTURE_CRAFT, EVENT, CONCERT, 1",
            "CULTURE_CRAFT, EVENT, FAIR, 1",
            "CULTURE_CRAFT, ACTIVITY, MONUMENT, 0",
            "CULTURE_CRAFT, RESTAURANT, -, 0",
            // Nature et randonnée.
            "NATURE_HIKING, ACTIVITY, NATURE, 3",
            "NATURE_HIKING, ACTIVITY, ADVENTURE, 1",
            "NATURE_HIKING, ACTIVITY, EXCURSION, 1",
            "NATURE_HIKING, EVENT, SPORT, 1",
            "NATURE_HIKING, ACTIVITY, WELLNESS, 0",
            // Sahara et désert.
            "SAHARA_DESERT, ACCOMMODATION, DESERT_CAMP, 3",
            "SAHARA_DESERT, ACTIVITY, ADVENTURE, 1",
            "SAHARA_DESERT, ACTIVITY, EXCURSION, 1",
            "SAHARA_DESERT, ACCOMMODATION, RIAD, 0",
            "SAHARA_DESERT, ACTIVITY, NATURE, 0",
            // Luxe et spa (étoiles et gammes : test dédié).
            "LUXURY_SPA, ACTIVITY, WELLNESS, 3",
            "LUXURY_SPA, ACTIVITY, NATURE, 0",
            "LUXURY_SPA, ACCOMMODATION, RIAD, 0",
    })
    void themeScore_followsTheValidatedCorrespondences(TravelTheme theme, String kind, String category, int expected) {
        assertThat(AssistantCatalogRanker.score(listing(kind, category), theme, null)).isEqualTo(expected);
    }

    @Test
    void luxurySpa_fiveStarAccommodationAndExpensiveOrLuxuryRestaurant_areMedium_withoutGuessingMissingData() {
        TravelTheme spa = TravelTheme.LUXURY_SPA;
        assertThat(AssistantCatalogRanker.score(accommodation(1, AccommodationType.HOTEL, 5), spa, null)).isEqualTo(1);
        assertThat(AssistantCatalogRanker.score(accommodation(2, AccommodationType.HOTEL, 4), spa, null)).isZero();
        assertThat(AssistantCatalogRanker.score(accommodation(3, AccommodationType.RIAD, null), spa, null)).isZero();
        assertThat(AssistantCatalogRanker.score(restaurant(4, PriceRange.LUXURY), spa, null)).isEqualTo(1);
        assertThat(AssistantCatalogRanker.score(restaurant(5, PriceRange.EXPENSIVE), spa, null)).isEqualTo(1);
        assertThat(AssistantCatalogRanker.score(restaurant(6, PriceRange.MODERATE), spa, null)).isZero();
        assertThat(AssistantCatalogRanker.score(restaurant(7, null), spa, null)).isZero();
        // Le prix n'est jamais une preuve de luxe.
        Accommodation expensive = accommodation(8, AccommodationType.HOTEL, null);
        expensive.setPricePerNight(new BigDecimal("99999"));
        assertThat(AssistantCatalogRanker.score(expensive, spa, Standing.LUXURY_RIAD)).isZero();
    }

    // ---------- Standing ----------

    @Test
    void standing_luxuryRiad_scoresOnlyRiads_andStandardAddsNothing() {
        Listing riad = accommodation(1, AccommodationType.RIAD, null);
        Listing hotel = accommodation(2, AccommodationType.HOTEL, 5);
        Listing museum = activity(3, ActivityCategory.MUSEUM);

        assertThat(AssistantCatalogRanker.score(riad, null, Standing.LUXURY_RIAD)).isEqualTo(3);
        assertThat(AssistantCatalogRanker.score(hotel, null, Standing.LUXURY_RIAD)).isZero();
        assertThat(AssistantCatalogRanker.score(museum, null, Standing.LUXURY_RIAD)).isZero();
        for (Listing listing : List.of(riad, hotel, museum)) {
            assertThat(AssistantCatalogRanker.score(listing, null, Standing.STANDARD)).isZero();
        }
        // Thème et standing s'additionnent : riad 5 étoiles en luxe et spa.
        assertThat(AssistantCatalogRanker.score(accommodation(4, AccommodationType.RIAD, 5), TravelTheme.LUXURY_SPA,
                Standing.LUXURY_RIAD)).isEqualTo(4);
    }

    @Test
    void luxuryRiad_ordersAccommodations_riadFirst_thenStarsDescending_missingStarsLast_thenId_neverByPrice() {
        Accommodation riad3 = accommodation(5, AccommodationType.RIAD, 3);
        Accommodation riad5b = accommodation(9, AccommodationType.RIAD, 5);
        Accommodation riadNoStars = accommodation(1, AccommodationType.RIAD, null);
        Accommodation hotel5 = accommodation(2, AccommodationType.HOTEL, 5);
        Accommodation riad5a = accommodation(7, AccommodationType.RIAD, 5);
        riad5b.setPricePerNight(new BigDecimal("9000")); // plus cher : ne passe pas devant pour autant
        riad5a.setPricePerNight(new BigDecimal("100"));
        List<Listing> all = List.of(riad3, riad5b, riadNoStars, hotel5, riad5a);

        List<Listing> ordered = all.stream()
                .sorted(AssistantCatalogRanker.accommodationOrder(null, Standing.LUXURY_RIAD)).toList();

        assertThat(ids(ordered)).containsExactly(7L, 9L, 5L, 1L, 2L);
        // Trois places : les trois meilleurs riads, présentés par identifiant croissant.
        assertThat(ids(AssistantCatalogRanker.select(all, null, Standing.LUXURY_RIAD, 3))).containsExactly(5L, 7L, 9L);
    }

    @Test
    void standard_addsNoCriterion_sameSelectionAsAThemeWithoutCategoryBonus() {
        List<Listing> all = concat(
                LongStream.rangeClosed(1, 60).mapToObj(id -> accommodation(id, AccommodationType.HOTEL, 3)).toList(),
                LongStream.rangeClosed(61, 160).mapToObj(id -> restaurant(id, PriceRange.LUXURY)).toList(),
                activities(161, 260, ActivityCategory.MUSEUM));

        assertThat(AssistantCatalogRanker.select(all, null, Standing.STANDARD, LIMIT))
                .isEqualTo(AssistantCatalogRanker.select(all, TravelTheme.COMPLETE_EXPERIENCE, null, LIMIT));
    }

    // ---------- Sans thème ni standing : ordre historique ----------

    @Test
    void withoutThemeNorStanding_keepsTheFirstIdsInOrder_withoutScoreNorQuota() {
        List<Listing> all = concat(activities(1, 200, ActivityCategory.EXCURSION),
                LongStream.rangeClosed(300, 340).mapToObj(id -> restaurant(id, PriceRange.LUXURY)).toList());
        Collections.shuffle(all, new Random(42));

        List<Listing> selected = AssistantCatalogRanker.select(all, null, null, LIMIT);

        assertThat(ids(selected)).containsExactlyElementsOf(LongStream.rangeClosed(1, 150).boxed().toList());
        assertThat(selected).noneMatch(l -> l instanceof Restaurant); // aucune place réservée
    }

    // ---------- Quotas et remplissage ----------

    @Test
    void quotas_reserve20Accommodations30Restaurants30Visits_thenFillByScoreThenId() {
        List<Listing> all = concat(
                LongStream.rangeClosed(1, 100).mapToObj(id -> accommodation(id, AccommodationType.HOTEL, null)).toList(),
                LongStream.rangeClosed(101, 200).mapToObj(id -> restaurant(id, null)).toList(),
                activities(201, 300, ActivityCategory.EXCURSION));

        List<Listing> selected = AssistantCatalogRanker.select(all, TravelTheme.COMPLETE_EXPERIENCE, null, LIMIT);

        assertThat(selected).hasSize(150);
        // Réservés : hébergements 1-20, restaurants 101-130, activités 201-230 ; puis 70 places par id : 21-90.
        assertThat(selected.stream().filter(l -> l instanceof Accommodation)).hasSize(90);
        assertThat(selected.stream().filter(l -> l instanceof Restaurant)).hasSize(30);
        assertThat(selected.stream().filter(l -> l instanceof Activity)).hasSize(30);
        assertThat(ids(selected)).contains(130L, 230L).doesNotContain(131L, 231L, 91L);
    }

    @Test
    void quotas_adaptToAvailableServices_andATypeMayExceedItsQuota() {
        List<Listing> all = concat(
                LongStream.rangeClosed(1, 5).mapToObj(id -> accommodation(id, AccommodationType.RIAD, null)).toList(),
                activities(100, 299, ActivityCategory.EXCURSION));

        List<Listing> selected = AssistantCatalogRanker.select(all, TravelTheme.NATURE_HIKING, null, LIMIT);

        assertThat(selected).hasSize(150);
        assertThat(selected.stream().filter(l -> l instanceof Accommodation)).hasSize(5);
        assertThat(selected.stream().filter(l -> l instanceof Activity)).hasSize(145); // bien au-delà de 30
    }

    @Test
    void fill_prefersMatchingServices_butKeepsOffThemeServices_whenPlacesRemain() {
        List<Listing> all = concat(activities(1, 150, ActivityCategory.EXCURSION),
                activities(151, 160, ActivityCategory.MUSEUM));

        List<Listing> selected = AssistantCatalogRanker.select(all, TravelTheme.HISTORY_HERITAGE, null, LIMIT);

        assertThat(ids(selected)).contains(151L, 152L, 153L, 154L, 155L, 156L, 157L, 158L, 159L, 160L);
        assertThat(selected.stream().filter(l -> ((Activity) l).getActivityCategory() == ActivityCategory.EXCURSION))
                .hasSize(140); // hors thème, mais gardés : aucune exclusion pour non-correspondance
        assertThat(ids(selected)).contains(1L, 140L).doesNotContain(141L);
    }

    @Test
    void selection_hasNoDuplicate_neverExceedsTheLimit_andIsSortedById_evenWhenQuotasExceedIt() {
        List<Listing> all = concat(
                LongStream.rangeClosed(1, 40).mapToObj(id -> accommodation(id, AccommodationType.RIAD, 4)).toList(),
                LongStream.rangeClosed(41, 80).mapToObj(id -> restaurant(id, PriceRange.EXPENSIVE)).toList(),
                activities(81, 120, ActivityCategory.WELLNESS),
                LongStream.rangeClosed(121, 140).mapToObj(id -> event(id, EventCategory.FESTIVAL)).toList());

        for (int limit : new int[] {10, 50, 80, 150}) {
            List<Long> ids = ids(AssistantCatalogRanker.select(all, TravelTheme.LUXURY_SPA, Standing.LUXURY_RIAD, limit));
            assertThat(ids).hasSize(Math.min(limit, all.size())).doesNotHaveDuplicates().isSorted();
        }
    }

    @ParameterizedTest
    @ValueSource(ints = {149, 150, 151})
    void catalogsAroundTheLimit_keepAtMost150Services(int size) {
        List<Listing> all = activities(1, size, ActivityCategory.MUSEUM);

        assertThat(AssistantCatalogRanker.select(all, TravelTheme.HISTORY_HERITAGE, null, LIMIT)).hasSize(Math.min(size, 150));
        assertThat(AssistantCatalogRanker.select(all, null, null, LIMIT)).hasSize(Math.min(size, 150));
    }

    @Test
    void ties_areBrokenById_andTheResultIsDeterministicWhateverTheInputOrder() {
        List<Listing> all = concat(activities(1, 120, ActivityCategory.MUSEUM),
                LongStream.rangeClosed(121, 200).mapToObj(id -> event(id, EventCategory.MOUSSEM)).toList(),
                LongStream.rangeClosed(201, 260).mapToObj(id -> restaurant(id, null)).toList());
        List<Long> reference = ids(AssistantCatalogRanker.select(all, TravelTheme.HISTORY_HERITAGE, null, LIMIT));

        for (int seed = 0; seed < 5; seed++) {
            List<Listing> shuffled = new ArrayList<>(all);
            Collections.shuffle(shuffled, new Random(seed));
            assertThat(ids(AssistantCatalogRanker.select(shuffled, TravelTheme.HISTORY_HERITAGE, null, LIMIT)))
                    .isEqualTo(reference);
        }
        // 30 restaurants réservés (201-230), 30 visites (musées 1-30), puis 90 places : musées 31-120 (score 3).
        assertThat(reference).contains(120L, 230L).doesNotContain(121L, 231L);
    }
}
