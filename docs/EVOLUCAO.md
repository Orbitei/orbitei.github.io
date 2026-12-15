# Orbitei: diário de evolução

Tudo o que já foi feito, do mais novo para o mais antigo. Cada entrada diz o que mudou, o que foi testado e o que falta.
O plano completo das fases está em `docs/PLANO.md`.

## Mapa do sistema

```
Admin Ominis  (equipe Ominis: vê e entra em todas as lojas, planos, redes sociais)
   │
Orbitei  (o sistema)
   ├── Temperei   orbitei.com.br/temperei   cardápio + painel
   ├── JottaV     orbitei.com.br/jottav     cardápio + painel
   └── próximas   orbitei.com.br/sualoja    cardápio + painel
   │
Banco de dados (Firebase): cada loja separada
```

Papéis, no modelo da Shopify e da Nuvemshop:
- **Ominis**: dona do sistema. Vê todas as lojas e entra em qualquer uma.
- **Dono da loja**: quem cadastrou. Cuida da equipe da loja.
- **Gerente e caixa**: equipe da loja (a tela para convidar ainda vai ser feita).

---

## 10/12/2026 · Conta opcional do comprador no catálogo

- **Pedir sem conta continua igual** (mesmo pedido, sem login, sem baixar nada a mais).
- Botão "Entrar" discreto no topo (restaurante e empório) abre a folha: Google (G colorido oficial), e-mail e senha, criar conta, esqueci a senha.
- O Firebase Auth (CDN gstatic, mesma versão do package.json) só é baixado ao tocar em "Entrar", ou na volta de quem já entrou neste aparelho (`public/cardapio/conta.js`). Login do comprador fica num app Firebase próprio ("comprador"), separado do login da equipe no painel.
- Minha conta (`#/conta`): nome, WhatsApp e endereço salvos (preenchem só o que está em branco no pedido), Meus pedidos desta loja com "Pedir de novo", cartão fidelidade com os carimbos dos pedidos **entregues** com a conta (só leitura), Sair e Apagar minha conta.
- Dados: `lojas/{loja}/compradores/{uid}` (nome, telefone, endereco, criado). O pedido ganha `uid` quando a pessoa está logada. Perfil e "Meus pedidos" vão pela API REST do Firestore com o token do login (sem o SDK do Firestore: o catálogo continua leve).
- Painel, tela Pedidos: selo "Cliente com conta".

**Decisões (segurança e LGPD)**
- E-mail e senha sem confirmar **não** contam como conta: não gravam perfil nem pedido com `uid` (a pessoa pede como sempre). Google já vem confirmado. Regra: `comprador()` = login com `email_verified`.
- Se a nuvem recusar um pedido com `uid`, o catálogo manda de novo sem `uid`: o login nunca faz um pedido se perder.
- Apagar minha conta: apaga o perfil nesta loja e tira o `uid` dos pedidos (os pedidos ficam com a loja, porque são vendas dela, mas sem ligação com a pessoa). O login (Firebase Auth) não é apagado, porque vale para todas as lojas do Orbitei e pode ser o mesmo da pessoa como lojista.
- "Meus pedidos" lê até 300 pedidos com `where uid ==` e ordena no aparelho (sem índice composto).

**Regras novas (firestore.rules)**
- `comprador()`: login com e-mail confirmado.
- Pedido: aceita o campo `uid` só se for igual ao `request.auth.uid` de um comprador (toda a validação de antes continua).
- Pedido: o comprador lê só os pedidos com `uid` dele; ao apagar a conta, só pode tirar o `uid` (nada mais muda).
- `compradores/{uid}`: só o próprio lê, cria, altera e apaga; campos e tamanhos fixos; `criado` não muda; loja precisa existir. A equipe da loja lê pela regra geral da loja; nenhuma loja vê compradores de outra.

**Para ligar de verdade**: no Firebase, Authentication → Sign-in method: Google e E-mail/senha ligados (já estão, pelo painel) e o domínio do site em "Domínios autorizados". Publicar o `firestore.rules`.

## 14/12/2026 · Temperei no Orbitei, termos de uso e estoque que não esconde à toa

**O que mudou**
- **Temperei dentro do Orbitei:** backup restaurado com os 84 produtos, custos, vendas, lotes, clientes e configurações. A logo da loja agora fica nos dados dela (no sistema antigo era um arquivo fixo do site). O link é `temperei-produtos-naturais-e-e`.
- **Painel com a cara da loja:** logo, nome e cores no menu e no início. O início mostra as vendas do dia, os pedidos novos e o estoque baixo. Porta própria em `{loja}/painel`.
- **Tela de entrar sempre com a marca Orbitei.** A porta da loja só avisa em qual painel a pessoa vai entrar.
- **Conta opcional do comprador** no catálogo: endereço salvo, "Meus pedidos", "Pedir de novo" e fidelidade. Pedir sem conta continua igual.
- **Termos de uso e Política de privacidade** (`/termos/` e `/privacidade/`), com os dados da empresa (CNPJ 66.501.060/0001-04, foro de Floriano – PI). O aceite é obrigatório ao criar conta e ao cadastrar loja, e a data e a versão ficam gravadas. As regras do banco exigem o aceite.
- **Estoque:** na Temperei antiga, 41 de 84 produtos sumiram do site porque o estoque estava zerado no sistema, e a caixinha de ocultar travava. No Orbitei:
  - esconder por estoque vem desligado;
  - a caixinha nunca trava ("mostrar mesmo assim");
  - o início da loja avisa quantos produtos estão fora e por quê.
- **Recibo do PDV:** texto neutro, sem emoji da Temperei, com a frase "Recibo de controle: não é documento fiscal". O PDV avisa que não emite NFC-e.

**Testado:** 558 testes. As regras novas foram publicadas no Firebase, que as aceitou.

**Falta**
- E-mail de contato nos termos.
- Varredura de riscos (hospedagem comercial, limite grátis do Firebase, domínio, marca, cobrança): fica para depois de deixar o sistema redondo.
- As legendas e artes do Posta Aí ainda falam de tempero (servem só para empório). Precisam de versões por tipo de loja.

---

## 10/12/2026 · No ar: repositório próprio, Firebase e login completo

**O que mudou**
- Repositório próprio: `github.com/Victor30011991/orbitei`, público por enquanto, para conquistar os primeiros clientes. Depois vai para o Cloudflare com o repositório privado.
- No ar em `victor30011991.github.io/orbitei/`.
- Projeto Firebase **orbitei** na conta do Victor:
  - login com Google e com e-mail e senha;
  - banco em São Paulo;
  - regras publicadas (o Firebase aceitou, sem erro);
  - o domínio `victor30011991.github.io` autorizado.
- A configuração web do Firebase está em `.env.production`. Ela é pública por natureza; quem protege os dados são as regras.
- **Login completo** no visual Orbitei:
  - e-mail e senha;
  - "Criar conta", com nome;
  - "Esqueci a senha" (link por e-mail);
  - confirmação de e-mail obrigatória antes de abrir a loja ("Já confirmei" e "Mandar de novo");
  - botão "Continuar com o Google" no padrão oficial: fundo claro e o G colorido;
  - erros em português claro.

**Testado:** 520 testes; no navegador, com a nuvem de teste:
- criar conta, ainda não confirmada, confirmar e chegar ao cadastro da loja;
- senha errada e senha certa;
- telas de 1280px e 390px.

**Falta**
- Facebook e Apple: precisam de conta de desenvolvedor de cada um (a da Apple custa US$ 99/ano).
- Proteção contra cópia (trava da chave, App Check, licença): o Victor decidiu fazer depois.

---

## 10/12/2026 · Equipe de devs e de testes: 4 camadas e 3 rodadas de correção

**Camadas novas (4 devs em paralelo)**
- **Equipe da loja:** o dono convida pessoas por e-mail, troca o papel (gerente ou caixa) e remove. Quem não é dono só vê.
- **Painel Ominis:** todas as lojas, com busca, filtro por plano, números, mudança de plano com confirmação e "Entrar na loja". Só aparece para a Ominis.
- **Cardápio de restaurante:** visual do desenho aprovado, nos temas escuro e claro.
  - Par de cores por loja, status aberto/fechado pelo horário e cartão de fidelidade (só a parte visual).
  - No computador, barra fixa no topo.
  - Escolha em Página da loja → Estilo do catálogo.
- **Importar o JottaV:** traz 28 produtos, 7 adicionais e 12 combos.
  - Os extras do restaurante ficam guardados para a Fase 2.
  - Nenhuma senha ou chave entra.
  - Só a Ominis vê essa opção.

**Correções pedidas pelos testes (rodadas 1 a 3)**
- **Links e cardápio público:**
  - Link com duas partes não trava mais (antes o 404 entrava em laço).
  - Loja inexistente mostra "Loja não encontrada" e nunca o cardápio de outra loja.
  - Os links do sistema (`/admin`, `/ominis`…) são barrados.
  - Textos neutros: nada de tempero da Temperei em loja nova; WhatsApp sem "!!" e sem emoji.
- **Entrar e sair:**
  - Tela Entrar fiel ao desenho, só com o Google.
  - "Sair" limpa a tela. Sem internet, avisa e oferece "Sair mesmo assim", com confirmação.
  - "Trocar loja / Cadastrar outra loja" sempre à mão.
  - Renomear a loja.
- **Papéis valem de verdade:**
  - O caixa vende, cuida de pedidos e clientes, e só consulta os produtos, sem ver custo nem margem.
  - Uma mudança recusada é desfeita com aviso claro, e **nenhuma venda se perde**.
- **Regras do banco:**
  - Por papel.
  - Pedidos conferidos item a item (até 40), com data perto da hora do servidor.
  - Loja pausada não recebe pedido.
  - Link reaproveitado não herda os dados da loja antiga.
- **Visual:**
  - Cores da marca no painel e logo Orbitei no menu, com o nome da loja inteiro.
  - Cabeçalho do celular numa linha.
  - Loja sem logo mostra a inicial; seção sem fotos vira lista de texto.
  - O empório ganhou a barra no topo.
  - Preço provisório escondido na página inicial.

**Notas da equipe de testes**
| | Rodada 1 | Final |
|---|---|---|
| Funcionamento | 6 | 8,5 |
| Sistema (beleza) | 6 | 8,5 |
| Restaurante escuro / claro | 8 / 8 | 9 / 9 |
| Empório | 6 | 8 |
| Página inicial | 8,5 | 9 |
| Tela Entrar | – | 9 |

Veredito: **pronto para o JottaV** e **bonito o bastante para mostrar a um cliente**.

**Testado:** 518 testes automáticos e testes no navegador em 390px e 1280px, com a nuvem de teste.

**Falta / pendências baixas**
- Publicar `firestore.rules` no Firebase de verdade e conferir as regras de vendas do caixa no site.
- Conferir no site de verdade a tela depois de "Sair mesmo assim".
- O total do pedido ainda não é conferido com os itens e não há limite de envios (precisa de servidor; veja o PLANO).
- O caixa ainda consegue ler o custo direto no banco, mas não na tela (veja o PLANO).
- Há dois nomes: o nome no Orbitei e o nome fantasia.
- Decisões do Victor:
  - entrar com o Google continua obrigatório?
  - os títulos em CAIXA ALTA da página inicial ficam?

---

## 09/12/2026 · Fase 1: equipe da loja

- Página **Equipe** (menu Loja → Equipe): loja aberta (nome, link, plano, seu papel) e as pessoas com papel (dono, gerente, caixa).
- Só o dono (e a Ominis) convida por e-mail, troca o papel e remove. O dono não sai nem muda o próprio papel. Até 30 pessoas. Remover pede confirmação com o nome da pessoa.
- Quem não é dono vê a equipe só para leitura.
- Regras: o dono só muda `equipe` e `papeis`; continua na equipe e é o único "dono"; cada pessoa tem um papel; sem e-mail repetido.
- Os papéis ainda não limitam telas: todos da equipe veem tudo da loja.

**Testado**: 11 testes novos (`tests/equipe.test.ts`); no navegador (nuvem de teste), convite de outro@gmail.com como caixa, que entra direto na loja e vê a equipe só para leitura.

---

## 09/12/2026 · Fase 1, parte 1: várias lojas no mesmo sistema

**O que mudou**
- Cada loja tem um link próprio, que também é o "endereço" dela no banco: `lojas/{link}`.
- Nova coleção `acessos/{link}` com o nome da loja, o dono, a equipe, os papéis e o plano (começa em teste).
- Ao entrar com o Google:
  - quem ainda não tem loja vê **Cadastrar sua loja** (nome e link, com o link sugerido sozinho e a prévia `orbitei.com.br/...`);
  - quem tem uma loja entra direto;
  - quem tem várias, ou é da Ominis, escolhe numa lista.
- Na barra lateral aparece a loja aberta, com o botão **Trocar**.
- Se o link já existe, o sistema recusa e sugere outros (`jottav-oficial`, `jottav2`…).
- O aparelho lembra a última loja. Ao trocar de loja, a tela passa a mostrar só os dados da loja nova, sem misturar.
- Os pedidos e o catálogo público agora ficam dentro de cada loja: `lojas/{link}/pedidos` e `lojas/{link}/publico`.
- O catálogo e a página da loja leem a loja pelo link (`/cardapio/?loja=jottav`). O endereço curto `orbitei.com.br/jottav` funciona pelo `404.html`, que leva para o catálogo da loja. `orbitei.com.br/jottav/loja` abre a página da bio.
- Os links e QR codes gerados pelo sistema (Posta Aí, panfleto, cartão) já levam a loja junto.
- **O catálogo não lê mais o banco da Temperei.** O endereço do banco vem do build (`dist/nuvem.js`, gerado com as variáveis `VITE_FB_*`).
- Regras novas do Firestore (`firestore.rules`):
  - cada loja só enxerga a sua parte;
  - a Ominis vê todas;
  - ninguém cadastra um link que já existe nem os endereços do sistema (`admin`, `cardapio`, `entrar`…);
  - o cliente só cria pedido numa loja que existe.
- A publicação no GitHub passa as variáveis do Firebase para o build (`deploy.yml`).

**Testado**
- 412 testes automáticos passando (6 novos sobre lojas, links e caminhos no banco).
- No navegador, com a nuvem de teste:
  - cadastro da loja (link sugerido `jottav-burguer`, salvo na nuvem);
  - link repetido recusado com sugestões;
  - a Ominis vê a lista com todas as lojas e entra na escolhida.

**Falta para ligar de verdade**
1. Criar o projeto Firebase **orbitei**: login Google ligado e banco Firestore criado.
2. Colar `firestore.rules` no Firebase e publicar.
3. Pôr as 6 variáveis `VITE_FB_*` nos segredos do repositório.
4. Repositório `orbitei` no GitHub do Victor, com o Pages ligado.

**Próximos passos da Fase 1**
- Tela para o dono chamar a equipe (e-mail e papel).
- Painel Ominis: lista de lojas com plano, situação e botão "entrar".
- Domínio `orbitei.com.br`.

---

## 09/12/2026 · Começo do Orbitei

- Base: cópia da Temperei (modelo 1, que continua no repositório dela, sem mudanças).
- Marca Orbitei: nome, logo (planeta com anel no lugar do "o"), cores floresta, creme e laranja, fontes Kanit e Poppins.
- Página inicial em `/inicio/`.
- Firebase separado: o Orbitei não usa o projeto da Temperei.
- Sistema de design e desenhos (página inicial, entrar, cardápio do JottaV no escuro e no claro) feitos no Claude.
- JottaV (no GitHub da Samara): correção de segurança do painel mesclada (PR #7). O painel só salva com senha e só nas pastas do cardápio.

### 14/12 — Cartão da loja (link da bio)
- Cartão no padrão da entrada do JottaV: capa na cor da loja, logo grande, cartão centralizado no computador.
- Logo "boiando" (sobe e desce devagar, com sombra que acompanha); desliga para quem pede menos movimento.
- Cores na regra 60-30-10: corpo neutro, cor da loja só na capa e no botão principal; WhatsApp/Instagram neutros com a cor da rede só no ícone; halo da logo na cor da própria capa.
- Catálogo no mesmo padrão: logo boiando, faixa com profundidade, banner sempre na cor principal (claro e escuro), segunda cor só em selo/botão do banner; WhatsApp do topo do empório neutro com ícone verde.
- Setinha ao lado da logo no painel: abre 'Suas lojas' (troca direto) e 'Cadastrar outra loja'.
- Erro corrigido: ao recarregar a página com a sessão guardada, aparece "Abrindo a sua loja…" em vez de piscar a tela de entrar.
- Editar venda já lançada (PDV, lápis na lista do dia): a venda volta para o carrinho, corrige itens, quantidades, descontos, pagamento e cliente; mantém data e hora, acerta o estoque pela diferença e marca "corrigida". Fiado com pagamento já recebido não edita (cancelar e lançar de novo).
- Tela 'Suas lojas' refeita: cartões com a logo de cada loja, a aberta primeiro com selo 'Aberta agora', link real do catálogo e 'Cadastrar outra loja' como cartão.
- Catálogo restaurante: ingredientes legíveis (descrição maior e mais clara no cartão, 3 linhas, 'Ver o que vem'; no produto, lista 'O que vem' em etiquetas).
- Ficha técnica (menu Estoque): ingredientes com o preço pago (custo por kg/L/un, perda no preparo), receita de cada produto (ingredientes e outros produtos, para combos), embalagem; mostra custo, taxas, sobra por venda, % de ingredientes (CMV) contra a meta, preço sugerido e grava o custo no produto. Combos do JottaV montam a ficha sozinhos.
- Vender mais (restaurante, Página da loja): combos juntados por tamanho (Individual, Casal, Família) com escolha do lanche dentro; "Turbine seu lanche" com os adicionais (preço soma e vira linha própria do pedido); sugestão ao adicionar (lanche → batata → bebida, uma vez cada, desligável); frase curta que chama o cliente em cada produto (com "Sugerir"), e campo "O que vem" no produto.
- Site: calculadora de preço grátis (/calculadora/) e planilha de custos com a marca Orbitei para baixar; clientes tirados da página de apresentação.
- Site: galeria 'Veja como fica' com lojas de exemplo inventadas (Brasa & Pão e Raiz), telas do catálogo e do painel; lista do que vem junto ampliada.
- Trocar o link da loja (Minha loja, só o dono): leva produtos, vendas, clientes e página para o link novo; o link antigo redireciona e fica marcado '(link antigo)'. PDV mostra os adicionais do pedido do catálogo.
- /nomedaloja/loja agora abre o cartão da loja (link da bio); a página de entrada fica em /nomedaloja/entrada.

## Produto em reposição (14/12/2026)
- Botão "Acabou / Chegou" em cada produto (lista de Produtos) e caixa no cadastro.
- No catálogo o produto continua aparecendo com "Em reposição", sem botão de pôr no pedido; kits com ele saem até chegar.

## Contador de visitas e prévia de link (15/12/2026)
- Catálogo soma 1 visita por aba, por dia, com a origem (bio, qr, zap, exp, busca, dir, out). Sem cookie, sem dado da pessoa.
- Regra nova `lojas/{loja}/visitas/{dia}`: qualquer um só soma 1; lê a equipe da loja e a Ominis. Precisa publicar as regras no Firebase.
- Site e calculadora com prévia bonita no WhatsApp (imagem inicio/img/compartilhar.jpg).

## Orbi, o ajudante (15/12/2026)
- Mascote Orbi (poses do Gemini, ~15 KB cada) em public/orbi: botão redondo que flutua, caixa com perguntas e respostas fixas (sem IA, sem custo).
- Site e calculadora: perguntas de quem está conhecendo e se apresenta uma vez por visita. Painel: ajuda com busca e link direto para a tela certa; nunca aparece sozinho.
- Respeita "reduzir movimento"; Esc fecha; foco volta para onde estava.

## Identidade Terra com Órbita e limpeza (15/12/2026)
- Logo com letras em Unbounded; Unbounded na marca (site, login, Termos), Figtree no painel e textos; creme trocado por branco quente.
- Responsividade conferida em 136 telas (320 a 1440 px), toques de 40 px no celular; Orbi some no PDV do celular.
- Painel: de ~50 tamanhos de fonte para 8 (escala 12, 13, 14, 16, 18, 22, 28, 32 px); rótulos sem caixa alta; emojis tirados da interface (mensagens de WhatsApp continuam com eles).
- Site: sem etiquetas em caixa alta acima dos títulos.

## Piloto JottaV no catálogo (15/12/2026)
- Catálogo de restaurante com a escala de 8 tamanhos de fonte, faixa do topo sem degradê, botões redondos de 40 px.

## Base no empório e na loja (15/12/2026)
- Catálogo de empório e loja com a mesma escala de fontes, selos sem caixa alta, "Mais vendido" sem emoji, foto que falta em cor lisa, botões de 40 px.

## Visual moderno para empório e carrossel de destaques (15/12/2026)
- Novo estilo "Moderno (loja e empório)": o mesmo visual da hamburgueria, falando de catálogo, com venda por peso. Sem foto, entra a arte do pote na cor do produto (cartões, categorias e destaque).
- Carrossel de destaques nos dois (ofertas, mais vendidos): passa sozinho a cada 5 s, para quando a pessoa mexe, respeita "reduzir movimento"; foto que some num degradê para dentro do cartão.

## Posta Aí v2 (15/12/2026)
- "Usar foto de fundo" reaproveita a foto da arte (não duplica mais) e deixa os textos soltos em branco com sombra.
- Filtros de ideias: só aparecem os que têm ideias, com contagem; novo filtro "A loja"; aviso quando vazio.
- Ideias por segmento: loja de comida não recebe ideias de tempero; datas com textos próprios; novas ideias com os produtos (destaque com foto e "Nosso cardápio").
- Panfleto sem texto fixo da Temperei: usa {frase} (frase da loja) e {entrega}; frase do cupom some sem cupom.
- 4 estilos novos: Foto em degradê, Vitrine limpa, Preço em destaque, Dividido; selo "pílula".
- Produto marcado "acabou" não vira ideia. Sem emoji no lugar da foto.
- Loja sem logo: artes, PDFs, etiquetas e orçamento mostram a inicial da loja nas cores dela, nunca a logo do sistema.

## Painel Ominis com cara própria (15/12/2026)
- Rota /ominis fora do menu das lojas: menu lateral verde próprio (Visão geral, Lojas, Pagamentos, Planos e pacotes), "Voltar para a loja" e Sair.
- Visão geral: receita prevista e recebida com variação do mês passado, gráfico previsto x recebido (6 meses, mês atual em laranja, dica ao tocar), anel de "pagando em dia", lista "Precisa de você" e visitas por loja.
- Lojas em tabela (vira cartões no celular) com ficha que abre na linha. Pagamentos em quatro grupos com botão "Recebi".
- Cores do Orbitei fixas no painel (não pegam as cores da loja aberta). Orbi escondido no painel.
- Painel Ominis abre direto em /ominis (sem cair numa loja); escolha de lojas com 'Abrir o painel da Ominis' e 'Sair e entrar com outra conta'; conta que não é Ominis vê aviso com botão de sair.

## Raio-X das lojas e links de senha (15/12/2026)
- Painel Ominis → Lojas → Abrir: vendas dos 30 dias (com comparação), número de vendas e ticket médio, frequência (dias com venda), pedidos do catálogo, visitas e conversão, barras por dia. Só números somados, nada de clientes.
- Coluna "Uso do sistema": Usando (até 3 dias), Esfriando (até 14), Parada, Sem uso ainda. Lojas paradas e sem uso entram em "Precisa de você".
- Senhas (grátis, pelo Firebase): botão "Mandar link de senha para o dono" no painel; em Equipe, o dono manda "Link de senha" para cada pessoa e tem "Trocar minha senha".

## Painel Ominis: extras (15/12/2026)
- Entradas e saídas do mês: lojas novas, viraram pagantes, saíram, % de cancelamento e receita (antigas, novas, perdida). Pausar uma loja marca a saída na ficha.
- Lojas demo sem nuvem: cardapio/?demo=restaurante e ?demo=emporio (pedido não é enviado; aparece o aviso de demonstração).
- Baixar a lista de lojas em planilha (CSV para Excel/Google Planilhas).
- Avisos às lojas: a Ominis escreve um aviso (novidade, aviso, manutenção, link e data para sumir) que aparece no topo do sistema de todas as lojas; cada pessoa pode fechar.
- Atendimentos por loja: problema, solução e resolvido (base do manual).
- Cobrar no WhatsApp: abre o WhatsApp da loja com a mensagem pronta (atrasada ou vencendo).
- Equipe → Suporte da Ominis: o dono liga/desliga o acesso da Ominis à loja (regras: função suporte()).
- Caixa marca produto que acabou/chegou (regra soEstoque aceita 'esgotado').
- Regras novas: suporte(loja), avisos/{id}, soEstoque com esgotado, dono pode mudar 'suporte' em acessos.
- Marca: o sistema é Orbitei. Ominis só nos documentos (Termos e Privacidade). Painel virou 'Administração' em /admin (o /ominis antigo leva para lá).
- Acesso e senhas (Administração): mandar link de senha nova para qualquer e-mail, ver em que lojas ele está, passos para caso extremo. Tela própria 'Criar senha nova' (senha + confirmar) e 'E-mail confirmado' para os links do Firebase (modelo de e-mail aponta para o sistema).

## Site, primeiros passos, erros, migração e automação (15/12/2026)
- Site: cardápio e empório de exemplo nos cartões "Para quem é", seção "Dúvidas comuns" (6 perguntas) no menu, botão de WhatsApp do Orbitei que aparece quando ZAP_ORBITEI for preenchido.
- Início da loja: "Primeiros passos" (logo, 5 produtos, 3 fotos, WhatsApp, horários, Pix, compartilhar link) com barra de progresso; some quando tudo está feito ou ao esconder.
- Erros: Sentry (projeto ominis/orbitei, grátis). O sistema baixa o Sentry só quando dá erro; tela de erro com "Recarregar"; catálogo e página da loja mandam aviso pequeno (public/erros.js). Sem dados pessoais. Máx. 20/5 erros por aba.
- Migração: src/config/ambiente.ts (domínio, site, contatos, DSN, banco), contrato do serviço testado (tests/contratoServico.test.ts) e docs/MIGRACAO.md (domínio, banco, automações, erros).
- Automação (beta): Loja → Automação, webhook com eventos pedido.novo e pedido.situacao, assinatura HMAC-SHA256, botão de teste.
- Saudação usa a parte do e-mail que parece nome ("Victor") quando a conta não tem nome.
- Planos: divisão por jeito de trabalhar (Básico, Médio, Completo com automação); preço de fundador (desconto % e vagas, padrão 30% e 20) e plano anual (paga 10, leva 12), editáveis em Planos e pacotes → Regras; ficha da loja com 'Preço de fundador' e 'Cobrança por mês/ano'; pagamento anual marca 12 meses.

## Tipo de negócio (segmentos) e cores do Orbitei (15/12/2026)
- 17 segmentos (comida, peso e frescos, loja, entrega, outro) em src/core/segmentos.ts: cada um liga só as funções que fazem sentido (balança, lotes, etiquetas, ficha técnica, kits/combos, orçamento…) e dá nome ao menu de ofertas ("Combos e ofertas", "Combinados", "Cestas").
- Minha loja → Tipo de negócio (e "Mostrar todas as funções"). Primeiros passos começa por escolher o tipo. Nada é apagado; as telas escondidas continuam abrindo pelo endereço.
- Administração → Lojas → Abrir → "Ramo e funções": a equipe Orbitei muda o tipo da loja e liga/desliga cada função por cima do ramo (pedido do cliente). Fica em acessos/{loja}.funcoes.
- Administração → Cores do Orbitei: principal, destaque e fundo, com prévia e aviso de leitura; vale na Administração e na tela de entrar (leitura pública em orbitei/marca).
