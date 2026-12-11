package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.EventRequest;
import ma.moroccotravel.api.dto.EventResponse;
import ma.moroccotravel.api.dto.PageResponse;
import ma.moroccotravel.api.entity.Event;
import ma.moroccotravel.api.entity.EventCategory;
import ma.moroccotravel.api.entity.ListingType;
import ma.moroccotravel.api.exception.InvalidRequestException;
import ma.moroccotravel.api.repository.EventRepository;
import ma.moroccotravel.api.repository.ListingRepository;
import ma.moroccotravel.api.repository.ReservationRepository;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.Arrays;
import java.util.Set;

import static ma.moroccotravel.api.repository.ListingSpecifications.attributeAtLeast;
import static ma.moroccotravel.api.repository.ListingSpecifications.attributeAtMost;
import static ma.moroccotravel.api.repository.ListingSpecifications.attributeEquals;

/** Événements datés. Tri par défaut : date de début croissante. */
@Service
@Transactional(readOnly = true)
public class EventService extends ListingCatalogService<Event, EventRequest, EventResponse> {

    public EventService(EventRepository repository, ListingRepository listingRepository,
                        ReservationRepository reservationRepository, TargetResolver targetResolver,
                        ListingCommonMapper commonMapper) {
        super(repository, listingRepository, reservationRepository, targetResolver, commonMapper,
                ListingType.EVENT, "Événement", Set.of("startDate", "endDate", "price"),
                Sort.by("startDate").ascending().and(Sort.by("name").ascending()));
    }

    /**
     * Filtres propres : catégorie et période [from, to] (dates incluses) ; un événement est retenu
     * s'il chevauche la période (se termine après {@code from} et commence avant {@code to}).
     */
    public PageResponse<EventResponse> search(ListingCriteria criteria, EventCategory eventCategory, LocalDate from,
                                              LocalDate to, boolean admin, Pageable pageable) {
        if (from != null && to != null && to.isBefore(from)) {
            throw new InvalidRequestException("La date 'to' doit être postérieure ou égale à la date 'from'");
        }
        return search(criteria, Arrays.asList(
                attributeEquals("eventCategory", eventCategory),
                attributeAtLeast("endDate", from),
                attributeAtMost("startDate", to)), admin, pageable);
    }

    @Override
    protected Event newEntity() {
        return new Event();
    }

    @Override
    protected void applyDetails(Event entity, EventRequest request) {
        if (request.endDate().isBefore(request.startDate())) {
            throw new InvalidRequestException("La date de fin doit être postérieure ou égale à la date de début");
        }
        entity.setEventCategory(request.eventCategory());
        entity.setStartDate(request.startDate());
        entity.setEndDate(request.endDate());
        entity.setStartTime(request.startTime() == null ? null : request.startTime().withNano(0));
        entity.setPrice(request.price());
    }

    @Override
    protected EventResponse toResponse(Event entity) {
        return new EventResponse(
                entity.getId(),
                commonMapper.targetMapper().toDestinationSummary(entity.getDestination()),
                entity.getName(),
                entity.getDescription(),
                entity.getAddress(),
                entity.getLatitude(),
                entity.getLongitude(),
                entity.getImageUrl(),
                entity.getStatus(),
                entity.getEventCategory(),
                entity.getStartDate(),
                entity.getEndDate(),
                entity.getStartTime(),
                entity.getPrice(),
                entity.getCreatedAt(),
                entity.getUpdatedAt());
    }
}
