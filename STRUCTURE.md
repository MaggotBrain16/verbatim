# Structure du projet — Verbatim

Extension Chrome (Manifest V3) qui transcrit **en direct** l'audio d'un onglet (ou du son du PC)
avec Whisper, **100 % en local** (aucun serveur, aucune API payante).

## Architecture en un coup d'œil

```
 Popup ──commandes──▶ Background ──▶ Page « engine » (document offscreen, ou onglet en mode « son du PC »)
 Overlay ─┘   │                          │  capture audio → VAD → Web Worker Whisper (gardé chargé)
 Panneau      │ relais de stockage ◀─────┤  (le document offscreen n'a pas accès à chrome.storage)
      ▲       ▼                          ▼
      └── chrome.storage.local (texte + état) : lecture / abonnement
```

- Le **moteur** écrit le texte et l'état dans `chrome.storage.local` (directement, ou via le background en offscreen).
- Toutes les interfaces **lisent et s'abonnent** à ce stockage : pas de messages à relayer pour le texte.
- Le **background** démarre/arrête le moteur, injecte l'overlay dans l'onglet capté et filtre les messages.
- Le modèle Whisper **reste chargé** entre deux sessions ; il est libéré après 15 min d'inactivité.

## Arborescence

| Chemin | Rôle |
| --- | --- |
| `entrypoints/background.ts` | Service worker : démarre/arrête le moteur, document offscreen, injection de l'overlay, raccourci clavier, relais de stockage |
| `entrypoints/engine/` | Page du moteur : sessions de transcription, client Whisper partagé, UI du mode « son du PC » |
| `entrypoints/popup/` | Popup (réglages, démarrer, pause, arrêter, export) |
| `entrypoints/sidepanel/` | Panneau latéral : texte complet horodaté, choix du format, export |
| `entrypoints/overlay.content.ts` | Sous-titres par-dessus la vidéo (Shadow DOM), injectés à la demande dans l'onglet capté |
| `lib/types.ts`, `lib/messages.ts` | Types, messages partagés et validation des réglages |
| `lib/securite.ts` | Qui a le droit d'envoyer quelle commande, clés de stockage autorisées pour le moteur |
| `lib/session.ts` | Une session : capture → VAD → Whisper → stockage |
| `lib/audio/` | Capture (onglet / écran) et détection de voix (VAD) |
| `lib/asr/` | Modèles Whisper (versions figées), Web Worker, client du worker |
| `lib/transcript/` | Stockage (et relais offscreen), préférences, export `.txt` / `.srt` / `.md` |
| `lib/ui/` | Styles communs, hooks React (état, texte, chrono, préférences) et icônes |
| `public/icon/` | Icônes de l'extension |
| `public/pcm-processor.js` | AudioWorklet : récupère l'audio brut en 16 kHz |
| `public/ort/`, `public/THIRD_PARTY_NOTICES.txt` | ONNX Runtime et licences tierces (générés par `npm run ort`, non versionnés) |
| `scripts/copy-ort.mjs` | Copie les fichiers WebAssembly d'ONNX Runtime dans `public/ort/` |
| `scripts/notices.mjs` | Génère le fichier des licences tierces embarqué dans l'extension |
| `tests/` | Tests unitaires (Vitest) : export, VAD, validation des réglages, règles de sécurité |

## Sécurité (résumé)

- Aucun accès permanent aux sites : l'overlay est injecté seulement dans l'onglet capté (`activeTab` + `scripting`).
- Les messages venant d'un script injecté dans une page web sont limités à `whoami` / `open-panel`.
- Le relais de stockage n'accepte que le moteur, et seulement les clés `ls:transcript` / `ls:status`.
- Les réglages (messages, stockage, URL) sont validés par `normaliserReglages`.
- Les modèles sont téléchargés à une **révision figée** (commit Hugging Face) ; ORT est embarqué (pas de CDN).

## Workflow Git

- `main` : toujours stable.
- Une branche par feature (`feature/...`), fusionnée dans `main` avec `--no-ff`.
- Commits courts et clairs, en français.
