/** Impressora térmica deste aparelho: largura do papel, imprimir sozinho e o que já saiu. */
const CHAVE = 'orbitei-impressora';
const SAIU = 'orbitei-impressos';
export interface Impressora {
  papel: 58 | 80;
  sozinha: boolean;
}
export function lerImpressora(): Impressora {
  try {
    const r = JSON.parse(localStorage.getItem(CHAVE) ?? '{}') as Partial<Impressora>;
    return { papel: r.papel === 58 ? 58 : 80, sozinha: r.sozinha === true };
  } catch {
    return { papel: 80, sozinha: false };
  }
}
export function salvarImpressora(i: Impressora) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(i));
  } catch {
    /* sem espaço: vale só até fechar */
  }
}
/** Marca o pedido como impresso; false = já tinha saído neste aparelho. */
export function primeiraVez(id: string): boolean {
  try {
    const l = JSON.parse(localStorage.getItem(SAIU) ?? '[]') as string[];
    if (l.includes(id)) return false;
    localStorage.setItem(SAIU, JSON.stringify([...l, id].slice(-200)));
  } catch {
    /* sem espaço: imprime mesmo assim */
  }
  return true;
}
