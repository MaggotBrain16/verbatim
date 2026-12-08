// Tests de la validation des réglages des sous-titres.
import { describe, expect, it } from 'vitest';
import { normaliserSousTitres, SOUS_TITRES_PAR_DEFAUT, TAILLE_MAX, TAILLE_MIN } from '../lib/sous-titres';

describe('normaliserSousTitres', () => {
  it('garde des réglages valides', () => {
    const r = { actifs: false, taille: 30, position: 'haut', fond: 'aucun', lignes: 3 };
    expect(normaliserSousTitres(r)).toEqual(r);
  });
  it('borne la taille du texte', () => {
    expect(normaliserSousTitres({ taille: 500 }).taille).toBe(TAILLE_MAX);
    expect(normaliserSousTitres({ taille: 2 }).taille).toBe(TAILLE_MIN);
    expect(normaliserSousTitres({ taille: Number.NaN }).taille).toBe(SOUS_TITRES_PAR_DEFAUT.taille);
  });
  it('remplace les valeurs inconnues par les valeurs par défaut', () => {
    expect(normaliserSousTitres({ actifs: 'oui', position: 'milieu', fond: 'rouge', lignes: 9 })).toEqual(SOUS_TITRES_PAR_DEFAUT);
    expect(normaliserSousTitres(undefined)).toEqual(SOUS_TITRES_PAR_DEFAUT);
  });
});
