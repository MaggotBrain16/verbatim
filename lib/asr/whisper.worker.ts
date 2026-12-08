// Web Worker : fait tourner Whisper dans un thread séparé, pour ne jamais figer la page.
import { env, pipeline } from '@huggingface/transformers';
import type { Device } from '../types';
import type { InfoModele } from './models';

/** Messages reçus de la page. */
export type EntreeWorker =
  | { type: 'load'; modele: InfoModele; device: Device }
  | { type: 'transcribe'; id: number; audio: Float32Array; language: string };

/** Messages envoyés à la page. */
export type SortieWorker =
  | { type: 'progress'; loadedMb: number; totalMb: number; depuisCache: boolean }
  | { type: 'ready'; device: Device }
  | { type: 'result'; id: number; text: string; ms: number }
  | { type: 'error'; message: string; id?: number };

// --- Réglages de l'environnement ---
env.allowLocalModels = false; // on télécharge depuis Hugging Face (puis mise en cache du navigateur)
env.useBrowserCache = true; // le modèle n'est téléchargé qu'une seule fois
// Par défaut, Transformers.js recharge le moteur ONNX (.mjs) sous forme d'URL « blob: » pour le mettre en cache.
// Or la sécurité d'une extension (CSP « script-src 'self' ») interdit d'importer du code depuis un blob :
// erreur « Failed to fetch dynamically imported module: blob:chrome-extension://… ». Inutile ici de toute
// façon : les fichiers sont déjà dans l'extension (public/ort/), on les importe donc directement.
env.useWasmCache = false;
// Transformers.js demande la carte graphique « la plus performante » (powerPreference). Sur Windows, Chrome ignore
// cette option et affiche un avertissement à chaque chargement : on la retire donc sur Windows uniquement
// (aucun changement de comportement). Ailleurs (ex. Mac à deux cartes), elle reste utile.
const webgpu = env.backends.onnx.webgpu as { powerPreference?: string } | undefined;
const surWindows = /Windows/i.test(navigator.userAgent);
if (webgpu && surWindows) webgpu.powerPreference = undefined;
// Le moteur ONNX compilé (.wasm) redemande lui-même la carte graphique AVEC cette option : on intercepte donc
// navigator.gpu.requestAdapter() pour la retirer avant que Chrome ne la voie (Windows uniquement, même résultat).
type OptionsAdaptateur = { powerPreference?: string } & Record<string, unknown>;
const gpu = (navigator as unknown as { gpu?: { requestAdapter: (o?: OptionsAdaptateur) => Promise<unknown> } }).gpu;
if (gpu && surWindows) {
  const original = gpu.requestAdapter.bind(gpu);
  gpu.requestAdapter = (options) => {
    if (!options) return original();
    const { powerPreference: _ignoree, ...reste } = options;
    return original(reste);
  };
}
const dossierOrt = `${self.location.origin}/ort/`; // fichiers WebAssembly embarqués dans l'extension
const wasm = env.backends.onnx.wasm;
if (wasm) {
  wasm.wasmPaths = { mjs: `${dossierOrt}ort-wasm-simd-threaded.asyncify.mjs`, wasm: `${dossierOrt}ort-wasm-simd-threaded.asyncify.wasm` };
  wasm.numThreads = 1; // le multi-thread exige une isolation que les extensions n'ont pas par défaut
}

// Le « pipeline » est l'objet Whisper prêt à transcrire (null tant qu'il n'est pas chargé).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let transcripteur: any = null;

const envoyer = (m: SortieWorker) => self.postMessage(m);

/**
 * Vrai si les poids du modèle sont déjà dans le cache du navigateur (téléchargés lors d'une session précédente).
 * Transformers.js range chaque fichier sous son adresse Hugging Face, qui contient l'identifiant du modèle.
 */
async function dejaEnCache(modele: InfoModele): Promise<boolean> {
  try {
    const cache = await caches.open(env.cacheKey);
    const adresses = (await cache.keys()).map((r) => r.url);
    return adresses.some((url) => url.includes(`/${modele.id}/resolve/${modele.revision}/`) && url.endsWith('.onnx'));
  } catch {
    return false; // cache inaccessible : on fait comme s'il était vide
  }
}

/** Charge le modèle en suivant la progression du téléchargement. */
async function charger(modele: InfoModele, device: Device) {
  const fichiers = new Map<string, { loaded: number; total: number }>(); // progression par fichier
  // Même lu depuis le cache, Transformers.js signale une « progression » : on précise donc la provenance
  // pour que l'interface n'affiche pas un téléchargement qui n'a pas lieu.
  const depuisCache = await dejaEnCache(modele);
  console.info(`[Verbatim] Modèle ${modele.id} ${depuisCache ? 'trouvé dans le cache' : 'absent du cache : téléchargement'}.`);
  envoyer({ type: 'progress', loadedMb: 0, totalMb: 0, depuisCache });
  transcripteur = await pipeline('automatic-speech-recognition', modele.id, {
    revision: modele.revision, // version figée des fichiers (voir models.ts)
    device,
    dtype: (device === 'webgpu' ? modele.dtypeGpu : modele.dtypeCpu) as never,
    progress_callback: (p: { status: string; file?: string; loaded?: number; total?: number }) => {
      // Étapes clés (« initiate », « download », « done »…) dans la console : précieux pour le débogage.
      if (p.status !== 'progress' && p.status !== 'progress_total') console.info(`[Verbatim] ${p.status}`, p.file ?? '');
      if (p.status !== 'progress' || !p.file) return; // on ne s'intéresse qu'aux téléchargements
      fichiers.set(p.file, { loaded: p.loaded ?? 0, total: p.total ?? 0 });
      let loaded = 0;
      let total = 0;
      for (const f of fichiers.values()) {
        loaded += f.loaded;
        total += f.total;
      }
      envoyer({ type: 'progress', loadedMb: loaded / 1e6, totalMb: total / 1e6, depuisCache });
    },
  });
  envoyer({ type: 'ready', device });
}

/** Transcrit un segment audio. */
async function transcrire(id: number, audio: Float32Array, language: string) {
  const debut = performance.now(); // pour mesurer la latence
  const options: Record<string, unknown> = { task: 'transcribe' };
  if (language !== 'auto') options.language = language; // sinon Whisper détecte la langue seul
  const sortie = (await transcripteur(audio, options)) as { text: string };
  envoyer({ type: 'result', id, text: sortie.text.trim(), ms: performance.now() - debut });
}

self.onmessage = async (e: MessageEvent<EntreeWorker>) => {
  const m = e.data;
  try {
    if (m.type === 'load') await charger(m.modele, m.device);
    else await transcrire(m.id, m.audio, m.language);
  } catch (err) {
    envoyer({ type: 'error', message: err instanceof Error ? err.message : String(err), id: m.type === 'transcribe' ? m.id : undefined });
  }
};
