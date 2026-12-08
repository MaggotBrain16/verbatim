// Popup de l'extension : trois écrans selon l'état de la session (voir les maquettes).
import { useEffect, useState } from 'react';
import { envoyer } from '../../lib/messages';
import { MODELES } from '../../lib/asr/models';
import { exporterTexte } from '../../lib/transcript/export';
import { ecrireReglages, lireReglages } from '../../lib/transcript/prefs';
import { useDuree, useFormat, useHorodatage, useSousTitres, useStatut, useTexte } from '../../lib/ui/hooks';
import { IconeCadenas, IconeCoche, IconeOnde, IconeRond, IconeTelecharger } from '../../lib/ui/Icones';
import type { Language, Quality, Settings } from '../../lib/types';

const LANGUES: [Language, string][] = [['fr', 'Français'], ['en', 'English'], ['es', 'Español'], ['de', 'Deutsch'], ['it', 'Italiano'], ['pt', 'Português'], ['auto', 'Détection automatique']];
const PRECISIONS: [Quality, string][] = [['fast', 'Rapide'], ['balanced', 'Équilibré'], ['precise', 'Précis']];

/** En-tête commun : logo + nom (et un élément optionnel à droite). */
function Entete({ droite }: { droite?: React.ReactNode }) {
  return (
    <header className="entete">
      <div className="marque"><span className="logo"><IconeOnde /></span><h1>Verbatim</h1></div>
      {droite}
    </header>
  );
}

/** Écran 1 : réglages avant de démarrer. `initiaux` = derniers réglages enregistrés (lus avant l'affichage). */
function Reglages({ initiaux }: { initiaux: Settings }) {
  const statut = useStatut();
  const segments = useTexte();
  const [horodatage] = useHorodatage();
  const [format] = useFormat(); // format choisi dans le panneau latéral
  const [reglages, setReglages] = useState<Settings>(initiaux);
  const [erreur, setErreur] = useState('');
  const modif = (patch: Partial<Settings>) => {
    const suivant = { ...reglages, ...patch };
    setReglages(suivant);
    void ecrireReglages(suivant); // retenus pour la prochaine fois (et pour le raccourci clavier, lu par le background)
  };

  const demarrer = async () => {
    setErreur('');
    const [onglet] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!onglet?.id) return setErreur('Aucun onglet actif.');
    const r = await envoyer({ type: 'start', settings: reglages, tabId: onglet.id });
    if (!r.ok) setErreur(r.error ?? 'Démarrage impossible.');
  };
  const ouvrirPanneau = async () => {
    const fenetre = await chrome.windows.getCurrent();
    if (fenetre.id !== undefined) await chrome.sidePanel.open({ windowId: fenetre.id });
  };
  const modele = MODELES[reglages.quality];

  return (
    <main className="ecran">
      <Entete />
      <section className="groupe">
        <div className="etiquette">Source audio</div>
        <div className="segments deux">
          <button className="seg" aria-pressed={reglages.mode === 'tab'} onClick={() => modif({ mode: 'tab' })}>Onglet actuel</button>
          <button className="seg" aria-pressed={reglages.mode === 'display'} onClick={() => modif({ mode: 'display' })}>Son du PC</button>
        </div>
        <p className="aide">{reglages.mode === 'tab' ? 'Capture uniquement l\'audio de l\'onglet. Le micro n\'est jamais utilisé.' : 'Ouvre un onglet où tu choisis la fenêtre ou l\'écran à capter (coche « Partager l\'audio »).'}</p>
      </section>
      <section className="groupe">
        <label className="etiquette" htmlFor="langue">Langue parlée</label>
        <select id="langue" className="champ" value={reglages.language} onChange={(e) => modif({ language: e.target.value as Language })}>
          {LANGUES.map(([code, nom]) => <option key={code} value={code}>{nom}</option>)}
        </select>
      </section>
      <section className="groupe">
        <div className="etiquette">Précision</div>
        <div className="segments trois">
          {PRECISIONS.map(([q, nom]) => <button key={q} className="seg" aria-pressed={reglages.quality === q} onClick={() => modif({ quality: q })}>{nom}</button>)}
        </div>
        <p className="aide">{modele.libelle} · ~{modele.tailleMo} Mo · accéléré par ta carte graphique</p>
      </section>
      {erreur && <div className="erreur" role="alert">{erreur}</div>}
      {statut.phase === 'error' && statut.error && <div className="erreur" role="alert">{statut.error}</div>}
      <div className="pousse-bas">
        {segments.length > 0 && (
          <div className="deux-boutons">
            <button className="btn contour" onClick={() => exporterTexte(segments, format, horodatage)}><IconeTelecharger />Exporter .{format}</button>
            <button className="btn" onClick={ouvrirPanneau}>Voir le texte</button>
          </div>
        )}
        <button className="btn principal" onClick={demarrer}><IconeRond />Démarrer la transcription</button>
        <p className="aide" style={{ display: 'flex', gap: 8, justifyContent: 'center', alignItems: 'center' }}><IconeCadenas />100 % local · gratuit · aucune donnée envoyée</p>
      </div>
    </main>
  );
}

/** Écran 2 : premier téléchargement du modèle (jamais affiché quand le modèle est déjà en cache). */
function Chargement() {
  const statut = useStatut();
  const modele = statut.settings ? MODELES[statut.settings.quality] : undefined;
  return (
    <main className="ecran">
      <Entete />
      <section className="groupe" style={{ marginTop: 20, gap: 12 }}>
        <h2 style={{ fontSize: 22, lineHeight: 1.25, letterSpacing: '-0.02em' }}>Préparation du moteur de transcription</h2>
        <p className="aide" style={{ fontSize: 14, lineHeight: 1.5 }}>Une seule fois : on télécharge le modèle Whisper dans ton navigateur. Ensuite, tout fonctionne hors ligne, sans compte ni abonnement.</p>
      </section>
      <section className="carte">
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
          <b>{modele?.libelle ?? 'Whisper'}</b>
          <span style={{ color: 'var(--texte-doux)' }}>{Math.round(statut.loadedMb)}{statut.totalMb ? ` / ${Math.round(statut.totalMb)}` : ''} Mo</span>
        </div>
        <div className="barre" role="progressbar" aria-valuenow={Math.round(statut.progress * 100)} aria-valuemin={0} aria-valuemax={100}><div style={{ width: `${Math.round(statut.progress * 100)}%` }} /></div>
        {statut.device && <p className="aide" style={{ display: 'flex', gap: 8, alignItems: 'center' }}><IconeCoche />{statut.device === 'webgpu' ? 'Accélération GPU détectée (WebGPU)' : 'Mode processeur (plus lent)'}</p>}
      </section>
      <div className="pousse-bas">
        <button className="btn" onClick={() => envoyer({ type: 'stop' })}>Annuler</button>
      </div>
    </main>
  );
}

/** Écran 3 : transcription en cours (ou en démarrage, quand le modèle est relu depuis le cache). */
function EnDirect() {
  const statut = useStatut();
  const segments = useTexte();
  const duree = useDuree(statut);
  const [horodatage] = useHorodatage();
  const [format] = useFormat(); // format choisi dans le panneau latéral
  const enPause = statut.phase === 'paused';
  const demarrage = statut.phase === 'loading-model'; // modèle relu depuis le disque : quelques secondes
  const [sousTitres, setSousTitres] = useSousTitres(); // interrupteur rapide (réglages complets dans le panneau)
  const mm = String(Math.floor(duree / 60)).padStart(2, '0');
  const ss = String(duree % 60).padStart(2, '0');
  const derniers = segments.slice(-3); // aperçu : les 3 dernières phrases
  const ouvrirPanneau = async () => {
    const fenetre = await chrome.windows.getCurrent();
    if (fenetre.id !== undefined) await chrome.sidePanel.open({ windowId: fenetre.id });
  };
  return (
    <main className="ecran">
      <Entete droite={<div className={`pastille ${enPause || demarrage ? 'pause' : ''}`}><span className="point" />{demarrage ? 'Démarrage…' : `${enPause ? 'En pause' : 'En direct'} · ${mm}:${ss}`}</div>} />
      <section className="groupe">
        <div className="etiquette">Aperçu en direct</div>
        <div className="carte" style={{ height: 210, justifyContent: 'flex-end', overflow: 'hidden', fontSize: 14, lineHeight: 1.5 }} aria-live="polite">
          {derniers.length === 0 && <p className="aide">{demarrage ? 'Démarrage du moteur, encore quelques secondes…' : 'En attente de parole…'}</p>}
          {derniers.map((s, i) => <p key={s.id} style={{ color: i === derniers.length - 1 ? 'var(--texte)' : 'var(--texte-doux)', fontWeight: i === derniers.length - 1 ? 500 : 400 }}>{s.text}</p>)}
        </div>
      </section>
      <section className="stats">
        <div className="stat"><span>Mots transcrits</span><b>{statut.wordCount.toLocaleString('fr-FR')}</b></div>
        <div className="stat"><span>Latence</span><b>{statut.latencyMs ? `~${(statut.latencyMs / 1000).toFixed(1).replace('.', ',')} s` : '—'}</b></div>
      </section>
      <label className="case"><input type="checkbox" checked={sousTitres.actifs} onChange={(e) => setSousTitres({ actifs: e.target.checked })} />Sous-titres sur la vidéo (taille et affichage dans le panneau)</label>
      <div className="pousse-bas" style={{ gap: 10 }}>
        <button className="btn contour" onClick={() => exporterTexte(segments, format, horodatage)}><IconeTelecharger />Exporter en .{format}</button>
        <button className="btn" onClick={ouvrirPanneau}>Ouvrir le panneau</button>
        <div className="deux-boutons">
          <button className="btn" disabled={demarrage} onClick={() => envoyer({ type: enPause ? 'resume' : 'pause' })}>{enPause ? 'Reprendre' : 'Pause'}</button>
          <button className="btn danger" onClick={() => envoyer({ type: 'stop' })}>Arrêter</button>
        </div>
      </div>
    </main>
  );
}

/** Choisit l'écran à afficher selon la phase de la session. */
export function App() {
  const statut = useStatut();
  const [reglages, setReglages] = useState<Settings | null>(null); // derniers réglages enregistrés
  useEffect(() => void lireReglages().then(setReglages), []);
  if (!reglages) return null; // rien tant que les données ne sont pas lues (évite un clignotement)
  // L'écran de téléchargement n'apparaît que pour un VRAI téléchargement (modèle absent du cache).
  // Sinon (modèle en cache, ou provenance pas encore connue) on passe directement à l'écran « en direct »,
  // pour ne jamais faire croire que Whisper est retéléchargé à chaque session.
  if (statut.phase === 'loading-model' && statut.fromCache === false) return <Chargement />;
  if (statut.phase === 'loading-model' || statut.phase === 'listening' || statut.phase === 'paused') return <EnDirect />;
  return <Reglages initiaux={reglages} />;
}
