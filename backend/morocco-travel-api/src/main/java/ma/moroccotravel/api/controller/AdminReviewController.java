package ma.moroccotravel.api.controller;

import jakarta.validation.Valid;
import ma.moroccotravel.api.dto.PageResponse;
import ma.moroccotravel.api.dto.ReviewResponse;
import ma.moroccotravel.api.dto.SentimentBackfillResponse;
import ma.moroccotravel.api.dto.UpdateReviewStatusRequest;
import ma.moroccotravel.api.entity.ReviewSentiment;
import ma.moroccotravel.api.entity.ReviewStatus;
import ma.moroccotravel.api.service.ReviewSentimentService;
import ma.moroccotravel.api.service.ReviewService;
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

/** Modération des avis (rôle ADMIN, cf. SecurityConfig). */
@RestController
@RequestMapping("/api/admin/reviews")
public class AdminReviewController {

    private final ReviewService service;
    private final ReviewSentimentService sentimentService;

    public AdminReviewController(ReviewService service, ReviewSentimentService sentimentService) {
        this.service = service;
        this.sentimentService = sentimentService;
    }

    /** ?status=VISIBLE|HIDDEN&sentiment=POSITIVE|NEUTRAL|NEGATIVE (facultatifs)&page=0&size=10&sort=createdAt,desc */
    @GetMapping
    public PageResponse<ReviewResponse> findAll(@RequestParam(required = false) ReviewStatus status,
                                                @RequestParam(required = false) ReviewSentiment sentiment,
                                                @PageableDefault(size = PageDefaults.SIZE) Pageable pageable) {
        return service.findForAdmin(status, sentiment, pageable);
    }

    /**
     * Rattrapage de l'analyse de sentiment : au plus {@code limit} (1 à 50, défaut 20) avis commentés non analysés,
     * les plus anciens d'abord. 503 si l'IA n'est pas configurée ou indisponible, 422 si un rattrapage est en cours.
     */
    @PostMapping("/sentiment/backfill")
    public SentimentBackfillResponse backfillSentiment(@RequestParam(required = false) Integer limit) {
        return sentimentService.backfill(limit);
    }

    /** HIDDEN : l'avis disparaît des listes publiques et son auteur est notifié. */
    @PutMapping("/{id}/status")
    public ReviewResponse updateStatus(@PathVariable Long id, @Valid @RequestBody UpdateReviewStatusRequest request) {
        return service.updateStatus(id, request.status());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        service.deleteAsAdmin(id);
        return ResponseEntity.noContent().build();
    }
}
