package ma.moroccotravel.api.controller;

import jakarta.validation.Valid;
import ma.moroccotravel.api.dto.ListingSummaryResponse;
import ma.moroccotravel.api.dto.PageResponse;
import ma.moroccotravel.api.dto.UpdateListingStatusRequest;
import ma.moroccotravel.api.entity.ListingStatus;
import ma.moroccotravel.api.entity.ListingType;
import ma.moroccotravel.api.service.ListingAdminService;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Administration du catalogue, tous types et statuts (rôle ADMIN, cf. SecurityConfig). */
@RestController
@RequestMapping("/api/admin/listings")
public class AdminListingController {

    private final ListingAdminService service;

    public AdminListingController(ListingAdminService service) {
        this.service = service;
    }

    /** ?type=&status=&destinationId=&page=0&size=10&sort=name,asc */
    @GetMapping
    public PageResponse<ListingSummaryResponse> findAll(@RequestParam(required = false) ListingType type,
                                                        @RequestParam(required = false) ListingStatus status,
                                                        @RequestParam(required = false) Long destinationId,
                                                        @PageableDefault(size = PageDefaults.SIZE) Pageable pageable) {
        return service.findAll(type, status, destinationId, pageable);
    }

    @PutMapping("/{id}/status")
    public ListingSummaryResponse updateStatus(@PathVariable Long id,
                                               @Valid @RequestBody UpdateListingStatusRequest request) {
        return service.updateStatus(id, request.status());
    }
}
