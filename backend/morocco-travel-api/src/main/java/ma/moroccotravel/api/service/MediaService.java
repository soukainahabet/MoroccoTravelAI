package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.MediaRequest;
import ma.moroccotravel.api.dto.MediaResponse;
import ma.moroccotravel.api.entity.Destination;
import ma.moroccotravel.api.entity.Listing;
import ma.moroccotravel.api.entity.Media;
import ma.moroccotravel.api.exception.OperationNotAllowedException;
import ma.moroccotravel.api.exception.ResourceNotFoundException;
import ma.moroccotravel.api.repository.MediaRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/** Médias (URL et métadonnées uniquement) des destinations et des services touristiques. */
@Service
@Transactional(readOnly = true)
public class MediaService {

    static final int MAX_MEDIA_PER_TARGET = 50;
    private static final String RESOURCE = "Média";

    private final MediaRepository mediaRepository;
    private final TargetResolver targetResolver;

    public MediaService(MediaRepository mediaRepository, TargetResolver targetResolver) {
        this.mediaRepository = mediaRepository;
        this.targetResolver = targetResolver;
    }

    public List<MediaResponse> findByDestination(Long destinationId) {
        targetResolver.destination(destinationId);
        return mediaRepository.findByDestinationIdOrderByPositionAscIdAsc(destinationId).stream()
                .map(MediaService::toResponse).toList();
    }

    /** Médias d'un service : 404 si le service est inactif, sauf pour un administrateur. */
    public List<MediaResponse> findByListing(Long listingId, boolean admin) {
        targetResolver.visibleListing(listingId, admin);
        return mediaRepository.findByListingIdOrderByPositionAscIdAsc(listingId).stream()
                .map(MediaService::toResponse).toList();
    }

    @Transactional
    public MediaResponse addToDestination(Long destinationId, MediaRequest request) {
        Destination destination = targetResolver.destination(destinationId);
        long count = mediaRepository.countByDestinationId(destinationId);
        Media media = newMedia(request, count);
        media.setDestination(destination);
        return toResponse(mediaRepository.saveAndFlush(media));
    }

    @Transactional
    public MediaResponse addToListing(Long listingId, MediaRequest request) {
        Listing listing = targetResolver.visibleListing(listingId, true);
        long count = mediaRepository.countByListingId(listingId);
        Media media = newMedia(request, count);
        media.setListing(listing);
        return toResponse(mediaRepository.saveAndFlush(media));
    }

    @Transactional
    public MediaResponse update(Long id, MediaRequest request) {
        Media media = getExisting(id);
        apply(media, request, media.getPosition());
        return toResponse(mediaRepository.saveAndFlush(media));
    }

    @Transactional
    public void delete(Long id) {
        mediaRepository.delete(getExisting(id));
    }

    private Media newMedia(MediaRequest request, long existingCount) {
        if (existingCount >= MAX_MEDIA_PER_TARGET) {
            throw new OperationNotAllowedException(
                    "Nombre maximal de médias atteint (%d)".formatted(MAX_MEDIA_PER_TARGET));
        }
        Media media = new Media();
        apply(media, request, (int) existingCount);
        return media;
    }

    /** Position absente : conservée (modification) ou en dernier (ajout). */
    private static void apply(Media media, MediaRequest request, int defaultPosition) {
        media.setMediaType(request.mediaType());
        media.setUrl(request.url().trim());
        media.setCaption(ListingCommonMapper.trimToNull(request.caption()));
        media.setPosition(request.position() != null ? request.position() : defaultPosition);
    }

    private Media getExisting(Long id) {
        return mediaRepository.findById(id).orElseThrow(() -> new ResourceNotFoundException(RESOURCE, id));
    }

    static MediaResponse toResponse(Media media) {
        return new MediaResponse(media.getId(), media.getMediaType(), media.getUrl(), media.getCaption(),
                media.getPosition(), media.getCreatedAt(), media.getUpdatedAt());
    }
}
