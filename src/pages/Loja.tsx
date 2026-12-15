import { siteDoOrbitei } from '../nuvem/logosLojas';
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../state/store';
import { EscolherSegmento } from '../components/EscolherSegmento';
import { useDocumentTitle, useFeedback } from '../ui/feedback';
import { Button, Field, Notice, PageHeader } from '../ui/ui';
import { logoSrc } from '../ui/logo';
import { paletteFromImage, shrinkImage } from '../export/palette';
import { coresDaLogo, fundoSuave } from '../core/coresLogo';
import { LOGO_COLORS } from '../core/defaults';
import { isHex } from '../ui/theme';
import type { Colors } from '../types';
import { useNuvem } from '../nuvem/NuvemProvider';
import { ehOminis } from '../core/lojas';
import { pode } from '../core/permissoes';

const COLOR_FIELDS: { k: keyof Colors; label: string; hint: string }[] = [
  { k: 'primaria', label: 'Cor principal', hint: 'Botões, cabeçalho da tabela no PDF e Excel.' },
  { k: 'destaque', label: 'Cor de destaque', hint: 'Detalhes e títulos de categoria.' },
  { k: 'fundo', label: 'Cor de fundo', hint: 'Faixa do cabeçalho do PDF (combine com o fundo da logo).' },
];

export default function Loja() {
  useDocumentTitle('Minha loja');
  const { state, act } = useApp();
  const { toast } = useFeedback();
  const { loja } = state;
  const [paleta, setPaleta] = useState<string[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const src = logoSrc(loja);

  useEffect(() => {
    let vivo = true;
    paletteFromImage(src)
      .then((p) => vivo && setPaleta(p))
      .catch(() => vivo && setPaleta([]));
    return () => {
      vivo = false;
    };
  }, [src]);

  async function enviar(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith('image/')) return toast('Escolha um arquivo de imagem (PNG, JPG, WebP).', 'erro');
    try {
      const url = await shrinkImage(file);
      const cores = coresDaLogo(await paletteFromImage(url).catch(() => []));
      act.loja(cores ? { logo: url, cores } : { logo: url });
      toast(cores ? 'Logomarca atualizada. O sistema e o catálogo já estão nas cores dela; ajuste abaixo se quiser.' : 'Logomarca atualizada.');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Não foi possível ler a imagem.', 'erro');
    }
  }

  // o fundo fica sempre claro: a cor escolhida vira um tom leve dela (nada forte no sistema)
  const setCor = (k: keyof Colors, v: string) => act.loja({ cores: { ...loja.cores, [k]: k === 'fundo' && /^#[0-9A-F]{6}$/i.test(v) ? fundoSuave(v) : v } });
  const text = (k: 'nomeFantasia' | 'razaoSocial' | 'cnpj' | 'endereco' | 'telefone' | 'informacoes') => ({
    value: loja[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => act.loja({ [k]: e.target.value }),
  });

  return (
    <div className="page">
      <PageHeader titulo="Minha loja" subtitulo="Estes dados identificam a sua loja nos documentos comerciais (PDF) e definem as cores do sistema." />
      <NomeNoOrbitei />
      <EscolherSegmento />

      <div className="two-col">
        <section className="card">
          <h2>Identificação</h2>
          <div className="form-grid">
            <Field label="Nome fantasia" className="span-2">
              {(id) => <input id={id} {...text('nomeFantasia')} />}
            </Field>
            <Field label="Razão social (opcional)">{(id) => <input id={id} {...text('razaoSocial')} />}</Field>
            <Field label="CNPJ (opcional)">{(id) => <input id={id} {...text('cnpj')} inputMode="numeric" placeholder="00.000.000/0000-00" />}</Field>
            <Field label="Endereço (opcional)" className="span-2">
              {(id) => <input id={id} {...text('endereco')} />}
            </Field>
            <Field label="Telefone / WhatsApp (opcional)">{(id) => <input id={id} {...text('telefone')} inputMode="tel" />}</Field>
            <Field label="Informações adicionais (opcional)" hint="Ex.: slogan, horário, site, Instagram.">
              {(id) => <input id={id} {...text('informacoes')} />}
            </Field>
          </div>
          <p className="muted small">Na hora de gerar o PDF você escolhe quais destas informações aparecem.</p>
        </section>

        <section className="card">
          <h2>Logomarca</h2>
          <div className="logo-preview">
            <img src={src} alt={`Logomarca de ${loja.nomeFantasia}`} />
          </div>
          <div className="row-gap">
            <Button variant="secondary" icon="upload" onClick={() => fileRef.current?.click()}>
              Enviar outra logomarca
            </Button>
            {loja.logo && (
              <Button variant="ghost" onClick={() => act.loja({ logo: null })}>
                Voltar à logo do Orbitei
              </Button>
            )}
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { enviar(e.target.files?.[0]); e.target.value = ''; }} />
          </div>
          <small className="muted">A logo enviada fica guardada dentro do arquivo Excel que você salvar, então basta enviá-la uma vez por lista.</small>
        </section>
      </div>

      <section className="card">
        <div className="card-head">
          <h2>Cores</h2>
          <div className="row-gap">
            {loja.logo && paleta.length > 0 && (
              <Button variant="secondary" onClick={() => { const c = coresDaLogo(paleta); if (c) act.loja({ cores: c }); }}>
                Usar as cores da logo
              </Button>
            )}
            <Button variant="ghost" onClick={() => act.loja({ cores: { ...LOGO_COLORS } })}>
              Restaurar cores do Orbitei
            </Button>
          </div>
        </div>
        <div className="color-grid">
          {COLOR_FIELDS.map((c) => (
            <Field key={c.k} label={c.label} hint={c.hint}>
              {(id) => (
                <div className="color-row">
                  <input id={id} type="color" value={isHex(loja.cores[c.k]) ? loja.cores[c.k] : '#000000'} onChange={(e) => setCor(c.k, e.target.value.toUpperCase())} aria-label={c.label} />
                  <input
                    aria-label={`${c.label} em código`}
                    value={loja.cores[c.k]}
                    maxLength={7}
                    onChange={(e) => {
                      const v = e.target.value.startsWith('#') ? e.target.value : '#' + e.target.value;
                      setCor(c.k, v.toUpperCase());
                    }}
                    className="mono"
                  />
                </div>
              )}
            </Field>
          ))}
        </div>
        {paleta.length > 0 && (
          <div className="palette">
            <span className="muted">Cores encontradas na logo (clique para usar):</span>
            <div className="palette-list">
              {paleta.map((hex) => (
                <span key={hex} className="swatch-group">
                  <span className="swatch" style={{ background: hex }} aria-hidden="true" />
                  <code>{hex}</code>
                  <button type="button" className="mini" onClick={() => setCor('primaria', hex)}>
                    principal
                  </button>
                  <button type="button" className="mini" onClick={() => setCor('destaque', hex)}>
                    destaque
                  </button>
                  <button type="button" className="mini" onClick={() => setCor('fundo', hex)}>
                    fundo
                  </button>
                </span>
              ))}
            </div>
          </div>
        )}
        <Notice tone="info">As cores saem da sua logo e mudam na hora, em todo o sistema. O fundo fica sempre claro e os textos escolhem sozinhos branco ou escuro, para manter a leitura.</Notice>
      </section>
    </div>
  );
}

/** Nome da loja no Orbitei (lista de lojas, menu e painel da Ominis): só o dono e a Ominis mudam. */
function NomeNoOrbitei() {
  const n = useNuvem();
  const { toast } = useFeedback();
  const atual = n.loja?.nome ?? '';
  const [nome, setNome] = useState(atual);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  useEffect(() => setNome(atual), [atual]);
  if (!n.loja || n.fase !== 'conectado' || !n.servico) return null;
  const muda = pode(n.papel, 'nomeLoja') || ehOminis(n.email);
  const limpo = nome.trim();

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!limpo) return setErro('Escreva o nome da loja.');
    if (limpo.length > 60) return setErro('Use até 60 letras.');
    setSalvando(true);
    try {
      await n.servico!.renomearLoja(n.loja!.id, limpo);
      await n.recarregarLojas();
      toast(`A loja agora se chama ${limpo}.`);
    } catch {
      setErro('Não foi possível salvar o nome agora. Confira a internet e tente de novo.');
    } finally {
      setSalvando(false);
    }
  }

  return (
    <section className="card" aria-labelledby="loja-nome-orbitei">
      <h2 id="loja-nome-orbitei">Nome da loja no Orbitei</h2>
      {muda ? (
        <form className="loja-renomear" onSubmit={salvar} noValidate>
          <Field label="Nome" erro={erro} hint={`Aparece na lista de lojas e no menu da equipe. O link continua orbitei.com.br/${n.loja.id}.`}>
            {(id) => (
              <input
                id={id}
                value={nome}
                maxLength={60}
                onChange={(e) => {
                  setNome(e.target.value);
                  if (erro) setErro('');
                }}
                aria-invalid={!!erro}
              />
            )}
          </Field>
          <Button type="submit" disabled={salvando || !limpo || limpo === atual}>
            {salvando ? 'Salvando…' : 'Salvar nome'}
          </Button>
        </form>
      ) : (
        <p>
          <strong>{atual}</strong> <span className="muted">· só o dono da loja muda este nome.</span>
        </p>
      )}
      {(n.loja.dono === n.email || ehOminis(n.email)) && <TrocarLink />}
    </section>
  );
}

/** Link da loja: o dono troca por um mais curto; tudo vai junto para o link novo. */
function TrocarLink() {
  const n = useNuvem();
  const { confirm, toast } = useFeedback();
  const [aberto, setAberto] = useState(false);
  const [link, setLink] = useState('');
  const [erro, setErro] = useState('');
  const [indo, setIndo] = useState(false);
  const site = siteDoOrbitei();
  const limpo = link.trim().toLowerCase();
  async function trocar(e: React.FormEvent) {
    e.preventDefault();
    if (!limpo) return setErro('Escreva o link novo.');
    const ok = await confirm({
      titulo: `Trocar o link para ${site}${limpo}?`,
      mensagem: 'Produtos, vendas, clientes, página e equipe vão para o link novo. O link antigo passa a levar para o novo. Avise quem tem o link antigo salvo e troque na bio do Instagram.',
      confirmar: 'Trocar o link',
    });
    if (!ok) return;
    setIndo(true);
    const problema = await n.mudarLink(limpo);
    setIndo(false);
    if (problema) return setErro(problema);
    toast(`Pronto: a loja agora está em ${site}${limpo}.`);
  }
  return (
    <div className="loja-link">
      <p className="muted">
        Link da loja: <strong>{site + n.loja!.id}</strong>{' '}
        {!aberto && (
          <button type="button" className="link-btn" onClick={() => setAberto(true)}>
            Trocar o link
          </button>
        )}
      </p>
      {aberto && (
        <form className="loja-renomear" onSubmit={trocar} noValidate>
          <Field label="Link novo" erro={erro} hint="Só letras minúsculas, números e traço. Ex.: temperei">
            {(id) => (
              <input id={id} value={link} maxLength={30} autoCapitalize="none" spellCheck={false} placeholder="nomedaloja" onChange={(e) => { setLink(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '')); if (erro) setErro(''); }} aria-invalid={!!erro} />
            )}
          </Field>
          <Button type="submit" disabled={indo || !limpo}>
            {indo ? 'Levando tudo…' : 'Trocar o link'}
          </Button>
        </form>
      )}
    </div>
  );
}
