/**
 * Painel de erros (Sentry, plano grátis). Para não pesar, o Sentry só é baixado quando acontece um erro.
 * Só erros (sem gravação de tela nem rastreio), sem dados pessoais (veja limpar.ts).
 * Liga só no site publicado; nos testes e na nuvem falsa fica desligado.
 */
import { AMBIENTE } from '../config/ambiente';
import { limparEvento } from './limpar';

type Sentry = typeof import('@sentry/browser');
let carregando: Promise<Sentry | null> | null = null;
const fila: unknown[] = [];
let loja = '';
let enviados = 0;

const ligado = () => import.meta.env.PROD && !import.meta.env.VITE_NUVEM_FALSA && !!AMBIENTE.sentryDsn;

function carregar(): Promise<Sentry | null> {
  carregando ??= import('@sentry/browser')
    .then((S) => {
      S.init({
        dsn: AMBIENTE.sentryDsn,
        release: (import.meta.env.VITE_VERSAO as string | undefined) || undefined,
        environment: 'site',
        defaultIntegrations: false,
        integrations: [S.dedupeIntegration(), S.linkedErrorsIntegration(), S.httpContextIntegration(), S.functionToStringIntegration()],
        // no máximo 20 erros por aba aberta: não estoura o plano grátis se algo entrar em repetição
        beforeSend: (ev) => (enviados++ >= 20 ? null : limparEvento(ev)),
        beforeBreadcrumb: () => null,
      });
      S.setTag('parte', 'sistema');
      return S;
    })
    .catch(() => null);
  return carregando;
}

/** Manda um erro (de um try/catch ou da tela de erro). */
export function reportar(erro: unknown, extra?: Record<string, string>) {
  if (!ligado()) return;
  fila.push(erro);
  void carregar().then((S) => {
    if (!S) return;
    if (loja) S.setTag('loja', loja);
    if (extra) for (const [k, v] of Object.entries(extra)) S.setTag(k, v);
    while (fila.length) S.captureException(fila.shift());
  });
}

/** Loja aberta (vai como etiqueta no erro, para saber onde aconteceu). */
export function lojaDoErro(id: string) {
  loja = id;
}

/** Escuta erros que ninguém tratou. Chamar uma vez, no começo. */
export function vigiarErros() {
  if (!ligado() || typeof window === 'undefined') return;
  window.addEventListener('error', (e) => {
    // erro de imagem ou script de outro site sem detalhes: não ajuda e gasta o plano
    if (!e.error && /Script error/i.test(e.message || '')) return;
    reportar(e.error ?? new Error(e.message));
  });
  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason as { code?: string; name?: string } | undefined;
    // sem internet e recusas esperadas do banco não são erro do sistema
    if (r && (r.name === 'AbortError' || /unavailable|network|offline|permission-denied/i.test(String(r.code ?? '')))) return;
    reportar(e.reason);
  });
}
