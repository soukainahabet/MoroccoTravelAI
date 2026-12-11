package ma.moroccotravel.api.controller;

import jakarta.validation.Valid;
import ma.moroccotravel.api.dto.PageResponse;
import ma.moroccotravel.api.dto.RestaurantRequest;
import ma.moroccotravel.api.dto.RestaurantResponse;
import ma.moroccotravel.api.entity.ListingStatus;
import ma.moroccotravel.api.entity.PriceRange;
import ma.moroccotravel.api.service.ListingCriteria;
import ma.moroccotravel.api.service.RestaurantService;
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

import java.net.URI;

/**
 * Restaurants (horaires d'ouverture inclus).
 * Lecture publique (services actifs ; un administrateur voit aussi les inactifs et peut filtrer par statut),
 * écriture réservée au rôle ADMIN (cf. SecurityConfig).
 */
@RestController
@RequestMapping("/api/restaurants")
public class RestaurantController {

    private final RestaurantService service;

    public RestaurantController(RestaurantService service) {
        this.service = service;
    }

    /**
     * Recherche paginée, filtres facultatifs combinés (ET) :
     * ?destinationId=&name=&city=&region=&priceRange=&cuisine=&page=0&size=10&sort=name,asc
     */
    @GetMapping
    public PageResponse<RestaurantResponse> search(
            @RequestParam(required = false) Long destinationId,
            @RequestParam(required = false) String name,
            @RequestParam(required = false) String city,
            @RequestParam(required = false) String region,
            @RequestParam(required = false) ListingStatus status,
            @RequestParam(required = false) PriceRange priceRange,
            @RequestParam(required = false) String cuisine,
            @PageableDefault(size = PageDefaults.SIZE) Pageable pageable,
            Authentication authentication) {
        ListingCriteria criteria = new ListingCriteria(destinationId, name, city, region, status);
        return service.search(criteria, priceRange, cuisine, CurrentUser.isAdmin(authentication), pageable);
    }

    @GetMapping("/{id}")
    public RestaurantResponse findById(@PathVariable Long id, Authentication authentication) {
        return service.findById(id, CurrentUser.isAdmin(authentication));
    }

    @PostMapping
    public ResponseEntity<RestaurantResponse> create(@Valid @RequestBody RestaurantRequest request) {
        RestaurantResponse created = service.create(request);
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}").buildAndExpand(created.id()).toUri();
        return ResponseEntity.created(location).body(created);
    }

    @PutMapping("/{id}")
    public RestaurantResponse update(@PathVariable Long id, @Valid @RequestBody RestaurantRequest request) {
        return service.update(id, request);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }
}
