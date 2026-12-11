package ma.moroccotravel.api.controller;

import jakarta.validation.Valid;
import ma.moroccotravel.api.dto.MediaRequest;
import ma.moroccotravel.api.dto.MediaResponse;
import ma.moroccotravel.api.service.MediaService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Médias (URL uniquement) : lecture publique, écriture ADMIN.
 * Les règles d'accès découlent des préfixes /api/destinations/**, /api/listings/** et /api/media/** (SecurityConfig).
 */
@RestController
public class MediaController {

    private final MediaService service;

    public MediaController(MediaService service) {
        this.service = service;
    }

    @GetMapping("/api/destinations/{destinationId}/media")
    public List<MediaResponse> findByDestination(@PathVariable Long destinationId) {
        return service.findByDestination(destinationId);
    }

    @PostMapping("/api/destinations/{destinationId}/media")
    @ResponseStatus(HttpStatus.CREATED)
    public MediaResponse addToDestination(@PathVariable Long destinationId, @Valid @RequestBody MediaRequest request) {
        return service.addToDestination(destinationId, request);
    }

    @GetMapping("/api/listings/{listingId}/media")
    public List<MediaResponse> findByListing(@PathVariable Long listingId, Authentication authentication) {
        return service.findByListing(listingId, CurrentUser.isAdmin(authentication));
    }

    @PostMapping("/api/listings/{listingId}/media")
    @ResponseStatus(HttpStatus.CREATED)
    public MediaResponse addToListing(@PathVariable Long listingId, @Valid @RequestBody MediaRequest request) {
        return service.addToListing(listingId, request);
    }

    @PutMapping("/api/media/{id}")
    public MediaResponse update(@PathVariable Long id, @Valid @RequestBody MediaRequest request) {
        return service.update(id, request);
    }

    @DeleteMapping("/api/media/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }
}
