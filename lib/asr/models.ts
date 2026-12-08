// Catalogue des modèles Whisper proposés (versions ONNX hébergées sur Hugging Face).
// « dtype » = format de compression des poids : plus c'est compressé, plus c'est léger et rapide.
import type { Quality } from '../types';

export interface InfoModele {
  id: string; // identifiant Hugging Face
  // Version exacte (commit) des fichiers : si le dépôt Hugging Face change un jour, l'extension continue
  // de télécharger EXACTEMENT les fichiers vérifiés, jamais une version modifiée à notre insu.
  revision: string;
  libelle: string; // nom affiché
  tailleMo: number; // taille approximative du téléchargement avec la carte graphique (Mo)
  dtypeGpu: Record<string, string>; // formats utilisés avec WebGPU (carte graphique)
  dtypeCpu: string; // format utilisé en secours avec le processeur (WebAssembly)
}

/** Un modèle par niveau de précision (les tailles sont des ordres de grandeur). */
export const MODELES: Record<Quality, InfoModele> = {
  fast: {
    id: 'onnx-community/whisper-base',
    revision: '27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c',
    libelle: 'Whisper base',
    tailleMo: 210, // encodeur fp32 (82 Mo) + décodeur q4 (124 Mo), vérifié sur Hugging Face
    dtypeGpu: { encoder_model: 'fp32', decoder_model_merged: 'q4' },
    dtypeCpu: 'q8',
  },
  balanced: {
    id: 'onnx-community/whisper-small',
    revision: '36050c46d777d46dc4b5f43f6d90574fc38f8732',
    libelle: 'Whisper small',
    tailleMo: 410,
    dtypeGpu: { encoder_model: 'fp16', decoder_model_merged: 'q4' },
    dtypeCpu: 'q8',
  },
  precise: {
    id: 'onnx-community/whisper-large-v3-turbo',
    revision: '360ebcde2559d60bb474678be3c1de9ef347d01a',
    libelle: 'Whisper large v3 turbo',
    tailleMo: 560,
    dtypeGpu: { encoder_model: 'q4f16', decoder_model_merged: 'q4f16' },
    dtypeCpu: 'q8',
  },
};
