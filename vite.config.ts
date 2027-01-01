import { defineConfig } from 'vitest/config';
import { loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { protegerPagina } from './scripts/protecao';

/** Cardápio público: põe a versão do build nos arquivos, para o celular nunca ficar com a versão antiga guardada. */
function versaoNoCardapio() {
  return {
    name: 'versao-no-cardapio',
    apply: 'build' as const,
    closeBundle() {
      const v = Date.now().toString(36);
      for (const pagina of ['cardapio', 'loja']) {
        const f = resolve(__dirname, `dist/${pagina}/index.html`);
        if (!existsSync(f)) continue;
        writeFileSync(f, readFileSync(f, 'utf8').replace(/"(\.\.?\/[a-z/]*?(?:lib|cardapio|loja)\.(?:js|css))"/g, `"$1?v=${v}"`));
      }
    },
  };
}

/** Páginas públicas: grava em dist/nuvem.js qual projeto Firebase ler (o mesmo do sistema). */
function nuvemPublica(env: Record<string, string>) {
  let saida = resolve(__dirname, 'dist');
  return {
    name: 'nuvem-publica',
    apply: 'build' as const,
    configResolved(c: { root: string; build: { outDir: string } }) {
      saida = resolve(c.root, c.build.outDir);
    },
    closeBundle() {
      // dominio e app: o login opcional do comprador no catálogo (Firebase Auth carregado só ao tocar em "Entrar")
      const cfg = { projeto: env.VITE_FB_PROJECT_ID ?? '', chave: env.VITE_FB_API_KEY ?? '', dominio: env.VITE_FB_AUTH_DOMAIN ?? '', app: env.VITE_FB_APP_ID ?? '' };
      writeFileSync(resolve(saida, 'nuvem.js'), `window.ORBITEI = ${JSON.stringify(cfg)};\n`);
    },
  };
}

/** Versão deste build (ordena como texto). Vai no código (__VERSAO__) e em dist/versao.json, para aparelho com versão velha saber que precisa atualizar. */
const VERSAO = Date.now().toString(36).padStart(9, '0');
function versaoDoSite() {
  let saida = resolve(__dirname, 'dist');
  return {
    name: 'versao-do-site',
    apply: 'build' as const,
    configResolved(c: { root: string; build: { outDir: string } }) {
      saida = resolve(c.root, c.build.outDir);
    },
    closeBundle() {
      writeFileSync(resolve(saida, 'versao.json'), JSON.stringify({ v: VERSAO }));
    },
  };
}

/** Cada página sai com a lista do que pode carregar (CSP): código estranho colado nela não roda. Roda por último, com o HTML pronto. */
function protecao() {
  let saida = resolve(__dirname, 'dist');
  return {
    name: 'protecao',
    apply: 'build' as const,
    enforce: 'post' as const,
    configResolved(c: { root: string; build: { outDir: string } }) {
      saida = resolve(c.root, c.build.outDir);
    },
    closeBundle() {
      for (const p of ['index.html', '404.html', ...['cardapio', 'loja', 'inicio', 'calculadora', 'termos', 'privacidade'].map((x) => `${x}/index.html`)]) {
        const f = resolve(saida, p);
        if (existsSync(f)) writeFileSync(f, protegerPagina(readFileSync(f, 'utf8')));
      }
    },
  };
}

// base './' faz o site funcionar em qualquer endereço do GitHub Pages
// (usuario.github.io/repositorio/) sem precisar configurar o nome do repositório.
export default defineConfig(({ mode }) => ({
  base: './',
  define: { __VERSAO__: JSON.stringify(mode === 'production' ? VERSAO : 'dev') },
  plugins: [react(), versaoNoCardapio(), versaoDoSite(), nuvemPublica({ ...loadEnv(mode, process.cwd(), 'VITE_'), ...process.env } as Record<string, string>), protecao()],
  build: { chunkSizeWarningLimit: 2000 },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
}));
