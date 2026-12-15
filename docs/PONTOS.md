# Pontos de lembrança

Cada ponto é uma foto do projeto que funciona. Se uma melhoria estragar algo,
voltamos para o último ponto bom.

Para voltar o site a um ponto (exemplo Ponto 01):
    git checkout main && git fetch novo && git reset --hard novo/ponto-01 && git push --force novo main
(o Ponto fica guardado no GitHub como a ramificação `ponto-01`; publica de novo em ~1 min). Os dados das lojas (Firebase) não mudam com isso.

## Ponto 01 — 15/12/2026, 07:34
Tudo no ar e conferido:
- Temperei no link `temperei` (90 itens no catálogo; link antigo redireciona).
- JottaV Burguer (`jottav-burguer`): 27 itens, combos por tamanho, adicionais, sugestões.
- Botão Acabou/Chegou (produto "Em reposição"); Castanha de Caju na Chapa marcada.
- "Esconder sem estoque" desligado na Temperei.
- Página de entrada corrigida; /loja abre o cartão; /entrada abre a entrada.
- Tela de abrir com a órbita girando.
- Ficha técnica, editar venda, trocar de loja, calculadora e planilha de custos.
- 569 testes passando.
Ainda não feito: identidade visual nova, Sentry no código, e-mail de contato nos Termos.

## Ponto 02 — 15/12/2026, 08:40
Antes do mascote Orbi. Inclui: contador de visitas (regra publicada), prévia de link no site e calculadora, Termos com regras da assinatura, Privacidade com contagem de visitas. 573 testes.

## Ponto 03 — 15/12/2026, 09:10
Antes da identidade visual nova (Terra com Órbita). Inclui o Orbi no site e no painel. 573 testes.

## Ponto 04 — 15/12/2026, 09:36
Antes do piloto no catálogo do JottaV (identidade e limpeza já publicadas).

## Ponto 05 — 15/12/2026, 09:40
Antes de levar a base para o catálogo do empório (Temperei). Piloto JottaV já publicado.

## Ponto 06 (15/12/2026) — antes do Posta Aí v2
Branch `ponto-06`. Restaurar: `git fetch novo && git reset --hard novo/ponto-06 && git push --force novo main`

## Ponto 07 (15/12/2026) — painel Ominis publicado, antes do Raio-X das lojas
Branch `ponto-07`. Restaurar: `git fetch novo && git reset --hard novo/ponto-07 && git push --force novo main`

## Ponto 08 (15/12/2026) — antes de site/primeiros passos/Sentry/migração/automação
Branch `ponto-08`. Restaurar: `git fetch novo && git reset --hard novo/ponto-08 && git push --force novo main`

## Ponto 09 (15/12/2026) — antes de trazer cardápio, nota com ingredientes e cores da logo
Branch `ponto-09`. Restaurar: `git fetch novo && git reset --hard novo/ponto-09 && git push --force novo main`
