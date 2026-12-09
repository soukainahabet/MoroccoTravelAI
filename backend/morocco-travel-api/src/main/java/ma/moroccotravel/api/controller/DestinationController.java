package ma.moroccotravel.api.controller;

import jakarta.validation.Valid;
import ma.moroccotravel.api.dto.CreateDestinationRequest;
import ma.moroccotravel.api.dto.DestinationResponse;
import ma.moroccotravel.api.dto.PageResponse;
import ma.moroccotravel.api.dto.UpdateDestinationRequest;
import ma.moroccotravel.api.entity.DestinationCategory;
import ma.moroccotravel.api.service.DestinationService;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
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

@RestController
@RequestMapping("/api/destinations")
public class DestinationController {

    /** Taille de page par défaut, commune à tous les endpoints paginés (la page par défaut est 0). */
    private static final int DEFAULT_PAGE_SIZE = 10;

    private final DestinationService destinationService;

    public DestinationController(DestinationService destinationService) {
        this.destinationService = destinationService;
    }

    /**
     * Liste paginée : ?page=0&size=10&sort=name,asc (paramètres facultatifs).
     * Par défaut : page 0, 10 éléments, tri par nom croissant.
     */
    @GetMapping
    public PageResponse<DestinationResponse> findAll(@PageableDefault(size = DEFAULT_PAGE_SIZE) Pageable pageable) {
        return destinationService.findAll(pageable);
    }

    /**
     * Recherche paginée, filtres facultatifs et combinables (ET) :
     * ?name=&city=&region=&category=&page=0&size=10&sort=name,asc
     */
    @GetMapping("/search")
    public PageResponse<DestinationResponse> search(@RequestParam(required = false) String name,
                                                    @RequestParam(required = false) String city,
                                                    @RequestParam(required = false) String region,
                                                    @RequestParam(required = false) DestinationCategory category,
                                                    @PageableDefault(size = DEFAULT_PAGE_SIZE) Pageable pageable) {
        return destinationService.search(name, city, region, category, pageable);
    }

    @GetMapping("/{id}")
    public DestinationResponse findById(@PathVariable Long id) {
        return destinationService.findById(id);
    }

    @PostMapping
    public ResponseEntity<DestinationResponse> create(@Valid @RequestBody CreateDestinationRequest request) {
        DestinationResponse created = destinationService.create(request);
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}").buildAndExpand(created.id()).toUri();
        return ResponseEntity.created(location).body(created);
    }

    @PutMapping("/{id}")
    public DestinationResponse update(@PathVariable Long id, @Valid @RequestBody UpdateDestinationRequest request) {
        return destinationService.update(id, request);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        destinationService.delete(id);
        return ResponseEntity.noContent().build();
    }
}
