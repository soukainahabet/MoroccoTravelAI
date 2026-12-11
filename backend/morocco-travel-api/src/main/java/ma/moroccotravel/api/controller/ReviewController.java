package ma.moroccotravel.api.controller;

import jakarta.validation.Valid;
import ma.moroccotravel.api.dto.CreateReviewRequest;
import ma.moroccotravel.api.dto.PageResponse;
import ma.moroccotravel.api.dto.RatingSummaryResponse;
import ma.moroccotravel.api.dto.ReviewResponse;
import ma.moroccotravel.api.dto.TargetQuery;
import ma.moroccotravel.api.dto.UpdateReviewRequest;
import ma.moroccotravel.api.service.ReviewService;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Avis et notes. Lecture publique (GET /api/reviews/**) ; publication, modification et suppression
 * par l'utilisateur connecté, sur ses propres avis uniquement.
 */
@RestController
public class ReviewController {

    private final ReviewService service;

    public ReviewController(ReviewService service) {
        this.service = service;
    }

    /** Avis visibles d'une cible : ?destinationId= OU ?listingId= (tri par défaut : plus récents d'abord). */
    @GetMapping("/api/reviews")
    public PageResponse<ReviewResponse> findVisible(@RequestParam(required = false) Long destinationId,
                                                    @RequestParam(required = false) Long listingId,
                                                    @PageableDefault(size = PageDefaults.SIZE) Pageable pageable,
                                                    @AuthenticationPrincipal Jwt jwt) {
        return service.findVisible(new TargetQuery(destinationId, listingId), CurrentUser.idOrNull(jwt), pageable);
    }

    /** Note moyenne et nombre d'avis : ?destinationId= OU ?listingId= */
    @GetMapping("/api/reviews/summary")
    public RatingSummaryResponse summary(@RequestParam(required = false) Long destinationId,
                                         @RequestParam(required = false) Long listingId) {
        return service.summary(new TargetQuery(destinationId, listingId));
    }

    @PostMapping("/api/reviews")
    @ResponseStatus(HttpStatus.CREATED)
    public ReviewResponse create(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody CreateReviewRequest request) {
        return service.create(CurrentUser.id(jwt), request);
    }

    @PutMapping("/api/reviews/{id}")
    public ReviewResponse update(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id,
                                 @Valid @RequestBody UpdateReviewRequest request) {
        return service.update(CurrentUser.id(jwt), id, request);
    }

    @DeleteMapping("/api/reviews/{id}")
    public ResponseEntity<Void> delete(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id) {
        service.delete(CurrentUser.id(jwt), id);
        return ResponseEntity.noContent().build();
    }

    /** Avis de l'utilisateur connecté, y compris ceux masqués par la modération. */
    @GetMapping("/api/users/me/reviews")
    public PageResponse<ReviewResponse> findMine(@AuthenticationPrincipal Jwt jwt,
                                                 @PageableDefault(size = PageDefaults.SIZE) Pageable pageable) {
        return service.findMine(CurrentUser.id(jwt), pageable);
    }
}
