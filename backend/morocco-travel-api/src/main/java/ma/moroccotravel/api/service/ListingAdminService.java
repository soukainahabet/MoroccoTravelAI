package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.ListingSummaryResponse;
import ma.moroccotravel.api.dto.PageResponse;
import ma.moroccotravel.api.entity.Listing;
import ma.moroccotravel.api.entity.ListingStatus;
import ma.moroccotravel.api.entity.ListingType;
import ma.moroccotravel.api.exception.ResourceNotFoundException;
import ma.moroccotravel.api.repository.ListingRepository;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Set;

/** Vue d'administration du catalogue, tous types et statuts confondus. */
@Service
@Transactional(readOnly = true)
public class ListingAdminService {

    static final Set<String> SORTABLE_FIELDS = Set.of("id", "name", "type", "status", "createdAt", "updatedAt");
    private static final Sort DEFAULT_SORT = Sort.by("name").ascending();

    private final ListingRepository listingRepository;
    private final ListingCommonMapper mapper;

    public ListingAdminService(ListingRepository listingRepository, ListingCommonMapper mapper) {
        this.listingRepository = listingRepository;
        this.mapper = mapper;
    }

    public PageResponse<ListingSummaryResponse> findAll(ListingType type, ListingStatus status, Long destinationId,
                                                        Pageable pageable) {
        Pageable validated = PageableSupport.withValidatedSort(pageable, SORTABLE_FIELDS, DEFAULT_SORT);
        return PageResponse.from(listingRepository.findForAdmin(type, status, destinationId, validated),
                mapper::toSummary);
    }

    /** Active ou désactive un service : un service inactif disparaît du catalogue public et n'est plus réservable. */
    @Transactional
    public ListingSummaryResponse updateStatus(Long id, ListingStatus status) {
        Listing listing = listingRepository.findWithDestinationById(id)
                .orElseThrow(() -> new ResourceNotFoundException(TargetResolver.LISTING, id));
        listing.setStatus(status);
        return mapper.toSummary(listingRepository.saveAndFlush(listing));
    }
}
