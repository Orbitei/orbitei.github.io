# Migração: domínio, banco e automações

Tudo que muda numa migração fica num lugar só: `src/config/ambiente.ts` (valores no `.env` como `VITE_...`).
O site estático (`public/inicio`) tem o contato no topo do script: `ZAP_ORBITEI`.

## 1. Domínio próprio (orbitei.com.br)

Custo: o registro do domínio (registro.br, por ano). O resto é grátis.

1. Registrar `orbitei.com.br` no registro.br, no CNPJ da Ominis.
2. No DNS do registro.br, apontar para o GitHub Pages:
   - registros `A` de `orbitei.com.br`: 185.199.108.153, 185.199.109.153, 185.199.110.153, 185.199.111.153
   - `CNAME` de `www` para `victor30011991.github.io`
3. Criar o arquivo `public/CNAME` com uma linha: `orbitei.com.br`. No GitHub: Settings → Pages → Custom domain → `orbitei.com.br` e marcar "Enforce HTTPS".
4. No `.env` de produção (Actions → Variables): `VITE_SITE_URL=https://orbitei.com.br/`.
   Como o site deixa de ter `/orbitei/` no caminho, conferir `base` em `vite.config.ts` (passa a ser `/`).
5. Firebase → Authentication → Configurações → Domínios autorizados: adicionar `orbitei.com.br` e `www.orbitei.com.br`.
6. Firebase → Authentication → Modelos → "Personalizar URL acionável": `https://orbitei.com.br/` (a tela de senha nova já existe no sistema).
7. Links curtos das lojas (`orbitei.com.br/temperei`): criar `public/404.html` que leva `/{loja}` para `/cardapio/?loja={loja}`.
   O `{loja}/painel` já existe (porta da loja).
8. Trocar o endereço do Sentry? Não precisa: o Sentry aceita qualquer domínio.
9. Testar: entrar, criar loja, catálogo, pedido, senha nova, visitas.

## 2. Banco de dados (sair do Firestore, quando precisar)

Hoje: Firestore (plano grátis Spark). Fica caro quando passar de 50 mil leituras por dia.

O sistema fala com o banco só por `src/nuvem/servico.ts`. O teste `tests/contratoServico.test.ts`
garante que o serviço de teste (`servicoFalso.ts`) tem as mesmas funções. Um banco novo é
**um arquivo novo com as mesmas funções** (ex.: `servicoSupabase.ts`), escolhido por `VITE_BANCO`.

Passos:
1. Escrever `src/nuvem/servico<Banco>.ts` exportando tudo que `servico.ts` exporta (o teste aponta o que falta).
2. Recriar as regras de `firestore.rules` no banco novo (cada loja só vê a sua parte; a equipe Orbitei vê todas;
   o dono pode desligar o suporte; catálogo e visitas públicos com os mesmos limites). Os testes `tests/regras.test.ts`
   descrevem cada regra.
3. Levar os dados: cada loja já gera um backup completo (`criarBackup`, botão "Backup (.txt)" e cópias semanais).
   Importar no banco novo com `lerBackup` + gravação em lote. As fichas da Administração (`ominisFichas`) e
   `ominis/planos` são poucos documentos: copiar à mão ou por script.
4. Contas: exportar os usuários do Firebase Auth (CLI `firebase auth:export`) e importar no novo provedor
   (senhas em hash são aceitas por Supabase e Auth0).
5. Rodar o banco novo em paralelo numa loja de teste, depois virar `VITE_BANCO`.

## 3. Automações (conexões)

Já existe (beta, grátis): **Loja → Automação**. A loja cola o endereço (webhook) do Make, n8n ou Zapier e escolhe os
eventos (`pedido.novo`, `pedido.situacao`). Chega um formulário com `evento` (JSON) e `assinatura` (HMAC-SHA256 com a
senha da loja). Código: `src/core/eventos.ts` (formato e assinatura), envio em `src/nuvem/PedidosProvider.tsx`.

Limite de hoje: o aviso sai do aparelho com o painel aberto. Para mandar sempre (24 h):
- Firebase Cloud Functions (precisa do plano Blaze, com cartão; tem cota grátis) com um gatilho em
  `lojas/{loja}/pedidos/{id}` que monta o **mesmo** evento com `eventoPedido` e manda com `enviarEvento`;
- ou o banco novo da seção 2 (Supabase tem webhooks de banco no plano grátis).
O receptor não muda: mesmo formato, mesmo id (ignora repetidos), mesma assinatura.

Próximos eventos fáceis de somar (mesmo formato): `venda.registrada`, `estoque.baixo`, `cliente.novo`, `pagamento.recebido`
(Administração).

## 4. Erros (Sentry)

Projeto `ominis/orbitei` no Sentry (plano grátis). O sistema só baixa o Sentry quando acontece um erro
(`src/monitor/erros.ts`); catálogo e página da loja mandam um aviso pequeno direto (`public/erros.js`).
Nada de dados pessoais (`src/monitor/limpar.ts`). Alerta por e-mail: "high priority issues" (padrão do Sentry).
