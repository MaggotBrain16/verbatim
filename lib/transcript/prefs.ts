// Préférences partagées par toutes les parties de l'extension : réglages de session et options d'export.
import { normaliserReglages, type Settings } from '../types';
import { normaliserSousTitres, type ReglagesSousTitres } from '../sous-titres';
import type { FormatExport } from './export';

const CLE = 'ls:horodatage';
const CLE_FORMAT = 'ls:format';
const CLE_REGLAGES = 'ls:settings';

/**
 * Lit les derniers réglages choisis dans le popup (source, langue, précision).
 * Utilisé par le background pour le raccourci clavier, qui démarre sans ouvrir le popup.
 */
export async function lireReglages(): Promise<Settings> {
  const r = await chrome.storage.local.get(CLE_REGLAGES);
  return normaliserReglages(r[CLE_REGLAGES]); // valeurs manquantes ou invalides -> valeurs par défaut
}

/** Enregistre les réglages choisis dans le popup. */
export async function ecrireReglages(valeur: Settings): Promise<void> {
  await chrome.storage.local.set({ [CLE_REGLAGES]: valeur });
}

/** Lit la préférence « inclure les horodatages » (activée par défaut). */
export async function lireHorodatage(): Promise<boolean> {
  const r = await chrome.storage.local.get(CLE);
  return (r[CLE] as boolean | undefined) ?? true;
}

/** Enregistre la préférence « inclure les horodatages ». */
export async function ecrireHorodatage(valeur: boolean): Promise<void> {
  await chrome.storage.local.set({ [CLE]: valeur });
}

/** Lit le format d'export préféré (.txt par défaut). */
export async function lireFormat(): Promise<FormatExport> {
  const r = await chrome.storage.local.get(CLE_FORMAT);
  return (r[CLE_FORMAT] as FormatExport | undefined) ?? 'txt';
}

/** Enregistre le format d'export préféré. */
export async function ecrireFormat(valeur: FormatExport): Promise<void> {
  await chrome.storage.local.set({ [CLE_FORMAT]: valeur });
}

// --- Sous-titres (overlay) ---
const CLE_SOUS_TITRES = 'ls:sous-titres';

/** Lit les réglages des sous-titres (validés : l'overlay, dans une page web, peut aussi les écrire). */
export async function lireSousTitres(): Promise<ReglagesSousTitres> {
  const r = await chrome.storage.local.get(CLE_SOUS_TITRES);
  return normaliserSousTitres(r[CLE_SOUS_TITRES]);
}

/** Modifie une partie des réglages des sous-titres (les autres valeurs sont conservées). */
export async function modifierSousTitres(patch: Partial<ReglagesSousTitres>): Promise<ReglagesSousTitres> {
  const suivant = normaliserSousTitres({ ...(await lireSousTitres()), ...patch });
  await chrome.storage.local.set({ [CLE_SOUS_TITRES]: suivant });
  return suivant;
}

/** Appelle `cb` à chaque changement des réglages des sous-titres. Retourne une fonction pour se désabonner. */
export function surSousTitres(cb: (r: ReglagesSousTitres) => void): () => void {
  const ecouteur = (changes: Record<string, chrome.storage.StorageChange>, zone: string) => {
    if (zone === 'local' && changes[CLE_SOUS_TITRES]) cb(normaliserSousTitres(changes[CLE_SOUS_TITRES].newValue));
  };
  chrome.storage.onChanged.addListener(ecouteur);
  return () => chrome.storage.onChanged.removeListener(ecouteur);
}
