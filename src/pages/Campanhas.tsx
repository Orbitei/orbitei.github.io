import { linkZapTexto } from '../core/zapLink';
import { diaLocal } from '../core/vendas';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useApp } from '../state/store';
import { useDocumentTitle, useFeedback } from '../ui/feedback';
import { Button, Notice, PageHeader } from '../ui/ui';
import { Icon } from '../ui/icons';
import { historico } from '../core/clientes';
import { aniversariantes, cartaoDe, fidelidadeDaLoja } from '../core/fidelidade';
import { linkParaMandar, vitrineDe } from '../core/vitrine';
import { cupomValendo, cuponsDe, textoCupom } from '../core/cupons';
import { ehComida } from '../core/arteLoja';
import { segmentoDe } from '../core/segmentos';
import { filtrarPublico, modelosPara, montarMensagem, primeiroNome, PUBLICOS, whatsDoCliente, type LinhaPublico, type Modelo, type Publico } from '../core/campanhas';
import { usePapel } from '../nuvem/NuvemProvider';
import { pode } from '../core/permissoes';

const hoje = () => diaLocal(new Date());
const chaveEnviados = (id: string) => `orbitei-campanha:${id}:${hoje()}`;
function lerEnviados(id: string): string[] {
  try {
    return JSON.parse(localStorage.getItem(chaveEnviados(id)) || '[]');
  } catch {
    return [];
  }
}

/** Campanhas no WhatsApp: modelo pronto, público certo e um toque por cliente. Grátis, sem robô. */
export default function Campanhas() {
  useDocumentTitle('Campanhas');
  const { state, act } = useApp();
  const { toast } = useFeedback();
  const papel = usePapel();
  const { loja, config } = state;
  const comida = ehComida(loja) || segmentoDe(config.segmento)?.grupo === 'Comida';
  const modelos = modelosPara(comida);
  const [modelo, setModelo] = useState<Modelo | null>(null);
  const [publico, setPublico] = useState<Publico>('todos');
  const [texto, setTexto] = useState('');
  const cupons = cuponsDe(vitrineDe(loja).cupons).filter((c) => cupomValendo(c));
  const [cupomId, setCupomId] = useState('');
  const cupom = cupons.find((c) => c.id === cupomId) ?? null;
  const [enviados, setEnviados] = useState<string[]>([]);
  const link = linkParaMandar(window.location.href, 'whatsapp');

  const clientes = config.clientes ?? [];
  const vendas = config.vendas ?? [];
  const fid = fidelidadeDaLoja(config);
  const linhas: LinhaPublico[] = useMemo(() => {
    const niver = new Set(aniversariantes(clientes).map((n) => n.cliente.id));
    return clientes.map((c) => {
      const h = historico(c, vendas);
      return { c, compras: h.compras, diasSemComprar: h.diasSemComprar, aniversario: niver.has(c.id), premio: fid.ativo && cartaoDe(c, vendas, fid).premioPronto };
    });
  }, [clientes, vendas, fid]);
  const contagem = useMemo(() => Object.fromEntries(PUBLICOS.map((p) => [p.id, filtrarPublico(p.id, linhas).length])), [linhas]);
  const lista = filtrarPublico(publico, linhas);

  // veio da dica "clientes pararam de comprar": já abre com a mensagem pronta
  const [params] = useSearchParams();
  useEffect(() => {
    const m = modelos.find((x) => x.publico === params.get('publico'));
    if (m) escolher(m);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!pode(papel, 'clientes')) return <Notice tone="warn">Só quem cuida dos clientes pode mandar campanhas.</Notice>;

  function escolher(m: Modelo) {
    setModelo(m);
    setPublico(m.publico);
    setTexto(m.texto);
    setEnviados(lerEnviados(m.id));
    if (m.publico === 'sumidos' || m.publico === 'nunca') setCupomId(cupons.find((c) => /VOLT|PRIMEIRA|BEMVINDO/i.test(c.codigo))?.id ?? cupomId);
    if (m.publico === 'premio') setCupomId('');
  }

  const mensagem = (nome: string) => montarMensagem(texto, { nome, loja: loja.nomeFantasia, link, cupom });

  function enviar(l: LinhaPublico) {
    const num = whatsDoCliente(l.c.telefone);
    window.open(linkZapTexto(num, mensagem(l.c.nome)), '_blank', 'noopener');
    const novo = [...new Set([...enviados, l.c.id])];
    setEnviados(novo);
    try {
      localStorage.setItem(chaveEnviados(modelo!.id), JSON.stringify(novo));
    } catch {
      /* sem armazenamento: tudo bem */
    }
  }
  const proximo = lista.find((l) => !enviados.includes(l.c.id));

  function tirarDaLista(c: LinhaPublico['c']) {
    act.config((s) => ({ ...s, clientes: (s.clientes ?? []).map((x) => (x.id === c.id ? { ...x, semCampanha: true } : x)) }));
    toast(`${primeiroNome(c.nome) || c.nome} não recebe mais campanhas. Dá para voltar no cadastro do cliente.`);
  }

  if (!modelo)
    return (
      <section className="page campanhas">
        <PageHeader titulo="Campanhas no WhatsApp" subtitulo="Escolha uma mensagem pronta. O sistema separa quem deve receber e abre o WhatsApp de um cliente por vez, já com o nome dele." />
        {clientes.length === 0 && (
          <Notice tone="info">
            Você ainda não tem clientes cadastrados. Eles entram sozinhos quando chegam pedidos do catálogo e quando você vende no PDV com o nome do cliente. Também dá para cadastrar em <Link to="/clientes">Clientes</Link>.
          </Notice>
        )}
        <div className="camp-modelos">
          {modelos.map((m) => (
            <button key={m.id} type="button" className="camp-modelo" onClick={() => escolher(m)}>
              <strong>{m.titulo}</strong>
              <span>{m.quando}</span>
              <small>
                {PUBLICOS.find((p) => p.id === m.publico)!.nome}: {contagem[m.publico]} {contagem[m.publico] === 1 ? 'cliente' : 'clientes'}
              </small>
            </button>
          ))}
        </div>
        <div className="camp-dicas">
          <p>
            <Icon name="sparkle" />
            <span>
              Quer chamar mais atenção? Faça a arte no <Link to="/posta-ai">Posta Aí</Link> e poste no Status do WhatsApp no mesmo dia: quem recebeu a mensagem vê a arte também.
            </span>
          </p>
        </div>
      </section>
    );

  return (
    <section className="page campanhas">
      <PageHeader
        titulo={modelo.titulo}
        subtitulo={modelo.quando}
        acoes={
          <Button variant="secondary" onClick={() => setModelo(null)}>
            Trocar mensagem
          </Button>
        }
      />
      <div className="camp-grade">
        <div className="card camp-montar">
          <label className="camp-campo">
            <span>Quem recebe</span>
            <select value={publico} onChange={(e) => setPublico(e.target.value as Publico)}>
              {PUBLICOS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome} ({contagem[p.id]})
                </option>
              ))}
            </select>
          </label>
          <label className="camp-campo">
            <span>Cupom na mensagem</span>
            <select value={cupomId} onChange={(e) => setCupomId(e.target.value)}>
              <option value="">Sem cupom</option>
              {cupons.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.codigo}: {textoCupom(c)}
                </option>
              ))}
            </select>
            {!cupons.length && (
              <small className="muted">
                Crie um cupom em <Link to="/kits">Kits e ofertas</Link> para oferecer um desconto.
              </small>
            )}
          </label>
          <label className="camp-campo">
            <span>Mensagem</span>
            <textarea rows={6} value={texto} onChange={(e) => setTexto(e.target.value)} />
            <small className="muted">{'{nome}'} vira o primeiro nome do cliente, {'{cupom}'} o cupom escolhido e {'{link}'} o link do seu catálogo.</small>
          </label>
          <div className="camp-previa" aria-label="Como a mensagem chega">
            <span className="muted small">Como chega no WhatsApp</span>
            <p>{mensagem(lista[0]?.c.nome ?? 'Maria')}</p>
          </div>
        </div>

        <div className="card camp-envio">
          <div className="camp-progresso">
            <strong>
              {enviados.filter((id) => lista.some((l) => l.c.id === id)).length} de {lista.length} enviados hoje
            </strong>
            {proximo ? (
              <Button icon="send" onClick={() => enviar(proximo)}>
                Enviar para {primeiroNome(proximo.c.nome) || 'o próximo'}
              </Button>
            ) : (
              lista.length > 0 && <span className="camp-feito">Pronto, todos receberam 🎉</span>
            )}
          </div>
          {lista.length === 0 ? (
            <p className="muted">Ninguém neste público tem WhatsApp cadastrado. Escolha outro público ou complete os telefones em Clientes.</p>
          ) : (
            <ul className="camp-lista">
              {lista.map((l) => {
                const foi = enviados.includes(l.c.id);
                return (
                  <li key={l.c.id} className={foi ? 'foi' : ''}>
                    <span className="camp-nome">
                      <strong>{l.c.nome}</strong>
                      <small className="muted">{l.compras ? `${l.compras} compra${l.compras > 1 ? 's' : ''}${l.diasSemComprar != null ? ` · última há ${l.diasSemComprar} dias` : ''}` : 'sem compras ainda'}</small>
                    </span>
                    {foi ? <span className="camp-ok">Enviado</span> : null}
                    <button type="button" className="chip-btn" onClick={() => enviar(l)}>
                      {foi ? 'Mandar de novo' : 'Enviar'}
                    </button>
                    <button type="button" className="camp-sair" onClick={() => tirarDaLista(l.c)} title="O cliente pediu para não receber">
                      Não quer receber
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="muted small">Dica: mande no máximo uns 30 por dia e só para quem já é cliente. Assim o WhatsApp não marca seu número como spam.</p>
        </div>
      </div>
    </section>
  );
}
