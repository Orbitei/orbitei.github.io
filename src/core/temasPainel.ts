/**
 * Temas prontos do painel: três cores que já combinam (dominante, base e contraste).
 * O contraste aparece só no que pede o olhar: tela aberta, melhor dia, variação e a primeira dica.
 */
import type { Colors } from '../types';

export interface TemaPainel {
  id: string;
  nome: string;
  cores: Colors;
}
const ESCURO = { primaria: '#132A13', fundo: '#FAF4D3' };
const RETRO = { primaria: '#006732', fundo: '#E9E8CA' };
export const TEMAS_PAINEL: TemaPainel[] = [
  { id: 'escuro-manga', nome: 'Verde escuro e manga', cores: { ...ESCURO, destaque: '#FFB81C' } },
  { id: 'escuro-tangerina', nome: 'Verde escuro e tangerina', cores: { ...ESCURO, destaque: '#FE7A25' } },
  { id: 'escuro-lima', nome: 'Verde escuro e lima', cores: { ...ESCURO, destaque: '#D3F34B' } },
  { id: 'escuro-coral', nome: 'Verde escuro e coral', cores: { ...ESCURO, destaque: '#FF8FA0' } },
  { id: 'retro-lima', nome: 'Verde retrô e lima', cores: { ...RETRO, destaque: '#D3F34B' } },
  { id: 'retro-tangerina', nome: 'Verde retrô e tangerina', cores: { ...RETRO, destaque: '#FE7A25' } },
  { id: 'retro-rosa', nome: 'Verde retrô e rosa', cores: { ...RETRO, destaque: '#FFB0CB' } },
  { id: 'retro-lilas', nome: 'Verde retrô e lilás', cores: { ...RETRO, destaque: '#CBB8FF' } },
];
const igual = (a: string | undefined, b: string) => (a ?? '').toUpperCase() === b.toUpperCase();
/** O tema em uso, pelas cores da loja (mexeu numa cor à mão, deixa de ser tema). */
export const temaDoPainelPronto = (c: Partial<Colors> | null | undefined): TemaPainel | null =>
  TEMAS_PAINEL.find((t) => igual(c?.primaria, t.cores.primaria) && igual(c?.destaque, t.cores.destaque) && igual(c?.fundo, t.cores.fundo)) ?? null;
