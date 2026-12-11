package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.FavoriteRequest;
import ma.moroccotravel.api.dto.FavoriteResponse;
import ma.moroccotravel.api.dto.PageResponse;
import ma.moroccotravel.api.entity.Favorite;
import ma.moroccotravel.api.exception.DuplicateResourceException;
import ma.moroccotravel.api.exception.OperationNotAllowedException;
import ma.moroccotravel.api.exception.ResourceNotFoundException;
import ma.moroccotravel.api.repository.FavoriteRepository;
import ma.moroccotravel.api.repository.UserRepository;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Set;

/** Favoris de l'utilisateur connecté (destinations et services actifs). */
@Service
@Transactional(readOnly = true)
public class FavoriteService {

    static final int MAX_FAVORITES = 500;
    static final Set<String> SORTABLE_FIELDS = Set.of("id", "createdAt");
    private static final Sort DEFAULT_SORT = Sort.by("createdAt").descending();
    private static final String RESOURCE = "Favori";

    private final FavoriteRepository favoriteRepository;
    private final UserRepository userRepository;
    private final TargetResolver targetResolver;
    private final TargetMapper targetMapper;

    public FavoriteService(FavoriteRepository favoriteRepository, UserRepository userRepository,
                           TargetResolver targetResolver, TargetMapper targetMapper) {
        this.favoriteRepository = favoriteRepository;
        this.userRepository = userRepository;
        this.targetResolver = targetResolver;
        this.targetMapper = targetMapper;
    }

    @Transactional
    public FavoriteResponse add(Long userId, FavoriteRequest request) {
        Target target = targetResolver.resolve(request);
        boolean exists = target.isDestination()
                ? favoriteRepository.existsByUserIdAndDestinationId(userId, target.destination().getId())
                : favoriteRepository.existsByUserIdAndListingId(userId, target.listing().getId());
        if (exists) {
            throw new DuplicateResourceException("Cet élément est déjà dans vos favoris");
        }
        if (favoriteRepository.countByUserId(userId) >= MAX_FAVORITES) {
            throw new OperationNotAllowedException("Nombre maximal de favoris atteint (%d)".formatted(MAX_FAVORITES));
        }
        Favorite favorite = new Favorite();
        favorite.setUser(userRepository.getReferenceById(userId));
        favorite.setDestination(target.destination());
        favorite.setListing(target.listing());
        return toResponse(favoriteRepository.saveAndFlush(favorite));
    }

    public PageResponse<FavoriteResponse> findMine(Long userId, Pageable pageable) {
        Pageable validated = PageableSupport.withValidatedSort(pageable, SORTABLE_FIELDS, DEFAULT_SORT);
        return PageResponse.from(favoriteRepository.findByUserId(userId, validated), this::toResponse);
    }

    @Transactional
    public void remove(Long userId, Long id) {
        Favorite favorite = favoriteRepository.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new ResourceNotFoundException(RESOURCE, id));
        favoriteRepository.delete(favorite);
    }

    private FavoriteResponse toResponse(Favorite favorite) {
        return new FavoriteResponse(favorite.getId(),
                targetMapper.toSummary(favorite.getDestination(), favorite.getListing()), favorite.getCreatedAt());
    }
}
