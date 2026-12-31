/* Orbi: tira-dúvidas do Orbitei. Respostas escritas por nós (sem IA, sem custo). Dois canais que não se misturam:
   data-modo="site"   -> VENDAS (vendas.js), no site, para quem ainda não é cliente
   data-modo="painel" -> SUPORTE (suporte.js), dentro do sistema, só para o lojista
   Regras: responde só o que está escrito; não sabendo, diz que não sabe e passa para uma pessoa; nunca pede senha, cartão ou documento;
   não promete desconto nem prazo; não fala de outros sistemas; nada do que a pessoa escreve é guardado.
   Uso: <script src="…/orbi/orbi.js" data-modo="site|painel" defer></script> */
(function () {
  'use strict';
  var EMAIL = 'suporteorbitei.19@gmail.com';

  // ---------- busca e regras (puras: testadas em tests/orbi.test.ts) ----------
  function norm(s) { return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  var VAZIAS = ' a o as os um uma uns umas de da do das dos em no na nos nas para pra pro por com sem e ou que qual quais como quando onde quem eu me meu minha meus minhas voce voces vc seu sua se ele ela isso esse essa este esta aqui la ai ja so mais muito tem ter tenho ser sao foi vai vou quero queria preciso pode posso consigo faz faco fazer funciona orbitei sistema colocar coloco coloca por ponho mudar mudo muda troco trocar abrir abro usar uso ver vejo oi ola bom boa dia tarde noite obrigado favor ';
  function raizes(s) {
    return norm(s).replace(/[^a-z0-9]+/g, ' ').split(' ').filter(function (p) { return p.length > 1 && VAZIAS.indexOf(' ' + p + ' ') < 0; })
      .map(function (p) { return p.length > 5 ? p.slice(0, 5) : p.replace(/s$/, ''); });
  }
  function achar(texto, itens) {
    var alvo = norm(texto).replace(/[^a-z0-9]+/g, ' ').trim();
    for (var i = 0; i < itens.length; i++) if (norm(itens[i].q).replace(/[^a-z0-9]+/g, ' ').trim() === alvo) return { certo: itens[i], perto: [] };
    var ps = raizes(texto).filter(function (p, n, t) { return t.indexOf(p) === n; });
    if (!ps.length) return { certo: null, perto: [] };
    var notas = itens.map(function (x) {
      var q = raizes(x.q), k = raizes(x.k || ''), n = 0, bate = 0;
      ps.forEach(function (p) { if (q.indexOf(p) >= 0) { n += 3; bate++; } else if (k.indexOf(p) >= 0) { n += 2; bate++; } });
      return { x: x, n: n, parte: bate / ps.length };
    }).filter(function (r) { return r.n > 0; }).sort(function (a, b) { return b.n - a.n || b.parte - a.parte; });
    var top = notas[0];
    var certo = top && top.parte >= 0.5 && (!notas[1] || top.n > notas[1].n) ? top.x : null;
    return { certo: certo, perto: notas.filter(function (r) { return r.x !== certo && r.n >= (certo ? top.n * 0.6 : 2); }).slice(0, certo ? 2 : 3).map(function (r) { return r.x; }) };
  }
  /** O que vem antes de qualquer busca: segurança e assuntos que só uma pessoa resolve. */
  function regra(texto, modo) {
    var t = norm(texto), n = texto.replace(/[\s.\-/]/g, '');
    if (/\d{11,}/.test(n) || /(minha senha (e|é|eh)|cvv|codigo de seguranca|numero do (meu )?cartao)/.test(t)) return { r: 'Por segurança, não escreva senha, cartão nem documento aqui. Eu não preciso deles, e ninguém do Orbitei vai pedir. Me conte só a dúvida.' };
    if (/\b(humano|atendente|pessoa de verdade|falar com alguem|falar com uma pessoa|telefone de voces)\b/.test(t)) return { r: 'Claro. Escreva para nós e uma pessoa responde.', p: 1 };
    if (/(procon|processo|advogad|justica|reclamacao|vazamento)/.test(t)) return { r: 'Esse assunto precisa de uma pessoa. Escreva com os detalhes para respondermos com cuidado.', p: 1 };
    if (/(desconto|negociar|faz por menos|mais barato|parceria|revenda|patrocin)/.test(t) && !/(anual|ano\b|cupom|cliente|fidelidade)/.test(t)) return { r: modo === 'painel' ? 'Eu não posso combinar valores. Escreva para o suporte e uma pessoa responde.' : 'Eu não posso combinar valores. O desconto que existe para todos é o do plano anual: paga 10 meses e usa 12. Para outro combinado, escreva para vendas.', p: 1 };
    if (/(meu pedido|minha entrega|meu lanche|minha comida).*(chegou|atras|demor|errad|cade|nao veio)|cade (o )?meu (pedido|lanche)/.test(t)) return { r: 'O Orbitei é só o sistema. Quem cuida do seu pedido é a loja: abra o cardápio dela e toque no WhatsApp.' };
    return null;
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = { achar: achar, regra: regra }; return; }

  if (window.__orbi) return;
  window.__orbi = true;
  var eu = document.currentScript || document.querySelector('script[src*="orbi/orbi.js"]');
  var MODO = (eu && eu.getAttribute('data-modo')) === 'painel' ? 'painel' : 'site';
  var BASE = eu ? eu.src.replace(/orbi\.js(\?.*)?$/, '') : 'orbi/';
  var CRIAR = (eu && eu.getAttribute('data-criar')) || BASE.replace(/orbi\/$/, '');
  var B = null, zap = '';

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
  function icone(d, t) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', t || 22); s.setAttribute('height', t || 22); s.setAttribute('aria-hidden', 'true'); s.setAttribute('fill', 'currentColor');
    p.setAttribute('d', d); s.appendChild(p); return s;
  }
  var ZAP = 'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z';

  var raiz = el('div', { class: 'orbi', 'data-modo': MODO });
  var bt = el('button', { class: 'orbi-bt', type: 'button', 'aria-expanded': 'false', 'aria-label': 'Dúvidas? Abrir o tira-dúvidas' }, [el('img', { src: BASE + 'rosto.webp', alt: '', width: '48', height: '48' }), el('span', { text: 'Dúvidas?' })]);
  raiz.appendChild(bt);
  var caixa = null, corpo = null, campo = null, voltarFoco = null, ultima = '';

  // O WhatsApp de cada canal vem da Administração. Desligado = não aparece.
  window.orbiCanais = function (c) { zap = String((c && c[MODO === 'painel' ? 'suporte' : 'vendas']) || '').replace(/\D/g, ''); if (zap && zap.length <= 11) zap = '55' + zap; flutua(); };
  if (window.ORBI_CANAIS) window.orbiCanais(window.ORBI_CANAIS);
  function flutua() {
    var a = raiz.querySelector('.orbi-zap-bt');
    if (a) a.remove();
    if (!zap || MODO !== 'site') return;
    raiz.insertBefore(el('a', { class: 'orbi-zap-bt', href: linkZap(''), target: '_blank', rel: 'noopener', 'aria-label': 'Conversar no WhatsApp' }, [icone(ZAP, 30)]), bt);
  }
  function recado() {
    var loja = window.ORBI_LOJA ? 'Loja: ' + window.ORBI_LOJA + '\n' : '';
    return (MODO === 'painel' ? 'Oi! Preciso de ajuda com o sistema.\n' : 'Oi! Quero saber mais sobre o Orbitei.\n') + loja + (ultima ? 'Minha dúvida: ' + ultima + '\n' : '');
  }
  function linkZap() { return 'https://wa.me/' + zap + '?text=' + encodeURIComponent(recado()); }
  function linkEmail() { return 'mailto:' + EMAIL + '?subject=' + encodeURIComponent(B.assunto + (window.ORBI_LOJA ? ' (' + window.ORBI_LOJA + ')' : '')) + '&body=' + encodeURIComponent(recado()); }

  function pessoa() {
    var copia = el('button', { type: 'button', class: 'orbi-copia', text: EMAIL, 'aria-label': 'Copiar o e-mail ' + EMAIL, onclick: function () {
      if (navigator.clipboard) navigator.clipboard.writeText(EMAIL).then(function () { copia.textContent = 'E-mail copiado'; setTimeout(function () { copia.textContent = EMAIL; }, 1800); });
    } });
    return el('div', { class: 'orbi-pessoa' }, [
      zap ? el('a', { class: 'orbi-zap', href: linkZap(), target: '_blank', rel: 'noopener' }, [icone(ZAP, 20), el('span', { text: 'Conversar no WhatsApp' })]) : null,
      el('a', { class: 'orbi-acao', href: linkEmail(), text: 'Escrever um e-mail' }), copia,
    ]);
  }
  function fala(de, kids) { var b = el('div', { class: 'orbi-fala ' + de }, kids); corpo.appendChild(b); return b; }
  function chips(lista, titulo) {
    if (!lista.length) return;
    var c = el('div', { class: 'orbi-chips' }, [titulo ? el('p', { text: titulo }) : null]);
    lista.forEach(function (q) { c.appendChild(el('button', { type: 'button', class: 'orbi-q', text: q, onclick: function () { pergunta(q); } })); });
    corpo.appendChild(c);
  }
  function mostra(x) {
    var k = [el('p', { text: x.r })];
    if (x.a === 'criar') k.push(el('a', { class: 'orbi-acao', href: CRIAR, text: 'Criar minha loja' }));
    if (x.l) { var fora = /^https/.test(x.l); if (MODO === 'site' && x.l[0] === '#' && !document.querySelector(x.l)) x.l = BASE.replace(/orbi\/$/, 'inicio/') + x.l; k.push(el('a', fora ? { class: 'orbi-acao', href: x.l, text: x.t, target: '_blank', rel: 'noopener' } : { class: 'orbi-acao', href: x.l, text: x.t, onclick: function () { fechar(true); } })); }
    if (x.p) k.push(pessoa());
    fala('orbi-ele', k);
  }
  function pergunta(texto) {
    texto = String(texto).trim().slice(0, 240);
    if (!texto) return;
    var r = regra(texto, MODO), a = null;
    // o que parece senha, cartão ou documento some da tela e não vai no recado
    fala('orbi-eu', [el('p', { text: r && /Por segurança/.test(r.r) ? '(mensagem apagada)' : texto })]);
    if (!(r && /Por segurança/.test(r.r))) ultima = texto;
    if (r) mostra(r);
    else {
      a = achar(texto, B.itens);
      if (a.certo) { mostra(a.certo); chips(a.perto.map(function (x) { return x.q; }), 'Veja também'); }
      else if (a.perto.length) { fala('orbi-ele', [el('p', { text: 'Não tenho certeza. É uma destas?' })]); chips(a.perto.map(function (x) { return x.q; })); corpo.appendChild(el('button', { type: 'button', class: 'orbi-volta', text: 'Nenhuma destas', onclick: function (e) { e.target.remove(); naoSei(); } })); }
      else naoSei();
    }
    var eus = corpo.querySelectorAll('.orbi-eu'), u = eus[eus.length - 1];
    corpo.scrollTop = u.offsetTop - 12;
  }
  function naoSei() { fala('orbi-ele', [el('p', { text: 'Isso eu não sei responder, e prefiro não chutar. Escreva para nós e uma pessoa responde.' }), pessoa()]); corpo.scrollTop = corpo.scrollHeight; }
  function comeco() {
    corpo.textContent = '';
    fala('orbi-ele', [el('p', { text: B.oi })]);
    chips(B.chips);
    corpo.appendChild(el('button', { type: 'button', class: 'orbi-volta', text: 'Ver todos os assuntos', onclick: function (e) { e.target.remove(); chips(B.itens.map(function (x) { return x.q; }).filter(function (q) { return B.chips.indexOf(q) < 0; })); } }));
  }
  function monta() {
    corpo = el('div', { class: 'orbi-corpo', role: 'log', 'aria-live': 'polite' });
    campo = el('input', { type: 'text', maxlength: '240', placeholder: 'Escreva a sua dúvida', 'aria-label': 'Escreva a sua dúvida', autocomplete: 'off', enterkeyhint: 'send' });
    var forma = el('form', { class: 'orbi-forma', onsubmit: function (e) { e.preventDefault(); var t = campo.value; campo.value = ''; pergunta(t); } }, [campo, el('button', { type: 'submit', 'aria-label': 'Enviar' }, [icone('M3.4 20.4 21 12 3.4 3.6 3.4 10.1 15 12 3.4 13.9z')])]);
    caixa = el('div', { class: 'orbi-caixa', role: 'dialog', 'aria-label': B.nome }, [
      el('div', { class: 'orbi-topo' }, [el('img', { src: BASE + 'rosto.webp', alt: '', width: '44', height: '44' }), el('div', null, [el('strong', { text: B.nome }), el('span', { text: 'Resposta automática' })]),
        el('button', { class: 'orbi-fechar', type: 'button', 'aria-label': 'Fechar', text: '×', onclick: function () { fechar(); } })]),
      corpo, forma,
      el('div', { class: 'orbi-pe' }, [el('button', { type: 'button', text: B.contato, onclick: function () { fala('orbi-ele', [el('p', { text: 'Escreva para nós e uma pessoa responde.' }), pessoa()]); corpo.scrollTop = corpo.scrollHeight; } }), el('span', { text: 'Não escreva senha nem cartão.' })]),
    ]);
    comeco();
  }
  function comBase(f) {
    if (B) return f();
    var s = document.createElement('script');
    s.src = BASE + (MODO === 'painel' ? 'suporte.js' : 'vendas.js');
    s.onload = function () { B = window.ORBI_BASE; f(); };
    document.head.appendChild(s);
  }
  function abrir() {
    voltarFoco = document.activeElement;
    comBase(function () {
      if (!caixa) monta();
      if (!caixa.parentNode) raiz.insertBefore(caixa, bt);
      raiz.classList.add('aberto');
      bt.setAttribute('aria-expanded', 'true');
      if (window.matchMedia('(min-width: 700px)').matches) campo.focus(); else caixa.querySelector('.orbi-fechar').focus();
    });
  }
  function aberta() { return !!(caixa && caixa.parentNode); }
  function fechar(semFoco) {
    if (!aberta()) return;
    caixa.remove();
    raiz.classList.remove('aberto');
    bt.setAttribute('aria-expanded', 'false');
    if (!semFoco) { if (voltarFoco && voltarFoco.focus && document.contains(voltarFoco) && voltarFoco !== document.body) voltarFoco.focus(); else bt.focus(); }
  }
  bt.addEventListener('click', function () { if (aberta()) fechar(); else abrir(); });
  // no painel ela não fica por cima da tela: quem chama é o item "Ajuda" do menu
  if (MODO === 'painel') bt.hidden = true;
  window.abrirOrbi = function () { setTimeout(function () { if (!aberta()) abrir(); }, 0); };
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && aberta()) fechar(); });
  document.addEventListener('click', function (e) { var c = e.composedPath ? e.composedPath() : [e.target]; if (aberta() && MODO === 'painel' && c.indexOf(raiz) < 0 && document.contains(e.target)) fechar(true); });

  function lugar() {
    var esconde = MODO === 'painel' && /^#\/(admin|ominis)/.test(location.hash);
    raiz.hidden = esconde; if (esconde) fechar(true);
  }
  window.addEventListener('hashchange', lugar);
  lugar();
  // no site, o número do WhatsApp de vendas vem do banco (leitura pública); sem ele ou sem internet, fica só o e-mail
  var N = window.ORBITEI;
  if (MODO === 'site' && N && N.projeto) fetch('https://firestore.googleapis.com/v1/projects/' + N.projeto + '/databases/(default)/documents/orbitei/canais' + (N.chave ? '?key=' + N.chave : ''))
    .then(function (r) { return r.ok ? r.json() : null; }).then(function (d) { var f = d && d.fields; if (f && f.vendas) window.orbiCanais({ vendas: f.vendas.stringValue }); }).catch(function () { /* fica o e-mail */ });
  function por() { document.body.appendChild(raiz); }
  if (document.body) por(); else document.addEventListener('DOMContentLoaded', por);
})();
