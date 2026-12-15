/**
 * Cores do Orbitei (a marca do sistema), que a equipe Orbitei muda na Administração,
 * assim como cada loja muda as suas. Valem na Administração e na tela de entrar.
 * Os textos ficam sempre legíveis (AA): se a cor escolhida não deixar, o texto vira branco ou tinta.
 */
import { contraste, corDeTexto, parLegivel } from './marcaLoja';

export interface MarcaOrbitei {
  /** fundo do menu e dos destaques fortes */
  primaria: string;
  /** botões e o mês atual dos gráficos (o 10%) */
  destaque: string;
  /** fundo das páginas (o 60%) */
  papel: string;
}

export const MARCA_PADRAO: MarcaOrbitei = { primaria: '#1F3326', destaque: '#D2702F', papel: '#F7F6F2' };
const HEX = /^#[0-9a-fA-F]{6}$/;

export function marcaDe(raw: unknown): MarcaOrbitei {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const c = (k: keyof MarcaOrbitei) => (typeof r[k] === 'string' && HEX.test(r[k] as string) ? (r[k] as string).toUpperCase() : MARCA_PADRAO[k]);
  return { primaria: c('primaria'), destaque: c('destaque'), papel: c('papel') };
}

export const ehPadrao = (m: MarcaOrbitei) => m.primaria === MARCA_PADRAO.primaria && m.destaque === MARCA_PADRAO.destaque && m.papel === MARCA_PADRAO.papel;

/** Avisos de leitura (para mostrar ao escolher). */
export function avisosMarca(m: MarcaOrbitei): string[] {
  const a: string[] = [];
  if (contraste(m.papel, '#141A16') < 7) a.push('O fundo das páginas está escuro: o texto pode ficar difícil de ler. Prefira uma cor bem clara.');
  if (contraste(m.primaria, m.papel) < 3) a.push('A cor principal e o fundo estão parecidos: o menu vai se misturar com a página.');
  return a;
}

/** Variáveis de CSS da Administração (as mesmas que a página usa). */
export function varsAdmin(m: MarcaOrbitei): Record<string, string> {
  return {
    '--primary': m.primaria,
    '--accent': m.destaque,
    '--paper': m.papel,
    '--bg': m.papel,
    '--primary-soft': `color-mix(in srgb, ${m.primaria} 12%, white)`,
    '--om-claro': parLegivel(m.primaria).texto,
  };
}

/** Variáveis da tela de entrar (as de "entrar-da-loja", agora com as cores do Orbitei). */
export function varsEntrar(m: MarcaOrbitei): Record<string, string> {
  const lado = parLegivel(m.primaria);
  const botao = parLegivel(m.destaque);
  return { '--em-fundo': lado.fundo, '--em-texto': lado.texto, '--em-tinta': corDeTexto(m.primaria, m.papel), '--em-botao': botao.fundo, '--em-botao-texto': botao.texto };
}
