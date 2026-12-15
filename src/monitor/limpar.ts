/**
 * Tira dados pessoais do que vai para o painel de erros (Sentry): e-mail, telefone, CPF/CNPJ, chave Pix,
 * códigos de link (oobCode) e partes de endereço. Puro, para testar.
 */
const TROCAS: [RegExp, string][] = [
  [/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]'],
  [/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, '[cpf]'],
  [/\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g, '[cnpj]'],
  [/(\+?55\s?)?\(?\d{2}\)?\s?9?\d{4}[-\s]?\d{4}\b/g, '[telefone]'],
  [/([?&](oobCode|apiKey|key|token|c)=)[^&#\s]+/gi, '$1[x]'],
  [/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '[chave]'],
];

export function limparTexto(t: string): string {
  let s = t;
  for (const [re, por] of TROCAS) s = s.replace(re, por);
  return s;
}

/** Percorre o evento e limpa todos os textos (até uma profundidade razoável). */
export function limparEvento<T>(ev: T, nivel = 0): T {
  if (nivel > 8 || ev == null) return ev;
  if (typeof ev === 'string') return limparTexto(ev) as T;
  if (Array.isArray(ev)) return ev.map((x) => limparEvento(x, nivel + 1)) as T;
  if (typeof ev === 'object') {
    const o: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(ev as Record<string, unknown>)) {
      if (k === 'user' || k === 'cookies' || k === 'headers' || k === 'data') continue;
      o[k] = limparEvento(v, nivel + 1);
    }
    return o as T;
  }
  return ev;
}
