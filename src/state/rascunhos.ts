/**
 * O que está sendo digitado (venda aberta, orçamento, compra) pertence a UMA loja.
 * Cada rascunho fica guardado com o id da loja aberta: trocar de loja nunca leva cliente ou itens
 * de uma para a outra, e voltar para a primeira encontra o rascunho dela. Ao sair, tudo é apagado.
 */
let loja = '';
const limpezas = new Set<() => void>();

/** A loja que está aberta agora (chamado pela nuvem ao abrir uma loja). */
export function rascunhosDaLoja(id: string) {
  loja = id;
}
export const lojaDosRascunhos = () => loja;

/** Saiu do sistema ou entrou outra pessoa: nada do que estava digitado fica. */
export function apagarRascunhos() {
  limpezas.forEach((f) => f());
}

export interface GuardaRascunho<T> {
  ler(): T | null;
  gravar(v: T | null): void;
}

/**
 * Um rascunho por loja, só na memória; com `chave`, também sobrevive a recarregar a página (nesta aba).
 * `vale` confere o que veio do armazenamento.
 */
export function criarRascunho<T>(chave = '', vale: (v: unknown) => boolean = (v) => !!v): GuardaRascunho<T> {
  const mem = new Map<string, T>();
  const nome = (l: string) => `${chave}:${l}`;
  limpezas.add(() => {
    mem.clear();
    if (!chave) return;
    try {
      for (const k of Object.keys(sessionStorage)) if (k === chave || k.startsWith(`${chave}:`)) sessionStorage.removeItem(k);
    } catch {
      /* sem armazenamento */
    }
  });
  return {
    ler() {
      if (mem.has(loja)) return mem.get(loja)!;
      if (!chave) return null;
      try {
        const v = JSON.parse(sessionStorage.getItem(nome(loja)) || 'null') as unknown;
        return vale(v) ? (v as T) : null;
      } catch {
        return null;
      }
    },
    gravar(v) {
      if (v == null) mem.delete(loja);
      else mem.set(loja, v);
      if (!chave) return;
      try {
        if (v == null) sessionStorage.removeItem(nome(loja));
        else sessionStorage.setItem(nome(loja), JSON.stringify(v));
      } catch {
        /* sem armazenamento */
      }
    },
  };
}
