package ma.moroccotravel.api.controller;

import jakarta.validation.Valid;
import ma.moroccotravel.api.dto.PageResponse;
import ma.moroccotravel.api.dto.ReservationRequest;
import ma.moroccotravel.api.dto.ReservationResponse;
import ma.moroccotravel.api.entity.ReservationStatus;
import ma.moroccotravel.api.service.ReservationService;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import java.net.URI;

/** Demandes de réservation de l'utilisateur connecté (sans paiement). */
@RestController
@RequestMapping("/api/reservations")
public class ReservationController {

    private final ReservationService service;

    public ReservationController(ReservationService service) {
        this.service = service;
    }

    @PostMapping
    public ResponseEntity<ReservationResponse> create(@AuthenticationPrincipal Jwt jwt,
                                                      @Valid @RequestBody ReservationRequest request) {
        ReservationResponse created = service.create(CurrentUser.id(jwt), request);
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}").buildAndExpand(created.id()).toUri();
        return ResponseEntity.created(location).body(created);
    }

    /** ?status=PENDING|CONFIRMED|REJECTED|CANCELLED (facultatif)&page=0&size=10&sort=createdAt,desc */
    @GetMapping
    public PageResponse<ReservationResponse> findMine(@AuthenticationPrincipal Jwt jwt,
                                                      @RequestParam(required = false) ReservationStatus status,
                                                      @PageableDefault(size = PageDefaults.SIZE) Pageable pageable) {
        return service.findMine(CurrentUser.id(jwt), status, pageable);
    }

    @GetMapping("/{id}")
    public ReservationResponse findById(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id) {
        return service.findMine(CurrentUser.id(jwt), id);
    }

    @PostMapping("/{id}/cancel")
    public ReservationResponse cancel(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id) {
        return service.cancel(CurrentUser.id(jwt), id);
    }
}
