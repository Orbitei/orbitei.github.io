import { lazy, type ComponentType } from 'react';

const CHAVE = 'orbitei-recarregou-versao';
const ERRO_VERSAO = /dynamically imported module|Importing a module script failed|error loading dynamically imported|Failed to fetch dynamically|Unable to preload CSS/i;

/** O site foi atualizado e o pedaço de tela pedido não existe mais: recarrega uma vez para pegar a versão nova. */
export function ehVersaoVelha(e: unknown): boolean {
  return ERRO_VERSAO.test(String((e as { message?: string })?.message ?? e));
}

export function recarregarUmaVez(): boolean {
  try {
    const antes = Number(sessionStorage.getItem(CHAVE) || 0);
    if (Date.now() - antes < 60_000) return false; // já tentou há pouco: deixa o erro aparecer
    sessionStorage.setItem(CHAVE, String(Date.now()));
  } catch {
    /* sem armazenamento: recarrega mesmo assim */
  }
  location.reload();
  return true;
}

/** lazy() que se recupera sozinho depois de uma atualização do site. */
export function lazyNovo<T extends ComponentType<any>>(carregar: () => Promise<{ default: T }>) {
  return lazy(() =>
    carregar().catch((e: unknown) => {
      if (ehVersaoVelha(e) && recarregarUmaVez()) return new Promise<{ default: T }>(() => {}); // a página vai recarregar
      throw e;
    }),
  );
}
