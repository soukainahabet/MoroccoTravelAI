import { geoErrorMessages, RETRYABLE_GEO_ERRORS } from './geo-messages';
import { GEO_ERROR_MESSAGES } from '../../features/home/dashboard/local-weather';

describe('geoErrorMessages', () => {
  it('keeps the exact weather wording after the extraction', () => {
    expect(GEO_ERROR_MESSAGES).toEqual({
      unsupported: 'Votre navigateur ne permet pas la géolocalisation : la météo locale ne peut pas être affichée.',
      insecure: 'La géolocalisation n’est disponible que sur une connexion sécurisée (HTTPS).',
      denied:
        'Vous avez refusé l’accès à votre position. Pour afficher la météo locale, autorisez la localisation de ce site dans les réglages de votre navigateur.',
      unavailable: 'Votre position est momentanément indisponible.',
      timeout: 'La localisation a pris trop de temps.',
    });
  });

  it('words the messages for another feature', () => {
    const messages = geoErrorMessages({ unavailable: 'les lieux proches ne peuvent pas être affichés', toEnable: 'explorer les alentours' });
    expect(messages.unsupported).toContain('les lieux proches ne peuvent pas être affichés');
    expect(messages.denied).toContain('Pour explorer les alentours,');
  });

  it('only allows a retry for temporary failures', () => {
    expect([...RETRYABLE_GEO_ERRORS].sort()).toEqual(['timeout', 'unavailable']);
  });
});
