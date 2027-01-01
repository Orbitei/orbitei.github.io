/**
 * A hora do servidor do site. O banco só aceita cadastro com a hora certa, e celular com relógio errado não pode
 * ser motivo de erro para quem está criando a loja. Sem resposta, usa a do aparelho.
 */
export async function horaCerta(): Promise<Date> {
  const aqui = new Date();
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}?hora=${aqui.getTime()}`, { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(4000) });
    const la = Date.parse(r.headers.get('date') ?? '');
    return Number.isFinite(la) && Math.abs(la - aqui.getTime()) > 60_000 ? new Date(la) : aqui;
  } catch {
    return aqui;
  }
}
