// Tests du découpage par silences : on fabrique de faux signaux audio (silence et « parole »).
import { describe, expect, it } from 'vitest';
import { SegmentateurVoix } from '../lib/audio/vad';

const SR = 16000; // fréquence d'échantillonnage utilisée dans les tests

/** Silence de `s` secondes. */
const silence = (s: number) => new Float32Array(Math.round(s * SR));
/** Faux « parole » : une sinusoïde assez forte pendant `s` secondes. */
const voix = (s: number) =>
  Float32Array.from({ length: Math.round(s * SR) }, (_, i) => 0.3 * Math.sin((2 * Math.PI * 220 * i) / SR));
/** Colle plusieurs signaux bout à bout. */
const coller = (...parts: Float32Array[]) => {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let pos = 0;
  for (const p of parts) {
    out.set(p, pos);
    pos += p.length;
  }
  return out;
};

/** Envoie le signal par petits paquets de 100 ms, comme le fait le worklet. */
function jouer(vad: SegmentateurVoix, signal: Float32Array) {
  for (let i = 0; i < signal.length; i += 1600) vad.push(signal.slice(i, i + 1600));
}

describe('SegmentateurVoix', () => {
  it('détecte une phrase entourée de silences', () => {
    const segments: { debut: number; fin: number }[] = [];
    const vad = new SegmentateurVoix((_a, debut, fin) => segments.push({ debut, fin }));
    jouer(vad, coller(silence(1), voix(2), silence(1.5)));
    expect(segments).toHaveLength(1);
    expect(segments[0]!.debut).toBeGreaterThan(0.6); // ~1 s moins le pré-roulement
    expect(segments[0]!.debut).toBeLessThan(1.05);
    expect(segments[0]!.fin).toBeGreaterThan(3); // la phrase finit après 3 s
  });

  it('sépare deux phrases coupées par un long silence', () => {
    let n = 0;
    const vad = new SegmentateurVoix(() => n++);
    jouer(vad, coller(voix(1), silence(1.5), voix(1), silence(1.5)));
    expect(n).toBe(2);
  });

  it('coupe de force une parole continue trop longue', () => {
    let n = 0;
    const vad = new SegmentateurVoix(() => n++, { maxSegmentSec: 5 });
    jouer(vad, voix(16));
    vad.flush();
    expect(n).toBeGreaterThanOrEqual(3);
  });

  it('ignore le bruit de fond très faible', () => {
    let n = 0;
    const vad = new SegmentateurVoix(() => n++);
    jouer(vad, Float32Array.from({ length: SR * 5 }, () => (Math.random() - 0.5) * 0.004));
    vad.flush();
    expect(n).toBe(0);
  });

  it('ignore un bruit trop court (claquement)', () => {
    let n = 0;
    const vad = new SegmentateurVoix(() => n++);
    jouer(vad, coller(silence(1), voix(0.1), silence(2)));
    expect(n).toBe(0);
  });
});
