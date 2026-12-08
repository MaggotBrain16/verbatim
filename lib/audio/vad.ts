// Détection de voix (VAD) simple basée sur l'énergie du signal.
// Rôle : découper le flux audio continu en « phrases » séparées par des silences,
// pour envoyer à Whisper des morceaux courts (donc une transcription quasi en direct).

/** Réglages du découpage (les valeurs par défaut conviennent à la parole). */
export interface OptionsVad {
  sampleRate: number; // fréquence d'échantillonnage de l'audio reçu (Hz)
  frameMs: number; // taille d'une « trame » analysée (ms)
  minSpeechMs: number; // durée minimale de parole pour garder un segment (ms)
  silenceMs: number; // silence qui termine une phrase (ms)
  maxSegmentSec: number; // durée maximale d'un segment : coupé de force au-delà (s)
  preRollMs: number; // son conservé avant le début détecté, pour ne pas couper le premier mot (ms)
  minThreshold: number; // seuil minimal d'énergie (évite de détecter le bruit de fond)
  noiseRatio: number; // la parole doit dépasser le bruit de fond de ce facteur
}

const OPTIONS_PAR_DEFAUT: OptionsVad = {
  sampleRate: 16000,
  frameMs: 30,
  minSpeechMs: 300,
  silenceMs: 700,
  maxSegmentSec: 12,
  preRollMs: 250,
  minThreshold: 0.008,
  noiseRatio: 3,
};

/** Fonction appelée à chaque phrase détectée. `debut` et `fin` sont en secondes depuis le début du flux. */
export type SurSegment = (audio: Float32Array, debut: number, fin: number) => void;

export class SegmentateurVoix {
  private readonly o: OptionsVad;
  private readonly tailleTrame: number; // nombre d'échantillons par trame
  private reste = new Float32Array(0); // échantillons reçus qui ne forment pas encore une trame complète
  private indexTrame = 0; // numéro de la prochaine trame analysée
  private bruitDeFond = 0.005; // estimation de l'énergie du silence
  private enParole = false; // vrai tant qu'on est dans une phrase
  private trames: Float32Array[] = []; // trames de la phrase en cours
  private preRoll: Float32Array[] = []; // dernières trames de silence (pour le pré-roulement)
  private debutTrame = 0; // numéro de la première trame de la phrase en cours
  private tramesParole = 0; // nombre de trames de parole dans la phrase en cours
  private tramesSilence = 0; // trames de silence consécutives

  constructor(private readonly surSegment: SurSegment, options: Partial<OptionsVad> = {}) {
    this.o = { ...OPTIONS_PAR_DEFAUT, ...options };
    this.tailleTrame = Math.round((this.o.sampleRate * this.o.frameMs) / 1000);
  }

  /** Reçoit un nouveau paquet audio (n'importe quelle taille). */
  push(echantillons: Float32Array): void {
    // On colle le reste précédent et les nouveaux échantillons, puis on découpe en trames.
    const tout = new Float32Array(this.reste.length + echantillons.length);
    tout.set(this.reste, 0);
    tout.set(echantillons, this.reste.length);
    let debut = 0;
    while (debut + this.tailleTrame <= tout.length) {
      this.traiterTrame(tout.slice(debut, debut + this.tailleTrame));
      debut += this.tailleTrame;
    }
    this.reste = tout.slice(debut); // ce qui n'a pas pu former une trame attend le prochain paquet
  }

  /** À appeler en fin de flux : émet la phrase en cours, même incomplète. */
  flush(): void {
    if (this.enParole) this.terminerSegment();
  }

  /** Énergie (RMS) d'une trame : racine de la moyenne des carrés. */
  private energie(trame: Float32Array): number {
    let somme = 0;
    for (let i = 0; i < trame.length; i++) somme += trame[i]! * trame[i]!;
    return Math.sqrt(somme / trame.length);
  }

  private traiterTrame(trame: Float32Array): void {
    const e = this.energie(trame);
    const seuil = Math.max(this.o.minThreshold, this.bruitDeFond * this.o.noiseRatio);
    const estParole = e > seuil;
    const maxPreRoll = Math.round(this.o.preRollMs / this.o.frameMs);

    if (!this.enParole) {
      if (estParole) {
        // Début de phrase : on démarre avec le pré-roulement puis la trame courante.
        this.enParole = true;
        this.debutTrame = this.indexTrame - this.preRoll.length;
        this.trames = [...this.preRoll, trame];
        this.preRoll = [];
        this.tramesParole = 1;
        this.tramesSilence = 0;
      } else {
        // Silence : on met à jour le bruit de fond (moyenne glissante) et le pré-roulement.
        this.bruitDeFond = 0.95 * this.bruitDeFond + 0.05 * e;
        this.preRoll.push(trame);
        if (this.preRoll.length > maxPreRoll) this.preRoll.shift();
      }
    } else {
      this.trames.push(trame);
      if (estParole) {
        this.tramesParole++;
        this.tramesSilence = 0;
      } else {
        this.tramesSilence++;
      }
      const silenceAssezLong = this.tramesSilence * this.o.frameMs >= this.o.silenceMs;
      const tropLong = this.trames.length * this.o.frameMs >= this.o.maxSegmentSec * 1000;
      if (silenceAssezLong || tropLong) this.terminerSegment();
    }
    this.indexTrame++;
  }

  private terminerSegment(): void {
    const dureeParoleMs = this.tramesParole * this.o.frameMs;
    if (dureeParoleMs >= this.o.minSpeechMs) {
      // On assemble toutes les trames en un seul tableau audio.
      const audio = new Float32Array(this.trames.length * this.tailleTrame);
      this.trames.forEach((t, i) => audio.set(t, i * this.tailleTrame));
      const debut = (this.debutTrame * this.tailleTrame) / this.o.sampleRate;
      const fin = debut + audio.length / this.o.sampleRate;
      this.surSegment(audio, debut, fin);
    }
    // Dans tous les cas, on repart à zéro (un bruit trop court est simplement ignoré).
    this.enParole = false;
    this.trames = [];
    this.tramesParole = 0;
    this.tramesSilence = 0;
  }
}
