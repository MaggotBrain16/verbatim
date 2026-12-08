// Réglages d'affichage des sous-titres (overlay sur la vidéo), modifiables en direct.
// Fonctions pures (testées dans tests/sous-titres.test.ts) : le stockage est dans lib/transcript/prefs.ts.

/** Où placer les sous-titres sur l'écran. */
export type PositionSousTitres = 'bas' | 'haut';
/** Fond derrière le texte : opaque (le plus lisible), léger (on voit la vidéo à travers) ou aucun. */
export type FondSousTitres = 'opaque' | 'leger' | 'aucun';

export interface ReglagesSousTitres {
  actifs: boolean; // affichés sur la vidéo ?
  taille: number; // taille du texte en px
  position: PositionSousTitres;
  fond: FondSousTitres;
  lignes: 1 | 2 | 3; // nombre de phrases affichées en même temps
}

export const TAILLE_MIN = 14;
export const TAILLE_MAX = 48;

export const SOUS_TITRES_PAR_DEFAUT: ReglagesSousTitres = {
  actifs: true,
  taille: 24,
  position: 'bas',
  fond: 'opaque',
  lignes: 2,
};

/**
 * Renvoie des réglages sûrs à partir de n'importe quelle valeur. Indispensable ici : ces réglages sont aussi
 * écrits par l'overlay, qui tourne dans une page web, donc on ne leur fait pas confiance tels quels.
 */
export function normaliserSousTitres(valeur: unknown): ReglagesSousTitres {
  const v = (typeof valeur === 'object' && valeur !== null ? valeur : {}) as Record<string, unknown>;
  const d = SOUS_TITRES_PAR_DEFAUT;
  const taille = typeof v.taille === 'number' && Number.isFinite(v.taille) ? Math.round(v.taille) : d.taille;
  return {
    actifs: typeof v.actifs === 'boolean' ? v.actifs : d.actifs,
    taille: Math.min(TAILLE_MAX, Math.max(TAILLE_MIN, taille)), // toujours dans les bornes
    position: v.position === 'haut' || v.position === 'bas' ? v.position : d.position,
    fond: v.fond === 'opaque' || v.fond === 'leger' || v.fond === 'aucun' ? v.fond : d.fond,
    lignes: v.lignes === 1 || v.lignes === 2 || v.lignes === 3 ? v.lignes : d.lignes,
  };
}
