package ma.moroccotravel.api.service;

import ma.moroccotravel.api.ai.TravelPlanGenerator;
import ma.moroccotravel.api.dto.AssistantSaveRequest;
import ma.moroccotravel.api.dto.ItineraryItemRequest;
import ma.moroccotravel.api.dto.ItineraryRequest;
import ma.moroccotravel.api.dto.ItineraryResponse;
import ma.moroccotravel.api.entity.CurrencyCode;
import ma.moroccotravel.api.entity.Itinerary;
import ma.moroccotravel.api.entity.TravelerProfile;
import ma.moroccotravel.api.exception.ExternalServiceException;
import ma.moroccotravel.api.repository.ItineraryItemRepository;
import ma.moroccotravel.api.repository.ItineraryRepository;
import ma.moroccotravel.api.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.aop.support.AopUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.EnableTransactionManagement;
import org.springframework.transaction.support.AbstractPlatformTransactionManager;
import org.springframework.transaction.support.DefaultTransactionStatus;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/**
 * E-3 : frontière transactionnelle des écritures d'itinéraires, avec les vrais proxys Spring (sans base ni réseau).
 * Le taux de change n'est jamais demandé au fournisseur pendant une transaction : chaque lecture du taux a lieu
 * entre un premier essai annulé (avant toute écriture) et le second essai, seul validé. Contexte Spring minimal
 * (aucune DataSource), comme {@link AssistantTransactionBoundaryTest}.
 */
@SpringJUnitConfig(ItineraryTransactionBoundaryTest.Config.class)
@ActiveProfiles("test")
class ItineraryTransactionBoundaryTest {

    private static final LocalDate START = LocalDate.of(2027, 4, 3);
    private static final LocalDate END = LocalDate.of(2027, 4, 5);

    static final ItineraryRepository ITINERARIES = mock(ItineraryRepository.class);
    static final ItineraryItemRepository ITEMS = mock(ItineraryItemRepository.class);
    static final TargetResolver TARGETS = mock(TargetResolver.class);
    static final ExchangeRateService RATES = mock(ExchangeRateService.class);

    /** Gestionnaire de transactions factice : compte les transactions ouvertes, validées et annulées. */
    static final class RecordingTransactionManager extends AbstractPlatformTransactionManager {
        int begun;
        int committed;
        int rolledBack;

        @Override
        protected Object doGetTransaction() {
            return new Object();
        }

        @Override
        protected void doBegin(Object transaction, TransactionDefinition definition) {
            begun++;
        }

        @Override
        protected void doCommit(DefaultTransactionStatus status) {
            committed++;
        }

        @Override
        protected void doRollback(DefaultTransactionStatus status) {
            rolledBack++;
        }
    }

    @Configuration(proxyBeanMethods = false)
    @EnableTransactionManagement
    static class Config {

        @Bean
        RecordingTransactionManager transactionManager() {
            return new RecordingTransactionManager();
        }

        @Bean
        ItineraryService itineraryService() {
            return new ItineraryService(ITINERARIES, ITEMS, mock(UserRepository.class), TARGETS, new TargetMapper());
        }

        @Bean
        ItineraryCommandService itineraryCommandService(ItineraryService itineraryService) {
            return new ItineraryCommandService(itineraryService, RATES);
        }

        @Bean
        AssistantService assistantService(ItineraryService itineraryService) {
            return new AssistantService(mock(TravelPlanGenerator.class), mock(AssistantCatalogLoader.class),
                    itineraryService, mock(AssistantRateLimiter.class), RATES, Clock.systemUTC());
        }
    }

    @Autowired
    private ItineraryService itineraryService;
    @Autowired
    private ItineraryCommandService commands;
    @Autowired
    private AssistantService assistant;
    @Autowired
    private RecordingTransactionManager transactionManager;

    private final List<String> observed = new ArrayList<>();
    /** Dernier itinéraire écrit (relu par l'ajout des étapes de l'assistant). */
    private final AtomicReference<Itinerary> written = new AtomicReference<>();

    private static final String IN_TX = "active=true,readOnly=false";
    private static final String NO_TX = "active=false,readOnly=false";

    @BeforeEach
    void setUp() {
        reset(ITINERARIES, ITEMS, TARGETS, RATES);
        transactionManager.begun = 0;
        transactionManager.committed = 0;
        transactionManager.rolledBack = 0;
        when(ITINERARIES.countByUserId(7L)).thenAnswer(invocation -> {
            observed.add("count:" + state());
            return 0L;
        });
        when(ITINERARIES.saveAndFlush(any(Itinerary.class))).thenAnswer(invocation -> {
            observed.add("save:" + state());
            Itinerary itinerary = invocation.getArgument(0);
            if (itinerary.getId() == null) {
                itinerary.setId(40L);
            }
            written.set(itinerary);
            return itinerary;
        });
        when(RATES.currentRate(any())).thenAnswer(invocation -> {
            observed.add("rate:" + state());
            CurrencyCode currency = invocation.getArgument(0);
            return new ExchangeRateService.Snapshot(currency, new BigDecimal("0.09"), LocalDate.of(2026, 12, 20),
                    ExchangeRateService.SOURCE);
        });
    }

    private static String state() {
        return "active=" + TransactionSynchronizationManager.isActualTransactionActive()
                + ",readOnly=" + TransactionSynchronizationManager.isCurrentTransactionReadOnly();
    }

    private static ItineraryRequest request(String budget, Optional<CurrencyCode> currency) {
        return new ItineraryRequest("Séjour", null, START, END, TravelerProfile.COUPLE, 2, new BigDecimal(budget), null,
                Set.of(), currency, null, null, null);
    }

    /** Itinéraire 10 de l'utilisateur 7, relu à chaque essai (nouvelle instance, comme une nouvelle transaction). */
    private void ownedInEuros() {
        when(ITINERARIES.findByIdAndUserId(10L, 7L)).thenAnswer(invocation -> {
            observed.add("load:" + state());
            Itinerary itinerary = new Itinerary();
            itinerary.setId(10L);
            itinerary.setUser(Fixtures.user(7L));
            itinerary.setTitle("Séjour");
            itinerary.setStartDate(START);
            itinerary.setEndDate(END);
            itinerary.setCurrency(CurrencyCode.EUR);
            itinerary.setExchangeRate(new BigDecimal("0.09"));
            itinerary.setExchangeRateDate(LocalDate.of(2026, 12, 1));
            itinerary.setExchangeRateSource(ExchangeRateService.SOURCE);
            return Optional.of(itinerary);
        });
    }

    @Test
    void theWritesGoThroughTheTransactionalProxy_andTheOrchestrationHasNone() {
        assertThat(AopUtils.isAopProxy(itineraryService)).isTrue();
        assertThat(AopUtils.isAopProxy(commands)).isFalse();
        assertThat(AopUtils.isAopProxy(assistant)).isFalse();
    }

    @Test
    void create_inEuros_readsTheRateOutsideAnyTransaction_betweenARolledBackAttemptAndTheCommittedOne() {
        commands.create(7L, request("900", Optional.of(CurrencyCode.EUR)));

        assertThat(observed).containsExactly("count:" + IN_TX, "rate:" + NO_TX, "count:" + IN_TX, "save:" + IN_TX);
        assertThat(transactionManager.begun).isEqualTo(2);
        assertThat(transactionManager.rolledBack).isEqualTo(1);
        assertThat(transactionManager.committed).isEqualTo(1);
    }

    @Test
    void create_inDirhams_isOneTransaction_withoutAnyRate() {
        commands.create(7L, request("900", Optional.of(CurrencyCode.MAD)));

        assertThat(observed).containsExactly("count:" + IN_TX, "save:" + IN_TX);
        assertThat(transactionManager.begun).isEqualTo(1);
        assertThat(transactionManager.committed).isEqualTo(1);
        verifyNoInteractions(RATES);
    }

    @Test
    void update_changingTheCurrency_readsTheRateOutsideAnyTransaction() {
        ownedInEuros();

        commands.update(7L, 10L, request("6000", Optional.of(CurrencyCode.USD)));

        assertThat(observed).containsExactly("load:" + IN_TX, "rate:" + NO_TX, "load:" + IN_TX, "save:" + IN_TX);
        assertThat(transactionManager.rolledBack).isEqualTo(1);
        assertThat(transactionManager.committed).isEqualTo(1);
    }

    @Test
    void update_budgetOnly_isOneTransaction_withoutAnyRate() {
        ownedInEuros();

        commands.update(7L, 10L, request("900", Optional.of(CurrencyCode.EUR)));

        assertThat(observed).containsExactly("load:" + IN_TX, "save:" + IN_TX);
        assertThat(transactionManager.begun).isEqualTo(1);
        assertThat(transactionManager.rolledBack).isZero();
        verifyNoInteractions(RATES);
    }

    @Test
    void rateUnavailable_isA503_afterTheOnlyAttemptWasRolledBack_andNothingIsCommitted() {
        reset(RATES);
        when(RATES.currentRate(CurrencyCode.EUR)).thenAnswer(invocation -> {
            observed.add("rate:" + state());
            throw new ExternalServiceException("Taux de change indisponible pour le moment");
        });

        assertThatThrownBy(() -> commands.create(7L, request("900", Optional.of(CurrencyCode.EUR))))
                .isInstanceOf(ExternalServiceException.class);

        assertThat(observed).containsExactly("count:" + IN_TX, "rate:" + NO_TX);
        assertThat(transactionManager.committed).isZero();
        assertThat(transactionManager.rolledBack).isEqualTo(1);
    }

    @Test
    void assistantSave_inEuros_readsTheRateOutsideAnyTransaction_andWritesTheItineraryAndItsItemsInOneTransaction() {
        when(ITINERARIES.findByIdAndUserId(40L, 7L)).thenAnswer(invocation -> {
            observed.add("load:" + state());
            return Optional.of(written.get());
        });
        when(TARGETS.resolve(any())).thenReturn(new Target(Fixtures.destination(1L), null));
        ItineraryItemRequest item = new ItineraryItemRequest(1L, null, START, null, null, null, null);

        ItineraryResponse saved = assistant.save(7L, new AssistantSaveRequest(request("900", Optional.of(CurrencyCode.EUR)),
                List.of(item)));

        assertThat(observed).containsExactly(
                "count:" + IN_TX, "rate:" + NO_TX,
                "count:" + IN_TX, "save:" + IN_TX, "load:" + IN_TX, "save:" + IN_TX);
        assertThat(transactionManager.begun).isEqualTo(2);
        assertThat(transactionManager.rolledBack).isEqualTo(1);
        assertThat(transactionManager.committed).isEqualTo(1); // itinéraire et étapes : une seule transaction validée
        assertThat(saved.currency()).isEqualTo(CurrencyCode.EUR);
        assertThat(saved.exchangeRate()).isEqualTo(new BigDecimal("0.09"));
        assertThat(written.get().getItems()).hasSize(1);
    }
}
