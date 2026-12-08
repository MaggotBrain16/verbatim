import { defineConfig } from 'wxt';
import type { Plugin } from 'vite';

/**
 * Plugin Vite : supprime du build la copie du fichier ONNX Runtime (.wasm, ~27 Mo) que Vite
 * ajoute automatiquement dans assets/. Elle ne sert jamais : le worker Whisper force
 * `wasmPaths` vers les fichiers de public/ort/ (voir lib/asr/whisper.worker.ts).
 * Sans ce plugin, l'extension embarque deux fois le même fichier.
 */
function retirerDoublonOrt(): Plugin {
  return {
    name: 'verbatim:retirer-doublon-ort',
    apply: 'build', // uniquement pour le build (le mode dev ne produit pas de fichiers)
    generateBundle(_options, bundle) {
      for (const nom of Object.keys(bundle)) {
        // On ne touche qu'aux copies générées par Vite (nom avec un hash, dans assets/).
        if (/^assets\/ort-wasm.*\.wasm$/.test(nom)) delete bundle[nom];
      }
    },
  };
}

// Configuration de WXT (le framework qui construit l'extension) et du manifest Chrome.
export default defineConfig({
  modules: ['@wxt-dev/module-react'], // support de React dans le popup et le panneau
  // Le plugin doit aussi s'appliquer au build séparé des Web Workers (c'est lui qui émet le .wasm).
  vite: () => ({
    plugins: [retirerDoublonOrt()],
    worker: { plugins: () => [retirerDoublonOrt()] },
  }),
  manifest: {
    name: 'Verbatim',
    description: 'Transcription en direct, locale et gratuite, de l\'audio de ton navigateur.',
    // Permissions demandées à l'installation :
    permissions: [
      'tabCapture', // capter l'audio d'un onglet
      'offscreen', // page cachée qui fait tourner le moteur de transcription
      'sidePanel', // panneau latéral avec le texte complet
      'storage', // sauvegarde du texte et des réglages
      'activeTab', // accès à l'onglet courant, uniquement quand l'utilisateur invoque l'extension
      'scripting', // afficher les sous-titres dans l'onglet capté (et seulement lui)
      'unlimitedStorage', // le modèle Whisper (200 à 600 Mo) reste en cache : Chrome ne l'efface pas s'il manque de place
    ],
    // Hugging Face héberge les modèles Whisper (téléchargés une seule fois).
    host_permissions: ['https://huggingface.co/*', 'https://*.huggingface.co/*', 'https://*.hf.co/*'],
    // 'wasm-unsafe-eval' est requis pour exécuter WebAssembly (ONNX Runtime).
    content_security_policy: {
      extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self';",
    },
    icons: { 16: 'icon/16.png', 32: 'icon/32.png', 48: 'icon/48.png', 128: 'icon/128.png' },
    action: { default_title: 'Verbatim' },
    // Raccourci clavier (modifiable dans chrome://extensions/shortcuts).
    commands: {
      'basculer-transcription': {
        suggested_key: { default: 'Alt+Shift+L' },
        description: 'Démarrer / arrêter la transcription de l\'onglet',
      },
    },
  },
});
