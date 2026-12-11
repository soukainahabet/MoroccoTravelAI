package ma.moroccotravel.api.controller;

import jakarta.validation.Valid;
import ma.moroccotravel.api.dto.EventRequest;
import ma.moroccotravel.api.dto.EventResponse;
import ma.moroccotravel.api.dto.PageResponse;
import ma.moroccotravel.api.entity.EventCategory;
import ma.moroccotravel.api.entity.ListingStatus;
import ma.moroccotravel.api.service.EventService;
import ma.moroccotravel.api.service.ListingCriteria;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.format.annotation.DateTimeFormat;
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
import java.time.LocalDate;

/**
 * Événements (tri par défaut : date de début).
 * Lecture publique (services actifs ; un administrateur voit aussi les inactifs et peut filtrer par statut),
 * écriture réservée au rôle ADMIN (cf. SecurityConfig).
 */
@RestController
@RequestMapping("/api/events")
public class EventController {

    private final EventService service;

    public EventController(EventService service) {
        this.service = service;
    }

    /**
     * Recherche paginée, filtres facultatifs combinés (ET) :
     * ?destinationId=&name=&city=&region=&eventCategory=&from=yyyy-MM-dd&to=yyyy-MM-dd&page=0&size=10&sort=name,asc
     */
    @GetMapping
    public PageResponse<EventResponse> search(
            @RequestParam(required = false) Long destinationId,
            @RequestParam(required = false) String name,
            @RequestParam(required = false) String city,
            @RequestParam(required = false) String region,
            @RequestParam(required = false) ListingStatus status,
            @RequestParam(required = false) EventCategory eventCategory,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @PageableDefault(size = PageDefaults.SIZE) Pageable pageable,
            Authentication authentication) {
        ListingCriteria criteria = new ListingCriteria(destinationId, name, city, region, status);
        return service.search(criteria, eventCategory, from, to, CurrentUser.isAdmin(authentication), pageable);
    }

    @GetMapping("/{id}")
    public EventResponse findById(@PathVariable Long id, Authentication authentication) {
        return service.findById(id, CurrentUser.isAdmin(authentication));
    }

    @PostMapping
    public ResponseEntity<EventResponse> create(@Valid @RequestBody EventRequest request) {
        EventResponse created = service.create(request);
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}").buildAndExpand(created.id()).toUri();
        return ResponseEntity.created(location).body(created);
    }

    @PutMapping("/{id}")
    public EventResponse update(@PathVariable Long id, @Valid @RequestBody EventRequest request) {
        return service.update(id, request);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }
}
