import { createHash } from 'node:crypto';

/**
 * Lista do que as páginas podem carregar. Serviços de fora, e por quê:
 * - apis.google.com e *.firebaseapp.com: janela "Entrar com o Google";
 * - gstatic.com/firebasejs: login do comprador no cardápio (carregado ao tocar em Entrar);
 * - connect https: a loja pode ligar o próprio endereço em Automação, e as fotos podem vir de fora.
 * Scripts escritos na própria página entram pela impressão digital (hash): mudou o texto, muda o hash no build.
 */
export function protegerPagina(html: string): string {
  const hashes = [...html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/gi)]
    .filter((m) => !/type=["']application\/(ld\+)?json/i.test(m[1]))
    .map((m) => `'sha256-${createHash('sha256').update(m[2].replace(/\r\n?/g, '\n')).digest('base64')}'`);
  const regras = [
    "default-src 'self'",
    `script-src 'self' https://apis.google.com https://www.gstatic.com/firebasejs/ ${hashes.join(' ')}`.trim(),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' https: data: blob:",
    "font-src 'self' data:",
    "connect-src 'self' https: wss: data: blob:",
    "frame-src 'self' blob: https://*.firebaseapp.com https://accounts.google.com",
    "worker-src 'self' blob:",
    "media-src 'self' data: blob:",
    "object-src 'self' blob:",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
  const tag = `<meta http-equiv="Content-Security-Policy" content="${regras}" />`;
  if (html.includes('http-equiv="Content-Security-Policy"')) return html;
  return html.replace(/(<meta charset=["'][^"']+["']\s*\/?>)/i, `$1\n    ${tag}`);
}
