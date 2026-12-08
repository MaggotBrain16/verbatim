// Panneau latéral : texte complet horodaté, contrôle de la session (pause, arrêt), réglages des sous-titres,
// export, copie et effacement.
import { useEffect, useRef, useState } from 'react';
import { FORMATS, construireTxt, exporterTexte, formaterTemps } from '../../lib/transcript/export';
import { envoyer } from '../../lib/messages';
import { TAILLE_MAX, TAILLE_MIN, type FondSousTitres } from '../../lib/sous-titres';
import { effacerTexte } from '../../lib/transcript/store';
import { useDuree, useFormat, useHorodatage, useSousTitres, useStatut, useTexte } from '../../lib/ui/hooks';
import { IconeTelecharger } from '../../lib/ui/Icones';

/** Choix du fond des sous-titres (valeur enregistrée, libellé affiché). */
const FONDS: [FondSousTitres, string][] = [['opaque', 'Opaque'], ['leger', 'Léger'], ['aucun', 'Aucun']];

export function App() {
  const statut = useStatut();
  const segments = useTexte();
  const duree = useDuree(statut);
  const [horodatage, setHorodatage] = useHorodatage();
  const [format, setFormat] = useFormat(); // .txt, .srt ou .md
  const [sousTitres, setSousTitres] = useSousTitres(); // affichage des sous-titres sur la vidéo
  const [defilementAuto, setDefilementAuto] = useState(true);
  const [copie, setCopie] = useState(false); // vrai pendant 2 s après une copie réussie
  const finListe = useRef<HTMLDivElement>(null); // repère placé tout en bas de la liste

  // À chaque nouveau segment, on descend en bas de la liste (si l'option est cochée).
  useEffect(() => {
    if (defilementAuto) finListe.current?.scrollIntoView({ behavior: 'smooth' });
  }, [segments.length, defilementAuto]);

  const enDirect = statut.phase === 'listening' || statut.phase === 'paused';
  const enPause = statut.phase === 'paused';
  const mm = String(Math.floor(duree / 60)).padStart(2, '0');
  const ss = String(duree % 60).padStart(2, '0');
  const copier = async () => {
    await navigator.clipboard.writeText(construireTxt(segments, horodatage));
    setCopie(true);
    setTimeout(() => setCopie(false), 2000);
  };
  const effacer = () => {
    if (confirm('Effacer tout le texte transcrit ?')) void effacerTexte();
  };

  return (
    <div className="panneau">
      <header>
        <h1 style={{ fontSize: 16, fontWeight: 700 }}>Transcription</h1>
        {enDirect && <div className={`pastille ${statut.phase === 'paused' ? 'pause' : ''}`}><span className="point" />{statut.phase === 'paused' ? 'En pause' : 'En direct'} · {mm}:{ss}</div>}
      </header>
      {/* Contrôle de la session, directement depuis le panneau. */}
      {enDirect && (
        <div className="controles deux-boutons">
          <button className="btn" style={{ height: 44 }} onClick={() => envoyer({ type: enPause ? 'resume' : 'pause' })}>{enPause ? 'Reprendre' : 'Pause'}</button>
          <button className="btn danger" style={{ height: 44 }} onClick={() => envoyer({ type: 'stop' })}>Arrêter</button>
        </div>
      )}
      <div className="barre-info">
        <span>{statut.wordCount.toLocaleString('fr-FR')} mots</span>
        <label className="case"><input type="checkbox" checked={defilementAuto} onChange={(e) => setDefilementAuto(e.target.checked)} />Défilement auto</label>
      </div>
      <div className="liste" aria-live="polite">
        {segments.length === 0 && <p className="vide">Le texte apparaîtra ici dès que la vidéo parlera. Démarre la transcription depuis l'icône Verbatim.</p>}
        {segments.map((s, i) => (
          <div key={s.id} className={`ligne ${i === segments.length - 1 ? 'dernier' : ''}`}>
            <span className="temps">{formaterTemps(s.start)}</span>
            <p>{s.text}</p>
          </div>
        ))}
        <div ref={finListe} />
      </div>
      <footer>
        {/* Réglages des sous-titres affichés sur la vidéo : appliqués en direct. Repliés pour garder le panneau léger. */}
        <details className="reglages-st">
          <summary>Sous-titres sur la vidéo · <b>{sousTitres.actifs ? 'affichés' : 'masqués'}</b></summary>
          <div className="groupe">
            <label className="case"><input type="checkbox" checked={sousTitres.actifs} onChange={(e) => setSousTitres({ actifs: e.target.checked })} />Afficher les sous-titres sur la vidéo</label>
            <label className="etiquette" htmlFor="taille-st">Taille du texte · {sousTitres.taille} px</label>
            <input id="taille-st" className="curseur" type="range" min={TAILLE_MIN} max={TAILLE_MAX} step={2} value={sousTitres.taille} onChange={(e) => setSousTitres({ taille: Number(e.target.value) })} />
            <div className="etiquette">Position</div>
            <div className="segments deux" role="group" aria-label="Position des sous-titres">
              <button className="seg" aria-pressed={sousTitres.position === 'bas'} onClick={() => setSousTitres({ position: 'bas' })}>En bas</button>
              <button className="seg" aria-pressed={sousTitres.position === 'haut'} onClick={() => setSousTitres({ position: 'haut' })}>En haut</button>
            </div>
            <div className="etiquette">Fond</div>
            <div className="segments trois" role="group" aria-label="Fond des sous-titres">
              {FONDS.map(([f, nom]) => <button key={f} className="seg" aria-pressed={sousTitres.fond === f} onClick={() => setSousTitres({ fond: f })}>{nom}</button>)}
            </div>
            <div className="etiquette">Lignes affichées</div>
            <div className="segments trois" role="group" aria-label="Nombre de lignes affichées">
              {([1, 2, 3] as const).map((n) => <button key={n} className="seg" aria-pressed={sousTitres.lignes === n} onClick={() => setSousTitres({ lignes: n })}>{n}</button>)}
            </div>
          </div>
        </details>
        <button className="btn principal" disabled={segments.length === 0} onClick={() => exporterTexte(segments, format, horodatage)}><IconeTelecharger />Exporter en .{format}</button>
        <div className="deux-boutons">
          <button className="btn" style={{ height: 44 }} disabled={segments.length === 0} onClick={copier}>{copie ? 'Copié ✓' : 'Copier'}</button>
          <button className="btn texte-danger" style={{ height: 44 }} disabled={segments.length === 0} onClick={effacer}>Effacer</button>
        </div>
        {/* Choix du format : le title explique chaque format au survol. */}
        <div className="segments trois" role="group" aria-label="Format du fichier">
          {FORMATS.map(([f, description]) => <button key={f} className="seg" aria-pressed={format === f} title={description} onClick={() => setFormat(f)}>.{f}</button>)}
        </div>
        {/* Le .srt contient toujours les temps (c'est le principe des sous-titres) : la case est alors désactivée. */}
        <label className="case"><input type="checkbox" checked={format === 'srt' || horodatage} disabled={format === 'srt'} onChange={(e) => setHorodatage(e.target.checked)} />Inclure les horodatages dans le fichier</label>
      </footer>
    </div>
  );
}
