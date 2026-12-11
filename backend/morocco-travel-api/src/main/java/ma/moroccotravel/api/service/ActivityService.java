package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.ActivityRequest;
import ma.moroccotravel.api.dto.ActivityResponse;
import ma.moroccotravel.api.dto.PageResponse;
import ma.moroccotravel.api.entity.Activity;
import ma.moroccotravel.api.entity.ActivityCategory;
import ma.moroccotravel.api.entity.ListingType;
import ma.moroccotravel.api.repository.ActivityRepository;
import ma.moroccotravel.api.repository.ListingRepository;
import ma.moroccotravel.api.repository.ReservationRepository;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.Arrays;
import java.util.Set;

import static ma.moroccotravel.api.repository.ListingSpecifications.attributeAtMost;
import static ma.moroccotravel.api.repository.ListingSpecifications.attributeEquals;

/** Activités et attractions (une seule table, distinguées par leur catégorie). */
@Service
@Transactional(readOnly = true)
public class ActivityService extends ListingCatalogService<Activity, ActivityRequest, ActivityResponse> {

    public ActivityService(ActivityRepository repository, ListingRepository listingRepository,
                           ReservationRepository reservationRepository, TargetResolver targetResolver,
                           ListingCommonMapper commonMapper) {
        super(repository, listingRepository, reservationRepository, targetResolver, commonMapper,
                ListingType.ACTIVITY, "Activité", Set.of("price", "durationMinutes"), Sort.by("name").ascending());
    }

    /** Filtres propres : catégorie, prix maximal. */
    public PageResponse<ActivityResponse> search(ListingCriteria criteria, ActivityCategory activityCategory,
                                                 BigDecimal maxPrice, boolean admin, Pageable pageable) {
        return search(criteria, Arrays.asList(
                attributeEquals("activityCategory", activityCategory),
                attributeAtMost("price", maxPrice)), admin, pageable);
    }

    @Override
    protected Activity newEntity() {
        return new Activity();
    }

    @Override
    protected void applyDetails(Activity entity, ActivityRequest request) {
        entity.setActivityCategory(request.activityCategory());
        entity.setDurationMinutes(request.durationMinutes());
        entity.setPrice(request.price());
    }

    @Override
    protected ActivityResponse toResponse(Activity entity) {
        return new ActivityResponse(
                entity.getId(),
                commonMapper.targetMapper().toDestinationSummary(entity.getDestination()),
                entity.getName(),
                entity.getDescription(),
                entity.getAddress(),
                entity.getLatitude(),
                entity.getLongitude(),
                entity.getImageUrl(),
                entity.getStatus(),
                entity.getActivityCategory(),
                entity.getDurationMinutes(),
                entity.getPrice(),
                entity.getCreatedAt(),
                entity.getUpdatedAt());
    }
}
