// Export du texte transcrit en fichier .txt, .srt ou .md (fonctions pures, faciles à tester).
import type { Segment } from '../types';

/** Formats de fichier proposés à l'export. */
export type FormatExport = 'txt' | 'srt' | 'md';

/** Liste des formats, dans l'ordre d'affichage (code + description courte). */
export const FORMATS: [FormatExport, string][] = [
  ['txt', 'Texte brut'],
  ['srt', 'Sous-titres (lecteurs vidéo)'],
  ['md', 'Markdown (notes)'],
];

/** Formate des secondes en « mm:ss » (ou « h:mm:ss » au-delà d'une heure). */
export function formaterTemps(secondes: number): string {
  const total = Math.max(0, Math.floor(secondes)); // pas de valeur négative ni de décimales
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const deuxChiffres = (n: number) => String(n).padStart(2, '0'); // 5 -> "05"
  return h > 0 ? `${h}:${deuxChiffres(m)}:${deuxChiffres(s)}` : `${deuxChiffres(m)}:${deuxChiffres(s)}`;
}

/** Formate des secondes au format SRT « hh:mm:ss,mmm » (ex. 3725.5 -> "01:02:05,500"). */
export function formaterTempsSrt(secondes: number): string {
  const ms = Math.max(0, Math.round(secondes * 1000)); // tout en millisecondes entières
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  const p = (n: number, taille = 2) => String(n).padStart(taille, '0');
  return `${p(h)}:${p(m)}:${p(s)},${p(ms % 1000, 3)}`; // le SRT utilise une virgule avant les ms
}

/** Met le texte sur une seule ligne (un retour à la ligne casserait la structure des fichiers .txt et .srt). */
const uneLigne = (texte: string): string => texte.replace(/\s+/g, ' ').trim();

/** Construit le contenu du fichier .txt. */
export function construireTxt(segments: Segment[], avecHorodatage: boolean): string {
  return segments
    .map((s) => (avecHorodatage ? `[${formaterTemps(s.start)}] ${uneLigne(s.text)}` : uneLigne(s.text))) // une ligne par segment
    .join('\n');
}

/**
 * Construit le contenu du fichier .srt (sous-titres lisibles par VLC, YouTube, etc.).
 * Chaque bloc : numéro, « début --> fin », texte, puis une ligne vide.
 * Les horodatages sont obligatoires dans ce format : l'option « horodatage » ne s'applique pas.
 */
export function construireSrt(segments: Segment[]): string {
  return segments
    .map((s, i) => {
      const fin = Math.max(s.end, s.start + 0.5); // un sous-titre doit durer un minimum pour être lisible
      return `${i + 1}\n${formaterTempsSrt(s.start)} --> ${formaterTempsSrt(fin)}\n${uneLigne(s.text)}\n`;
    })
    .join('\n');
}

/** Construit le contenu du fichier .md : un titre, puis un paragraphe par segment. */
export function construireMd(segments: Segment[], avecHorodatage: boolean, date = new Date()): string {
  const titre = `# Transcription du ${date.toLocaleDateString('fr-FR')} à ${date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
  const paragraphes = segments.map((s) => (avecHorodatage ? `**[${formaterTemps(s.start)}]** ${uneLigne(s.text)}` : uneLigne(s.text)));
  return [titre, ...paragraphes].join('\n\n') + '\n'; // ligne vide entre paragraphes (règle Markdown)
}

/** Construit le contenu du fichier dans le format demandé. */
export function construireFichier(segments: Segment[], format: FormatExport, avecHorodatage: boolean): string {
  if (format === 'srt') return construireSrt(segments);
  if (format === 'md') return construireMd(segments, avecHorodatage);
  return construireTxt(segments, avecHorodatage);
}

/** Nom de fichier du type « transcription-2026-12-08-1030.txt ». */
export function nomDeFichier(date = new Date(), format: FormatExport = 'txt'): string {
  const p = (n: number) => String(n).padStart(2, '0');
  const jour = `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
  return `transcription-${jour}-${p(date.getHours())}${p(date.getMinutes())}.${format}`;
}

/** Type MIME de chaque format (aide le navigateur et le système à reconnaître le fichier). */
const TYPES_MIME: Record<FormatExport, string> = {
  txt: 'text/plain',
  srt: 'application/x-subrip',
  md: 'text/markdown',
};

/** Déclenche le téléchargement du fichier dans le navigateur. */
function telecharger(contenu: string, nom: string, format: FormatExport = 'txt'): void {
  const blob = new Blob([contenu], { type: `${TYPES_MIME[format]};charset=utf-8` }); // fichier en mémoire
  const url = URL.createObjectURL(blob); // adresse temporaire vers ce fichier
  const lien = document.createElement('a'); // faux lien cliqué par le code
  lien.href = url;
  lien.download = nom; // nom proposé à l'enregistrement
  lien.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000); // libère la mémoire un peu après
}

/** Exporte le texte transcrit dans le format choisi (ne fait rien s'il n'y a aucun texte). */
export function exporterTexte(segments: Segment[], format: FormatExport, avecHorodatage: boolean): boolean {
  if (segments.length === 0) return false; // rien à exporter
  telecharger(construireFichier(segments, format, avecHorodatage), nomDeFichier(new Date(), format), format);
  return true;
}
