// Tests de la validation des réglages (protection contre des valeurs inattendues).
import { describe, expect, it } from 'vitest';
import { normaliserReglages, REGLAGES_PAR_DEFAUT } from '../lib/types';

describe('normaliserReglages', () => {
  it('garde des réglages valides', () => {
    expect(normaliserReglages({ mode: 'display', language: 'en', quality: 'precise' })).toEqual({ mode: 'display', language: 'en', quality: 'precise' });
  });
  it('remplace les valeurs inconnues par les valeurs par défaut', () => {
    expect(normaliserReglages({ mode: 'micro', language: '<script>', quality: 42 })).toEqual(REGLAGES_PAR_DEFAUT);
  });
  it('accepte n\'importe quoi sans planter', () => {
    expect(normaliserReglages(null)).toEqual(REGLAGES_PAR_DEFAUT);
    expect(normaliserReglages('texte')).toEqual(REGLAGES_PAR_DEFAUT);
  });
  it('ignore les champs en trop', () => {
    expect(Object.keys(normaliserReglages({ ...REGLAGES_PAR_DEFAUT, piege: 1 }))).toEqual(['mode', 'language', 'quality']);
  });
});
