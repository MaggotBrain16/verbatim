// Petites icônes SVG (décoratives : cachées aux lecteurs d'écran).
const base = { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;

export const IconeOnde = () => (
  <svg {...base} width={18} height={18} strokeWidth={2.4} stroke="#04201C"><path d="M4 10v4M8 6v12M12 3v18M16 7v10M20 10v4" /></svg>
);
export const IconeTelecharger = () => (<svg {...base}><path d="M12 4v11M7 11l5 5 5-5M5 20h14" /></svg>);
export const IconeCadenas = () => (<svg {...base} width={14} height={14}><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 018 0v3" /></svg>);
export const IconeCoche = () => (<svg {...base} width={14} height={14}><path d="M20 6L9 17l-5-5" /></svg>);
export const IconeRond = () => (<svg {...base} fill="currentColor" stroke="none"><circle cx="12" cy="12" r="7" /></svg>);
