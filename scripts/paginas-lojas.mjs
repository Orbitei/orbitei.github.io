// Depois do build: cria a página fixa das lojas de src/previas.json.
// {site}/{loja}/ (catálogo) e {site}/{loja}/loja/ (cartão) levam ao mesmo lugar de sempre, mas com a arte e a frase
// da loja na prévia do link. WhatsApp, Instagram e Facebook não rodam o site: só leem o que está escrito na página.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Link curto não leva "?o=instagram" no fim: a própria página percebe de onde a pessoa veio. */
const ORIGEM = `if(!q.some(function(x){return /^(o|de|c)=/.test(x)})){var r=document.referrer||'',t=r+' '+navigator.userAgent,o=/instagram/i.test(t)?'instagram':/facebook\\.|fb\\.|FBAN|FBAV/i.test(t)?'facebook':!r||/whatsapp|wa\\.me/i.test(r)?'whatsapp':'';if(o)q.push('o='+o)}
`;

export function paginaLoja(site, id, p, cartao, curto) {
  const frase = cartao ? p.cartao : p.catalogo;
  // endereço desta página: o de sempre (loja/ e loja/loja/) ou o curto (jottav, jottav/cardapio, jottav/brutao)
  const endereco = curto ?? `${id}/${cartao ? 'loja/' : ''}`;
  const volta = '../'.repeat(endereco.split('/').filter(Boolean).length);
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(p.titulo)}</title>
<meta name="description" content="${esc(frase)}">
<meta property="og:type" content="website">
<meta property="og:locale" content="pt_BR">
<meta property="og:title" content="${esc(p.titulo)}">
<meta property="og:description" content="${esc(frase)}">
<meta property="og:url" content="${esc(site)}${endereco}">
<meta property="og:image" content="${esc(site)}${esc(p.arte)}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<script>
(function(){var q=location.search.replace(/^\\?/,'').split('&').filter(function(x){return x&&!/^loja=/.test(x)});
${curto ? ORIGEM : ''}location.replace('${volta}cardapio/?loja=${id}'+(q.length?'&'+q.join('&'):'')+${cartao ? "'#/loja'" : 'location.hash'})})();
</script>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font:16px system-ui,sans-serif}</style>
</head><body><p><a href="${volta}cardapio/?loja=${id}${cartao ? '#/loja' : ''}">Abrir ${esc(p.titulo)}</a></p></body></html>
`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [dono, nome] = (process.env.GITHUB_REPOSITORY || '').split('/');
  let site = process.env.SITE_URL || (nome ? (nome.toLowerCase() === `${dono.toLowerCase()}.github.io` ? `https://${nome.toLowerCase()}/` : `https://${dono.toLowerCase()}.github.io/${nome}/`) : '');
  if (site && !site.endsWith('/')) site += '/';
  if (!site) console.log('páginas das lojas: sem endereço do site, nada a fazer');
  else
    for (const [id, p] of Object.entries(JSON.parse(readFileSync('src/previas.json', 'utf8')))) {
      if (!/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(id) || !existsSync(`dist/${p.arte}`)) throw new Error(`prévia de ${id} inválida`);
      mkdirSync(`dist/${id}/loja`, { recursive: true });
      writeFileSync(`dist/${id}/index.html`, paginaLoja(site, id, p, false));
      writeFileSync(`dist/${id}/loja/index.html`, paginaLoja(site, id, p, true));
      console.log(`página da loja: ${site}${id}/`);
      if (!p.curto) continue;
      const grava = (caminho, pg, cartao) => {
        if (!/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9](\/[a-z0-9-]{2,30})?$/.test(caminho) || !existsSync(`dist/${pg.arte}`)) throw new Error(`link curto ${caminho} inválido`);
        mkdirSync(`dist/${caminho}`, { recursive: true });
        writeFileSync(`dist/${caminho}/index.html`, paginaLoja(site, id, pg, cartao, caminho));
        console.log(`link curto: ${site}${caminho}`);
      };
      if (existsSync(`dist/${p.curto}`)) throw new Error(`${p.curto} já é uma pasta do site`);
      grava(p.curto, p, true);
      grava(`${p.curto}/cardapio`, p, false);
      for (const x of p.promos ?? []) grava(`${p.curto}/${x.caminho}`, { titulo: x.titulo, cartao: x.frase, catalogo: x.frase, arte: x.arte }, true);
    }
}
