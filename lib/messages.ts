// Messages échangés entre les interfaces (popup, overlay, panneau) et le « background ».
// Le texte transcrit et l'état, eux, passent par le stockage (voir lib/transcript/store.ts).
import type { Settings } from './types';

/** Commandes envoyées au background par les interfaces. */
export type Commande =
  | { type: 'start'; settings: Settings; tabId: number } // démarrer une session
  | { type: 'stop' } // arrêter (le texte reste exportable)
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'open-panel' } // ouvrir le panneau latéral (demandé par l'overlay)
  | { type: 'whoami' } // « sur quel onglet suis-je ? » (demandé par l'overlay)
  // Le document offscreen n'a pas accès à chrome.storage : il passe par le background (voir lib/transcript/stockage.ts).
  | { type: 'stockage-lire'; cle: string }
  | { type: 'stockage-ecrire'; valeurs: Record<string, unknown> };

/** Commandes envoyées par le background à la page « moteur » (marquées avec `target`). */
export type CommandeMoteur = { target: 'engine' } & (
  | { type: 'engine-start'; settings: Settings; tabId: number; streamId?: string }
  | { type: 'engine-stop' }
  | { type: 'engine-pause' }
  | { type: 'engine-resume' }
);

/** Réponse standard du background. */
export interface Reponse {
  ok: boolean;
  error?: string;
  tabId?: number;
  valeur?: unknown; // réponse à « stockage-lire »
}

/** Envoie une commande au background et attend sa réponse. */
export function envoyer(cmd: Commande): Promise<Reponse> {
  return chrome.runtime.sendMessage(cmd);
}
