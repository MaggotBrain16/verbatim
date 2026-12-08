// Génère public/THIRD_PARTY_NOTICES.txt : les licences des bibliothèques embarquées dans l'extension.
// Pourquoi ? Leurs licences (MIT, Apache-2.0) autorisent la redistribution À CONDITION d'inclure leur texte
// de licence avec le programme. Ce fichier est donc copié dans le build (et dans le .zip publié).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Bibliothèques dont le code se retrouve dans le build.
const paquets = [
  'onnxruntime-web',
  'onnxruntime-common',
  '@huggingface/transformers',
  '@huggingface/jinja',
  'react',
  'react-dom',
  'scheduler',
];

// onnxruntime-web ne fournit pas de fichier LICENSE dans son paquet npm : voici sa licence MIT officielle
// (https://github.com/microsoft/onnxruntime/blob/main/LICENSE).
const LICENCE_ORT = `MIT License

Copyright (c) Microsoft Corporation

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;

const blocs = paquets.map((nom) => {
  const dossier = join('node_modules', ...nom.split('/'));
  const { version, license } = JSON.parse(readFileSync(join(dossier, 'package.json'), 'utf8'));
  const fichier = ['LICENSE', 'LICENSE.md', 'LICENSE.txt'].map((f) => join(dossier, f)).find(existsSync);
  const texte = fichier ? readFileSync(fichier, 'utf8').trim() : nom.startsWith('onnxruntime') ? LICENCE_ORT : null;
  if (!texte) throw new Error(`Licence introuvable pour ${nom} : à ajouter à la main dans scripts/notices.mjs`);
  return `${'='.repeat(72)}\n${nom} ${version} — ${license}\n${'='.repeat(72)}\n\n${texte}\n`;
});

const entete = `Verbatim embarque les bibliothèques open source suivantes.
Les modèles Whisper ne sont PAS inclus : ils sont téléchargés depuis Hugging Face au premier lancement
(OpenAI Whisper — licences MIT / Apache-2.0, versions ONNX de onnx-community).\n\n`;
writeFileSync(join('public', 'THIRD_PARTY_NOTICES.txt'), entete + blocs.join('\n'));
console.log(`Licences tierces écrites dans public/THIRD_PARTY_NOTICES.txt (${paquets.length} bibliothèques)`);
