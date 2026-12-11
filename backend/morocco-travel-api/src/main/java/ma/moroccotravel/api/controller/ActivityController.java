package ma.moroccotravel.api.controller;

import jakarta.validation.Valid;
import ma.moroccotravel.api.dto.ActivityRequest;
import ma.moroccotravel.api.dto.ActivityResponse;
import ma.moroccotravel.api.dto.PageResponse;
import ma.moroccotravel.api.entity.ActivityCategory;
import ma.moroccotravel.api.entity.ListingStatus;
import ma.moroccotravel.api.service.ActivityService;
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
 * Activités et attractions.
 * Lecture publique (services actifs ; un administrateur voit aussi les inactifs et peut filtrer par statut),
 * écriture réservée au rôle ADMIN (cf. SecurityConfig).
 */
@RestController
@RequestMapping("/api/activities")
public class ActivityController {

    private final ActivityService service;

    public ActivityController(ActivityService service) {
        this.service = service;
    }

    /**
     * Recherche paginée, filtres facultatifs combinés (ET) :
     * ?destinationId=&name=&city=&region=&activityCategory=&maxPrice=&page=0&size=10&sort=name,asc
     */
    @GetMapping
    public PageResponse<ActivityResponse> search(
            @RequestParam(required = false) Long destinationId,
            @RequestParam(required = false) String name,
            @RequestParam(required = false) String city,
            @RequestParam(required = false) String region,
            @RequestParam(required = false) ListingStatus status,
            @RequestParam(required = false) ActivityCategory activityCategory,
            @RequestParam(required = false) BigDecimal maxPrice,
            @PageableDefault(size = PageDefaults.SIZE) Pageable pageable,
            Authentication authentication) {
        ListingCriteria criteria = new ListingCriteria(destinationId, name, city, region, status);
        return service.search(criteria, activityCategory, maxPrice, CurrentUser.isAdmin(authentication), pageable);
    }

    @GetMapping("/{id}")
    public ActivityResponse findById(@PathVariable Long id, Authentication authentication) {
        return service.findById(id, CurrentUser.isAdmin(authentication));
    }

    @PostMapping
    public ResponseEntity<ActivityResponse> create(@Valid @RequestBody ActivityRequest request) {
        ActivityResponse created = service.create(request);
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}").buildAndExpand(created.id()).toUri();
        return ResponseEntity.created(location).body(created);
    }

    @PutMapping("/{id}")
    public ActivityResponse update(@PathVariable Long id, @Valid @RequestBody ActivityRequest request) {
        return service.update(id, request);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }
}
