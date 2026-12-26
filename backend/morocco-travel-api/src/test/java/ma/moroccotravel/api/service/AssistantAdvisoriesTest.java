package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.AssistantPlanRequest;
import ma.moroccotravel.api.dto.AssistantPlanResponse.Advisory;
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
import ma.moroccotravel.api.entity.TravelerProfile;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.EnumSource;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.LongStream;

import static org.assertj.core.api.Assertions.assertThat;

/** Informations non bloquantes de l'assistant (P1.c.3), sans Spring ni base. */
class AssistantAdvisoriesTest {

    private static final String TRUNCATED = AssistantAdvisories.CATALOG_TRUNCATED;
    private static final String CAP = AssistantAdvisories.CATALOG_CAP_REACHED;
    private static final String UNAVAILABLE = AssistantAdvisories.PREFERENCE_UNAVAILABLE;
    private static final String UNVERIFIABLE = AssistantAdvisories.PREFERENCE_UNVERIFIABLE;

    // ---------- Fabrique ----------

    private static Activity activity(long id, ActivityCategory category) {
        Activity activity = Fixtures.activity(id);
        activity.setActivityCategory(category);
        return activity;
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

    private static Event event(long id, EventCategory category) {
        Event event = new Event();
        event.setId(id);
        event.setName("Événement " + id);
        event.setEventCategory(category);
        event.setStartDate(LocalDate.of(2027, 1, 10));
        event.setEndDate(LocalDate.of(2027, 1, 10));
        return event;
    }

    private static List<Listing> others(long count) {
        return LongStream.rangeClosed(1, count).<Listing>mapToObj(id -> activity(id, ActivityCategory.OTHER)).toList();
    }

    /** Contexte comme le construit le chargeur : {@code selected} premiers ids retenus, total connu sauf plafond. */
    private static AssistantCatalogLoader.Context context(List<Listing> eligible, int selected, boolean capReached) {
        Map<Long, Listing> all = new LinkedHashMap<>();
        eligible.forEach(l -> all.put(l.getId(), l));
        Map<Long, Listing> catalog = new LinkedHashMap<>();
        eligible.stream().limit(selected).forEach(l -> catalog.put(l.getId(), l));
        return new AssistantCatalogLoader.Context(Fixtures.destination(1L), Collections.unmodifiableMap(catalog),
                Collections.unmodifiableMap(all), capReached ? null : eligible.size(), capReached);
    }

    private static AssistantCatalogLoader.Context context(List<Listing> eligible) {
        return context(eligible, Math.min(150, eligible.size()), false);
    }

    private static AssistantPlanRequest request(Set<ActivityCategory> preferences, TravelTheme theme, Standing standing) {
        return new AssistantPlanRequest(1L, LocalDate.of(2027, 1, 10), 3, TravelerProfile.COUPLE, 2,
                new BigDecimal("3000"), preferences, "Spa, randonnée et désert", null, theme, standing);
    }

    private static AssistantPlanRequest plain() {
        return request(null, null, null);
    }

    private static List<String> codes(List<Advisory> advisories) {
        return advisories.stream().map(Advisory::code).toList();
    }

    // ---------- Catalogue ----------

    @Test
    void catalog_upTo150Services_noAdvisory() {
        assertThat(AssistantAdvisories.of(context(List.of()), plain())).isEmpty();
        assertThat(AssistantAdvisories.of(context(others(1)), plain())).isEmpty();
        assertThat(AssistantAdvisories.of(context(others(150)), plain())).isEmpty();
    }

    @Test
    void catalog_151Services_truncated_withTheExactTotal() {
        assertThat(AssistantAdvisories.of(context(others(151)), plain())).containsExactly(new Advisory(TRUNCATED,
                "L'assistant a sélectionné parmi 150 des 151 services disponibles pour votre séjour."));
    }

    @Test
    void catalog_1000Services_truncated_withTheExactTotal() {
        assertThat(AssistantAdvisories.of(context(others(1000)), plain())).containsExactly(new Advisory(TRUNCATED,
                "L'assistant a sélectionné parmi 150 des 1000 services disponibles pour votre séjour."));
    }

    @Test
    void catalog_capReached_onlyCapAdvisory_withoutInventedTotal() {
        List<Advisory> advisories = AssistantAdvisories.of(context(others(1000), 150, true), plain());

        assertThat(advisories).containsExactly(new Advisory(CAP,
                "L'assistant a sélectionné parmi 150 services ; plus de 1 000 services sont disponibles pour votre séjour."));
        assertThat(codes(advisories)).doesNotContain(TRUNCATED);
        assertThat(advisories.getFirst().message()).doesNotContain("1000 ").doesNotContain("1001");
    }

    @Test
    void catalog_usesTheRealNumberOfSelectedServices_whenTheLimitIsConfigured() {
        assertThat(AssistantAdvisories.of(context(others(151), 40, false), plain()).getFirst().message())
                .isEqualTo("L'assistant a sélectionné parmi 40 des 151 services disponibles pour votre séjour.");
        assertThat(AssistantAdvisories.of(context(others(1000), 500, true), plain()).getFirst().message())
                .startsWith("L'assistant a sélectionné parmi 500 services ;");
    }

    // ---------- Préférences ----------

    @Test
    void preferences_presentInTheEligibleServices_noAdvisory_evenOutsideTheSelected150() {
        List<Listing> eligible = new ArrayList<>(others(150));
        eligible.add(activity(151, ActivityCategory.MUSEUM)); // éligible mais hors des 150 transmis à l'IA

        assertThat(AssistantAdvisories.of(context(eligible), request(Set.of(ActivityCategory.MUSEUM), null, null)))
                .extracting(Advisory::code).containsExactly(TRUNCATED);
    }

    @Test
    void preferences_missing_areGroupedInOneAdvisory_inEnumOrder_withoutDuplicates() {
        Set<ActivityCategory> asked = new LinkedHashSet<>(List.of(ActivityCategory.NATURE, ActivityCategory.EXCURSION,
                ActivityCategory.MUSEUM));
        List<Listing> eligible = List.of(activity(1, ActivityCategory.EXCURSION),
                event(2, EventCategory.EXHIBITION), // un événement ne compte pas comme une activité Musée
                accommodation(3, AccommodationType.HOTEL, 4));

        assertThat(AssistantAdvisories.of(context(eligible), request(asked, null, null))).containsExactly(
                new Advisory(UNAVAILABLE, "Aucune activité Musée, Nature n'est disponible pour votre séjour à cette destination."));
    }

    @Test
    void preferences_oneMissing_singleLabel() {
        assertThat(AssistantAdvisories.of(context(List.of()), request(Set.of(ActivityCategory.WELLNESS), null, null)))
                .containsExactly(new Advisory(UNAVAILABLE,
                        "Aucune activité Bien-être n'est disponible pour votre séjour à cette destination."));
    }

    @Test
    void noPreference_noTheme_standard_noAdvisory() {
        assertThat(AssistantAdvisories.of(context(List.of()), request(Set.of(), null, Standing.STANDARD))).isEmpty();
        assertThat(AssistantAdvisories.of(context(others(3)), request(null, null, Standing.STANDARD))).isEmpty();
    }

    // ---------- Thèmes ----------

    @ParameterizedTest
    @EnumSource(value = TravelTheme.class, names = "COMPLETE_EXPERIENCE", mode = EnumSource.Mode.EXCLUDE)
    void theme_withoutAnyMatchingService_isUnavailable(TravelTheme theme) {
        // Données complètes (étoiles renseignées, aucun restaurant) : pas d'incertitude sur le luxe.
        List<Listing> eligible = List.of(activity(1, ActivityCategory.OTHER), accommodation(2, AccommodationType.HOTEL, 4));

        assertThat(AssistantAdvisories.of(context(eligible), request(null, theme, null))).containsExactly(
                new Advisory(UNAVAILABLE, "Aucun service du catalogue ne correspond au thème « "
                        + AssistantAdvisories.label(theme) + " » pour votre séjour à cette destination."));
    }

    @ParameterizedTest(name = "{0} + {1}")
    @CsvSource({
            "HISTORY_HERITAGE, MONUMENT",
            "HISTORY_HERITAGE, GUIDED_TOUR", // correspondance moyenne : suffisante
            "CULTURE_CRAFT, WORKSHOP",
            "NATURE_HIKING, NATURE",
            "NATURE_HIKING, EXCURSION",
            "SAHARA_DESERT, ADVENTURE",
            "LUXURY_SPA, WELLNESS",
    })
    void theme_withAMatchingActivity_noAdvisory(TravelTheme theme, ActivityCategory category) {
        assertThat(AssistantAdvisories.of(context(List.of(activity(1, category))), request(null, theme, null))).isEmpty();
    }

    @Test
    void theme_matchedByOtherServiceTypes_noAdvisory() {
        assertThat(AssistantAdvisories.of(context(List.of(restaurant(1, null))),
                request(null, TravelTheme.CULINARY_SAFARI, null))).isEmpty();
        assertThat(AssistantAdvisories.of(context(List.of(accommodation(1, AccommodationType.DESERT_CAMP, null))),
                request(null, TravelTheme.SAHARA_DESERT, null))).isEmpty();
        assertThat(AssistantAdvisories.of(context(List.of(event(1, EventCategory.MOUSSEM))),
                request(null, TravelTheme.HISTORY_HERITAGE, null))).isEmpty();
    }

    @Test
    void completeExperience_neverProducesAnAdvisory_evenWithAnEmptyCatalog() {
        assertThat(AssistantAdvisories.of(context(List.of()), request(null, TravelTheme.COMPLETE_EXPERIENCE, null)))
                .isEmpty();
    }

    // ---------- Luxe et spa ----------

    @Test
    void luxurySpa_incompleteData_isUnverifiable() {
        String message = "Certaines informations nécessaires pour vérifier le niveau de luxe ne sont pas renseignées "
                + "dans le catalogue.";
        // Hébergement sans étoiles.
        assertThat(AssistantAdvisories.of(context(List.of(accommodation(1, AccommodationType.HOTEL, null))),
                request(null, TravelTheme.LUXURY_SPA, null))).containsExactly(new Advisory(UNVERIFIABLE, message));
        // Restaurant sans gamme de prix.
        assertThat(AssistantAdvisories.of(context(List.of(accommodation(1, AccommodationType.HOTEL, 3),
                restaurant(2, null))), request(null, TravelTheme.LUXURY_SPA, null)))
                .containsExactly(new Advisory(UNVERIFIABLE, message));
    }

    @Test
    void luxurySpa_verifiableMatch_noAdvisory_evenWithIncompleteData() {
        assertThat(AssistantAdvisories.of(context(List.of(accommodation(1, AccommodationType.HOTEL, 5),
                restaurant(2, null))), request(null, TravelTheme.LUXURY_SPA, null))).isEmpty();
        assertThat(AssistantAdvisories.of(context(List.of(accommodation(1, AccommodationType.HOTEL, null),
                restaurant(2, PriceRange.LUXURY))), request(null, TravelTheme.LUXURY_SPA, null))).isEmpty();
        assertThat(AssistantAdvisories.of(context(List.of(restaurant(1, PriceRange.EXPENSIVE))),
                request(null, TravelTheme.LUXURY_SPA, null))).isEmpty();
    }

    @Test
    void luxurySpa_completeDataWithoutMatch_isUnavailable_neverDeducedFromPriceOrDescription() {
        Accommodation expensive = accommodation(1, AccommodationType.HOTEL, 4);
        expensive.setPricePerNight(new BigDecimal("50000"));
        expensive.setDescription("Spa de luxe, hammam et massages");

        assertThat(AssistantAdvisories.of(context(List.of(expensive, restaurant(2, PriceRange.MODERATE))),
                request(null, TravelTheme.LUXURY_SPA, null))).extracting(Advisory::code).containsExactly(UNAVAILABLE);
    }

    // ---------- Standing ----------

    @Test
    void luxuryRiad_withoutAnyRiad_isUnavailable_andARiadWithoutStarsIsEnough() {
        assertThat(AssistantAdvisories.of(context(List.of(accommodation(1, AccommodationType.HOTEL, 5))),
                request(null, null, Standing.LUXURY_RIAD))).containsExactly(new Advisory(UNAVAILABLE,
                "Aucun riad n'est disponible pour votre séjour à cette destination ; d'autres hébergements peuvent "
                        + "être proposés."));
        assertThat(AssistantAdvisories.of(context(List.of(accommodation(1, AccommodationType.RIAD, null))),
                request(null, null, Standing.LUXURY_RIAD))).isEmpty();
    }

    // ---------- Plafond, ordre, déterminisme ----------

    @Test
    void capReached_noPreferenceThemeOrStandingAdvisory() {
        List<Advisory> advisories = AssistantAdvisories.of(context(others(1000), 150, true),
                request(Set.of(ActivityCategory.MUSEUM), TravelTheme.LUXURY_SPA, Standing.LUXURY_RIAD));

        assertThat(codes(advisories)).containsExactly(CAP);
    }

    @Test
    void order_isCatalogThenPreferencesThenThemeThenStanding_andStable() {
        List<Listing> eligible = new ArrayList<>(others(150));
        eligible.add(accommodation(151, AccommodationType.HOTEL, 4));
        AssistantPlanRequest request = request(Set.of(ActivityCategory.NATURE, ActivityCategory.MUSEUM),
                TravelTheme.SAHARA_DESERT, Standing.LUXURY_RIAD);

        List<Advisory> first = AssistantAdvisories.of(context(eligible), request);

        assertThat(codes(first)).containsExactly(TRUNCATED, UNAVAILABLE, UNAVAILABLE, UNAVAILABLE);
        assertThat(first.get(1).message()).contains("Musée, Nature");
        assertThat(first.get(2).message()).contains("Sahara et désert");
        assertThat(first.get(3).message()).startsWith("Aucun riad");
        assertThat(AssistantAdvisories.of(context(eligible), request)).isEqualTo(first);
    }
}
