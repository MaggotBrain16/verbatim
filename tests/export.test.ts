// Tests de l'export (.txt, .srt, .md) : on vérifie le formatage du temps et le contenu des fichiers.
import { describe, expect, it } from 'vitest';
import {
  construireFichier,
  construireMd,
  construireSrt,
  construireTxt,
  formaterTemps,
  formaterTempsSrt,
  nomDeFichier,
} from '../lib/transcript/export';

const segments = [
  { id: 1, start: 5, end: 9, text: 'Bonjour à tous.' },
  { id: 2, start: 3725, end: 3730, text: 'Merci et à bientôt.' },
];

describe('formaterTemps', () => {
  it('formate les secondes en mm:ss', () => expect(formaterTemps(65)).toBe('01:05'));
  it('ajoute les heures au-delà de 3600 s', () => expect(formaterTemps(3725)).toBe('1:02:05'));
  it('ne renvoie jamais de valeur négative', () => expect(formaterTemps(-4)).toBe('00:00'));
});

describe('construireTxt', () => {
  it('produit une ligne par segment avec horodatage', () => {
    expect(construireTxt(segments, true)).toBe('[00:05] Bonjour à tous.\n[1:02:05] Merci et à bientôt.');
  });
  it('produit le texte seul sans horodatage', () => {
    expect(construireTxt(segments, false)).toBe('Bonjour à tous.\nMerci et à bientôt.');
  });
});

describe('nomDeFichier', () => {
  it('suit le format transcription-AAAA-MM-JJ-HHMM.txt', () => {
    expect(nomDeFichier(new Date(2026, 11, 8, 10, 5))).toBe('transcription-2026-12-08-1005.txt');
  });
  it("utilise l'extension demandée", () => {
    expect(nomDeFichier(new Date(2026, 11, 8, 10, 5), 'srt')).toBe('transcription-2026-12-08-1005.srt');
  });
});

describe('formaterTempsSrt', () => {
  it('formate en hh:mm:ss,mmm', () => expect(formaterTempsSrt(3725.5)).toBe('01:02:05,500'));
  it('arrondit à la milliseconde', () => expect(formaterTempsSrt(1.2345)).toBe('00:00:01,235'));
  it('ne renvoie jamais de valeur négative', () => expect(formaterTempsSrt(-1)).toBe('00:00:00,000'));
});

describe('construireSrt', () => {
  it('numérote les blocs et les sépare par une ligne vide', () => {
    expect(construireSrt(segments)).toBe(
      '1\n00:00:05,000 --> 00:00:09,000\nBonjour à tous.\n\n2\n01:02:05,000 --> 01:02:10,000\nMerci et à bientôt.\n',
    );
  });
  it('met chaque texte sur une ligne (un retour à la ligne casserait le fichier)', () => {
    expect(construireSrt([{ id: 1, start: 0, end: 1, text: 'Ligne 1\n\n2\n00:00:00,000 --> faux' }])).toBe(
      '1\n00:00:00,000 --> 00:00:01,000\nLigne 1 2 00:00:00,000 --> faux\n',
    );
  });
  it('garantit une durée minimale de 0,5 s', () => {
    expect(construireSrt([{ id: 1, start: 2, end: 2, text: 'Oui.' }])).toContain('00:00:02,000 --> 00:00:02,500');
  });
});

describe('construireMd', () => {
  const date = new Date(2026, 11, 8, 10, 5);
  it('ajoute un titre et un paragraphe horodaté par segment', () => {
    expect(construireMd(segments, true, date)).toBe(
      '# Transcription du 08/12/2026 à 10:05\n\n**[00:05]** Bonjour à tous.\n\n**[1:02:05]** Merci et à bientôt.\n',
    );
  });
  it('produit le texte seul sans horodatage', () => {
    expect(construireMd(segments, false, date)).toContain('\n\nBonjour à tous.\n\nMerci et à bientôt.\n');
  });
});

describe('construireFichier', () => {
  it("ignore l'option horodatage pour le .srt", () => {
    expect(construireFichier(segments, 'srt', false)).toBe(construireSrt(segments));
  });
  it('produit le .txt quand on le demande', () => {
    expect(construireFichier(segments, 'txt', false)).toBe(construireTxt(segments, false));
  });
});
