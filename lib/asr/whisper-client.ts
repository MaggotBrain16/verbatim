// Côté page : pilote le Web Worker Whisper avec une API simple (charger, transcrire, terminer).
// Le même client est réutilisé d'une session à l'autre : le modèle reste chargé (sur la carte graphique),
// ce qui rend le redémarrage quasi instantané. Voir entrypoints/engine/main.ts.
import type { Device } from '../types';
import type { InfoModele } from './models';
import type { EntreeWorker, SortieWorker } from './whisper.worker';

/** Phrases « fantômes » que Whisper invente parfois sur du silence ou de la musique. */
const HALLUCINATIONS = [/sous-titr/i, /merci d'avoir regard/i, /amara\.org/i, /thanks for watching/i, /^\W*$/];

/** Vrai si le texte est vide ou ressemble à une hallucination connue. */
export function estHallucination(texte: string): boolean {
  return HALLUCINATIONS.some((motif) => motif.test(texte.trim()));
}

export class ClientWhisper {
  private worker: Worker | null = null;
  private prochainId = 1;
  private enAttente = new Map<number, { ok: (r: { text: string; ms: number }) => void; ko: (e: Error) => void }>();
  device: Device = 'wasm';
  private modeleCharge: string | null = null; // identifiant du modèle prêt dans le worker (null = rien de chargé)
  private chargement: { id: string; promesse: Promise<Device> } | null = null; // chargement en cours, s'il y en a un

  /**
   * Appelée pendant le chargement du modèle (Mo chargés, Mo au total, lu depuis le cache ?).
   * Modifiable : chaque nouvelle session y branche sa propre fonction.
   */
  surProgression: (loadedMb: number, totalMb: number, depuisCache: boolean) => void = () => {};

  /** Crée un nouveau worker et branche la réception des messages. */
  private creerWorker(): Worker {
    const w = new Worker(new URL('./whisper.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<SortieWorker>) => {
      const m = e.data;
      if (m.type === 'progress') this.surProgression(m.loadedMb, m.totalMb, m.depuisCache);
      if (m.type === 'result') this.enAttente.get(m.id)?.ok({ text: m.text, ms: m.ms });
      if (m.type === 'error' && m.id !== undefined) this.enAttente.get(m.id)?.ko(new Error(m.message));
    };
    // Plantage du worker lui-même (script introuvable, erreur au chargement d'un module…).
    // Sans ce gestionnaire, l'erreur passait inaperçue et le chargement attendait indéfiniment.
    w.onerror = (e: ErrorEvent) => {
      const erreur = new Error(`Le moteur Whisper a planté : ${e.message || 'erreur inconnue (voir la console de engine.html)'}`);
      console.error(erreur, e);
      this.modeleCharge = null; // le modèle est perdu : il faudra le recharger à la prochaine session
      this.surPlantage?.(erreur);
      for (const { ko } of this.enAttente.values()) ko(erreur); // les transcriptions en cours échouent proprement
    };
    return w;
  }

  /** Appelée si le worker plante pendant le chargement (branchée par attendrePret). */
  private surPlantage?: (e: Error) => void;

  /** Attend un message précis du worker (« ready » ou une erreur de chargement). */
  private attendrePret(w: Worker): Promise<Device> {
    return new Promise((resolve, reject) => {
      const precedent = w.onmessage;
      this.surPlantage = reject; // un plantage du worker fait échouer le chargement au lieu de le bloquer
      w.onmessage = (e: MessageEvent<SortieWorker>) => {
        precedent?.call(w, e);
        if (e.data.type === 'ready') resolve(e.data.device);
        if (e.data.type === 'error' && e.data.id === undefined) reject(new Error(e.data.message));
      };
    });
  }

  /** Vrai si une carte graphique WebGPU est utilisable (abandonne au bout de 5 s pour ne jamais bloquer). */
  private async webgpuDisponible(): Promise<boolean> {
    const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
    if (!gpu) {
      console.info('[Verbatim] WebGPU absent dans cette page : passage au processeur (WASM).');
      return false;
    }
    const delai = new Promise<null>((r) => setTimeout(() => r(null), 5000));
    const adaptateur = await Promise.race([gpu.requestAdapter().catch(() => null), delai]);
    console.info(`[Verbatim] Adaptateur WebGPU : ${adaptateur ? 'trouvé' : 'aucun'}.`);
    return !!adaptateur;
  }

  /**
   * Prépare le modèle demandé. Trois cas :
   * - il est déjà chargé → réponse immédiate (c'est tout l'intérêt de garder le worker) ;
   * - il est en train de charger (ex. Annuler puis Démarrer très vite) → on attend ce chargement-là ;
   * - sinon → on le charge (et on remplace l'éventuel autre modèle).
   */
  charger(modele: InfoModele): Promise<Device> {
    if (this.worker && this.modeleCharge === modele.id) return Promise.resolve(this.device);
    if (this.chargement?.id === modele.id) return this.chargement.promesse;
    const promesse = this.chargerDepuisZero(modele)
      .then((device) => {
        this.modeleCharge = modele.id;
        return device;
      })
      .finally(() => {
        if (this.chargement?.promesse === promesse) this.chargement = null;
      });
    this.chargement = { id: modele.id, promesse };
    return promesse;
  }

  /** Charge le modèle dans un worker neuf : carte graphique si possible, sinon processeur. */
  private async chargerDepuisZero(modele: InfoModele): Promise<Device> {
    this.modeleCharge = null; // l'ancien modèle (s'il y en a un) va être remplacé
    const gpuDisponible = await this.webgpuDisponible();
    const essais: Device[] = gpuDisponible ? ['webgpu', 'wasm'] : ['wasm']; // WebGPU d'abord, WASM en secours
    let derniereErreur: Error = new Error('Chargement impossible.');
    for (const device of essais) {
      this.worker?.terminate(); // repart d'un worker propre à chaque essai
      this.worker = this.creerWorker();
      const pret = this.attendrePret(this.worker);
      this.worker.postMessage({ type: 'load', modele, device } satisfies EntreeWorker);
      try {
        this.device = await pret;
        return this.device;
      } catch (e) {
        derniereErreur = e instanceof Error ? e : new Error(String(e));
        console.warn(`[Verbatim] Échec du chargement avec ${device} :`, derniereErreur.message); // visible dans la console de engine.html
      }
    }
    throw derniereErreur;
  }

  /** Transcrit un segment audio. Renvoie le texte et la durée de calcul (ms). */
  transcrire(audio: Float32Array, language: string): Promise<{ text: string; ms: number }> {
    if (!this.worker) return Promise.reject(new Error('Le modèle n\'est pas chargé.'));
    const id = this.prochainId++;
    return new Promise((ok, ko) => {
      this.enAttente.set(id, { ok, ko });
      this.worker!.postMessage({ type: 'transcribe', id, audio, language } satisfies EntreeWorker, [audio.buffer]);
    }).finally(() => this.enAttente.delete(id)) as Promise<{ text: string; ms: number }>;
  }

  /** Arrête le worker et libère la mémoire (dont celle de la carte graphique). */
  terminer(): void {
    this.worker?.terminate();
    this.worker = null;
    this.modeleCharge = null;
    this.chargement = null;
  }
}
