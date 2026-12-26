package ma.moroccotravel.api.service;

import ma.moroccotravel.api.ai.AiDraftPlan;
import ma.moroccotravel.api.ai.AiProperties;
import ma.moroccotravel.api.ai.TravelPlanGenerator;
import ma.moroccotravel.api.dto.AssistantPlanRequest;
import ma.moroccotravel.api.dto.AssistantSaveRequest;
import ma.moroccotravel.api.dto.ItineraryRequest;
import ma.moroccotravel.api.dto.ItineraryResponse;
import ma.moroccotravel.api.entity.CurrencyCode;
import ma.moroccotravel.api.entity.Listing;
import ma.moroccotravel.api.entity.ListingStatus;
import ma.moroccotravel.api.entity.ListingType;
import ma.moroccotravel.api.entity.TravelerProfile;
import ma.moroccotravel.api.repository.DestinationRepository;
import ma.moroccotravel.api.repository.ListingRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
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
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/**
 * Frontière transactionnelle de l'assistant, avec les vrais proxys Spring (sans base ni réseau) : le catalogue est lu
 * dans une transaction en lecture seule, terminée avant l'appel au fournisseur IA ; l'enregistrement reste
 * transactionnel. Contexte Spring minimal (aucune DataSource, aucun fichier de propriétés) ; profil test par
 * convention, comme tout test qui crée un contexte Spring.
 */
@SpringJUnitConfig(AssistantTransactionBoundaryTest.Config.class)
@ActiveProfiles("test")
class AssistantTransactionBoundaryTest {

    private static final LocalDate START = LocalDate.of(2027, 1, 10);

    static final TravelPlanGenerator GENERATOR = mock(TravelPlanGenerator.class);
    static final DestinationRepository DESTINATIONS = mock(DestinationRepository.class);
    static final ListingRepository LISTINGS = mock(ListingRepository.class);
    static final ItineraryService ITINERARIES = mock(ItineraryService.class);
    static final ExchangeRateService RATES = mock(ExchangeRateService.class);

    /** Gestionnaire de transactions factice : compte les transactions, sans ressource. */
    static final class RecordingTransactionManager extends AbstractPlatformTransactionManager {
        int begun;
        int completed;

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
            completed++;
        }

        @Override
        protected void doRollback(DefaultTransactionStatus status) {
            completed++;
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
        AssistantCatalogLoader assistantCatalogLoader() {
            AiProperties properties = new AiProperties(true, "", "claude-opus-5-5", "medium", 16000,
                    Duration.ofSeconds(120), 150);
            return new AssistantCatalogLoader(properties, DESTINATIONS, LISTINGS);
        }

        @Bean
        AssistantService assistantService(AssistantCatalogLoader loader) {
            return new AssistantService(GENERATOR, loader, ITINERARIES, mock(AssistantRateLimiter.class), RATES,
                    Clock.fixed(Instant.parse("2026-12-19T10:00:00Z"), ZoneOffset.UTC));
        }
    }

    @Autowired
    private AssistantService service;
    @Autowired
    private RecordingTransactionManager transactionManager;

    private final List<String> observed = new ArrayList<>();

    @BeforeEach
    void setUp() {
        reset(GENERATOR, DESTINATIONS, LISTINGS, ITINERARIES, RATES);
        transactionManager.begun = 0;
        transactionManager.completed = 0;
    }

    private static String state() {
        return "active=" + TransactionSynchronizationManager.isActualTransactionActive()
                + ",readOnly=" + TransactionSynchronizationManager.isCurrentTransactionReadOnly();
    }

    @Test
    void plan_readsTheCatalogInAShortReadOnlyTransaction_andCallsTheProviderOutsideAnyTransaction() {
        when(GENERATOR.isConfigured()).thenReturn(true);
        when(DESTINATIONS.findById(1L)).thenAnswer(invocation -> {
            observed.add("destination:" + state());
            return Optional.of(Fixtures.destination(1L));
        });
        when(LISTINGS.findAssistantEligible(eq(1L), eq(ListingStatus.ACTIVE), eq(ListingType.EVENT), any(), any(), any()))
                .thenAnswer(invocation -> {
                    observed.add("catalog:" + state());
                    return List.<Listing>of(Fixtures.activity(12L));
                });
        when(GENERATOR.generate(anyString(), anyString())).thenAnswer(invocation -> {
            observed.add("provider:" + state() + ",completedBefore=" + transactionManager.completed);
            return new AiDraftPlan("PLAN", List.of(), "", "", List.of(
                    new AiDraftPlan.Day(1, "Jour", List.of(new AiDraftPlan.Step(12L, "10:00", 60, "NONE", "")))));
        });

        service.plan(7L, new AssistantPlanRequest(1L, START, 1, TravelerProfile.SOLO, 1, null, null, null, null, null, null));

        assertThat(observed).containsExactly(
                "destination:active=true,readOnly=true",
                "catalog:active=true,readOnly=true",
                "provider:active=false,readOnly=false,completedBefore=1");
        assertThat(transactionManager.begun).isEqualTo(1);
        assertThat(transactionManager.completed).isEqualTo(1);
    }

    /**
     * E-3 : {@code save} n'ouvre plus de transaction lui-même (le taux éventuel est lu hors transaction) ; l'écriture
     * est une seule transaction de {@link ItineraryService#createWithItems}, vérifiée avec le vrai service dans
     * {@link ItineraryTransactionBoundaryTest}.
     */
    @Test
    void save_opensNoTransactionItself_andDelegatesToOneTransactionalWrite() {
        ItineraryRequest itinerary = new ItineraryRequest("Marrakech", null, START, START.plusDays(1),
                TravelerProfile.COUPLE, 2, new BigDecimal("1000"), 1L, null, null, null, null, null);
        ItineraryResponse created = mock(ItineraryResponse.class);
        when(ITINERARIES.createWithItems(7L, itinerary, List.of(), null)).thenAnswer(invocation -> {
            observed.add("write:" + state());
            return created;
        });

        service.save(7L, new AssistantSaveRequest(itinerary, List.of()));

        assertThat(observed).containsExactly("write:active=false,readOnly=false");
        assertThat(transactionManager.begun).isZero();
        verifyNoInteractions(RATES);
    }

    @Test
    void save_inEuros_readsTheRateOutsideAnyTransaction() {
        ItineraryRequest itinerary = new ItineraryRequest("Marrakech", null, START, START.plusDays(1),
                TravelerProfile.COUPLE, 2, new BigDecimal("1000"), 1L, null, Optional.of(CurrencyCode.EUR), null, null,
                null);
        ExchangeRateService.Snapshot rate = new ExchangeRateService.Snapshot(CurrencyCode.EUR, new BigDecimal("0.090582"),
                LocalDate.of(2026, 12, 20), ExchangeRateService.SOURCE);
        when(ITINERARIES.createWithItems(7L, itinerary, List.of(), null)).thenThrow(new RateRequiredException(CurrencyCode.EUR));
        when(RATES.currentRate(CurrencyCode.EUR)).thenAnswer(invocation -> {
            observed.add("rate:" + state());
            return rate;
        });
        when(ITINERARIES.createWithItems(7L, itinerary, List.of(), rate)).thenReturn(mock(ItineraryResponse.class));

        service.save(7L, new AssistantSaveRequest(itinerary, List.of()));

        assertThat(observed).containsExactly("rate:active=false,readOnly=false");
        verify(RATES, times(1)).currentRate(CurrencyCode.EUR);
    }

    @Test
    void plan_inEuros_readsTheRateOutsideAnyTransaction_beforeTheCatalog() {
        when(GENERATOR.isConfigured()).thenReturn(true);
        when(RATES.currentRate(CurrencyCode.EUR)).thenAnswer(invocation -> {
            observed.add("rate:" + state());
            return new ExchangeRateService.Snapshot(CurrencyCode.EUR, new BigDecimal("0.090582"),
                    LocalDate.of(2026, 12, 20), ExchangeRateService.SOURCE);
        });
        when(DESTINATIONS.findById(1L)).thenAnswer(invocation -> {
            observed.add("destination:" + state());
            return Optional.of(Fixtures.destination(1L));
        });
        when(LISTINGS.findAssistantEligible(eq(1L), eq(ListingStatus.ACTIVE), eq(ListingType.EVENT), any(), any(), any()))
                .thenReturn(List.<Listing>of(Fixtures.activity(12L)));
        when(GENERATOR.generate(anyString(), anyString())).thenReturn(new AiDraftPlan("PLAN", List.of(), "", "",
                List.of(new AiDraftPlan.Day(1, "Jour", List.of(new AiDraftPlan.Step(12L, "10:00", 60, "NONE", ""))))));

        service.plan(7L, new AssistantPlanRequest(1L, START, 1, TravelerProfile.SOLO, 1, new BigDecimal("500"), null,
                null, CurrencyCode.EUR, null, null));

        assertThat(observed).containsExactly("rate:active=false,readOnly=false", "destination:active=true,readOnly=true");
        verify(RATES, times(1)).currentRate(CurrencyCode.EUR);
    }
}
