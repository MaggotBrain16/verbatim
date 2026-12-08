// Page « moteur » : héberge la session de transcription.
// - Mode « onglet » : chargée comme document offscreen (invisible), pilotée par le background.
// - Mode « display » (son du PC) : ouverte dans un onglet visible, car Chrome exige un clic
//   de l'utilisateur sur une vraie page pour afficher le sélecteur de partage.
import { ClientWhisper } from '../../lib/asr/whisper-client';
import type { CommandeMoteur } from '../../lib/messages';
import { Session } from '../../lib/session';
import { surStatut } from '../../lib/transcript/store';
import { normaliserReglages, type Settings } from '../../lib/types';

let session: Session | null = null; // la session en cours (une seule à la fois)

// Whisper est partagé par toutes les sessions de cette page : le modèle reste chargé entre deux
// enregistrements (redémarrage quasi instantané). En contrepartie il occupe la mémoire de la carte
// graphique : on le libère donc après un moment sans aucune session.
const whisper = new ClientWhisper();
const DELAI_LIBERATION_MS = 15 * 60 * 1000; // 15 minutes d'inactivité
let minuteurLiberation: ReturnType<typeof setTimeout> | undefined;

/** Programme la libération du modèle si aucune session ne redémarre d'ici là. */
function programmerLiberation(): void {
  clearTimeout(minuteurLiberation);
  minuteurLiberation = setTimeout(() => {
    console.info('[Verbatim] Inactif depuis 15 min : modèle Whisper libéré.');
    whisper.terminer();
  }, DELAI_LIBERATION_MS);
}

/** Démarre une session (en arrêtant d'abord l'éventuelle précédente). */
async function lancer(settings: Settings, tabId: number, streamId?: string): Promise<void> {
  clearTimeout(minuteurLiberation); // une session (re)démarre : surtout ne pas libérer le modèle
  await session?.arreter();
  clearTimeout(minuteurLiberation); // l'arrêt ci-dessus a pu reprogrammer la libération
  session = new Session(settings, tabId, whisper);
  session.surArret = programmerLiberation;
  try {
    await session.demarrer(streamId);
  } catch (e) {
    programmerLiberation(); // démarrage raté : la session ne s'arrêtera jamais « normalement »
    throw e;
  }
}

// Écoute des commandes envoyées par le background.
chrome.runtime.onMessage.addListener((message: CommandeMoteur, sender, repondre) => {
  if (typeof message !== 'object' || message === null || message.target !== 'engine') return false; // pas pour nous
  // Sécurité : seul le background (une page de l'extension) pilote le moteur, jamais un script injecté
  // dans une page web (ses messages arrivent aussi ici, mais avec l'adresse de la page web).
  if (sender.id !== chrome.runtime.id || !sender.url?.startsWith(chrome.runtime.getURL('/'))) return false;
  const traiter = async () => {
    switch (message.type) {
      case 'engine-start':
        // On répond tout de suite : le chargement du modèle peut durer des minutes, et
        // l'avancement est visible dans l'état (chrome.storage). Les erreurs y sont écrites aussi.
        lancer(message.settings, message.tabId, message.streamId).catch((e) => console.error(e));
        break;
      case 'engine-stop':
        await session?.arreter();
        break;
      case 'engine-pause':
        await session?.pause();
        break;
      case 'engine-resume':
        await session?.reprendre();
        break;
    }
  };
  traiter().then(() => repondre({ ok: true })).catch((e: unknown) => repondre({ ok: false, error: String(e) }));
  return true; // réponse asynchrone
});

// --- Mode « son du PC » : petite page visible avec un bouton ---
const params = new URLSearchParams(location.search);
if (params.get('mode') === 'display') {
  // Les paramètres de l'adresse sont validés : on n'utilise jamais tel quel ce qui vient d'une URL.
  let brut: unknown = {};
  try { brut = JSON.parse(params.get('settings') ?? '{}'); } catch { /* adresse abîmée : réglages par défaut */ }
  const settings: Settings = { ...normaliserReglages(brut), mode: 'display' };
  const tabId = Number.parseInt(params.get('tabId') ?? '', 10) || 0;
  const app = document.getElementById('app')!;
  document.body.style.cssText = 'margin:0;background:#0E1014;color:#EDEFF4;font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh';
  app.style.cssText = 'max-width:440px;padding:24px;display:flex;flex-direction:column;gap:16px';
  app.innerHTML = `
    <h1 style="margin:0;font-size:22px">Verbatim · son du PC</h1>
    <p style="margin:0;line-height:1.5;color:#9AA3B2">Clique sur le bouton, choisis l'onglet, la fenêtre ou l'écran à capter, puis coche <b>« Partager l'audio »</b>. Garde cet onglet ouvert pendant la transcription.</p>
    <button id="choisir" style="height:52px;border:0;border-radius:12px;background:#5EEAD4;color:#04201C;font-size:15px;font-weight:700;cursor:pointer">Choisir ce qu'on transcrit</button>
    <p id="etat" style="margin:0;color:#9AA3B2;font-size:14px"></p>`;
  const bouton = document.getElementById('choisir') as HTMLButtonElement;
  const etat = document.getElementById('etat')!;
  // Quand la session s'arrête (bouton Arrêter du popup), on le dit sur cette page.
  surStatut((st) => {
    if (st.phase === 'idle' && bouton.disabled) etat.textContent = 'Transcription terminée. Tu peux fermer cet onglet.';
  });
  bouton.onclick = async () => {
    bouton.disabled = true;
    etat.textContent = 'Chargement du modèle…';
    try {
      await lancer(settings, tabId); // ce clic est le « geste utilisateur » exigé par Chrome
      etat.textContent = 'Transcription en cours. Le texte apparaît dans le panneau Verbatim.';
    } catch (e) {
      etat.textContent = `Erreur : ${e instanceof Error ? e.message : String(e)}`;
      bouton.disabled = false;
    }
  };
}
