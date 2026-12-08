// Sous-titres affichés par-dessus la page, uniquement dans l'onglet capté.
// Le texte arrive via chrome.storage (aucun message à relayer) ; l'affichage est isolé dans un Shadow DOM
// pour que les styles de la page n'abîment pas l'overlay (et inversement).
import { envoyer } from '../lib/messages';
import { exporterTexte } from '../lib/transcript/export';
import { lireFormat, lireHorodatage, lireSousTitres, modifierSousTitres, surSousTitres } from '../lib/transcript/prefs';
import { lireStatut, lireTexte, surStatut, surTexte } from '../lib/transcript/store';
import { TAILLE_MAX, TAILLE_MIN, type ReglagesSousTitres } from '../lib/sous-titres';
import type { Segment, SessionStatus } from '../lib/types';

const STYLE = `
  :host { all: initial; }
  .zone { position: fixed; left: 0; right: 0; bottom: 72px; z-index: 2147483647; display: flex; flex-direction: column; align-items: center; gap: 12px; pointer-events: none; font-family: Inter, system-ui, sans-serif; }
  .zone.haut { top: 72px; bottom: auto; flex-direction: column-reverse; } /* en haut : la barre passe sous le texte */
  .barre { display: flex; gap: 4px; padding: 4px; border-radius: 12px; background: #0e1014; border: 1px solid #262b36; pointer-events: auto; opacity: 0; transition: opacity .2s; }
  .zone:hover .barre, .barre:focus-within { opacity: 1; }
  button { height: 44px; min-width: 44px; padding: 0 12px; border: 0; border-radius: 8px; background: transparent; color: #edeff4; font: 600 13px inherit; cursor: pointer; }
  button:hover { background: #1b2a2b; }
  button:focus-visible { outline: 2px solid #5eead4; }
  .texte { max-width: min(880px, 90vw); padding: 14px 26px; border-radius: 14px; background: rgba(8,10,14,.88); text-align: center; pointer-events: auto; display: flex; flex-direction: column; gap: 6px; }
  .texte.leger { background: rgba(8,10,14,.5); }
  .texte.aucun { background: transparent; text-shadow: 0 0 4px #000, 0 2px 3px #000; } /* sans fond : contour sombre pour rester lisible */
  .texte span { line-height: 1.4; color: #b4bccb; }
  .texte span:last-child { color: #fff; font-weight: 600; }
  .cache { display: none; }
`;

export default defineContentScript({
  // Pas de `matches` : ce script n'est jamais injecté automatiquement. Le background l'injecte
  // seulement dans l'onglet capté, au démarrage d'une session (voir injecterOverlay dans background.ts).
  registration: 'runtime',
  async main() {
    // Une 2ᵉ session sur le même onglet réinjecte le script : on ne crée pas un 2ᵉ overlay.
    const drapeau = window as Window & { __verbatimOverlay?: boolean };
    if (drapeau.__verbatimOverlay) return;
    drapeau.__verbatimOverlay = true;

    // On demande au background « sur quel onglet suis-je ? » pour savoir si c'est l'onglet capté.
    const { tabId: monOnglet } = await envoyer({ type: 'whoami' });

    // --- Construction de l'overlay (invisible tant qu'il n'y a rien à afficher) ---
    const hote = document.createElement('div');
    const racine = hote.attachShadow({ mode: 'closed' });
    racine.innerHTML = `<style>${STYLE}</style>
      <div class="zone cache" part="zone">
        <div class="barre" role="toolbar" aria-label="Réglages des sous-titres">
          <button data-a="moins" aria-label="Réduire le texte">A−</button>
          <button data-a="plus" aria-label="Agrandir le texte">A+</button>
          <button data-a="panneau">Panneau</button>
          <button data-a="export">Exporter</button>
          <button data-a="masquer" aria-label="Masquer les sous-titres (réactivables depuis le panneau ou le popup)">Masquer</button>
        </div>
        <div class="texte" aria-live="polite"></div>
      </div>`;
    const zone = racine.querySelector('.zone') as HTMLElement;
    const texte = racine.querySelector('.texte') as HTMLElement;
    document.documentElement.appendChild(hote);

    let reglages: ReglagesSousTitres = await lireSousTitres(); // taille, position, fond… (modifiables en direct)
    let actif = false; // vrai si la session en cours concerne cet onglet
    let derniers: Segment[] = []; // dernier texte reçu (pour réafficher après un changement de réglage)
    let minuteur: ReturnType<typeof setTimeout> | undefined; // masque les sous-titres après un silence

    /** Affiche les dernières phrases selon les réglages, puis les masque après 6 s sans nouvelle parole. */
    const afficher = (segments: Segment[]) => {
      derniers = segments;
      clearTimeout(minuteur);
      if (!actif || !reglages.actifs || segments.length === 0) return zone.classList.add('cache');
      zone.classList.toggle('haut', reglages.position === 'haut');
      texte.className = `texte ${reglages.fond === 'opaque' ? '' : reglages.fond}`;
      texte.replaceChildren(
        ...segments.slice(-reglages.lignes).map((s) => Object.assign(document.createElement('span'), { textContent: s.text, style: `font-size:${reglages.taille}px` })),
      );
      zone.classList.remove('cache');
      minuteur = setTimeout(() => zone.classList.add('cache'), 6000);
    };

    const majStatut = (s: SessionStatus) => {
      actif = s.tabId === monOnglet && (s.phase === 'listening' || s.phase === 'paused');
      if (!actif) zone.classList.add('cache');
    };

    // Réglages changés (ici, dans le panneau ou dans le popup) : on réaffiche tout de suite.
    surSousTitres((r) => {
      reglages = r;
      afficher(derniers);
    });

    // Boutons de la barre d'outils.
    racine.querySelector('.barre')!.addEventListener('click', async (e) => {
      const action = (e.target as HTMLElement).closest('button')?.dataset.a;
      if (action === 'plus' || action === 'moins') {
        const taille = Math.min(TAILLE_MAX, Math.max(TAILLE_MIN, reglages.taille + (action === 'plus' ? 2 : -2)));
        void modifierSousTitres({ taille }); // enregistré : le panneau et la prochaine session suivent
      }
      if (action === 'masquer') void modifierSousTitres({ actifs: false });
      if (action === 'panneau') void envoyer({ type: 'open-panel' });
      if (action === 'export') exporterTexte(await lireTexte(), await lireFormat(), await lireHorodatage()); // format choisi dans le panneau
    });

    // En plein écran, seul l'élément plein écran est visible : on y déplace l'overlay.
    document.addEventListener('fullscreenchange', () => (document.fullscreenElement ?? document.documentElement).appendChild(hote));

    majStatut(await lireStatut());
    surStatut(majStatut);
    surTexte(afficher);
  },
});
