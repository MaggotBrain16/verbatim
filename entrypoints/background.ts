// Service worker : chef d'orchestre de l'extension.
// Il ne fait AUCUN calcul lourd : il démarre/arrête la page « moteur » (engine) qui, elle,
// capture l'audio et transcrit. Le texte et l'état passent par chrome.storage (voir lib/transcript/store.ts).
import type { Commande, CommandeMoteur, Reponse } from '../lib/messages';
import { CLES_STOCKAGE_MOTEUR, commandeAutorisee, ecritureAutorisee, provenanceDe } from '../lib/securite';
import { lireReglages } from '../lib/transcript/prefs';
import { ecrireStatut, effacerTexte, lireStatut } from '../lib/transcript/store';
import { normaliserReglages, STATUT_INITIAL, type Settings } from '../lib/types';

const PAGE_MOTEUR = '/engine.html'; // page construite à partir de entrypoints/engine/

/** Vrai si le document « offscreen » (page cachée du moteur) existe déjà. */
async function offscreenExiste(): Promise<boolean> {
  const contextes = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT' as chrome.runtime.ContextType] });
  return contextes.length > 0;
}

/** Envoie une commande au moteur, avec quelques essais (le temps que la page soit prête). */
async function envoyerAuMoteur(cmd: CommandeMoteur): Promise<void> {
  for (let essai = 0; essai < 10; essai++) {
    try {
      await chrome.runtime.sendMessage(cmd);
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 150)); // on patiente puis on réessaie
    }
  }
  throw new Error('Le moteur de transcription ne répond pas.');
}

/**
 * Affiche les sous-titres (overlay) dans l'onglet capté, et UNIQUEMENT dans celui-là.
 * L'overlay n'est donc pas injecté dans toutes les pages visitées : l'extension n'a besoin d'aucun accès
 * permanent aux sites web. Chrome autorise cette injection parce que l'utilisateur vient d'invoquer
 * l'extension sur cet onglet (clic sur l'icône ou raccourci clavier : permission « activeTab »).
 */
async function injecterOverlay(tabId: number): Promise<void> {
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: ['/content-scripts/overlay.js'] });
  } catch (e) {
    // Pages où Chrome interdit toute injection (chrome://, Web Store…) : la transcription marche quand même.
    console.info('[Verbatim] Overlay impossible sur cet onglet :', e instanceof Error ? e.message : e);
  }
}

/** Démarre une session : prépare l'audio puis lance le moteur. */
async function demarrer(settings: Settings, tabId: number): Promise<Reponse> {
  await effacerTexte(); // nouvelle session = nouveau texte
  await ecrireStatut({ ...STATUT_INITIAL, phase: 'loading-model', settings, tabId, startedAt: Date.now() });

  if (settings.mode === 'tab') {
    try {
      // 1) Chrome nous donne un « ticket » (streamId) pour capter l'audio de l'onglet.
      const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tabId });
      // 2) On crée la page cachée du moteur si elle n'existe pas encore.
      if (!(await offscreenExiste())) {
        await chrome.offscreen.createDocument({
          url: PAGE_MOTEUR,
          // Surtout pas 'AUDIO_PLAYBACK' : avec cette raison, Chrome ferme le document après 30 s sans son,
          // ce qui ferait perdre le modèle gardé en mémoire. Le rejeu du son de l'onglet marche sans elle.
          reasons: ['USER_MEDIA' as chrome.offscreen.Reason, 'WORKERS' as chrome.offscreen.Reason],
          justification: 'Capturer et transcrire l\'audio de l\'onglet en direct.',
        });
      }
      // 3) On lui dit de démarrer.
      await envoyerAuMoteur({ target: 'engine', type: 'engine-start', settings, tabId, streamId });
    } catch (e) {
      // Sinon l'état resterait sur « chargement » alors que rien ne charge.
      await ecrireStatut({ ...STATUT_INITIAL, phase: 'error', settings, error: e instanceof Error ? e.message : String(e) });
      throw e;
    }
  } else {
    // Mode « son du PC » : le sélecteur d'écran de Chrome exige un clic sur une VRAIE page.
    // On ouvre donc la page du moteur dans un onglet ; l'utilisateur y clique sur « Choisir ».
    // Cet onglet charge son propre Whisper : on ferme le document caché pour ne pas garder deux modèles en mémoire.
    if (await offscreenExiste()) await chrome.offscreen.closeDocument();
    const reglages = encodeURIComponent(JSON.stringify(settings));
    await chrome.tabs.create({ url: chrome.runtime.getURL(`${PAGE_MOTEUR}?mode=display&settings=${reglages}&tabId=${tabId}`) });
  }
  await injecterOverlay(tabId);
  return { ok: true };
}

/**
 * Arrête la session. Le texte reste exportable.
 * Le document caché n'est PAS fermé : il garde le modèle Whisper chargé pour que la prochaine session
 * démarre tout de suite (il libère lui-même le modèle après 15 min d'inactivité, voir engine/main.ts).
 */
async function arreter(): Promise<Reponse> {
  try {
    await chrome.runtime.sendMessage({ target: 'engine', type: 'engine-stop' } satisfies CommandeMoteur);
  } catch {
    /* le moteur n'existe plus : rien à arrêter */
  }
  await nettoyerEtatFantome(); // si le moteur était déjà mort, personne d'autre ne remettra l'état à zéro
  return { ok: true };
}

/**
 * Remet l'état à « idle » s'il indique encore une session active alors qu'aucun moteur ne tourne
 * (moteur planté, extension rechargée, navigateur redémarré…). Sans ça, le popup resterait
 * bloqué sur l'écran de chargement, sans moyen de relancer.
 */
async function nettoyerEtatFantome(): Promise<void> {
  const statut = await lireStatut();
  if (statut.phase === 'loading-model' || statut.phase === 'listening' || statut.phase === 'paused') {
    await ecrireStatut({ ...statut, phase: 'idle', pausedAt: undefined });
  }
}

/**
 * Raccourci clavier : démarre la transcription de l'onglet avec les derniers réglages du popup,
 * ou l'arrête si une session est déjà en cours (ou en préparation).
 * Appuyer sur le raccourci compte comme « invoquer l'extension » : Chrome autorise alors tabCapture.
 */
async function basculer(tab?: chrome.tabs.Tab): Promise<void> {
  const { phase } = await lireStatut();
  if (phase === 'loading-model' || phase === 'listening' || phase === 'paused') {
    await arreter();
    return;
  }
  if (tab?.id === undefined) return; // pas d'onglet actif (ex. fenêtre de DevTools) : rien à capter
  try {
    await demarrer(await lireReglages(), tab.id);
  } catch (e) {
    // Sans popup ouvert, on affiche l'erreur via l'état (visible à la prochaine ouverture du popup).
    await ecrireStatut({ ...STATUT_INITIAL, phase: 'error', error: e instanceof Error ? e.message : String(e) });
  }
}

export default defineBackground(() => {
  // Installation, mise à jour, rechargement de l'extension ou démarrage de Chrome : aucun moteur ne
  // tourne encore, donc un état « en cours » enregistré est forcément un reste d'une ancienne session.
  chrome.runtime.onInstalled.addListener(() => void nettoyerEtatFantome());
  chrome.runtime.onStartup.addListener(() => void nettoyerEtatFantome());

  chrome.commands.onCommand.addListener((commande, tab) => {
    if (commande === 'basculer-transcription') void basculer(tab);
  });

  // Réception des commandes du popup, du panneau, du moteur et de l'overlay.
  chrome.runtime.onMessage.addListener((message: Commande | CommandeMoteur, sender, repondre) => {
    if (typeof message !== 'object' || message === null || 'target' in message) return false; // pas pour nous
    // Sécurité : chaque expéditeur n'a droit qu'à certaines commandes (voir lib/securite.ts).
    const provenance = provenanceDe(sender.url, chrome.runtime.getURL('/'));
    if (sender.id !== chrome.runtime.id || !commandeAutorisee(message.type, provenance)) {
      console.warn(`[Verbatim] Message refusé : « ${String(message.type)} » depuis ${provenance}.`);
      repondre({ ok: false, error: 'Commande non autorisée.' });
      return false;
    }

    // Chaque commande est asynchrone ; on renvoie `true` pour garder le canal ouvert jusqu'à la réponse.
    const traiter = async (): Promise<Reponse> => {
      switch (message.type) {
        case 'start':
          if (!Number.isInteger(message.tabId)) throw new Error('Onglet invalide.');
          return demarrer(normaliserReglages(message.settings), message.tabId);
        case 'stop':
          return arreter();
        case 'pause':
          await envoyerAuMoteur({ target: 'engine', type: 'engine-pause' });
          return { ok: true };
        case 'resume':
          await envoyerAuMoteur({ target: 'engine', type: 'engine-resume' });
          return { ok: true };
        case 'open-panel':
          // Demandé par l'overlay (clic de l'utilisateur) : on ouvre le panneau sur son onglet.
          if (sender.tab?.id !== undefined) await chrome.sidePanel.open({ tabId: sender.tab.id });
          return { ok: true };
        case 'whoami':
          return { ok: true, tabId: sender.tab?.id }; // l'overlay veut connaître l'id de son onglet
        case 'stockage-lire':
          // Lecture pour le compte du document offscreen (qui n'a pas accès à chrome.storage).
          if (!CLES_STOCKAGE_MOTEUR.has(message.cle)) throw new Error('Clé de stockage non autorisée.');
          return { ok: true, valeur: (await chrome.storage.local.get(message.cle))[message.cle] };
        case 'stockage-ecrire':
          if (!ecritureAutorisee(message.valeurs)) throw new Error('Clé de stockage non autorisée.');
          await chrome.storage.local.set(message.valeurs);
          return { ok: true };
      }
    };
    traiter()
      .then(repondre)
      .catch((e: unknown) => repondre({ ok: false, error: e instanceof Error ? e.message : String(e) }));
    return true;
  });
});
