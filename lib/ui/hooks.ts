// Hooks React communs : ils lisent l'état et le texte, et se mettent à jour tout seuls.
import { useEffect, useState } from 'react';
import type { FormatExport } from '../transcript/export';
import { SOUS_TITRES_PAR_DEFAUT, type ReglagesSousTitres } from '../sous-titres';
import { lireFormat, lireHorodatage, lireSousTitres, ecrireFormat, ecrireHorodatage, modifierSousTitres, surSousTitres } from '../transcript/prefs';
import { lireStatut, lireTexte, surStatut, surTexte } from '../transcript/store';
import { STATUT_INITIAL, type Segment, type SessionStatus } from '../types';

/** État de la session en cours (mis à jour en direct). */
export function useStatut(): SessionStatus {
  const [statut, setStatut] = useState<SessionStatus>(STATUT_INITIAL);
  useEffect(() => {
    void lireStatut().then(setStatut); // valeur initiale
    return surStatut(setStatut); // puis abonnement (le retour désabonne au démontage)
  }, []);
  return statut;
}

/** Texte transcrit (mis à jour en direct). */
export function useTexte(): Segment[] {
  const [segments, setSegments] = useState<Segment[]>([]);
  useEffect(() => {
    void lireTexte().then(setSegments);
    return surTexte(setSegments);
  }, []);
  return segments;
}

/** Préférence « horodatage » + sa fonction de modification. */
export function useHorodatage(): [boolean, (v: boolean) => void] {
  const [valeur, setValeur] = useState(true);
  useEffect(() => void lireHorodatage().then(setValeur), []);
  return [valeur, (v) => { setValeur(v); void ecrireHorodatage(v); }];
}

/** Format d'export préféré (.txt, .srt ou .md) + sa fonction de modification. */
export function useFormat(): [FormatExport, (v: FormatExport) => void] {
  const [valeur, setValeur] = useState<FormatExport>('txt');
  useEffect(() => void lireFormat().then(setValeur), []);
  return [valeur, (v) => { setValeur(v); void ecrireFormat(v); }];
}

/** Durée écoulée de la session en secondes, rafraîchie chaque seconde (pauses déduites). */
export function useDuree(statut: SessionStatus): number {
  const [maintenant, setMaintenant] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setMaintenant(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!statut.startedAt) return 0;
  const fin = statut.pausedAt ?? maintenant; // en pause : le chrono est figé
  return Math.max(0, Math.floor((fin - statut.startedAt - statut.pausedMs) / 1000));
}

/** Réglages des sous-titres, synchronisés en direct (ils peuvent changer depuis l'overlay, le popup ou le panneau). */
export function useSousTitres(): [ReglagesSousTitres, (patch: Partial<ReglagesSousTitres>) => void] {
  const [valeur, setValeur] = useState<ReglagesSousTitres>(SOUS_TITRES_PAR_DEFAUT);
  useEffect(() => {
    void lireSousTitres().then(setValeur);
    return surSousTitres(setValeur); // ex. A+ cliqué sur la vidéo : le curseur du panneau suit
  }, []);
  return [valeur, (patch) => {
    setValeur((v) => ({ ...v, ...patch })); // réaction immédiate, puis enregistrement (validé)
    void modifierSousTitres(patch);
  }];
}
