import { existsSync, readFileSync, statSync } from 'node:fs';
import { expect, it } from 'vitest';

it('cada link tem a arte dele, e o arquivo existe e é leve', () => {
  for (const [pagina, arte] of [['index.html', 'inicio/img/link-sistema.jpg'], ['public/inicio/index.html', 'inicio/img/link-vendas.jpg'], ['public/calculadora/index.html', 'inicio/img/link-vendas.jpg'], ['public/cardapio/index.html', 'cardapio/previas/cardapio.jpg']]) {
    expect(readFileSync(pagina, 'utf8')).toContain(`<meta property="og:image" content="__SITE__${arte}"`);
    expect(existsSync(`public/${arte}`)).toBe(true);
    expect(statSync(`public/${arte}`).size).toBeLessThan(300_000); // o WhatsApp ignora imagem pesada
  }
});
