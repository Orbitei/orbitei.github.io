import type { StoreInfo } from '../types';
import { defaultStore } from './defaults';

/** Cadastro que ninguém preencheu: nome padrão, sem logo, contatos nem página. */
export function lojaEmBranco(l: StoreInfo | null | undefined): boolean {
  if (!l) return true;
  return (!l.nomeFantasia?.trim() || l.nomeFantasia === defaultStore().nomeFantasia) && !l.logo && !l.razaoSocial && !l.cnpj && !l.endereco && !l.telefone && !l.informacoes && !l.vitrine;
}
