// Copie les fichiers WebAssembly d'ONNX Runtime dans public/ort/.
// Pourquoi ? Une extension Chrome (Manifest V3) n'a pas le droit de charger du code
// depuis un CDN : le moteur d'inférence doit donc être embarqué dans l'extension.
import { cpSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const source = join('node_modules', 'onnxruntime-web', 'dist'); // dossier d'origine
const cible = join('public', 'ort'); // dossier de destination (ignoré par git)
// Seules les variantes utilisées par Transformers.js sont copiées (le dossier d'origine est lourd).
const fichiers = [
  'ort-wasm-simd-threaded.asyncify.mjs',
  'ort-wasm-simd-threaded.asyncify.wasm',
];

if (!existsSync(source)) {
  console.error('onnxruntime-web introuvable : lance d\'abord "npm install".');
  process.exit(1);
}
mkdirSync(cible, { recursive: true }); // crée le dossier s'il n'existe pas
for (const f of fichiers) cpSync(join(source, f), join(cible, f));
console.log(`ONNX Runtime copié dans ${cible} (${fichiers.length} fichiers)`);
