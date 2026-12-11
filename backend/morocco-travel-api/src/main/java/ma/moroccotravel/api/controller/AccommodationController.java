package ma.moroccotravel.api.controller;

import jakarta.validation.Valid;
import ma.moroccotravel.api.dto.AccommodationRequest;
import ma.moroccotravel.api.dto.AccommodationResponse;
import ma.moroccotravel.api.dto.PageResponse;
import ma.moroccotravel.api.entity.AccommodationType;
import ma.moroccotravel.api.entity.ListingStatus;
import ma.moroccotravel.api.service.AccommodationService;
import ma.moroccotravel.api.service.ListingCriteria;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import java.math.BigDecimal;
import java.net.URI;

/**
 * Hébergements (prix indicatifs par nuit, en dirhams).
 * Lecture publique (services actifs ; un administrateur voit aussi les inactifs et peut filtrer par statut),
 * écriture réservée au rôle ADMIN (cf. SecurityConfig).
 */
@RestController
@RequestMapping("/api/accommodations")
public class AccommodationController {

    private final AccommodationService service;

    public AccommodationController(AccommodationService service) {
        this.service = service;
    }

    /**
     * Recherche paginée, filtres facultatifs combinés (ET) :
     * ?destinationId=&name=&city=&region=&accommodationType=&minStars=&maxPrice=&page=0&size=10&sort=name,asc
     */
    @GetMapping
    public PageResponse<AccommodationResponse> search(
            @RequestParam(required = false) Long destinationId,
            @RequestParam(required = false) String name,
            @RequestParam(required = false) String city,
            @RequestParam(required = false) String region,
            @RequestParam(required = false) ListingStatus status,
            @RequestParam(required = false) AccommodationType accommodationType,
            @RequestParam(required = false) Integer minStars,
            @RequestParam(required = false) BigDecimal maxPrice,
            @PageableDefault(size = PageDefaults.SIZE) Pageable pageable,
            Authentication authentication) {
        ListingCriteria criteria = new ListingCriteria(destinationId, name, city, region, status);
        return service.search(criteria, accommodationType, minStars, maxPrice, CurrentUser.isAdmin(authentication), pageable);
    }

    @GetMapping("/{id}")
    public AccommodationResponse findById(@PathVariable Long id, Authentication authentication) {
        return service.findById(id, CurrentUser.isAdmin(authentication));
    }

    @PostMapping
    public ResponseEntity<AccommodationResponse> create(@Valid @RequestBody AccommodationRequest request) {
        AccommodationResponse created = service.create(request);
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}").buildAndExpand(created.id()).toUri();
        return ResponseEntity.created(location).body(created);
    }

    @PutMapping("/{id}")
    public AccommodationResponse update(@PathVariable Long id, @Valid @RequestBody AccommodationRequest request) {
        return service.update(id, request);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }
}
