package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.OpeningHoursRequest;
import ma.moroccotravel.api.dto.OpeningHoursResponse;
import ma.moroccotravel.api.dto.PageResponse;
import ma.moroccotravel.api.dto.RestaurantRequest;
import ma.moroccotravel.api.dto.RestaurantResponse;
import ma.moroccotravel.api.entity.ListingType;
import ma.moroccotravel.api.entity.OpeningHours;
import ma.moroccotravel.api.entity.PriceRange;
import ma.moroccotravel.api.entity.Restaurant;
import ma.moroccotravel.api.exception.InvalidRequestException;
import ma.moroccotravel.api.repository.ListingRepository;
import ma.moroccotravel.api.repository.ReservationRepository;
import ma.moroccotravel.api.repository.RestaurantRepository;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalTime;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import static ma.moroccotravel.api.repository.ListingSpecifications.attributeContains;
import static ma.moroccotravel.api.repository.ListingSpecifications.attributeEquals;

@Service
@Transactional(readOnly = true)
public class RestaurantService extends ListingCatalogService<Restaurant, RestaurantRequest, RestaurantResponse> {

    /** Du lundi au dimanche, puis par heure d'ouverture. */
    private static final Comparator<OpeningHours> WEEK_ORDER = Comparator
            .comparing(OpeningHours::getDayOfWeek)
            .thenComparing(OpeningHours::getOpensAt);

    public RestaurantService(RestaurantRepository repository, ListingRepository listingRepository,
                             ReservationRepository reservationRepository, TargetResolver targetResolver,
                             ListingCommonMapper commonMapper) {
        super(repository, listingRepository, reservationRepository, targetResolver, commonMapper,
                ListingType.RESTAURANT, "Restaurant", Set.of("averagePrice"), Sort.by("name").ascending());
    }

    /** Filtres propres : gamme de prix, cuisine (recherche partielle). */
    public PageResponse<RestaurantResponse> search(ListingCriteria criteria, PriceRange priceRange, String cuisine,
                                                   boolean admin, Pageable pageable) {
        return search(criteria, Arrays.asList(
                attributeEquals("priceRange", priceRange),
                attributeContains("cuisine", cuisine)), admin, pageable);
    }

    @Override
    protected Restaurant newEntity() {
        return new Restaurant();
    }

    @Override
    protected void applyDetails(Restaurant entity, RestaurantRequest request) {
        List<OpeningHours> hours = toOpeningHours(request.openingHours());
        entity.setCuisine(ListingCommonMapper.trimToNull(request.cuisine()));
        entity.setPriceRange(request.priceRange());
        entity.setAveragePrice(request.averagePrice());
        entity.getOpeningHours().clear();
        entity.getOpeningHours().addAll(hours);
    }

    /**
     * Horaires : une plage ne peut pas s'ouvrir et se fermer à la même heure, et deux plages d'un même jour
     * ne peuvent pas commencer à la même heure.
     */
    static List<OpeningHours> toOpeningHours(List<OpeningHoursRequest> requests) {
        if (requests == null) {
            return List.of();
        }
        Set<String> starts = new HashSet<>();
        for (OpeningHoursRequest slot : requests) {
            if (slot.opensAt().equals(slot.closesAt())) {
                throw new InvalidRequestException("Plage horaire invalide le %s : l'ouverture et la fermeture sont identiques"
                        .formatted(slot.dayOfWeek()));
            }
            if (!starts.add(slot.dayOfWeek() + "@" + slot.opensAt())) {
                throw new InvalidRequestException("Deux plages horaires commencent à %s le %s"
                        .formatted(slot.opensAt(), slot.dayOfWeek()));
            }
        }
        return requests.stream()
                .map(slot -> new OpeningHours(slot.dayOfWeek(), truncate(slot.opensAt()), truncate(slot.closesAt())))
                .sorted(WEEK_ORDER)
                .toList();
    }

    private static LocalTime truncate(LocalTime time) {
        return time.withNano(0);
    }

    @Override
    protected RestaurantResponse toResponse(Restaurant entity) {
        List<OpeningHoursResponse> hours = entity.getOpeningHours().stream()
                .sorted(WEEK_ORDER)
                .map(slot -> new OpeningHoursResponse(slot.getDayOfWeek(), slot.getOpensAt(), slot.getClosesAt()))
                .toList();
        return new RestaurantResponse(
                entity.getId(),
                commonMapper.targetMapper().toDestinationSummary(entity.getDestination()),
                entity.getName(),
                entity.getDescription(),
                entity.getAddress(),
                entity.getLatitude(),
                entity.getLongitude(),
                entity.getImageUrl(),
                entity.getStatus(),
                entity.getCuisine(),
                entity.getPriceRange(),
                entity.getAveragePrice(),
                hours,
                entity.getCreatedAt(),
                entity.getUpdatedAt());
    }
}
