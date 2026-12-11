package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.FavoriteRequest;
import ma.moroccotravel.api.dto.FavoriteResponse;
import ma.moroccotravel.api.dto.TargetType;
import ma.moroccotravel.api.entity.Favorite;
import ma.moroccotravel.api.entity.ListingStatus;
import ma.moroccotravel.api.exception.DuplicateResourceException;
import ma.moroccotravel.api.exception.InvalidRequestException;
import ma.moroccotravel.api.exception.ResourceNotFoundException;
import ma.moroccotravel.api.repository.DestinationRepository;
import ma.moroccotravel.api.repository.FavoriteRepository;
import ma.moroccotravel.api.repository.ListingRepository;
import ma.moroccotravel.api.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Favoris, avec le vrai {@link TargetResolver} (règle "exactement une cible", service inactif = introuvable). */
@ExtendWith(MockitoExtension.class)
class FavoriteServiceTest {

    @Mock
    private FavoriteRepository favoriteRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private DestinationRepository destinationRepository;
    @Mock
    private ListingRepository listingRepository;

    private FavoriteService service;

    @BeforeEach
    void setUp() {
        service = new FavoriteService(favoriteRepository, userRepository,
                new TargetResolver(destinationRepository, listingRepository), new TargetMapper());
    }

    @Test
    void add_listing_returnsTargetSummaryWithDestinationCity() {
        when(listingRepository.findWithDestinationById(5L)).thenReturn(Optional.of(Fixtures.accommodation(5L)));
        when(userRepository.getReferenceById(7L)).thenReturn(Fixtures.user(7L));
        when(favoriteRepository.saveAndFlush(any(Favorite.class))).thenAnswer(inv -> inv.getArgument(0));

        FavoriteResponse response = service.add(7L, new FavoriteRequest(null, 5L));

        assertThat(response.target().type()).isEqualTo(TargetType.ACCOMMODATION);
        assertThat(response.target().city()).isEqualTo("Marrakech");
        assertThat(response.target().destinationId()).isEqualTo(1L);
    }

    @Test
    void add_requiresExactlyOneTarget() {
        assertThatThrownBy(() -> service.add(7L, new FavoriteRequest(null, null)))
                .isInstanceOf(InvalidRequestException.class);
        assertThatThrownBy(() -> service.add(7L, new FavoriteRequest(1L, 5L)))
                .isInstanceOf(InvalidRequestException.class);
    }

    @Test
    void add_inactiveListing_isNotFound() {
        var inactive = Fixtures.activity(6L);
        inactive.setStatus(ListingStatus.INACTIVE);
        when(listingRepository.findWithDestinationById(6L)).thenReturn(Optional.of(inactive));

        assertThatThrownBy(() -> service.add(7L, new FavoriteRequest(null, 6L)))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void add_duplicate_isConflict() {
        when(destinationRepository.findById(1L)).thenReturn(Optional.of(Fixtures.destination(1L)));
        when(favoriteRepository.existsByUserIdAndDestinationId(7L, 1L)).thenReturn(true);

        assertThatThrownBy(() -> service.add(7L, new FavoriteRequest(1L, null)))
                .isInstanceOf(DuplicateResourceException.class);
        verify(favoriteRepository, never()).saveAndFlush(any());
    }

    @Test
    void remove_favoriteOfAnotherUser_isNotFound() {
        when(favoriteRepository.findByIdAndUserId(3L, 99L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.remove(99L, 3L)).isInstanceOf(ResourceNotFoundException.class);
        verify(favoriteRepository, never()).delete(any());
    }
}
