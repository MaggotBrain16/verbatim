// Une session de transcription : relie la capture audio, le découpage par silences,
// Whisper et le stockage. Utilisée par la page « moteur » (entrypoints/engine).
import { demarrerCapture, obtenirFlux, type Capture } from './audio/capture';
import { SegmentateurVoix } from './audio/vad';
import { MODELES } from './asr/models';
import { ClientWhisper, estHallucination } from './asr/whisper-client';
import { ajouterSegment, ecrireStatut, effacerTexte } from './transcript/store';
import { STATUT_INITIAL, type Settings, type SessionStatus } from './types';

export class Session {
  private statut: SessionStatus = { ...STATUT_INITIAL };
  private vad: SegmentateurVoix;
  private capture: Capture | null = null;
  private file: Promise<void> = Promise.resolve(); // file d'attente : un segment transcrit à la fois
  private compteurSegments = 0; // numéro du dernier segment ajouté
  private totalLatence = 0; // somme des temps de transcription (pour la moyenne)
  private nbTranscrits = 0;
  private dernierEnvoiProgression = 0; // pour limiter les écritures pendant le téléchargement
  private actif = false; // faux dès que l'arrêt est demandé
  /** Appelée une fois la session terminée (arrêt demandé ou source audio disparue). */
  surArret?: () => void;

  /**
   * @param whisper client Whisper PARTAGÉ entre les sessions (fourni par la page moteur) : le modèle reste
   *                chargé après l'arrêt, la session suivante démarre donc presque instantanément.
   */
  constructor(private readonly settings: Settings, private readonly tabId: number, private readonly whisper: ClientWhisper) {
    // Cette session devient la destinataire des nouvelles de chargement.
    this.whisper.surProgression = (loaded, total, depuisCache) => this.surProgression(loaded, total, depuisCache);
    this.vad = new SegmentateurVoix((audio, debut, fin) => this.surSegment(audio, debut, fin));
  }

  /** Met à jour l'état local et l'écrit dans le stockage (lu par toutes les interfaces). */
  private async maj(patch: Partial<SessionStatus>): Promise<void> {
    this.statut = { ...this.statut, ...patch };
    await ecrireStatut(this.statut);
  }

  /** Progression du téléchargement du modèle (écrite au maximum 4 fois par seconde). */
  private surProgression(loadedMb: number, totalMb: number, depuisCache: boolean): void {
    const maintenant = Date.now();
    if (this.statut.fromCache !== depuisCache) void this.maj({ fromCache: depuisCache }); // info utile tout de suite
    if (maintenant - this.dernierEnvoiProgression < 250) return;
    this.dernierEnvoiProgression = maintenant;
    void this.maj({ loadedMb, totalMb, progress: totalMb > 0 ? Math.min(1, loadedMb / totalMb) : 0 });
  }

  /** Démarre : charge le modèle puis lance la capture audio. */
  async demarrer(streamId?: string): Promise<void> {
    this.actif = true;
    await effacerTexte();
    this.statut = { ...STATUT_INITIAL, settings: this.settings, tabId: this.tabId, startedAt: Date.now(), phase: 'loading-model' };
    await ecrireStatut(this.statut);
    try {
      // 1) On obtient le flux audio TOUT DE SUITE : le « ticket » de l'onglet expire vite et le
      //    clic de l'utilisateur (mode « son du PC ») n'est valable que quelques secondes.
      const flux = await obtenirFlux(this.settings.mode, streamId);
      this.capture = await demarrerCapture(
        flux,
        this.settings.mode,
        (echantillons) => this.vad.push(echantillons),
        () => void this.arreter(), // la source a disparu : on arrête proprement
      );
      this.capture.setPause(true); // l'utilisateur entend la vidéo, mais on ne transcrit pas encore
      // 2) Chargement du modèle (long la toute première fois).
      const device = await this.whisper.charger(MODELES[this.settings.quality]);
      if (!this.actif) return; // l'utilisateur a arrêté pendant le chargement
      // 3) Tout est prêt : on commence à transcrire.
      this.capture.setPause(false);
      await this.maj({ device, progress: 1, phase: 'listening', startedAt: Date.now() });
    } catch (e) {
      await this.nettoyer();
      await this.maj({ phase: 'error', error: e instanceof Error ? e.message : String(e) });
      throw e;
    }
  }

  /** Reçoit une phrase détectée et la met en file pour transcription. */
  private surSegment(audio: Float32Array, debut: number, fin: number): void {
    this.file = this.file.then(async () => {
      try {
        const { text, ms } = await this.whisper.transcrire(audio, this.settings.language);
        if (estHallucination(text)) return; // on ignore le « bruit » de Whisper
        this.totalLatence += ms;
        this.nbTranscrits++;
        await ajouterSegment({ id: ++this.compteurSegments, start: debut, end: fin, text });
        await this.maj({
          wordCount: this.statut.wordCount + text.split(/\s+/).filter(Boolean).length,
          latencyMs: Math.round(this.totalLatence / this.nbTranscrits),
        });
      } catch (e) {
        console.error('Transcription impossible pour un segment', e); // un segment raté ne bloque pas la suite
      }
    });
  }

  /** Met en pause : on vide la phrase en cours, puis on ignore l'audio. */
  async pause(): Promise<void> {
    if (this.statut.phase !== 'listening') return;
    this.capture?.setPause(true);
    this.vad.flush();
    await this.maj({ phase: 'paused', pausedAt: Date.now() });
  }

  /** Reprend après une pause. */
  async reprendre(): Promise<void> {
    if (this.statut.phase !== 'paused') return;
    const duree = Date.now() - (this.statut.pausedAt ?? Date.now());
    this.capture?.setPause(false);
    await this.maj({ phase: 'listening', pausedAt: undefined, pausedMs: this.statut.pausedMs + duree });
  }

  /** Arrête : termine la phrase en cours, attend les transcriptions restantes, libère tout. */
  async arreter(): Promise<void> {
    if (!this.actif) return;
    this.actif = false;
    this.capture?.stop();
    this.vad.flush();
    await this.file; // on laisse finir les transcriptions déjà en file
    await this.nettoyer();
    await this.maj({ phase: 'idle', pausedAt: undefined });
    this.surArret?.();
  }

  private async nettoyer(): Promise<void> {
    this.capture?.stop();
    this.capture = null;
    // On NE libère PAS Whisper : il reste prêt pour la prochaine session (libéré après inactivité par la page moteur).
  }
}
