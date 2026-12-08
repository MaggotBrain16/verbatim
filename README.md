# Verbatim

**Transcription en direct, gratuite et 100 % locale, de l'audio d'un onglet Chrome (ou du son du PC).**
Le texte s'affiche en sous-titres sur la vidéo, se retrouve dans un panneau latéral et s'exporte en `.txt`, `.srt` ou `.md`.

> 🇬🇧 *Free, fully local, real-time transcription of a Chrome tab's audio (or your whole PC's audio), powered by
> Whisper running in your browser via WebGPU. No server, no account, no API key. Export to .txt, .srt or .md.*

- 🔒 **Rien ne quitte ta machine** : Whisper tourne dans ton navigateur (WebGPU, repli processeur). Aucun serveur, aucun compte.
- 💸 **Gratuit** : aucune API payante, aucun abonnement.
- 🎬 **Sous-titres en direct** sur la vidéo, **panneau latéral** avec le texte horodaté, **export** `.txt` / `.srt` / `.md`.
- 🌍 Français, anglais, espagnol, allemand, italien, portugais, ou détection automatique.

## Installation

Verbatim n'est pas (encore) sur le Chrome Web Store : on l'installe en « mode développeur », en 1 minute.

1. Télécharge `verbatim-x.y.z-chrome.zip` dans la page [**Releases**](../../releases/latest) et **décompresse-le**.
2. Dans Chrome, ouvre `chrome://extensions` et active le **Mode développeur** (en haut à droite).
3. Clique sur **Charger l'extension non empaquetée** et choisis le dossier décompressé.
4. Épingle l'icône Verbatim dans la barre d'outils (icône puzzle → punaise).

Configuration conseillée : Chrome (ou Chromium) récent, carte graphique compatible WebGPU. Sans carte graphique
compatible, Verbatim fonctionne quand même sur le processeur, en plus lent.

## Utilisation

1. Ouvre un onglet avec une vidéo, clique sur l'icône **Verbatim**.
2. Choisis la source (**Onglet actuel** ou **Son du PC**), la langue et la précision, puis **Démarrer la transcription**.
3. Au tout premier lancement, le modèle Whisper est téléchargé **une seule fois** (≈ 210 Mo en « Rapide »,
   410 Mo en « Équilibré », 560 Mo en « Précis »), puis gardé en cache.
4. Exporte le texte depuis le popup, le panneau ou les sous-titres. Le format se choisit dans le panneau.
5. **Sous-titres sur la vidéo** : active/masque-les en direct (popup, panneau ou bouton « Masquer » sur la vidéo) et règle
   leur **taille**, leur **position** (haut/bas), leur **fond** et le **nombre de lignes** dans le panneau : c'est appliqué
   immédiatement. Le panneau permet aussi de mettre en **pause**, **reprendre** et **arrêter** la transcription.

Raccourci : **Alt+Maj+L** démarre / arrête la transcription de l'onglet avec les derniers réglages
(modifiable dans `chrome://extensions/shortcuts`).

| Précision | Modèle | Quand l'utiliser |
| --- | --- | --- |
| Rapide | Whisper base | Machines modestes, latence minimale |
| Équilibré | Whisper small | Le bon compromis (par défaut) |
| Précis | Whisper large v3 turbo | Meilleure qualité, carte graphique récente conseillée |

## Confidentialité

- L'audio et le texte **restent sur ton ordinateur** (stockage local de l'extension). Rien n'est envoyé nulle part.
- La seule connexion réseau : le **téléchargement du modèle** depuis [Hugging Face](https://huggingface.co/onnx-community),
  à une version figée (commit précis), au premier lancement.
- Aucune statistique, aucun traceur, aucune publicité.

### Permissions demandées (et pourquoi)

| Permission | Usage |
| --- | --- |
| `tabCapture` | Capter le son de l'onglet que tu choisis de transcrire |
| `activeTab`, `scripting` | Afficher les sous-titres **uniquement dans l'onglet capté**, au moment où tu lances la transcription |
| `offscreen` | Page cachée qui fait tourner Whisper |
| `sidePanel` | Panneau latéral avec le texte complet |
| `storage`, `unlimitedStorage` | Garder le texte, tes réglages et le modèle (sans qu'il soit effacé faute de place) |
| Accès à `huggingface.co` / `hf.co` | Télécharger le modèle Whisper |

Verbatim n'a **aucun accès permanent** aux sites que tu visites.

## Bon usage

Verbatim transcrit ce que ton navigateur joue. Respecte les droits d'auteur et les conditions d'utilisation des
contenus que tu transcris : la diffusion d'une transcription peut nécessiter l'accord de l'ayant droit.
L'outil est fourni « tel quel », sans garantie (voir la [licence](./LICENSE)).

## Limites connues

- Chrome / Chromium uniquement (pas Firefox pour l'instant).
- Le texte arrive par phrases (≈ 1 à 3 s de délai), pas mot à mot.
- En plein écran, les sous-titres ne s'affichent que si le lecteur vidéo met un conteneur en plein écran (cas de YouTube).

## Développement

```bash
npm install
npm run build        # construit l'extension dans .output/chrome-mv3
npm run dev          # mode développement avec rechargement automatique
npm run typecheck && npm test
npm run zip          # archive prête à publier dans .output/
```

Stack : [WXT](https://wxt.dev), React 19, TypeScript, [Transformers.js](https://github.com/huggingface/transformers.js)
et ONNX Runtime Web (WebGPU). Architecture détaillée : [STRUCTURE.md](./STRUCTURE.md).

## Licence

Code sous licence [MIT](./LICENSE). Les bibliothèques embarquées (ONNX Runtime Web, Transformers.js, React…) gardent
leur propre licence : leurs textes sont inclus dans l'extension (`THIRD_PARTY_NOTICES.txt`, généré au build).
Les modèles [Whisper](https://github.com/openai/whisper) d'OpenAI (licences MIT / Apache-2.0) ne sont pas inclus :
ils sont téléchargés depuis Hugging Face (versions ONNX de [onnx-community](https://huggingface.co/onnx-community)).

Verbatim n'est affilié ni à OpenAI, ni à Hugging Face, ni à Google.
