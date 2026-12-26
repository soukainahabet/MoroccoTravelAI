package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.ItineraryRequest;
import ma.moroccotravel.api.dto.ItineraryResponse;
import ma.moroccotravel.api.entity.CurrencyCode;
import ma.moroccotravel.api.entity.Itinerary;
import ma.moroccotravel.api.entity.TravelerProfile;
import ma.moroccotravel.api.exception.ExternalServiceException;
import ma.moroccotravel.api.exception.InvalidRequestException;
import ma.moroccotravel.api.exception.OperationNotAllowedException;
import ma.moroccotravel.api.exception.ResourceNotFoundException;
import ma.moroccotravel.api.repository.ItineraryItemRepository;
import ma.moroccotravel.api.repository.ItineraryRepository;
import ma.moroccotravel.api.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/**
 * E-3 : orchestration de la création et de la modification (taux éventuel obtenu entre deux essais, hors transaction),
 * avec le vrai {@link ItineraryService} sur des dépôts simulés (sans base ni réseau). L'absence de transaction pendant
 * l'appel au fournisseur est vérifiée avec les vrais proxys Spring dans {@link ItineraryTransactionBoundaryTest}.
 */
@ExtendWith(MockitoExtension.class)
class ItineraryCommandServiceTest {

    private static final LocalDate START = LocalDate.of(2027, 4, 3);
    private static final LocalDate END = LocalDate.of(2027, 4, 5);
    private static final LocalDate RATE_DATE = LocalDate.of(2026, 12, 20);

    @Mock
    private ItineraryRepository itineraryRepository;
    @Mock
    private ItineraryItemRepository itemRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private TargetResolver targetResolver;
    @Mock
    private ExchangeRateService exchangeRateService;

    private ItineraryCommandService commands;

    @BeforeEach
    void setUp() {
        commands = new ItineraryCommandService(new ItineraryService(itineraryRepository, itemRepository, userRepository,
                targetResolver, new TargetMapper()), exchangeRateService);
    }

    private static ItineraryRequest request(LocalDate start, LocalDate end, Long mainDestinationId, String budget,
                                            Optional<CurrencyCode> currency) {
        return new ItineraryRequest("Séjour", null, start, end, TravelerProfile.COUPLE, 2,
                budget == null ? null : new BigDecimal(budget), mainDestinationId, Set.of(), currency, null, null, null);
    }

    private static Itinerary saved(CurrencyCode currency, String rate) {
        Itinerary itinerary = new Itinerary();
        itinerary.setId(10L);
        itinerary.setUser(Fixtures.user(7L));
        itinerary.setTitle("Séjour");
        itinerary.setStartDate(START);
        itinerary.setEndDate(END);
        itinerary.setCurrency(currency);
        if (rate != null) {
            itinerary.setExchangeRate(new BigDecimal(rate));
            itinerary.setExchangeRateDate(LocalDate.of(2026, 12, 1));
            itinerary.setExchangeRateSource(ExchangeRateService.SOURCE);
        }
        return itinerary;
    }

    private void rateOf(CurrencyCode currency, String rate) {
        when(exchangeRateService.currentRate(currency)).thenReturn(new ExchangeRateService.Snapshot(currency,
                new BigDecimal(rate), RATE_DATE, ExchangeRateService.SOURCE));
    }

    private void savesAsIs() {
        when(itineraryRepository.saveAndFlush(any(Itinerary.class))).thenAnswer(invocation -> invocation.getArgument(0));
    }

    // ---------- Création ----------

    @Test
    void create_inEuros_readsOneRate_thenRedoesEveryCheck_andWritesOnce() {
        savesAsIs();
        rateOf(CurrencyCode.EUR, "0.09");

        ItineraryResponse response = commands.create(7L, request(START, END, null, "900", Optional.of(CurrencyCode.EUR)));

        assertThat(response.currency()).isEqualTo(CurrencyCode.EUR);
        assertThat(response.exchangeRate()).isEqualTo(new BigDecimal("0.09"));
        assertThat(response.exchangeRateDate()).isEqualTo(RATE_DATE);
        assertThat(response.budget()).isEqualByComparingTo("10000.00"); // 900 ÷ 0,09
        verify(exchangeRateService, times(1)).currentRate(any());
        verify(itineraryRepository, times(2)).countByUserId(7L); // plafond vérifié de nouveau au second essai
        verify(itineraryRepository, times(1)).saveAndFlush(any());
    }

    @Test
    void create_inDirhams_orWithoutCurrency_neverCallsTheProvider() {
        savesAsIs();

        assertThat(commands.create(7L, request(START, END, null, "900", Optional.of(CurrencyCode.MAD))).exchangeRate())
                .isNull();
        assertThat(commands.create(7L, request(START, END, null, "900", null)).exchangeRate()).isNull();

        verifyNoInteractions(exchangeRateService);
        verify(itineraryRepository, times(2)).saveAndFlush(any());
    }

    @Test
    void create_invalidData_isA400_beforeAnyRate() {
        assertThatThrownBy(() -> commands.create(7L, request(END, START, null, "900", Optional.of(CurrencyCode.EUR))))
                .isInstanceOf(InvalidRequestException.class);
        assertThatThrownBy(() -> commands.create(7L, request(START, START.plusDays(14), null, "900",
                Optional.of(CurrencyCode.EUR))))
                .isInstanceOf(InvalidRequestException.class);
        verifyNoInteractions(exchangeRateService);
        verify(itineraryRepository, never()).saveAndFlush(any());
    }

    @Test
    void create_unknownDestination_isA404_beforeAnyRate() {
        when(targetResolver.destination(99L)).thenThrow(new ResourceNotFoundException("Destination", 99L));

        assertThatThrownBy(() -> commands.create(7L, request(START, END, 99L, "900", Optional.of(CurrencyCode.EUR))))
                .isInstanceOf(ResourceNotFoundException.class);
        verifyNoInteractions(exchangeRateService);
    }

    @Test
    void create_atTheLimitOfItineraries_isA422_beforeAnyRate() {
        when(itineraryRepository.countByUserId(7L)).thenReturn((long) ItineraryService.MAX_ITINERARIES_PER_USER);

        assertThatThrownBy(() -> commands.create(7L, request(START, END, null, "900", Optional.of(CurrencyCode.EUR))))
                .isInstanceOf(OperationNotAllowedException.class)
                .hasMessageContaining("Nombre maximal d'itinéraires atteint");
        verifyNoInteractions(exchangeRateService);
    }

    @Test
    void create_rateUnavailable_isA503_andWritesNothing() {
        when(exchangeRateService.currentRate(CurrencyCode.EUR)).thenThrow(new ExternalServiceException(
                "Taux de change indisponible pour le moment : réessayez plus tard ou choisissez le dirham (MAD)"));

        assertThatThrownBy(() -> commands.create(7L, request(START, END, null, "900", Optional.of(CurrencyCode.EUR))))
                .isInstanceOf(ExternalServiceException.class);
        verify(itineraryRepository, times(1)).countByUserId(7L); // aucun second essai
        verify(itineraryRepository, never()).saveAndFlush(any());
    }

    // ---------- Modification ----------

    @Test
    void update_changingTheCurrency_firstAttemptStopsBeforeWriting_thenTheRateIsReadAndTheUpdateReplayedOnce() {
        Itinerary itinerary = saved(CurrencyCode.EUR, "0.09");
        when(itineraryRepository.findByIdAndUserId(10L, 7L)).thenReturn(Optional.of(itinerary));
        when(itineraryRepository.saveAndFlush(itinerary)).thenReturn(itinerary);
        rateOf(CurrencyCode.USD, "0.096788");

        ItineraryResponse response = commands.update(7L, 10L, request(START, END, null, "6000", Optional.of(CurrencyCode.USD)));

        assertThat(response.currency()).isEqualTo(CurrencyCode.USD);
        assertThat(response.exchangeRate()).isEqualTo(new BigDecimal("0.096788"));
        assertThat(response.budget()).isEqualByComparingTo("61991.16"); // 6 000 ÷ 0,096788
        verify(itineraryRepository, times(2)).findByIdAndUserId(10L, 7L); // relu au second essai (propriétaire, état)
        verify(itineraryRepository, times(1)).saveAndFlush(any());
        verify(exchangeRateService, times(1)).currentRate(any());
    }

    @Test
    void update_rateStillNeededAtTheSecondAttempt_concurrentChange_isA422_andWritesNothing() {
        // Devise absente de la requête : celle de l'itinéraire est gardée. Entre les deux essais, une autre requête l'a
        // fait passer de l'euro (sans taux) à la livre (sans taux) : le taux lu (EUR) ne convient plus.
        when(itineraryRepository.findByIdAndUserId(10L, 7L))
                .thenReturn(Optional.of(saved(CurrencyCode.EUR, null)), Optional.of(saved(CurrencyCode.GBP, null)));
        rateOf(CurrencyCode.EUR, "0.09");

        assertThatThrownBy(() -> commands.update(7L, 10L, request(START, END, null, "900", null)))
                .isInstanceOf(OperationNotAllowedException.class)
                .hasMessage(ItineraryCommandService.CONCURRENT_CHANGE);
        verify(exchangeRateService, times(1)).currentRate(any());
        verify(itineraryRepository, never()).saveAndFlush(any());
    }

    @Test
    void update_rateUnavailable_isA503_andWritesNothing() {
        Itinerary itinerary = saved(CurrencyCode.EUR, "0.09");
        when(itineraryRepository.findByIdAndUserId(10L, 7L)).thenReturn(Optional.of(itinerary));
        when(exchangeRateService.currentRate(CurrencyCode.USD)).thenThrow(new ExternalServiceException(
                "Taux de change indisponible pour le moment : réessayez plus tard ou choisissez le dirham (MAD)"));

        assertThatThrownBy(() -> commands.update(7L, 10L, request(START, END, null, "6000", Optional.of(CurrencyCode.USD))))
                .isInstanceOf(ExternalServiceException.class);
        assertThat(itinerary.getCurrency()).isEqualTo(CurrencyCode.EUR);
        assertThat(itinerary.getExchangeRate()).isEqualTo(new BigDecimal("0.09"));
        verify(itineraryRepository, never()).saveAndFlush(any());
    }

    @Test
    void update_budgetOnly_keepsTheFrozenRate_inOneAttempt_withoutCallingTheProvider() {
        Itinerary itinerary = saved(CurrencyCode.EUR, "0.09");
        when(itineraryRepository.findByIdAndUserId(10L, 7L)).thenReturn(Optional.of(itinerary));
        when(itineraryRepository.saveAndFlush(itinerary)).thenReturn(itinerary);

        commands.update(7L, 10L, request(START, END, null, "900", Optional.of(CurrencyCode.EUR)));

        assertThat(itinerary.getExchangeRate()).isEqualTo(new BigDecimal("0.09"));
        assertThat(itinerary.getExchangeRateDate()).isEqualTo(LocalDate.of(2026, 12, 1));
        assertThat(itinerary.getBudget()).isEqualByComparingTo("10000.00");
        verify(itineraryRepository, times(1)).findByIdAndUserId(10L, 7L);
        verifyNoInteractions(exchangeRateService);
    }

    @Test
    void update_backToDirhams_clearsTheRate_withoutCallingTheProvider() {
        Itinerary itinerary = saved(CurrencyCode.EUR, "0.09");
        when(itineraryRepository.findByIdAndUserId(10L, 7L)).thenReturn(Optional.of(itinerary));
        when(itineraryRepository.saveAndFlush(itinerary)).thenReturn(itinerary);

        commands.update(7L, 10L, request(START, END, null, "5000", Optional.of(CurrencyCode.MAD)));

        assertThat(itinerary.getCurrency()).isEqualTo(CurrencyCode.MAD);
        assertThat(itinerary.getExchangeRate()).isNull();
        assertThat(itinerary.getExchangeRateDate()).isNull();
        assertThat(itinerary.getExchangeRateSource()).isNull();
        assertThat(itinerary.getBudget()).isEqualByComparingTo("5000");
        verifyNoInteractions(exchangeRateService);
    }

    @Test
    void update_ofAnotherUsersItinerary_isA404_beforeAnyRate() {
        when(itineraryRepository.findByIdAndUserId(10L, 8L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> commands.update(8L, 10L, request(START, END, null, "6000", Optional.of(CurrencyCode.USD))))
                .isInstanceOf(ResourceNotFoundException.class);
        verifyNoInteractions(exchangeRateService);
    }
}
