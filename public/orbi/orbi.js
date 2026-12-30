/* Orbi: ajudante da Orbitei. Respostas fixas (sem IA, sem custo), uma lista para o site e outra para o painel.
   Uso: <script src="…/orbi/orbi.js" data-modo="site|painel" defer></script> */
(function () {
  'use strict';
  if (window.__orbi) return;
  window.__orbi = true;
  var eu = document.currentScript || document.querySelector('script[src*="orbi/orbi.js"]');
  var MODO = (eu && eu.getAttribute('data-modo')) || 'site';
  var BASE = eu ? eu.src.replace(/orbi\.js(\?.*)?$/, '') : 'orbi/';
  var SITE = BASE.replace(/orbi\/$/, '');
  var CALMO = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var SITE_Q = [
    { q: 'Como a Orbitei funciona?', r: 'Você cadastra seus produtos e a Orbitei monta um catálogo com a sua logo e as suas cores. O cliente escolhe pelo celular e o pedido chega no seu WhatsApp. No mesmo lugar você tem caixa, estoque, fiado e relatórios.', l: SITE + 'inicio/#veja', t: 'Ver como fica' },
    { q: 'Quanto custa?', r: 'Não cobramos taxa por pedido. Você começa com um período de teste grátis, sem cartão, e só escolhe um plano depois, se gostar.', l: SITE + 'inicio/#criar', t: 'Criar minha loja' },
    { q: 'Tem fidelidade ou multa?', r: 'Não. Você cancela quando quiser, sem multa, e pode baixar uma cópia completa dos dados da sua loja antes de sair.' },
    { q: 'Serve para o meu negócio?', r: 'Serve para restaurante e lanchonete (com combos e adicionais), para loja comum e para empório que vende por peso, com balança e etiquetas.', l: SITE + 'inicio/#modos', t: 'Ver os três jeitos' },
    { q: 'Preciso entender de computador?', r: 'Não. Tudo funciona no celular, com botões grandes e textos simples. E eu fico por aqui para tirar dúvidas.' },
    { q: 'Meus dados ficam seguros?', r: 'Os dados da loja são seus. Custo e lucro nunca aparecem no catálogo, e seguimos a Lei Geral de Proteção de Dados (LGPD).', l: SITE + 'privacidade/', t: 'Ler a Política de privacidade' },
    { q: 'Quanto devo cobrar pelos meus produtos?', r: 'Use a nossa calculadora de preço, grátis e sem cadastro. Também tem uma planilha de custos para baixar.', l: SITE + 'calculadora/', t: 'Abrir a calculadora' },
  ];
  var PAINEL_Q = [
    { q: 'Um produto acabou. Como aviso no catálogo?', r: 'Em Produtos, toque em "Acabou" ao lado do produto. Ele continua no catálogo como "Em reposição", sem poder ser pedido. Quando chegar, toque em "Chegou".', l: '#/produtos', t: 'Abrir Produtos' },
    { q: 'Chegou mercadoria. Como lanço?', r: 'Em Custos e estoque, Compras e notas, você lança o que chegou, com ou sem nota. O estoque soma sozinho e o custo de cada produto é atualizado.', l: '#/lotes', t: 'Abrir Lotes de compra' },
    { q: 'Como registro uma venda no balcão?', r: 'Abra Vendas, toque nos produtos, escolha a forma de pagamento e finalize. O estoque baixa sozinho.', l: '#/vendas', t: 'Abrir o PDV' },
    { q: 'Lancei uma venda errada. Como corrijo?', r: 'Em Vendas, na aba "Vendas do dia", toque no lápis da venda. Ajuste e toque em "Salvar correção".', l: '#/vendas', t: 'Abrir o PDV' },
    { q: 'Chegou um pedido pelo catálogo. E agora?', r: 'Em Pedidos você vê tudo o que chegou. Entregou? Toque em "Entregue": a venda entra sozinha e o estoque baixa. Para mudar algo antes, use "Mudar no PDV".', l: '#/pedidos', t: 'Abrir Pedidos' },
    { q: 'Como mudo a logo, as cores ou o que aparece no catálogo?', r: 'Em Divulgar, Página da loja, você escolhe o tema e o que aparece no catálogo, com a prévia ao lado. A logo e as cores do painel ficam em Ajustes, Minha loja.', l: '#/pagina', t: 'Abrir Página da loja' },
    { q: 'Como faço uma promoção ou um kit?', r: 'No menu do cardápio, em combos, kits e ofertas, você monta combos e cria cupons. Para um destaque no topo do catálogo, use Página da loja, em Destaques da casa.', l: '#/kits', t: 'Abrir combos, kits e ofertas' },
    { q: 'Como imprimo os pedidos sozinho?', r: 'Em Pedidos, abra a Tela da cozinha e toque em Impressora. Escolha o papel, faça o teste e ligue "Imprimir cada pedido". Para não confirmar toda vez no computador: crie um atalho do Chrome, abra Propriedades, e no fim do campo Destino escreva um espaço e --kiosk-printing. Feche o Chrome todo e abra por esse atalho.', l: '#/cozinha', t: 'Abrir a cozinha' },
    { q: 'Vendi pelo iFood ou outro app. Onde lanço?', r: 'No PDV, na aba iFood e outros. Escolha o app, toque nos lanches que saíram, confira o preço de lá e diga como pagaram. A comissão já sai descontada nos relatórios.', l: '#/vendas?aba=apps', t: 'Abrir iFood e outros' },
    { q: 'Como anoto o que gastei em compras?', r: 'No PDV, em Vendas do dia, toque em Pôr compra. Pode ser só o total, item por item ou com a foto da nota. O dia mostra quanto faturou, investiu e ficou. Só dono e gerente veem.', l: '#/vendas?aba=dia&compra=nova', t: 'Pôr uma compra' },
    { q: 'Onde coloco a chave Pix?', r: 'Em Ajustes, Minha loja. Ela vale no PDV, no cardápio do cliente, nas placas e nos orçamentos. Só o dono muda.', l: '#/loja?ir=pix', t: 'Abrir a chave Pix' },
    { q: 'Como mudo a taxa de entrega e os horários?', r: 'Em Divulgar, Página da loja, na aba "Pedido e entrega".', l: '#/pagina?aba=pedido', t: 'Abrir Pedido e entrega' },
    { q: 'Como mudo a ordem do cardápio?', r: 'No menu do cardápio, em Categorias e ordem. Arraste as categorias e os itens: a ordem vale no catálogo e no PDV.', l: '#/categorias', t: 'Abrir Categorias e ordem' },
    { q: 'Não acho uma função. E agora?', r: 'Toque em "Buscar no sistema", no alto do menu, e escreva o que quer fazer. Se a função estiver desligada, ligue em Ajustes, Funções da loja.', l: '#/funcoes', t: 'Abrir Funções da loja' },
    { q: 'Quanto lucro tenho em cada produto?', r: 'Em Ficha técnica você coloca os ingredientes e vê o custo, o lucro e o preço sugerido. Em Precificação você ajusta a margem da loja.', l: '#/ficha', t: 'Abrir Ficha técnica' },
    { q: 'Como controlo o fiado?', r: 'Em Contas e fiado você vê quem deve, quanto e desde quando, e registra os pagamentos.', l: '#/contas', t: 'Abrir Contas e fiado' },
    { q: 'Como coloco alguém da equipe?', r: 'Em Equipe você convida pelo e-mail e escolhe o papel: gerente ou caixa. O caixa só vende; não vê custos.', l: '#/equipe', t: 'Abrir Equipe' },
    { q: 'Como troco o link da minha loja?', r: 'A troca é feita pelo suporte do Orbitei, para nada se perder no caminho. Em Minha loja você vê o link de hoje.', l: '#/loja', t: 'Abrir Minha loja' },
    { q: 'Como guardo uma cópia de segurança?', r: 'No menu, toque em "Backup (.txt)". O arquivo tem tudo da loja. Guarde num lugar seguro e não compartilhe, porque ele tem seus custos.' },
    { q: 'Como dou desconto por fidelidade?', r: 'Em Clientes você liga o cartão fidelidade e define quantas compras dão o prêmio.', l: '#/clientes', t: 'Abrir Clientes' },
  ];
  var Q = MODO === 'painel' ? PAINEL_Q : SITE_Q;

  var css = document.createElement('link');
  css.rel = 'stylesheet'; css.href = BASE + 'orbi.css';
  document.head.appendChild(css);

  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      if (k === 'text') e.textContent = attrs[k];
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]);
      else e.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach(function (c) { if (c) e.appendChild(c); });
    return e;
  }
  var raiz = el('div', { class: 'orbi', 'data-modo': MODO });
  var foto = el('img', { src: BASE + 'rosto.webp', alt: '', width: '60', height: '60' });
  var bt = el('button', { class: 'orbi-bt', type: 'button', 'aria-label': 'Abrir a ajuda do Orbi', 'aria-expanded': 'false' }, [foto]);
  raiz.appendChild(bt);
  var caixa = null, balao = null, voltarFoco = null;

  function pose(nome) { var i = caixa && caixa.querySelector('.orbi-topo img'); if (i) i.src = BASE + nome + '.webp'; }

  function pe(mostra) { var p = caixa.querySelector('.orbi-pe'); if (p) p.hidden = !mostra; }
  function lista(filtro) {
    pe(true);
    var corpo = caixa.querySelector('.orbi-corpo');
    corpo.textContent = '';
    if (MODO === 'painel') {
      var busca = el('input', { class: 'orbi-busca', type: 'search', placeholder: 'Ex.: fiado, promoção, estoque', 'aria-label': 'Buscar na ajuda' });
      busca.value = filtro || '';
      busca.addEventListener('input', function () { lista(busca.value); var b = caixa.querySelector('.orbi-busca'); b.focus(); b.setSelectionRange(b.value.length, b.value.length); });
      corpo.appendChild(busca);
    } else {
      corpo.appendChild(el('p', { text: 'Oi! Eu sou o Orbi. Escolha uma pergunta:' }));
    }
    var t = norm(filtro || '');
    var achou = Q.filter(function (x) { return !t || norm(x.q + ' ' + x.r).indexOf(t) >= 0; });
    achou.forEach(function (x) {
      corpo.appendChild(el('button', { class: 'orbi-q', type: 'button', text: x.q, onclick: function () { resposta(x, filtro); } }));
    });
    if (!achou.length) corpo.appendChild(el('p', { class: 'orbi-vazio', text: 'Não achei nada com essa palavra. Tente outra, como "venda", "estoque" ou "catálogo".' }));
    pose(achou.length ? 'acenando' : 'pensando');
  }
  function resposta(x, filtro) {
    pe(!x.l);
    var corpo = caixa.querySelector('.orbi-corpo');
    corpo.textContent = '';
    var volta = el('button', { class: 'orbi-volta', type: 'button', text: '‹ Outras perguntas', onclick: function () { lista(filtro); } });
    var kids = [el('h3', { text: x.q }), el('p', { text: x.r })];
    if (x.l) kids.push(el('a', { class: 'orbi-acao', href: x.l, text: x.t || 'Abrir', onclick: function () { fechar(); } }));
    corpo.appendChild(volta);
    corpo.appendChild(el('div', { class: 'orbi-resp', 'aria-live': 'polite' }, kids));
    pose(x.l && x.l.indexOf('#/') === 0 ? 'apontando' : 'explicando');
    volta.focus();
  }
  function norm(s) { return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }

  function abrir() {
    if (balao) { balao.remove(); balao = null; }
    voltarFoco = document.activeElement;
    caixa = el('div', { class: 'orbi-caixa', role: 'dialog', 'aria-label': 'Ajuda do Orbi' }, [
      el('div', { class: 'orbi-topo' }, [
        el('img', { src: BASE + 'acenando.webp', alt: '', width: '92', height: '92' }),
        el('div', null, [el('strong', { text: 'Orbi' }), el('span', { text: MODO === 'painel' ? 'Ajuda do sistema' : 'Tira-dúvidas da Orbitei' })]),
      ]),
      el('button', { class: 'orbi-fechar', type: 'button', 'aria-label': 'Fechar a ajuda', text: '×', onclick: fechar }),
      el('div', { class: 'orbi-corpo' }),
      MODO === 'site' ? el('div', { class: 'orbi-pe' }, [el('a', { class: 'orbi-acao', href: SITE + 'inicio/#criar', text: 'Criar minha loja', onclick: fechar })]) : null,
    ]);
    raiz.insertBefore(caixa, bt);
    raiz.classList.add('aberto');
    bt.setAttribute('aria-expanded', 'true');
    lista('');
    var p = caixa.querySelector('.orbi-busca, .orbi-q'); if (p) p.focus();
    try { sessionStorage.setItem('orbi-visto', '1'); } catch (e) { /* ok */ }
  }
  function fechar() {
    if (!caixa) return;
    caixa.remove(); caixa = null;
    raiz.classList.remove('aberto');
    bt.setAttribute('aria-expanded', 'false');
    if (voltarFoco && voltarFoco.focus && document.contains(voltarFoco)) voltarFoco.focus(); else bt.focus();
  }
  bt.addEventListener('click', function () { if (caixa) fechar(); else abrir(); });
  // no painel o Orbi não fica por cima da tela: quem chama é o item "Ajuda" do menu
  if (MODO === 'painel') { bt.hidden = true; window.abrirOrbi = function () { setTimeout(function () { if (!caixa) abrir(); }, 0); }; }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && caixa) fechar(); });
  document.addEventListener('click', function (e) { if (caixa && (e.composedPath ? e.composedPath() : [e.target]).indexOf(raiz) < 0) fechar(); });

  // no site, o Orbi se apresenta uma vez por visita, depois de um tempo (nunca no painel: lá ele só aparece quando chamado)
  if (MODO === 'site') {
    var visto = false; try { visto = !!sessionStorage.getItem('orbi-visto'); } catch (e) { /* ok */ }
    if (!visto) setTimeout(function () {
      if (caixa || balao) return;
      balao = el('div', { class: 'orbi-balao', role: 'status' }, [
        el('p', { text: 'Oi! Eu sou o Orbi. Quer ajuda para começar?', onclick: abrir }),
        el('button', { type: 'button', 'aria-label': 'Dispensar', text: '×', onclick: function () { balao.remove(); balao = null; try { sessionStorage.setItem('orbi-visto', '1'); } catch (e) { /* ok */ } } }),
      ]);
      raiz.insertBefore(balao, bt);
    }, CALMO ? 4000 : 9000);
  }

  function lugar() {
    var esconde = MODO === 'painel' && /^#\/(admin|ominis)/.test(location.hash);
    raiz.hidden = esconde; if (esconde) fechar();
  }
  window.addEventListener('hashchange', lugar);
  window.addEventListener('resize', lugar);
  lugar();
  function por() { document.body.appendChild(raiz); }
  if (document.body) por(); else document.addEventListener('DOMContentLoaded', por);
})();
