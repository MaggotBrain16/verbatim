// Accès à chrome.storage.local qui marche PARTOUT, y compris dans le document « offscreen ».
// Pourquoi ? Un document offscreen n'a accès qu'à chrome.runtime : chrome.storage y vaut `undefined`.
// Dans ce cas, on demande au background (qui, lui, y a accès) de lire ou d'écrire à notre place.
import type { Commande, Reponse } from '../messages';

/** Vrai si cette page peut utiliser chrome.storage directement. */
const accesDirect = (): boolean => typeof chrome !== 'undefined' && !!chrome.storage?.local;

/** Envoie une demande de lecture/écriture au background et vérifie sa réponse. */
async function demanderAuBackground(cmd: Commande): Promise<Reponse> {
  const r: Reponse | undefined = await chrome.runtime.sendMessage(cmd);
  if (!r?.ok) throw new Error(r?.error ?? 'Le background ne répond pas (stockage).');
  return r;
}

/** Lit une valeur (undefined si elle n'existe pas). */
export async function lireStockage<T>(cle: string): Promise<T | undefined> {
  if (accesDirect()) return (await chrome.storage.local.get(cle))[cle] as T | undefined;
  return (await demanderAuBackground({ type: 'stockage-lire', cle })).valeur as T | undefined;
}

/** Écrit une ou plusieurs valeurs. */
export async function ecrireStockage(valeurs: Record<string, unknown>): Promise<void> {
  if (accesDirect()) return chrome.storage.local.set(valeurs);
  await demanderAuBackground({ type: 'stockage-ecrire', valeurs });
}
