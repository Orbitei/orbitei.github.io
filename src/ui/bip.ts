const CHAVE = 'orbitei-sem-som';
/** Som dos pedidos neste aparelho. */
export const somLigado = () => {
  try {
    return localStorage.getItem(CHAVE) !== '1';
  } catch {
    return true;
  }
};
export function ligarSom(sim: boolean) {
  try {
    if (sim) localStorage.removeItem(CHAVE);
    else localStorage.setItem(CHAVE, '1');
  } catch {
    /* sem espaço: vale só agora */
  }
}

/** Um bip curto quando chega pedido (só depois que a pessoa já mexeu na página, regra dos navegadores). */
export function bip() {
  if (!somLigado()) return;
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ac = new AC();
    [0, 0.18].forEach((t) => {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, ac.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.25, ac.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + t + 0.15);
      o.connect(g).connect(ac.destination);
      o.start(ac.currentTime + t);
      o.stop(ac.currentTime + t + 0.16);
    });
    setTimeout(() => ac.close(), 600);
  } catch {
    /* sem som: tudo bem */
  }
}
