package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.AccommodationRequest;
import ma.moroccotravel.api.dto.AccommodationResponse;
import ma.moroccotravel.api.dto.PageResponse;
import ma.moroccotravel.api.entity.Accommodation;
import ma.moroccotravel.api.entity.AccommodationType;
import ma.moroccotravel.api.entity.ListingType;
import ma.moroccotravel.api.repository.AccommodationRepository;
import ma.moroccotravel.api.repository.ListingRepository;
import ma.moroccotravel.api.repository.ReservationRepository;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.Arrays;
import java.util.Set;

import static ma.moroccotravel.api.repository.ListingSpecifications.attributeAtLeast;
import static ma.moroccotravel.api.repository.ListingSpecifications.attributeAtMost;
import static ma.moroccotravel.api.repository.ListingSpecifications.attributeEquals;

@Service
@Transactional(readOnly = true)
public class AccommodationService
        extends ListingCatalogService<Accommodation, AccommodationRequest, AccommodationResponse> {

    public AccommodationService(AccommodationRepository repository, ListingRepository listingRepository,
                                ReservationRepository reservationRepository, TargetResolver targetResolver,
                                ListingCommonMapper commonMapper) {
        super(repository, listingRepository, reservationRepository, targetResolver, commonMapper,
                ListingType.ACCOMMODATION, "Hébergement", Set.of("pricePerNight", "starRating"),
                Sort.by("name").ascending());
    }

    /** Filtres propres : type d'hébergement, nombre d'étoiles minimal, prix par nuit maximal. */
    public PageResponse<AccommodationResponse> search(ListingCriteria criteria, AccommodationType accommodationType,
                                                      Integer minStars, BigDecimal maxPrice, boolean admin,
                                                      Pageable pageable) {
        return search(criteria, Arrays.asList(
                attributeEquals("accommodationType", accommodationType),
                attributeAtLeast("starRating", minStars),
                attributeAtMost("pricePerNight", maxPrice)), admin, pageable);
    }

    @Override
    protected Accommodation newEntity() {
        return new Accommodation();
    }

    @Override
    protected void applyDetails(Accommodation entity, AccommodationRequest request) {
        entity.setAccommodationType(request.accommodationType());
        entity.setStarRating(request.starRating());
        entity.setPricePerNight(request.pricePerNight());
        entity.setCheckInTime(request.checkInTime());
        entity.setCheckOutTime(request.checkOutTime());
    }

    @Override
    protected AccommodationResponse toResponse(Accommodation entity) {
        return new AccommodationResponse(
                entity.getId(),
                commonMapper.targetMapper().toDestinationSummary(entity.getDestination()),
                entity.getName(),
                entity.getDescription(),
                entity.getAddress(),
                entity.getLatitude(),
                entity.getLongitude(),
                entity.getImageUrl(),
                entity.getStatus(),
                entity.getAccommodationType(),
                entity.getStarRating(),
                entity.getPricePerNight(),
                entity.getCheckInTime(),
                entity.getCheckOutTime(),
                entity.getCreatedAt(),
                entity.getUpdatedAt());
    }
}
