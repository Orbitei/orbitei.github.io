import { describe, expect, it } from 'vitest';
import { cartaoServe, faltaNoPix, linkCartao, pixDaAssinatura, recebeDe, recebePublico, RECEBE_PADRAO, type PixOrbitei } from '../src/core/assinatura';
import { CATALOGO_PADRAO, catalogoDe, planosParaLojas, precosDoCartao, textoCobranca, valorCobranca, type FichaCliente } from '../src/core/comercial';
import { planosNaTela } from '../src/core/plano';

const pix: PixOrbitei = { tipo: 'email', chave: 'teste@exemplo.com', nome: 'Empresa Teste', cidade: 'Floriano' };
const ficha: FichaCliente = { loja: 'loja-a', planoId: 'plus', extras: [], vencimento: 16, inicio: '2027-01-16', pagamentos: [], obs: '' };

describe('pagar o Orbitei', () => {
  it('o Pix sai com o valor certo e o código da loja', () => {
    const t = pixDaAssinatura(pix, 7990, 'loja-a')!;
    expect(t).toContain('540579.90');
    expect(t).toContain('ORBLOJAA');
    expect(pixDaAssinatura({ ...pix, cidade: '' }, 7990, 'x')).toBeNull();
  });
  it('avisa a chave que não combina com o tipo', () => {
    expect(faltaNoPix({ ...pix, tipo: 'cnpj' })).toMatch(/não combina/);
    expect(faltaNoPix({ ...pix, nome: '' })).toMatch(/nome/);
    expect(faltaNoPix(pix)).toBe('');
  });
  it('link de cartão: só https', () => {
    expect(linkCartao(' https://pagamento.exemplo.com/c/abc ')).toBe('https://pagamento.exemplo.com/c/abc');
    for (const x of ['http://a.com', 'javascript:alert(1)', 'a.com/x', 'https://u:s@a.com', '']) expect(linkCartao(x)).toBe('');
  });
  it('preço mudou: o link antigo sai do ar', () => {
    const l = { link: 'https://pagamento.exemplo.com/c/abc', valor: 7990 };
    expect(cartaoServe(l, 7990)).toBe(true);
    expect(cartaoServe(l, 8990)).toBe(false);
    const cat = catalogoDe({ ...CATALOGO_PADRAO, recebe: { pix, cartao: { plus: l } } });
    expect(planosParaLojas(cat, [])).toMatchObject({ pix, cartao: { plus: l.link } });
    const caro = { ...cat, planos: cat.planos.map((p) => (p.id === 'plus' ? { ...p, preco: 8990 } : p)) };
    expect(planosParaLojas(caro, [])!.cartao).toBeUndefined();
  });
  it('nada configurado não publica nada, e dado estranho não quebra', () => {
    expect(recebePublico(RECEBE_PADRAO, precosDoCartao(CATALOGO_PADRAO))).toEqual({});
    expect(recebeDe('x')).toEqual(RECEBE_PADRAO);
    expect(planosNaTela({ entrada: 1, plus: 2, completo: 3, pix: { chave: 'x' }, cartao: { plus: 'javascript:1' } })).toEqual({ entrada: 1, plus: 2, completo: 3 });
  });
  it('cobrança com o valor desta loja; o ano é o mesmo que ela vê em Planos', () => {
    const cat = { ...CATALOGO_PADRAO, recebe: { pix, cartao: {} } };
    expect(textoCobranca(ficha, cat, '2027-01-16')).toMatch(/R\$ 79,90, com vencimento em 16\/01/);
    expect(valorCobranca({ ...ficha, ciclo: 'anual' }, cat)).toBe(79900);
    expect(textoCobranca(ficha, CATALOGO_PADRAO, '2027-01-16')).toBeNull();
  });
});
