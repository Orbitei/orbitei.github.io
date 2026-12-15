/**
 * Tudo que muda numa migração (domínio, banco, contatos) fica aqui, num lugar só.
 * Os valores vêm do .env (VITE_...) quando existem; senão, os do site atual.
 * Veja docs/MIGRACAO.md.
 */
const env = import.meta.env;

export const AMBIENTE = {
  /** endereço público do sistema (troca quando o domínio orbitei.com.br for ligado) */
  site: (env.VITE_SITE_URL as string | undefined) ?? 'https://victor30011991.github.io/orbitei/',
  /** domínio curto que aparece para o cliente (links das lojas) */
  dominio: (env.VITE_DOMINIO as string | undefined) ?? 'orbitei.com.br',
  /** WhatsApp do Orbitei (só números com DDD); vazio esconde os botões */
  whatsapp: (env.VITE_WHATSAPP_ORBITEI as string | undefined) ?? '',
  /** e-mail de contato do Orbitei */
  email: (env.VITE_EMAIL_ORBITEI as string | undefined) ?? 'suporteorbitei.19@gmail.com',
  /** Sentry: endereço público dos erros (não é segredo; só recebe) */
  sentryDsn: (env.VITE_SENTRY_DSN as string | undefined) ?? 'https://119cd8db2847985bc9ba7a9f916c097e@o4512605170630656.ingest.us.sentry.io/4512606581751808',
  /** banco em uso: 'firestore' hoje; outro valor quando houver um serviço novo com o mesmo contrato (src/nuvem/contrato.ts) */
  banco: (env.VITE_BANCO as string | undefined) ?? 'firestore',
} as const;
