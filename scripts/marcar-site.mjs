// Depois do build: põe o endereço completo do site nas prévias de link (WhatsApp, Instagram e Facebook pedem endereço completo da imagem).
// Usa SITE_URL; no GitHub Actions, monta a partir do repositório (https://dono.github.io/repositorio/). Sem endereço, tira essas linhas.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const repo = process.env.GITHUB_REPOSITORY || '';
const [dono, nome] = repo.split('/');
// repositório "dono.github.io" é o site da raiz (https://dono.github.io/); os outros ficam em /repositorio/
let site = process.env.SITE_URL || (nome ? (nome.toLowerCase() === `${dono.toLowerCase()}.github.io` ? `https://${nome.toLowerCase()}/` : `https://${dono.toLowerCase()}.github.io/${nome}/`) : '');
if (site && !site.endsWith('/')) site += '/';

for (const arq of ['dist/index.html', 'dist/cardapio/index.html', 'dist/loja/index.html', 'dist/inicio/index.html', 'dist/calculadora/index.html']) {
  if (!existsSync(arq)) continue;
  let t = readFileSync(arq, 'utf8');
  if (!t.includes('__SITE__')) continue;
  t = site ? t.replaceAll('__SITE__', site) : t.replace(/^.*__SITE__.*\n/gm, '');
  writeFileSync(arq, t);
  console.log(`${arq}: ${site ? 'prévia de link com ' + site : 'sem endereço do site, prévia sem imagem'}`);
}
