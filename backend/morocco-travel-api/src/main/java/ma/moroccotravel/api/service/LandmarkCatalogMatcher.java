package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.LandmarkRecognitionResponse.LandmarkCatalogMatch;
import ma.moroccotravel.api.entity.Activity;
import ma.moroccotravel.api.entity.ActivityCategory;
import ma.moroccotravel.api.entity.ListingStatus;
import ma.moroccotravel.api.repository.ActivityRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.text.Normalizer;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Rapproche le nom proposé par l'IA d'un monument ou site culturel ACTIF du catalogue (comparaison des noms sans
 * accents ni mots vides, ville en départage). Aucun identifiant venu de l'IA n'est utilisé ; en cas de doute (score
 * insuffisant ou deux fiches aussi proches), aucun rapprochement n'est proposé.
 */
@Service
@Transactional(readOnly = true)
public class LandmarkCatalogMatcher {

    static final Set<ActivityCategory> CATEGORIES = Set.of(ActivityCategory.MONUMENT, ActivityCategory.CULTURAL_SITE);
    static final double THRESHOLD = 0.75;
    private static final double AMBIGUITY_GAP = 0.05;
    private static final double CITY_BONUS = 0.05;
    private static final int MAX_CANDIDATES = 2_000;

    /** Mots sans valeur distinctive (articles, prépositions). */
    private static final Set<String> STOP_WORDS = Set.of("de", "du", "des", "la", "le", "les", "l", "d", "el", "al",
            "et", "the", "of", "a", "au", "aux", "en", "sur");
    /** Mots génériques : partagés par de nombreux monuments, jamais suffisants seuls pour un rapprochement. */
    private static final Set<String> GENERIC_WORDS = Set.of("mosquee", "mosque", "palais", "palace", "medina", "musee",
            "museum", "kasbah", "ksar", "jardin", "jardins", "garden", "gardens", "place", "porte", "gate", "bab",
            "medersa", "madrasa", "ruines", "ruins", "tombeaux", "tombs", "site", "grande", "grand", "ancienne",
            "ancien", "old", "royal", "royale", "tour", "tower", "minaret", "mausolee", "mausoleum", "fort", "forteresse");

    /** Fiche candidate (projection simple, testable sans base). */
    record Entry(Long listingId, String name, Long destinationId, String destinationName, String destinationCity) {
    }

    private final ActivityRepository activityRepository;

    public LandmarkCatalogMatcher(ActivityRepository activityRepository) {
        this.activityRepository = activityRepository;
    }

    public Optional<LandmarkCatalogMatch> match(String name, String city) {
        if (name == null || name.isBlank()) {
            return Optional.empty();
        }
        List<Entry> entries = activityRepository.findLandmarks(ListingStatus.ACTIVE, CATEGORIES,
                        PageRequest.of(0, MAX_CANDIDATES)).stream()
                .map(LandmarkCatalogMatcher::entry)
                .toList();
        return best(entries, name, city).map(e ->
                new LandmarkCatalogMatch(e.listingId(), e.name(), e.destinationId(), e.destinationName()));
    }

    private static Entry entry(Activity activity) {
        return new Entry(activity.getId(), activity.getName(), activity.getDestination().getId(),
                activity.getDestination().getName(), activity.getDestination().getCity());
    }

    /** Meilleure fiche au-dessus du seuil, sans ex aequo ; vide sinon. */
    static Optional<Entry> best(List<Entry> entries, String name, String city) {
        Set<String> wanted = tokens(name);
        if (wanted.isEmpty()) {
            return Optional.empty();
        }
        String normalizedCity = normalize(city);
        Entry best = null;
        double bestScore = 0;
        double secondScore = 0;
        for (Entry entry : entries) {
            double score = score(tokens(entry.name()), wanted);
            if (score > 0 && !normalizedCity.isEmpty()
                    && (sameCity(normalizedCity, entry.destinationName()) || sameCity(normalizedCity, entry.destinationCity()))) {
                score += CITY_BONUS;
            }
            if (score > bestScore) {
                secondScore = bestScore;
                bestScore = score;
                best = entry;
            } else if (score > secondScore) {
                secondScore = score;
            }
        }
        if (best == null || bestScore < THRESHOLD || bestScore - secondScore < AMBIGUITY_GAP) {
            return Optional.empty();
        }
        return Optional.of(best);
    }

    /**
     * 1 : noms identiques ; 0,9 : les mots distinctifs de l'un sont tous dans l'autre ; sinon indice de Jaccard
     * (mots communs / mots distincts des deux noms).
     */
    static double score(Set<String> listing, Set<String> wanted) {
        if (listing.isEmpty()) {
            return 0;
        }
        if (listing.equals(wanted)) {
            return 1;
        }
        Set<String> listingDistinctive = distinctive(listing);
        Set<String> wantedDistinctive = distinctive(wanted);
        if (!listingDistinctive.isEmpty() && !wantedDistinctive.isEmpty()
                && (wanted.containsAll(listingDistinctive) || listing.containsAll(wantedDistinctive))) {
            return 0.9;
        }
        Set<String> union = new HashSet<>(listing);
        union.addAll(wanted);
        Set<String> common = new HashSet<>(listing);
        common.retainAll(wanted);
        return (double) common.size() / union.size();
    }

    private static Set<String> distinctive(Set<String> tokens) {
        return tokens.stream().filter(t -> !GENERIC_WORDS.contains(t) && t.length() >= 3).collect(Collectors.toSet());
    }

    private static boolean sameCity(String normalizedCity, String value) {
        String normalized = normalize(value);
        return !normalized.isEmpty() && (normalized.equals(normalizedCity) || normalized.contains(normalizedCity)
                || normalizedCity.contains(normalized));
    }

    static Set<String> tokens(String value) {
        return Arrays.stream(normalize(value).split(" "))
                .filter(t -> !t.isEmpty() && !STOP_WORDS.contains(t))
                .collect(Collectors.toSet());
    }

    /** Minuscules, sans accents, lettres et chiffres seulement (apostrophes et tirets deviennent des espaces). */
    static String normalize(String value) {
        if (value == null) {
            return "";
        }
        String decomposed = Normalizer.normalize(value, Normalizer.Form.NFD).replaceAll("\\p{M}+", "");
        return decomposed.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", " ").trim();
    }
}
