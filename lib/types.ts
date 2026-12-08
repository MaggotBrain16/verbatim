// Types partagés par toutes les parties de l'extension (popup, panneau, moteur, overlay).

/** Source de l'audio : l'onglet courant, ou tout le son du PC (fenêtre/écran partagé). */
export type CaptureMode = 'tab' | 'display';

/** Niveau de précision choisi par l'utilisateur (détermine le modèle Whisper utilisé). */
export type Quality = 'fast' | 'balanced' | 'precise';

/** Langue parlée dans la vidéo : code ISO ('fr', 'en'…) ou 'auto' pour la détection automatique. */
export type Language = 'fr' | 'en' | 'es' | 'de' | 'it' | 'pt' | 'auto';

/** Réglages choisis dans le popup avant de démarrer. */
export interface Settings {
  mode: CaptureMode;
  language: Language;
  quality: Quality;
}

/** Un morceau de texte transcrit (une « phrase » détectée entre deux silences). */
export interface Segment {
  id: number; // numéro d'ordre, commence à 1
  start: number; // début en secondes depuis le début de la session
  end: number; // fin en secondes
  text: string; // texte transcrit
}

/** Étapes de vie d'une session de transcription. */
export type Phase =
  | 'idle' // rien en cours
  | 'loading-model' // téléchargement / chargement du modèle Whisper
  | 'listening' // écoute et transcrit
  | 'paused' // en pause
  | 'error'; // une erreur est survenue (voir `error`)

/** Moteur de calcul utilisé par Whisper : carte graphique (rapide) ou processeur (lent). */
export type Device = 'webgpu' | 'wasm';

/** État global, écrit par le moteur et lu par toutes les interfaces. */
export interface SessionStatus {
  phase: Phase;
  settings?: Settings;
  tabId?: number; // onglet capté (pour afficher l'overlay au bon endroit)
  progress: number; // progression du téléchargement du modèle, de 0 à 1
  loadedMb: number; // Mo déjà téléchargés
  totalMb: number; // Mo à télécharger au total (0 si inconnu)
  device?: Device;
  fromCache?: boolean; // vrai si le modèle est relu depuis le cache (pas de vrai téléchargement)
  wordCount: number; // nombre de mots transcrits
  latencyMs: number; // temps moyen de transcription d'un segment
  startedAt?: number; // horodatage (ms) du démarrage
  pausedAt?: number; // horodatage (ms) du début de la pause en cours
  pausedMs: number; // durée cumulée des pauses (ms)
  error?: string; // message d'erreur lisible
}

/** État vide utilisé quand aucune session n'existe. */
export const STATUT_INITIAL: SessionStatus = {
  phase: 'idle',
  progress: 0,
  loadedMb: 0,
  totalMb: 0,
  wordCount: 0,
  latencyMs: 0,
  pausedMs: 0,
};

/** Réglages par défaut proposés au premier lancement. */
export const REGLAGES_PAR_DEFAUT: Settings = {
  mode: 'tab',
  language: 'fr',
  quality: 'balanced',
};

// --- Validation des réglages ---
// Les réglages peuvent venir d'un message, du stockage ou de l'adresse d'une page : on ne leur fait
// jamais confiance tels quels. Toute valeur inconnue est remplacée par la valeur par défaut.
const MODES: readonly CaptureMode[] = ['tab', 'display'];
const LANGUES: readonly Language[] = ['fr', 'en', 'es', 'de', 'it', 'pt', 'auto'];
const QUALITES: readonly Quality[] = ['fast', 'balanced', 'precise'];

/** Renvoie des réglages sûrs à partir de n'importe quelle valeur (objet partiel, inconnu, invalide…). */
export function normaliserReglages(valeur: unknown): Settings {
  const v = (typeof valeur === 'object' && valeur !== null ? valeur : {}) as Record<string, unknown>;
  const choisir = <T extends string>(x: unknown, permis: readonly T[], defaut: T): T =>
    permis.includes(x as T) ? (x as T) : defaut;
  return {
    mode: choisir(v.mode, MODES, REGLAGES_PAR_DEFAUT.mode),
    language: choisir(v.language, LANGUES, REGLAGES_PAR_DEFAUT.language),
    quality: choisir(v.quality, QUALITES, REGLAGES_PAR_DEFAUT.quality),
  };
}
