import { GeoErrorReason } from './geolocation.service';

/** Wording of a feature that needs the position, used to build its error messages. */
export interface GeoFeatureWording {
  /** e.g. "la météo locale ne peut pas être affichée" */
  readonly unavailable: string;
  /** e.g. "afficher la météo locale" */
  readonly toEnable: string;
}

/** French messages for each geolocation failure, worded for the feature that asked for the position. */
export function geoErrorMessages(feature: GeoFeatureWording): Readonly<Record<GeoErrorReason, string>> {
  return {
    unsupported: `Votre navigateur ne permet pas la géolocalisation : ${feature.unavailable}.`,
    insecure: 'La géolocalisation n’est disponible que sur une connexion sécurisée (HTTPS).',
    denied: `Vous avez refusé l’accès à votre position. Pour ${feature.toEnable}, autorisez la localisation de ce site dans les réglages de votre navigateur.`,
    unavailable: 'Votre position est momentanément indisponible.',
    timeout: 'La localisation a pris trop de temps.',
  };
}

/** A new attempt only makes sense when the failure may be temporary (never after a refusal). */
export const RETRYABLE_GEO_ERRORS: ReadonlySet<GeoErrorReason> = new Set(['unavailable', 'timeout']);
