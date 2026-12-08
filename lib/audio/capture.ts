// Capture de l'audio (onglet ou son du PC) et conversion en échantillons 16 kHz mono.
import type { CaptureMode } from '../types';

/** Poignée pour contrôler une capture en cours. */
export interface Capture {
  stop(): void; // coupe tout et libère les ressources
  setPause(enPause: boolean): void; // met en pause l'envoi des échantillons (l'écoute continue)
}

/** Récupère le flux audio selon la source choisie. */
export async function obtenirFlux(mode: CaptureMode, streamId?: string): Promise<MediaStream> {
  if (mode === 'tab') {
    if (!streamId) throw new Error('Identifiant de capture manquant.');
    // Syntaxe spécifique à Chrome pour utiliser un flux obtenu avec chrome.tabCapture.
    return navigator.mediaDevices.getUserMedia({
      audio: { mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: streamId } },
      video: false,
    } as unknown as MediaStreamConstraints);
  }
  // Mode « son du PC » : Chrome affiche son sélecteur d'écran/fenêtre/onglet.
  // La vidéo est obligatoire pour afficher le sélecteur, on la coupe juste après.
  const flux = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
  flux.getVideoTracks().forEach((piste) => piste.stop());
  if (flux.getAudioTracks().length === 0) {
    throw new Error('Aucun son partagé : coche « Partager l\'audio » dans la fenêtre de sélection.');
  }
  return flux;
}

/**
 * Démarre l'analyse d'un flux déjà obtenu (voir `obtenirFlux`).
 * @param surEchantillons appelée toutes les ~100 ms avec l'audio brut (16 kHz, mono)
 * @param surFin appelée si la source s'arrête d'elle-même (ex. l'utilisateur ferme l'onglet)
 */
export async function demarrerCapture(
  flux: MediaStream,
  mode: CaptureMode,
  surEchantillons: (echantillons: Float32Array) => void,
  surFin: () => void,
): Promise<Capture> {
  let enPause = false;

  // Contexte audio n°1 : pour que l'utilisateur continue d'ENTENDRE la vidéo.
  // Avec tabCapture, Chrome coupe le son de l'onglet : on le rejoue nous-mêmes.
  // En mode « son du PC », le son sort déjà normalement : on ne le rejoue pas (sinon écho).
  const contexteLecture = new AudioContext();
  if (mode === 'tab') {
    contexteLecture.createMediaStreamSource(flux).connect(contexteLecture.destination);
  }

  // Contexte audio n°2 : pour ANALYSER le son, forcé à 16 kHz (fréquence attendue par Whisper).
  const contexteAnalyse = new AudioContext({ sampleRate: 16000 });
  await contexteAnalyse.audioWorklet.addModule(chrome.runtime.getURL('/pcm-processor.js'));
  const noeud = new AudioWorkletNode(contexteAnalyse, 'pcm-processor');
  noeud.port.onmessage = (e: MessageEvent<ArrayBuffer>) => {
    if (!enPause) surEchantillons(new Float32Array(e.data)); // en pause : on jette les échantillons
  };
  // Le nœud est relié à une sortie muette : sans cela certains navigateurs ne le font pas tourner.
  const muet = contexteAnalyse.createGain();
  muet.gain.value = 0;
  contexteAnalyse.createMediaStreamSource(flux).connect(noeud);
  noeud.connect(muet).connect(contexteAnalyse.destination);

  // Si la source disparaît (onglet fermé, partage arrêté), on prévient l'appelant.
  flux.getAudioTracks().forEach((piste) => piste.addEventListener('ended', surFin));

  return {
    setPause: (valeur) => {
      enPause = valeur;
    },
    stop: () => {
      // stop() peut être appelé plusieurs fois (arrêt + nettoyage, ou fin du partage) : fermer un
      // AudioContext déjà fermé lève « InvalidStateError », d'où la vérification de son état.
      flux.getTracks().forEach((piste) => piste.stop()); // libère l'onglet / le partage
      noeud.port.onmessage = null;
      for (const contexte of [contexteLecture, contexteAnalyse]) {
        if (contexte.state !== 'closed') contexte.close().catch(() => {}); // déjà en cours de fermeture : rien à faire
      }
    },
  };
}
