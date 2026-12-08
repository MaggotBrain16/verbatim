// AudioWorklet : s'exécute dans un thread audio dédié, appelé toutes les 128 échantillons.
// Il récupère le son brut (mono, 16 kHz) et l'envoie par paquets de 100 ms à la page « moteur ».
class PcmProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.taillePaquet = 1600; // 1600 échantillons à 16 kHz = 100 ms
    this.tampon = new Float32Array(this.taillePaquet); // paquet en cours de remplissage
    this.position = 0; // nombre d'échantillons déjà dans le paquet
  }

  process(entrees) {
    const entree = entrees[0]; // première entrée audio (peut être vide)
    if (!entree || entree.length === 0) return true; // rien à lire : on continue quand même
    const nbCanaux = entree.length; // 1 = mono, 2 = stéréo…
    const nbEchantillons = entree[0].length; // 128 normalement
    for (let i = 0; i < nbEchantillons; i++) {
      let somme = 0;
      for (let c = 0; c < nbCanaux; c++) somme += entree[c][i]; // additionne les canaux
      this.tampon[this.position++] = somme / nbCanaux; // moyenne = passage en mono
      if (this.position === this.taillePaquet) {
        // Paquet plein : on l'envoie (le buffer est « transféré », sans copie) puis on repart à zéro.
        this.port.postMessage(this.tampon.buffer, [this.tampon.buffer]);
        this.tampon = new Float32Array(this.taillePaquet);
        this.position = 0;
      }
    }
    return true; // true = le processeur reste actif
  }
}

registerProcessor('pcm-processor', PcmProcessor);
