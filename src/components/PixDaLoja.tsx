import { useState } from 'react';
import { useApp } from '../state/store';
import { usePode } from '../nuvem/NuvemProvider';
import { cfgOrcamento, chavePix, lerPixBanco } from '../core/orcamentos';
import type { ConfigOrcamento } from '../types';
import { Button, Field, Notice } from '../ui/ui';
import { Trava } from '../ui/Trava';

/** A chave Pix da loja, uma vez só: vale no PDV, no cardápio do cliente, nas placas, nas artes e nos orçamentos. */
export function PixDaLoja() {
  const { state, act } = useApp();
  const cfg = cfgOrcamento(state.config.orcamentoCfg);
  const podePix = usePode('pixContato');
  const setCfg = (patch: Partial<ConfigOrcamento>) => act.config((c) => ({ ...c, orcamentoCfg: { ...cfgOrcamento(c.orcamentoCfg), ...patch } }));
  const pixInvalido = cfg.pixChave.trim() && !chavePix(cfg.pixTipo, cfg.pixChave);
  const pixIncompleto = cfg.pixChave.trim() && !pixInvalido && (!cfg.pixNome.trim() || !cfg.pixCidade.trim());
  return (
    <section className="card" id="pix">
      <h2>Chave Pix</h2>
      <p className="muted">Vale em todo lugar: PDV, cardápio do cliente, placas, artes e orçamentos. O cliente recebe o código já com o valor.</p>
      <Trava livre={podePix} oQue="a chave Pix">
      <PixDoBanco cfg={cfg} setCfg={setCfg} />
      <div className="form-grid">
        <Field label="Tipo de chave">
          {(id) => (
            <select id={id} value={cfg.pixTipo} onChange={(e) => setCfg({ pixTipo: e.target.value as ConfigOrcamento['pixTipo'] })}>
              <option value="celular">Celular</option>
              <option value="cnpj">CNPJ</option>
              <option value="cpf">CPF</option>
              <option value="email">E-mail</option>
              <option value="aleatoria">Chave aleatória</option>
            </select>
          )}
        </Field>
        <Field
          label="Chave Pix"
          erro={pixInvalido ? 'Esta chave não confere com o tipo escolhido.' : null}
          hint={cfg.pixTipo === 'cnpj' || cfg.pixTipo === 'cpf' ? 'Só funciona se este número estiver cadastrado como chave no app do banco. Na dúvida, cole o Pix copia e cola do banco acima.' : undefined}
        >
          {(id) => <input id={id} autoComplete="off" value={cfg.pixChave} onChange={(e) => setCfg({ pixChave: e.target.value })} />}
        </Field>
        <Field label="Nome de quem recebe" hint="Como aparece no banco (até 25 letras).">
          {(id) => <input id={id} autoComplete="off" value={cfg.pixNome} onChange={(e) => setCfg({ pixNome: e.target.value })} />}
        </Field>
        <Field label="Cidade">{(id) => <input id={id} autoComplete="off" value={cfg.pixCidade} onChange={(e) => setCfg({ pixCidade: e.target.value })} />}</Field>
      </div>
      </Trava>
      {pixIncompleto && <Notice tone="warn">Falta o nome ou a cidade: sem eles o banco não aceita o código.</Notice>}
      {cfg.pixChave.trim() && !pixInvalido && !pixIncompleto && <Notice tone="ok">Pix pronto. Faça um teste: receba R$ 1,00 no PDV pelo Pix antes de usar com clientes.</Notice>}
    </section>
  );
}

/** Cola o "Pix copia e cola" do banco (ou lê o QR de uma foto) e preenche chave, nome e cidade sem erro de digitação. */
function PixDoBanco({ cfg, setCfg }: { cfg: ConfigOrcamento; setCfg: (p: Partial<ConfigOrcamento>) => void }) {
  const [texto, setTexto] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const temLeitor = typeof window !== 'undefined' && 'BarcodeDetector' in window;
  function aplicar(codigo: string) {
    const l = lerPixBanco(codigo);
    if (!l.ok) return setMsg({ ok: false, t: l.erro });
    setCfg({ pixTipo: l.tipo, pixChave: l.chave, pixNome: l.nome || cfg.pixNome, pixCidade: l.cidade || cfg.pixCidade, ...(l.temValor ? { pixOriginal: undefined } : { pixOriginal: l.codigo }) });
    setTexto('');
    const tipo = { aleatoria: 'chave aleatória', cnpj: 'CNPJ', cpf: 'CPF', celular: 'celular', email: 'e-mail' }[l.tipo];
    setMsg({ ok: true, t: `Pronto: ${tipo} ${l.chave}, em nome de ${l.nome}.${l.temValor ? ' Esse código tinha valor fixo: para a placa, gere no banco um QR sem valor.' : ' As placas e artes usam o código do banco tal e qual.'}` });
  }
  async function lerFoto(f: File) {
    try {
      const bmp = await createImageBitmap(f);
      const Det = (window as unknown as { BarcodeDetector: new (o: { formats: string[] }) => { detect: (i: ImageBitmap) => Promise<{ rawValue: string }[]> } }).BarcodeDetector;
      const r = await new Det({ formats: ['qr_code'] }).detect(bmp);
      if (r[0]?.rawValue) aplicar(r[0].rawValue);
      else setMsg({ ok: false, t: 'Não achei um QR code na imagem. Tente um print mais de perto.' });
    } catch {
      setMsg({ ok: false, t: 'Não deu para ler a imagem. Cole o código copia e cola.' });
    }
  }
  return (
    <div className="pix-banco">
      <Field label="Colar o Pix copia e cola do banco (recomendado)" hint="No app do banco: Pix → Receber (sem valor) → Copiar código. O sistema preenche tudo abaixo.">
        {(id) => (
          <div className="row-gap pix-banco-linha">
            <input id={id} autoComplete="off" value={texto} placeholder="00020126…" onChange={(e) => setTexto(e.target.value)} onPaste={(e) => { const t = e.clipboardData.getData('text'); if (t.trim().startsWith('000201')) { e.preventDefault(); aplicar(t); } }} />
            <Button variant="secondary" onClick={() => aplicar(texto)} disabled={!texto.trim()}>
              Ler código
            </Button>
            {temLeitor && (
              <label className="btn btn-ghost pix-banco-foto">
                Ler QR de uma foto
                <input type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void lerFoto(f); }} />
              </label>
            )}
          </div>
        )}
      </Field>
      {msg && <Notice tone={msg.ok ? 'ok' : 'warn'}>{msg.t}</Notice>}
      {cfg.pixOriginal && !msg && <p className="muted small">Usando o código do banco nas placas e artes.</p>}
    </div>
  );
}
