// Tests des règles de sécurité des messages (qui a le droit d'envoyer quoi).
import { describe, expect, it } from 'vitest';
import { commandeAutorisee, ecritureAutorisee, provenanceDe } from '../lib/securite';

const ORIGINE = 'chrome-extension://abcdef/';

describe('provenanceDe', () => {
  it('reconnaît la page moteur, même avec des paramètres', () => {
    expect(provenanceDe(`${ORIGINE}engine.html`, ORIGINE)).toBe('moteur');
    expect(provenanceDe(`${ORIGINE}engine.html?mode=display`, ORIGINE)).toBe('moteur');
  });
  it('reconnaît les autres pages de l\'extension', () => {
    expect(provenanceDe(`${ORIGINE}popup.html`, ORIGINE)).toBe('page-extension');
    expect(provenanceDe(`${ORIGINE}background.js`, ORIGINE)).toBe('page-extension');
  });
  it('considère tout le reste comme un script de contenu (non fiable)', () => {
    expect(provenanceDe('https://www.youtube.com/watch?v=x', ORIGINE)).toBe('script-de-contenu');
    expect(provenanceDe('chrome-extension://autre-extension/engine.html', ORIGINE)).toBe('script-de-contenu');
    expect(provenanceDe(undefined, ORIGINE)).toBe('script-de-contenu');
  });
});

describe('commandeAutorisee', () => {
  it('interdit à une page web de démarrer une capture ou d\'écrire dans le stockage', () => {
    expect(commandeAutorisee('start', 'script-de-contenu')).toBe(false);
    expect(commandeAutorisee('stockage-ecrire', 'script-de-contenu')).toBe(false);
    expect(commandeAutorisee('whoami', 'script-de-contenu')).toBe(true);
  });
  it('réserve le relais de stockage au moteur', () => {
    expect(commandeAutorisee('stockage-ecrire', 'page-extension')).toBe(false);
    expect(commandeAutorisee('stockage-ecrire', 'moteur')).toBe(true);
  });
  it('refuse une commande inconnue', () => {
    expect(commandeAutorisee('supprimer-tout', 'page-extension')).toBe(false);
  });
});

describe('ecritureAutorisee', () => {
  it('accepte le texte et l\'état', () => expect(ecritureAutorisee({ 'ls:transcript': [], 'ls:status': {} })).toBe(true));
  it('refuse toute autre clé', () => expect(ecritureAutorisee({ 'ls:settings': {} })).toBe(false));
  it('refuse une écriture vide', () => expect(ecritureAutorisee({})).toBe(false));
});
