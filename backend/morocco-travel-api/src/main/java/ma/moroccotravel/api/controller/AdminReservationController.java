package ma.moroccotravel.api.controller;

import jakarta.validation.Valid;
import ma.moroccotravel.api.dto.PageResponse;
import ma.moroccotravel.api.dto.ReservationDecisionRequest;
import ma.moroccotravel.api.dto.ReservationResponse;
import ma.moroccotravel.api.entity.ReservationStatus;
import ma.moroccotravel.api.service.ReservationService;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Traitement des demandes de réservation (rôle ADMIN, cf. SecurityConfig). Le demandeur est notifié. */
@RestController
@RequestMapping("/api/admin/reservations")
public class AdminReservationController {

    private final ReservationService service;

    public AdminReservationController(ReservationService service) {
        this.service = service;
    }

    /** ?status=&listingId=&page=0&size=10&sort=createdAt,desc */
    @GetMapping
    public PageResponse<ReservationResponse> findAll(@RequestParam(required = false) ReservationStatus status,
                                                     @RequestParam(required = false) Long listingId,
                                                     @PageableDefault(size = PageDefaults.SIZE) Pageable pageable) {
        return service.findForAdmin(status, listingId, pageable);
    }

    @GetMapping("/{id}")
    public ReservationResponse findById(@PathVariable Long id) {
        return service.findForAdmin(id);
    }

    /** Corps facultatif : {"adminNote": "..."} transmis au demandeur. */
    @PostMapping("/{id}/confirm")
    public ReservationResponse confirm(@PathVariable Long id,
                                       @Valid @RequestBody(required = false) ReservationDecisionRequest request) {
        return service.confirm(id, request == null ? null : request.adminNote());
    }

    @PostMapping("/{id}/reject")
    public ReservationResponse reject(@PathVariable Long id,
                                      @Valid @RequestBody(required = false) ReservationDecisionRequest request) {
        return service.reject(id, request == null ? null : request.adminNote());
    }
}
