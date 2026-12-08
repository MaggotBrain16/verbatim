// Règles de sécurité des messages internes (fonctions pures, testées dans tests/securite.test.ts).
//
// Pourquoi ? Le background reçoit des messages de trois sortes d'expéditeurs :
//  - les pages de l'extension (popup, panneau) : de confiance ;
//  - la page moteur (engine.html) : de confiance ;
//  - l'overlay, un script injecté DANS une page web : on le considère comme NON fiable, car si la page
//    (ou le processus qui l'affiche) était compromise, elle pourrait envoyer de faux messages à sa place.
// Chaque expéditeur n'a donc droit qu'aux commandes dont il a vraiment besoin.
import type { Commande } from './messages';

/** D'où vient un message. */
export type Provenance = 'page-extension' | 'moteur' | 'script-de-contenu';

/** Commandes autorisées pour chaque provenance. */
const AUTORISATIONS: Record<Provenance, ReadonlySet<Commande['type']>> = {
  'page-extension': new Set(['start', 'stop', 'pause', 'resume', 'open-panel', 'whoami']),
  moteur: new Set(['stockage-lire', 'stockage-ecrire']), // le moteur n'a besoin que du relais de stockage
  'script-de-contenu': new Set(['whoami', 'open-panel']), // l'overlay : savoir où il est, ouvrir le panneau
};

/**
 * Détermine la provenance d'un message à partir de l'adresse de l'expéditeur.
 * @param urlExpediteur `sender.url` (adresse de la page qui a envoyé le message)
 * @param origineExtension adresse de base de l'extension, ex. « chrome-extension://abc…/ »
 */
export function provenanceDe(urlExpediteur: string | undefined, origineExtension: string): Provenance {
  if (!urlExpediteur?.startsWith(origineExtension)) return 'script-de-contenu'; // page web (ou inconnue)
  const chemin = new URL(urlExpediteur).pathname;
  return chemin === '/engine.html' ? 'moteur' : 'page-extension';
}

/** Vrai si cette provenance a le droit d'envoyer cette commande. */
export function commandeAutorisee(type: string, provenance: Provenance): boolean {
  return AUTORISATIONS[provenance].has(type as Commande['type']);
}

/** Seules clés que le moteur peut lire/écrire via le relais (le texte et l'état de la session). */
export const CLES_STOCKAGE_MOTEUR: ReadonlySet<string> = new Set(['ls:transcript', 'ls:status']);

/** Vrai si toutes les clés à écrire font partie des clés autorisées pour le moteur. */
export function ecritureAutorisee(valeurs: Record<string, unknown>): boolean {
  const cles = Object.keys(valeurs);
  return cles.length > 0 && cles.every((cle) => CLES_STOCKAGE_MOTEUR.has(cle));
}
