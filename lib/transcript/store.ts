// Stockage du texte transcrit et de l'état de la session, dans chrome.storage.local
// (via lib/transcript/stockage.ts, qui marche aussi dans le document offscreen).
// Avantage : toutes les interfaces (popup, panneau, overlay) se mettent à jour toutes seules
// avec `storage.onChanged`, et le texte reste exportable même après l'arrêt de la session.
import { STATUT_INITIAL, type Segment, type SessionStatus } from '../types';
import { ecrireStockage, lireStockage } from './stockage'; // marche aussi dans le document offscreen

const CLE_TEXTE = 'ls:transcript'; // clé de stockage du texte
const CLE_STATUT = 'ls:status'; // clé de stockage de l'état

/** Lit tous les segments transcrits. */
export async function lireTexte(): Promise<Segment[]> {
  return (await lireStockage<Segment[]>(CLE_TEXTE)) ?? [];
}

/** Ajoute un segment à la fin du texte. */
export async function ajouterSegment(segment: Segment): Promise<void> {
  const actuel = await lireTexte();
  await ecrireStockage({ [CLE_TEXTE]: [...actuel, segment] });
}

/** Efface tout le texte. */
export async function effacerTexte(): Promise<void> {
  await ecrireStockage({ [CLE_TEXTE]: [] });
}

/** Lit l'état courant de la session. */
export async function lireStatut(): Promise<SessionStatus> {
  return (await lireStockage<SessionStatus>(CLE_STATUT)) ?? STATUT_INITIAL;
}

/** Remplace l'état courant (appelé uniquement par le moteur et le background). */
export async function ecrireStatut(statut: SessionStatus): Promise<void> {
  await ecrireStockage({ [CLE_STATUT]: statut });
}

/** Appelle `cb` à chaque nouveau texte. Retourne une fonction pour se désabonner. */
export function surTexte(cb: (segments: Segment[]) => void): () => void {
  const ecouteur = (changes: Record<string, chrome.storage.StorageChange>, zone: string) => {
    if (zone === 'local' && changes[CLE_TEXTE]) cb((changes[CLE_TEXTE].newValue as Segment[]) ?? []);
  };
  chrome.storage.onChanged.addListener(ecouteur);
  return () => chrome.storage.onChanged.removeListener(ecouteur);
}

/** Appelle `cb` à chaque changement d'état. Retourne une fonction pour se désabonner. */
export function surStatut(cb: (statut: SessionStatus) => void): () => void {
  const ecouteur = (changes: Record<string, chrome.storage.StorageChange>, zone: string) => {
    if (zone === 'local' && changes[CLE_STATUT]) cb((changes[CLE_STATUT].newValue as SessionStatus) ?? STATUT_INITIAL);
  };
  chrome.storage.onChanged.addListener(ecouteur);
  return () => chrome.storage.onChanged.removeListener(ecouteur);
}
