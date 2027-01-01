// Um teste para cada erro achado na revisão independente da mensalidade (01/01/2027).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { conferir, darBaixa, lerExtrato, paga, type Entrada } from '../src/core/extrato';
import { CATALOGO_PADRAO as C, desfazerUltimo, fichaDe, fichaNova, pontualidade, mensalidadeDaLoja, lojaDesatualizada, receber, registrarPagamento, type FichaCliente } from '../src/core/comercial';
import { codigoPix } from '../src/core/assinatura';
import { linkPausaEm, podeConfiar, podeTrocarLink, situacaoDoPlano, telaTrancada } from '../src/core/plano';

const nova = (o: Partial<FichaCliente> = {}, criado = '2027-01-05T12:00:00Z'): FichaCliente => ({ ...fichaNova('a', criado, C), planoId: 'plus', ...o });
const loja = (id: string, f: FichaCliente) => ({ id, nome: id, ficha: { ...f, loja: id } });
const pix = (o: Partial<Entrada> = {}): Entrada => ({ ref: '1', dia: '2027-02-16', valor: 7990, nome: '', texto: '', ...o });
const fase = (f: FichaCliente, dia: string) => situacaoDoPlano({ plano: 'ativo', criado: '2027-01-05T12:00:00Z', pacote: 'plus', mensalidade: mensalidadeDaLoja(f, C) ?? undefined }, Date.parse(`${dia}T15:00:00Z`));
const regras = readFileSync('firestore.rules', 'utf8');

describe('quem acabou de pagar nunca fica pausado', () => {
  it('teste até 20/01, pagou em 05/02: próximo vencimento em 05/03', () => {
    const f = { ...receber(nova({ emTeste: true }), C, '2027-02-05'), emTeste: false };
    expect(mensalidadeDaLoja(f, C)!.vence).toBe('2027-03-05');
    expect(fase(f, '2027-02-05')).toMatchObject({ fase: 'assinante' });
    expect(fase(f, '2027-02-05')).not.toHaveProperty('etapa');
  });
  it('em qualquer dia, depois de pagar, faltam pelo menos 14 dias para vencer de novo', () => {
    for (const emTeste of [true, false])
      for (let d = 0; d < 400; d++) {
        const hoje = new Date(Date.UTC(2027, 0, 20 + d)).toISOString().slice(0, 10);
        const f = { ...receber(nova({ emTeste }), C, hoje), emTeste: false };
        const faltam = (Date.parse(mensalidadeDaLoja(f, C)!.vence) - Date.parse(hoje)) / 864e5;
        expect(faltam, `${hoje} ${emTeste}`).toBeGreaterThanOrEqual(13);
        expect(faltam, `${hoje} ${emTeste}`).toBeLessThanOrEqual(31);
        expect(f.pagamentos).toHaveLength(1);
      }
  });
  it('voltou da pausa perto do vencimento: não paga duas vezes seguidas', () => {
    const f = nova({ vencimento: 10, inicio: '2026-12-10', pagamentos: [{ mes: '2026-12', valor: 7990, pagoEm: '2026-12-10' }] });
    const v = ['2027-02-09', '2027-02-10', '2027-02-11'].map((d) => mensalidadeDaLoja(receber(f, C, d), C)!.vence);
    expect(v).toEqual(['2027-02-25', '2027-02-26', '2027-02-27']);
  });
  it('a equipe tinha pausado: pagou, volta, e não cobra o tempo parado', () => {
    const f = receber(nova({ saida: '2027-03-01', pagamentos: [{ mes: '2027-01', valor: 7990, pagoEm: '2027-01-20' }] }), C, '2027-05-02');
    expect(f.saida).toBeUndefined();
    expect(mensalidadeDaLoja(f, C)!.vence > '2027-05-10').toBe(true);
  });
  it('desfazer tira só o último pagamento (no anual, os 12 meses)', () => {
    const um = receber(nova(), C, '2027-01-20');
    expect(desfazerUltimo(receber(um, C, '2027-02-20')).pagamentos).toEqual(um.pagamentos);
    expect(desfazerUltimo(receber(nova({ ciclo: 'anual' }), C, '2027-01-20')).pagamentos).toEqual([]);
  });
  it('pagar duas vezes ainda no teste paga dois meses', () => {
    const f = receber(receber(nova({ emTeste: true }), C, '2027-01-10'), C, '2027-01-11');
    expect(f.pagamentos.map((p) => p.mes)).toEqual(['2027-01', '2027-02']);
  });
});

describe('o pagamento vai para a loja certa', () => {
  it('texto do banco não é nome de ninguém', () => {
    const linhas = (d: string) => lerExtrato([['Data', 'Valor', 'Descrição', 'Identificador'], ['16/02/2027', '79,90', d, '9']])![0].nome;
    for (const d of ['Liquidação de dinheiro', 'payment', 'Transferência Pix recebida', 'Pagamento com QR Code', 'Pix recebido']) expect(linhas(d)).toBe('');
    expect(linhas('Transferência Pix recebida Maria da Conta')).toBe('Maria da Conta');
    const f = darBaixa(nova(), pix({ nome: '' }), C);
    expect(f.pagadores).toBeUndefined();
  });
  it('links parecidos têm códigos diferentes, e o código cabe no Pix', () => {
    const ids = ['ze-burguer', 'zeburguer', 'hamburgueria-do-joao-centro', 'hamburgueria-do-joao-centrl', 'loja', 'loja2'];
    const cs = ids.map(codigoPix);
    expect(new Set(cs).size).toBe(ids.length);
    for (const c of cs) expect(c).toMatch(/^ORB[A-Z0-9]{5,22}$/);
    expect(conferir([pix({ texto: codigoPix('loja2') })], [loja('loja', nova())], C).achados[0]).toMatchObject({ certa: false });
    expect(conferir([pix({ texto: codigoPix('zeburguer') })], [loja('ze-burguer', nova()), loja('zeburguer', nova())], C).achados[0]).toMatchObject({ loja: 'zeburguer', certa: true });
  });
  it('mês já pago à mão dias depois do Pix: pergunta', () => {
    const f = nova({ pagamentos: [{ mes: '2027-01', valor: 7990, pagoEm: '2027-01-24' }] });
    expect(conferir([pix({ dia: '2027-01-20', texto: codigoPix('a') })], [loja('a', f)], C).achados[0]).toMatchObject({ certa: false });
  });
  it('Pix devolvido não conta como pago', () => {
    const cab = ['RELEASE_DATE', 'TRANSACTION_TYPE', 'REFERENCE_ID', 'TRANSACTION_NET_AMOUNT'];
    const ida = ['16-02-2027', `Transferência Pix recebida Maria ${codigoPix('a')}`, '7', '79,90'];
    const r = (volta: string[]) => conferir(lerExtrato([cab, ida, volta])!, [loja('a', nova())], C).achados[0];
    expect(r(['16-02-2027', 'Devolução', '7', '-79,90'])).toMatchObject({ certa: false });
    expect(r(['17-02-2027', 'Pix devolvido Maria', '8', '-79,90'])).toMatchObject({ certa: false });
    expect(r(['16-02-2027', 'Tarifa', '7', '-0,79'])).toMatchObject({ certa: true });
    const ja = nova({ pagamentos: [{ mes: '2027-01', valor: 7990, pagoEm: '2027-02-16', ref: '7' }] });
    expect(conferir(lerExtrato([cab, ['20-02-2027', 'Devolução', '7', '-79,90']])!, [loja('a', ja)], C).devolvidas).toHaveLength(1);
  });
  it('saída de dinheiro nunca vira entrada', () => {
    for (const v of ['−79,90', '(79,90)', '79,90 D', '79,90-', '-79,90']) expect(lerExtrato([['Data', 'Valor'], ['16/02/2027', v]])).toEqual([]);
  });
  it('outro plano ou o ano: pergunta, e ao confirmar a loja muda', () => {
    const f = nova({ planoId: 'entrada', pagamentos: [{ mes: '2027-01', valor: 4990, pagoEm: '2027-01-20' }] });
    const e = pix({ valor: 11990, texto: codigoPix('a') });
    const a = conferir([e], [loja('a', f)], C).achados[0];
    expect([a.certa, a.motivo]).toEqual([false, 'É o valor do Completo. Ao confirmar, a loja muda de plano']);
    expect(darBaixa(f, e, C).planoId).toBe('completo');
    const ano = darBaixa(f, pix({ valor: 49900 }), C);
    expect([ano.ciclo, ano.pagamentos.length]).toEqual(['anual', 13]);
  });
  it('menos do que a mensalidade não quita o mês', () => {
    expect(paga(nova(), 100, C)).toBe(false);
    expect(paga(nova(), 7911, C)).toBe(true);
  });
  it('datas curtas, datas do Excel e pagamentos iguais no mesmo dia', () => {
    const r = lerExtrato([['Data', 'Valor', 'Descrição'], ['20/01/27', '79,90', 'Pix recebido'], [46407, 79.9, 'x'], ['20/01/27', '79,90', 'Pix recebido']])!;
    expect(r.map((e) => e.dia)).toEqual(['2027-01-20', '2027-01-20', '2027-01-20']);
  });
});

describe('o prazo não falha nem se estica', () => {
  const a = { plano: 'ativo' as const, criado: '2027-01-05T12:00:00Z', pacote: 'plus' as const, mensalidade: { vence: '2027-02-10', valor: 7990 } };
  it('o link tem data para pausar mesmo com o painel fechado; loja sem cobrança automática não tem', () => {
    expect(new Date(linkPausaEm(a)!).toISOString()).toBe('2027-02-25T09:00:00.000Z');
    expect(linkPausaEm({ plano: 'ativo', criado: '2026-10-01T00:00:00Z' })).toBeNull();
    expect(linkPausaEm({ plano: 'ativo', criado: '2026-10-01T00:00:00Z', pacote: 'completo' })).toBeNull();
    expect(new Date(linkPausaEm({ ...a, confianca: { vence: '2027-02-10', em: '2027-02-25T20:00:00Z' } })!).toISOString()).toBe('2027-02-28T09:00:00.000Z');
  });
  it('"já paguei" vale uma vez: quem confere é o banco, não a loja', () => {
    const t = Date.parse('2027-03-01T12:00:00Z');
    expect(podeConfiar(situacaoDoPlano(a, t), undefined)).toBe(true);
    expect(situacaoDoPlano({ ...a, confianca: { vence: '2027-02-10', em: '2027-02-28T20:00:00Z' } }, t).fase).toBe('assinante');
    expect(regras).toContain("request.resource.data.confianca.vence == resource.data.mensalidade.vence");
    expect(regras).toContain('criadoAgora(request.resource.data.confianca.em)');
  });
  it('a data do cadastro é a do servidor: ninguém cria loja com teste sem fim', () => {
    const cria = regras.slice(regras.indexOf('match /acessos/{loja}'), regras.indexOf('"já paguei"'));
    expect(cria).toContain('criadoAgora(request.resource.data.criado)');
    expect(cria).toContain("termosVersao >= '2027-01-01'");
  });
  it('data que não existe não pausa ninguém', () => {
    expect(situacaoDoPlano({ ...a, mensalidade: { vence: '2027-02-31', valor: 7990 } }, Date.parse('2027-06-01')).fase).toBe('assinante');
  });
  it('a tela é a mesma escrita de qualquer jeito, e os pedidos abrem com a loja pausada', () => {
    expect(telaTrancada('/Relatorios', 'plus', 'leve')).not.toBeNull();
    for (const r of ['/planos/', '/Planos', '/pedidos']) expect(telaTrancada(r, 'parado')).toBeNull();
    expect(telaTrancada('/vendas', 'parado')).not.toBeNull();
  });
  it('quem aceitou 30 dias de teste começa a pagar depois dos 30', () => {
    expect(fichaNova('x', '2026-12-31T12:00:00Z', C, '2026-12-31').inicio).toBe('2027-01-30');
    expect(fichaNova('x', '2027-01-02T12:00:00Z', C, '2027-01-01').inicio).toBe('2027-01-17');
  });
  it('trocar o link não recomeça o teste nem tira o plano', () => {
    const t = Date.parse('2027-01-10T12:00:00Z');
    expect(podeTrocarLink({ plano: 'ativo', criado: '2026-10-01T00:00:00Z' }, t)).toBe(false);
    expect(podeTrocarLink({ plano: 'teste', criado: '2027-01-05T00:00:00Z' }, t)).toBe(false);
    expect(podeTrocarLink({ plano: 'teste', criado: '2027-01-09T00:00:00Z' }, t)).toBe(true);
  });
  it('registrar continua guardando o valor inteiro', () => {
    expect(registrarPagamento(nova({ ciclo: 'anual' }), '2027-01', 79900, '2027-01-20').pagamentos.reduce((s, p) => s + p.valor, 0)).toBe(79900);
  });
});

// segunda passada do revisor
describe('o que a primeira correção quebrou', () => {
  const um = { mes: '2027-01', valor: 4990, pagoEm: '2027-01-20' };
  it('desfazer volta plano, ciclo, vencimento, pausa e saída', () => {
    const a = nova({ planoId: 'entrada', pagamentos: [um] });
    for (const valor of [49900, 11990, 4990]) expect(desfazerUltimo(darBaixa(a, pix({ valor }), C))).toMatchObject({ planoId: 'entrada', vencimento: a.vencimento, pagamentos: [um] });
    expect(mensalidadeDaLoja(desfazerUltimo(darBaixa(a, pix({ valor: 49900 }), C)), C)).toEqual({ vence: '2027-02-20', valor: 4990 });
    const parou = nova();
    expect(desfazerUltimo(receber(parou, C, '2027-03-20'))).toEqual(parou);
    const saiu = nova({ saida: '2027-02-10', pagamentos: [{ ...um, valor: 7990 }] });
    expect(desfazerUltimo(receber(saiu, C, '2027-04-10'))).toEqual(saiu);
  });
  it('o desfazer sobrevive a gravar e ler da nuvem', () => {
    const f = darBaixa(nova({ planoId: 'entrada', pagamentos: [um] }), pix({ valor: 49900 }), C);
    expect(desfazerUltimo(fichaDe('a', JSON.parse(JSON.stringify(f)))!)).toMatchObject({ planoId: 'entrada', pagamentos: [um] });
  });
  it('Pix de antes da saída não traz o cliente de volta', () => {
    const f = nova({ saida: '2027-02-15', pagamentos: [{ ...um, valor: 7990 }] });
    const e = pix({ dia: '2027-02-10', texto: codigoPix('a') });
    expect(conferir([e], [loja('a', f)], C).achados[0].certa).toBe(false);
    const g = darBaixa(f, e, C);
    expect(g.saida).toBe('2027-02-15');
    expect(mensalidadeDaLoja(g, C)).toBeNull();
    expect(conferir([pix({ dia: '2027-04-10', texto: codigoPix('a') })], [loja('a', f)], C).achados[0].certa).toBe(false);
  });
  it('quem volta pagando ganha um mês, nem mais nem menos', () => {
    for (let d = 0; d < 120; d++) {
      const hoje = new Date(Date.UTC(2027, 3, 1 + d)).toISOString().slice(0, 10);
      const f = receber(nova({ saida: '2027-02-01', pagamentos: [{ ...um, valor: 7990 }] }), C, hoje);
      const faltam = (Date.parse(mensalidadeDaLoja(f, C)!.vence) - Date.parse(hoje)) / 864e5;
      expect(faltam, hoje).toBeGreaterThanOrEqual(25);
      expect(faltam, hoje).toBeLessThanOrEqual(31);
      // nunca tinha pago, ou saiu devendo um mês: também não ganha mês de graça nem paga de novo logo
      for (const pagamentos of [[], [{ ...um, mes: '2026-12', valor: 7990 }]]) {
        const g = receber(nova({ saida: '2027-02-01', inicio: pagamentos.length ? '2026-12-20' : '2027-01-20', pagamentos }), C, hoje);
        const x = (Date.parse(mensalidadeDaLoja(g, C)!.vence) - Date.parse(hoje)) / 864e5;
        expect(x, hoje).toBeGreaterThanOrEqual(13);
        expect(x, hoje).toBeLessThanOrEqual(31);
      }
    }
  });
  it('sem o código do Pix nunca é certeza, diga o banco o que disser', () => {
    for (const d of ['Pagamento Point', 'PIX QRS', 'payout', 'CRED PIX', 'Recebimento de Pix por aproximação']) {
      const [e] = lerExtrato([['Data', 'Valor', 'Descrição'], ['16/02/2027', '79,90', d]])!;
      const f = darBaixa(nova(), e, C);
      expect(conferir([{ ...e, ref: '2', dia: '2027-03-16' }], [loja('a', f), loja('b', nova())], C).achados[0].certa).toBe(false);
    }
  });
  it('uma devolução não acusa as outras lojas', () => {
    const l = [['Data', 'Valor', 'Descrição', 'Identificador'], ...['a', 'b', 'c'].map((x) => ['16/02/2027', '79,90', `Pix recebido ${codigoPix(x)}`, x]), ['17/02/2027', '-79,90', 'Pix devolvido', 'z']];
    const r = conferir(lerExtrato(l)!, ['a', 'b', 'c'].map((x) => loja(x, nova())), C);
    expect([r.achados.filter((x) => x.certa).length, r.devolvidas.length]).toEqual([3, 1]);
  });
  it('mudar o dia do vencimento não muda a pontualidade do passado', () => {
    const f = receber(nova(), C, '2027-01-20');
    expect(pontualidade({ ...f, vencimento: 1 })).toEqual({ total: 1, emDia: 1 });
  });
  it('pausada pela equipe: o link para agora', () => {
    expect(linkPausaEm({ plano: 'pausado', criado: '2027-01-05T12:00:00Z', pacote: 'plus' })).toBe(1);
    expect(linkPausaEm({ plano: 'pausado', criado: '2026-10-05T12:00:00Z' })).toBeNull();
  });
});

describe('terceira passada', () => {
  it('voltou dentro do mês que já tinha pago: não perde os dias', () => {
    const f = nova({ saida: '2027-02-01', pagamentos: [{ mes: '2027-01', valor: 7990, pagoEm: '2027-01-20' }] });
    expect(mensalidadeDaLoja(receber(f, C, '2027-02-05'), C)!.vence).toBe('2027-03-20');
    expect(mensalidadeDaLoja(receber(f, C, '2027-02-21'), C)!.vence).toBe('2027-03-21');
  });
  it('a internet caiu no meio: a Administração percebe e termina; loja antiga nunca entra nisso', () => {
    const f = receber(nova(), C, '2027-01-20');
    const certa = mensalidadeDaLoja(f, C)!;
    expect(lojaDesatualizada({ plano: 'ativo', pacote: 'plus', mensalidade: certa }, f, C)).toBe(false);
    expect(lojaDesatualizada({ plano: 'ativo', pacote: 'plus', mensalidade: { vence: '2027-01-20', valor: 7990 } }, f, C)).toBe(true);
    expect(lojaDesatualizada({ plano: 'ativo', mensalidade: certa }, f, C)).toBe(true);
    expect(lojaDesatualizada({ plano: 'teste' }, f, C)).toBe(true);
    expect(lojaDesatualizada({ plano: 'teste' }, nova({ emTeste: true }), C)).toBe(false);
    expect(lojaDesatualizada({ plano: 'pausado', pacote: 'plus' }, { ...f, saida: '2027-02-01' }, C)).toBe(false);
    expect(lojaDesatualizada({ plano: 'ativo' }, { ...f, automatico: undefined }, C)).toBe(false);
  });
});

describe('link do cliente quando a data antiga passou', () => {
  const cfg = { projeto: 'p', chave: 'K' };
  const L = (() => {
    const w: Record<string, unknown> = {};
    new Function('window', 'self', 'module', 'exports', readFileSync('public/cardapio/lib.js', 'utf8'))(w, w, undefined, undefined);
    return (w.LojaLib ?? Object.values(w)[0]) as { lerPublico: (c: unknown, l: string, d: string, g: unknown) => Promise<{ status: number; dados: never }>; situacaoCatalogo: (l: string, s: number, d: never) => string };
  })();
  const guarda = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };
  const abre = async (ate: number, prazo: number | 'nada' | 'cai', itens = 1) => {
    const lidos: string[] = [];
    vi.stubGlobal('fetch', async (u: string) => {
      lidos.push(u);
      if (!u.includes('publico/prazo')) return { ok: true, status: 200, json: async () => ({ fields: { atualizado: { stringValue: 'x' }, json: { stringValue: JSON.stringify({ v: 1, loja: { nome: 'A', ate }, categorias: itens ? [{ itens: [{ n: 'x' }] }] : [] }) } } }) };
      if (prazo === 'cai') throw new Error('sem internet');
      return prazo === 'nada' ? { ok: false, status: 404 } : { ok: true, json: async () => ({ fields: { ate: { integerValue: String(prazo) } } }) };
    });
    const r = await L.lerPublico(cfg, 'a', 'cardapio', guarda);
    return [L.situacaoCatalogo('a', r.status, r.dados), lidos.length];
  };
  afterEach(() => vi.unstubAllGlobals());
  const ontem = Date.now() - 864e5, amanha = Date.now() + 864e5;
  it('pagou: continua aberto, mesmo sem ninguém abrir o painel', async () => {
    expect(await abre(ontem, amanha)).toEqual(['ok', 2]);
    expect(await abre(ontem, 0)).toEqual(['ok', 2]);
  });
  it('não pagou, ou não deu para saber: pausado', async () => {
    for (const p of [ontem, 'nada', 'cai'] as const) expect((await abre(ontem, p))[0]).toBe('parada');
    expect((await abre(1, amanha, 0))[0]).toBe('parada');
  });
  it('em dia não gasta leitura a mais', async () => {
    expect(await abre(amanha, 0)).toEqual(['ok', 1]);
  });
});
