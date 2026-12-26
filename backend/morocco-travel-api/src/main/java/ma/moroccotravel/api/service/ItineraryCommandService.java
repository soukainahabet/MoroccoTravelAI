package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.ItineraryRequest;
import ma.moroccotravel.api.dto.ItineraryResponse;
import ma.moroccotravel.api.exception.OperationNotAllowedException;
import org.springframework.stereotype.Service;

import java.util.function.Function;

/**
 * Création et modification d'un itinéraire sans appel au fournisseur de taux pendant une transaction (E-3).
 * <p>
 * Aucune transaction ici : chaque essai est une transaction de {@link ItineraryService} (bean distinct, donc par son
 * proxy). Premier essai sans taux : toutes les vérifications (propriétaire 404, destinations 404, plafonds 422,
 * données 400) passent dans l'ordre habituel ; si un taux du jour est nécessaire (nouvelle devise, ou aucun taux
 * utilisable figé), l'essai lève {@link RateRequiredException} avant toute écriture et sa transaction est annulée.
 * Le taux est alors demandé à {@link ExchangeRateService} hors transaction (indisponible : 503, rien n'est écrit),
 * puis l'écriture est rejouée une fois, en entier (itinéraire relu, toutes les vérifications refaites). Un taux de
 * nouveau nécessaire (devise changée entre-temps par une autre requête) donne un 422 : réessayer.
 * <p>
 * Un changement de budget seul ou une devise MAD ne demande aucun taux : un seul essai, aucun appel.
 */
@Service
public class ItineraryCommandService {

    static final String CONCURRENT_CHANGE =
            "L'itinéraire a été modifié pendant l'enregistrement : réessayez.";

    private final ItineraryService itineraryService;
    private final ExchangeRateService exchangeRateService;

    public ItineraryCommandService(ItineraryService itineraryService, ExchangeRateService exchangeRateService) {
        this.itineraryService = itineraryService;
        this.exchangeRateService = exchangeRateService;
    }

    public ItineraryResponse create(Long userId, ItineraryRequest request) {
        return withRate(exchangeRateService, rate -> itineraryService.create(userId, request, rate));
    }

    public ItineraryResponse update(Long userId, Long id, ItineraryRequest request) {
        return withRate(exchangeRateService, rate -> itineraryService.update(userId, id, request, rate));
    }

    /**
     * Exécute {@code write} (une écriture transactionnelle) sans taux, puis, si elle en demande un, avec le taux du
     * jour obtenu entre les deux essais, hors transaction. À appeler hors de toute transaction : c'est ce qui garantit
     * que l'appel éventuel au fournisseur ne retient ni connexion ni transaction.
     *
     * @throws ma.moroccotravel.api.exception.ExternalServiceException taux indisponible (503)
     * @throws OperationNotAllowedException taux encore nécessaire au second essai (422)
     */
    static <T> T withRate(ExchangeRateService rates, Function<ExchangeRateService.Snapshot, T> write) {
        try {
            return write.apply(null);
        } catch (RateRequiredException needed) {
            ExchangeRateService.Snapshot rate = rates.currentRate(needed.currency());
            try {
                return write.apply(rate);
            } catch (RateRequiredException again) {
                throw new OperationNotAllowedException(CONCURRENT_CHANGE);
            }
        }
    }
}
