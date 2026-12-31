import { describe, expect, it } from 'vitest';
import { canaisDe, canaisPublicos, canaisPublicosDe, zapCompleto } from '../src/core/canais';
import { catalogoDe } from '../src/core/comercial';

describe('canais de contato', () => {
  it('número: põe o 55 e recusa o que não serve', () => {
    expect(zapCompleto('(86) 99999-0000')).toBe('5586999990000');
    expect(zapCompleto('+55 86 99999-0000')).toBe('5586999990000');
    expect(zapCompleto('55 99999-0000')).toBe('5555999990000');
    for (const x of ['', '99999-0000', '123', '(86) 19999-0000']) expect(zapCompleto(x)).toBe('');
  });
  it('desligado não publica o número; sem número não liga', () => {
    const c = canaisDe({ vendas: { zap: '(86) 99999-0000', ligado: false }, suporte: { zap: '', ligado: true } });
    expect(canaisPublicos(c)).toEqual({ vendas: '', suporte: '' });
    expect(canaisPublicos(canaisDe({ vendas: { zap: '86999990000', ligado: true } }))).toEqual({ vendas: '5586999990000', suporte: '' });
    expect(canaisPublicosDe({ vendas: 'javascript:1', suporte: 7 })).toEqual({ vendas: '', suporte: '' });
  });
  it('o número antigo da Administração vira o de suporte', () => {
    expect(catalogoDe({ zap: '86999990000' }).canais.suporte).toEqual({ zap: '86999990000', ligado: true });
    expect(catalogoDe({}).canais.vendas.ligado).toBe(false);
  });
});
