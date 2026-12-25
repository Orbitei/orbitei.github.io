/**
 * Temas prontos do catálogo: uma cor forte só, com preto e branco (nada de duas cores brigando).
 * A loja escolhe o tema inteiro; mexer numa cor à mão tira o tema e volta às cores soltas.
 */
import { segmentoDe } from './segmentos';
import type { VisualCardapio } from '../types';

export interface TemaCatalogo {
  id: string;
  nome: string;
  familia: 'comida' | 'natural';
  tema: 'escuro' | 'claro';
  /** a cor forte: faixa, destaque e botões */
  cor: string;
  papel: string;
  escuro: string;
  /** faixa do topo escura em vez de colorida */
  faixaEscura?: true;
}

export const TEMAS: TemaCatalogo[] = [
  { id: 'mostarda', nome: 'Mostarda e preto', familia: 'comida', tema: 'escuro', cor: '#FFB81C', papel: '#FFFFFF', escuro: '#121212' },
  { id: 'brasa', nome: 'Brasa e preto', familia: 'comida', tema: 'escuro', cor: '#FF4527', papel: '#FFFFFF', escuro: '#0E0E0E' },
  { id: 'perola', nome: 'Pérola e mostarda', familia: 'comida', tema: 'claro', cor: '#FFB81C', papel: '#F5F2EC', escuro: '#161412' },
  { id: 'laranja', nome: 'Creme e laranja', familia: 'comida', tema: 'claro', cor: '#F2500F', papel: '#F4EFE6', escuro: '#1A1817', faixaEscura: true },
  { id: 'limao', nome: 'Limão e preto', familia: 'comida', tema: 'escuro', cor: '#C6F432', papel: '#FFFFFF', escuro: '#111210' },
  { id: 'floresta', nome: 'Pérola e floresta', familia: 'natural', tema: 'claro', cor: '#2F5D43', papel: '#F5F2EC', escuro: '#17201B' },
  { id: 'terracota', nome: 'Areia e terracota', familia: 'natural', tema: 'claro', cor: '#A9482A', papel: '#F4EDE2', escuro: '#211815' },
  { id: 'petroleo', nome: 'Névoa e petróleo', familia: 'natural', tema: 'claro', cor: '#12414A', papel: '#EEF1F1', escuro: '#101B1E' },
];

export const temaDe = (id: unknown): TemaCatalogo | undefined => TEMAS.find((t) => t.id === id);

/** O que o tema grava na loja. As cores soltas vão junto: o PDF, o cartão e versões antigas do catálogo continuam combinando. */
export const visualDoTema = (t: TemaCatalogo): Partial<VisualCardapio> => ({ esquema: t.id, tema: t.tema, principal: t.familia === 'comida' ? t.escuro : t.cor, destaque: t.cor, papel: t.papel, escuro: t.escuro });

/** Os temas do ramo primeiro; os outros ficam em "Ver todos". */
export function temasDoRamo(segmento: string | undefined, restaurante: boolean): { do: TemaCatalogo[]; outros: TemaCatalogo[] } {
  const g = segmentoDe(segmento)?.grupo;
  const familia = g ? (g === 'Comida' ? 'comida' : 'natural') : restaurante ? 'comida' : 'natural';
  return { do: TEMAS.filter((t) => t.familia === familia), outros: TEMAS.filter((t) => t.familia !== familia) };
}
