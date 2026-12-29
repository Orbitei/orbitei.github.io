/** A antiga página de entrada saiu do sistema; o que as lojas tinham salvo continua lido (backup e cor escura do catálogo). */
import type { CapituloEntrada, ConfigEntrada, ImagemSalva } from '../types';

/** Texto de quem ainda não escreveu a própria página. */
export const ENTRADA_PADRAO: ConfigEntrada = {
  frase: 'Escolha pelo celular e peça pelo WhatsApp.',
  texto: 'Veja o catálogo, monte o seu pedido e envie para a loja. Retire no balcão ou receba em casa.',
  escuro: '#2B1D17',
  capitulos: [],
  fotos: [],
};

/** Textos de exemplo antigos (de uma loja de temperos): quem ainda está com eles passa a ver o texto neutro. */
const FRASE_ANTIGA = 'Do nosso pote para a sua panela.';
const TEXTO_ANTIGO = 'Temperos selecionados e produtos naturais, pesados na hora. Peça pelo celular e retire ou receba em casa.';
const CAPITULOS_ANTIGOS = ['Páprica|cor de brasa, cheiro de churrasco', 'Cúrcuma|o sol do arroz amarelinho', 'Ervas|o perfume do fim da receita'];
const ehCapituloAntigo = (c: unknown) => isObj(c) && CAPITULOS_ANTIGOS.includes(`${c.nome}|${c.sub}`) && !c.foto;

/** Paletas prontas: mudam as cores da loja (catálogo e cartão) de uma vez. */
export const PALETAS: { nome: string; primaria: string; destaque: string; fundo: string; escuro: string }[] = [
  { nome: 'Floresta', primaria: '#24392C', destaque: '#D2702F', fundo: '#EFEBE1', escuro: '#17231A' },
  { nome: 'Ketchup e mostarda', primaria: '#C8231C', destaque: '#F3B229', fundo: '#F6EEDD', escuro: '#1C1210' },
  { nome: 'Bordô e floresta', primaria: '#6C151E', destaque: '#0F3D3A', fundo: '#F5DABF', escuro: '#1A0B0E' },
  { nome: 'Rosa e petróleo', primaria: '#215E56', destaque: '#E37A8B', fundo: '#F7EEEC', escuro: '#10211F' },
  { nome: 'Coral e ferrugem', primaria: '#CB3804', destaque: '#FFB48A', fundo: '#FBF0E8', escuro: '#2A1408' },
  { nome: 'Creme e oliva', primaria: '#445E1C', destaque: '#F3D0B3', fundo: '#F6F1E6', escuro: '#1C2410' },
  { nome: 'Manteiga e pink', primaria: '#E03F79', destaque: '#F2D88E', fundo: '#FBF5EA', escuro: '#2A0F1A' },
  { nome: 'Sálvia e caramelo', primaria: '#4F7A63', destaque: '#B5793A', fundo: '#EEF0E6', escuro: '#1E2A24' },
];

const MAX_CAPITULOS = 5;
const MAX_FOTOS_LOJA = 4;
const TONS = ['#B03818', '#E3A21A', '#64703A'];
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const txt = (v: unknown, d: string, max: number) => (typeof v === 'string' ? v.slice(0, max) : d);
const hex = (v: unknown, d: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toUpperCase() : d);

export function capituloDe(v: unknown, i = 0): CapituloEntrada | null {
  if (!isObj(v)) return null;
  const base = { tom: TONS[i % TONS.length] };
  const c: CapituloEntrada = {
    nome: txt(v.nome, '', 40).trim() || 'Capítulo',
    sub: txt(v.sub, '', 80),
    texto: txt(v.texto, '', 400),
    sabia: txt(v.sabia, '', 300),
    combina: Array.isArray(v.combina) ? v.combina.filter((x): x is string => typeof x === 'string' && !!x.trim()).map((x) => x.trim().slice(0, 30)).slice(0, 6) : [],
    tom: hex(v.tom, base.tom),
  };
  if (typeof v.foto === 'string' && v.foto) c.foto = v.foto.slice(0, 64);
  return c;
}

/** Lê a configuração da entrada de qualquer origem sem nunca lançar. */
export function entradaDe(v: unknown): ConfigEntrada | undefined {
  if (!isObj(v)) return undefined;
  // os 3 capítulos de exemplo antigos, sem nenhuma mudança, saem (eram de uma loja de temperos)
  const antigos = Array.isArray(v.capitulos) && v.capitulos.length > 0 && v.capitulos.every(ehCapituloAntigo);
  const caps = Array.isArray(v.capitulos) && !antigos ? v.capitulos.map((c, i) => capituloDe(c, i)).filter((c): c is CapituloEntrada => !!c).slice(0, MAX_CAPITULOS) : ENTRADA_PADRAO.capitulos;
  const frase = txt(v.frase, ENTRADA_PADRAO.frase, 90);
  const texto = txt(v.texto, ENTRADA_PADRAO.texto, 300);
  return {
    frase: frase === FRASE_ANTIGA ? ENTRADA_PADRAO.frase : frase,
    texto: texto === TEXTO_ANTIGO ? ENTRADA_PADRAO.texto : texto,
    escuro: hex(v.escuro, ENTRADA_PADRAO.escuro),
    capitulos: caps,
    fotos: Array.isArray(v.fotos) ? v.fotos.filter((x): x is string => typeof x === 'string' && !!x).slice(0, MAX_FOTOS_LOJA) : [],
  };
}

export function imagensDe(raw: unknown): ImagemSalva[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw.flatMap((f) =>
    isObj(f) && typeof f.id === 'string' && typeof f.dados === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(f.dados)
      ? [{ id: f.id, nome: typeof f.nome === 'string' ? f.nome.slice(0, 60) : '', dados: f.dados }]
      : [],
  );
}
