import { describe, expect, it } from 'vitest';
import { limparEvento, limparTexto } from '../src/monitor/limpar';

describe('erros sem dados pessoais', () => {
  it('troca e-mail, telefone, CPF, CNPJ e códigos de link', () => {
    const t = limparTexto('cliente ana@x.com (86) 99999-1234 cpf 123.456.789-00 cnpj 12.345.678/0001-90 ?mode=resetPassword&oobCode=ABC123');
    expect(t).not.toMatch(/ana@x|99999|123\.456|12\.345|ABC123/);
    expect(t).toContain('[email]');
    expect(t).toContain('oobCode=[x]');
  });
  it('tira user, cookies e headers do evento e limpa os textos dentro', () => {
    const ev = limparEvento({ user: { email: 'a@b.com' }, request: { url: 'https://x/?c=CUPOM1', headers: { a: 1 } }, exception: { values: [{ value: 'falhou para a@b.com' }] } });
    expect(ev).not.toHaveProperty('user');
    expect(ev.request).not.toHaveProperty('headers');
    expect(ev.request.url).toBe('https://x/?c=[x]');
    expect(ev.exception.values[0].value).toBe('falhou para [email]');
  });
});
