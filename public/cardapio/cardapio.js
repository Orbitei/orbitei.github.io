/* Página pública do catálogo. Não conhece o sistema de precificação: só lê o catálogo publicado (nome, categoria e preço). */
(function () {
  'use strict';
  var L = window.CardapioLib;
  var app = document.getElementById('app');
  var params = new URLSearchParams(location.search);
  var PREVIEW = params.get('preview') === '1';
  // demonstração (site e painel da Ominis): catálogo de exemplo, sem nuvem e sem mandar pedido
  var DEMO = /^(restaurante|emporio)$/.test(params.get('demo') || '') ? params.get('demo') : '';
  var ORIGEM = L.normalizarOrigem(params.get('o'));
  // QR do panfleto traz o cupom daquele panfleto (?c=VIZ7K3P): já fica guardado para o pedido
  var CUPOM_URL = L.limparCodigo(params.get('c'));
  var DESTAQUES = { 'Ofertas': 1, 'Mais vendidos': 1, 'Chegou agora': 1 };

  var dados = null;
  var carrinho = {}; // chave "i:<id>" -> gramas
  var form = { nome: '', telefone: '', endereco: '', bairro: '', obs: '', modo: '', pagamento: '', troco: '', cupom: '', enviadoEm: 0 };
  var ui = { abertas: {}, busca: '', peso: {}, erro: '', tentou: false, outro: '', cat: '', cupomTxt: '', cupomErro: '', qtdUn: {} };

  // ---------- guarda o pedido neste aparelho por 3 dias (volta igual se o cliente sair e voltar) ----------
  // cada loja tem o seu pedido; nome, WhatsApp e endereço valem em todas (é o mesmo cliente, no mesmo aparelho)
  var GUARDA = 'cardapio-pedido:' + (L.lojaDoLink(location.search) || location.pathname), GUARDA_ANTIGA = 'cardapio-pedido', CLIENTE = 'cardapio-cliente', VALIDADE = 3 * 864e5, ENVIADO_VALE = 2 * 36e5;
  function guardar() {
    // pedido esvaziado = começou de novo: a batata e a bebida podem ser sugeridas outra vez (quem recusou duas vezes continua sem)
    if (!Object.keys(carrinho).length && typeof sugeridos === 'object' && sugeridos) for (var sk in sugeridos) delete sugeridos[sk];
    var s = JSON.stringify({ carrinho: carrinho, form: form, em: Date.now(), visto: retratoDoPedido() });
    try { localStorage.setItem(CLIENTE, JSON.stringify({ nome: form.nome, telefone: form.telefone, endereco: form.endereco })); } catch (e) { /* sem armazenamento: tudo bem */ }
    try { localStorage.setItem(GUARDA, s); } catch (e) { try { sessionStorage.setItem(GUARDA, s); } catch (e2) { /* sem armazenamento: tudo bem */ } }
  }
  function recuperar() {
    var s = null;
    try { s = JSON.parse(localStorage.getItem(GUARDA) || 'null'); } catch (e) { /* ignora */ }
    if (!s) try { s = JSON.parse(sessionStorage.getItem(GUARDA) || 'null'); } catch (e) { /* ignora */ }
    // pedido guardado antes de cada loja ter o seu: só vale aqui se os produtos forem desta loja
    if (!s) try {
      var v = JSON.parse(localStorage.getItem(GUARDA_ANTIGA) || 'null'), ks = v && v.carrinho ? Object.keys(v.carrinho) : [];
      if (v && v.form) try { if (!localStorage.getItem(CLIENTE)) localStorage.setItem(CLIENTE, JSON.stringify({ nome: v.form.nome, telefone: v.form.telefone, endereco: v.form.endereco })); } catch (e) { /* ignora */ }
      if (ks.length && ks.some(function (k) { return mapa[k.split('|a=')[0]] || kitDe(k); })) { s = v; localStorage.removeItem(GUARDA_ANTIGA); }
    } catch (e) { /* ignora */ }
    if (!s || !s.carrinho) {
      try { var c = JSON.parse(localStorage.getItem(CLIENTE) || 'null'); if (c) ['nome', 'telefone', 'endereco'].forEach(function (k) { if (typeof c[k] === 'string' && !form[k]) form[k] = c[k]; }); } catch (e) { /* ignora */ }
      return;
    }
    form = Object.assign(form, s.form || {});
    var velho = s.em && Date.now() - s.em > VALIDADE;
    // pedido já enviado há mais de 2 horas: começa um novo (os dados do cliente continuam)
    var jaFoi = form.enviadoEm && Date.now() - form.enviadoEm > ENVIADO_VALE;
    if (velho || jaFoi) { form.enviadoEm = 0; guardar(); return; }
    carrinho = s.carrinho; vistoAntes = s.visto || null;
  }

  // ---------- utilidades de tela ----------
  // endereço que vem dos dados da loja só vale se for de site, telefone, e-mail ou desta página (nunca javascript:)
  function linkSeguro(u) {
    var t = String(u).replace(/[\u0000-\u0020]/g, '');
    return /^(https?:|tel:|mailto:|whatsapp:|pote:|blob:|data:image\/|#|\?|\.{0,2}\/)/i.test(t) || !/^[^\/?#]*:/.test(t);
  }
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      if (attrs[k] == null || attrs[k] === false) continue;
      if ((k === 'href' || k === 'src') && typeof attrs[k] === 'string' && !linkSeguro(attrs[k])) continue;
      if (k === 'class') el.className = attrs[k];
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), attrs[k]);
      else if (k === 'text') el.textContent = attrs[k];
      else if (k === 'src' && typeof attrs[k] === 'string' && attrs[k].indexOf('pote:') === 0) imgPote(el, attrs[k].slice(5));
      else if (k === 'src' && typeof attrs[k] === 'string' && FOTOG[attrs[k]]) { el.setAttribute('src', attrs[k]); imgFotoG(el, FOTOG[attrs[k]]); }
      else el.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
    }
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c == null || c === false) continue;
      el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    }
    return el;
  }
  var ICONES = {
    menu: '<path d="M5 6h14M5 12h14M5 18h9"/>',
    instagram: '<rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="3.6"/><path d="M16.8 7.2h.01"/>',
    facebook: '<path d="M14 8h3V4h-3a4 4 0 00-4 4v3H7v4h3v6h4v-6h3l1-4h-4V8.5A.5.5 0 0114 8z"/>',
    whatsapp: '<path d="M4 20l1.3-4.2A8 8 0 1112 20a8 8 0 01-3.9-1z"/><path d="M9 9c0 3 3 6 6 6l1-1.5-2-1-1 .7c-.8-.4-1.6-1.2-2-2l.7-1-1-2z"/>',
    voltar: '<path d="M15 6l-6 6 6 6"/>',
    cesta: '<path d="M4 9h16l-1.5 10h-13zM8 9l3-5M16 9l-3-5"/>',
    relogio: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5v4.8l3 1.9"/>',
    maps: '<path d="M12 21s-6-5.5-6-11a6 6 0 0112 0c0 5.5-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/>',
    ifood: '<path d="M5 8h14l-1 12H6zM9 8V6a3 3 0 016 0v2"/>',
    site: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.5 3.5 5.5 3.5 8.5s-1 6-3.5 8.5c-2.5-2.5-3.5-5.5-3.5-8.5s1-6 3.5-8.5z"/>',
    telefone: '<path d="M6.5 3.5h3l1.5 4-2 1.3a10 10 0 005.2 5.2l1.3-2 4 1.5v3a2 2 0 01-2.2 2A16 16 0 014.5 5.7a2 2 0 012-2.2z"/>',
    busca: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
    mais: '<path d="M12 5v14M5 12h14"/>',
    menos: '<path d="M5 12h14"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    moto: '<circle cx="6" cy="17" r="3"/><circle cx="18" cy="17" r="3"/><path d="M9 17h6l-3-7h4l2 7M12 10l-2-3H7"/>',
    loja: '<path d="M4 10l1.5-5h13L20 10M4 10v10h16V10M4 10c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3"/><path d="M10 20v-5h4v5"/>',
    copiar: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 00-1-1H5a1 1 0 00-1 1v10a1 1 0 001 1h3"/>',
    check: '<path d="M5 12l4.5 4.5L19 7"/>',
    tag: '<path d="M3.5 12.5V4.5a1 1 0 011-1h8l8 8-9 9z"/><circle cx="8" cy="8" r="1.4"/>',
    casa: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
    grade: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
    cartao: '<rect x="3" y="6" width="18" height="12" rx="2.5"/><path d="M3 10h18M7 15h4"/>',
    pessoa: '<circle cx="12" cy="8" r="3.6"/><path d="M5 20c.8-3.6 3.6-5.6 7-5.6s6.2 2 7 5.6"/>',
  };
  function icone(nome, tam) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('width', String(tam || 22)); s.setAttribute('height', String(tam || 22)); s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.9');
    s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true');
    s.innerHTML = ICONES[nome] || ''; // textos fixos do próprio arquivo, nunca dados do catálogo
    return s;
  }
  function avisar(texto, ms) {
    var t = document.getElementById('aviso');
    if (!t) { t = h('div', { id: 'aviso', class: 'aviso-flutuante', role: 'status' }); document.body.appendChild(t); }
    t.textContent = texto; t.classList.add('on');
    clearTimeout(avisar.t); avisar.t = setTimeout(function () { t.classList.remove('on'); }, ms || 2200);
  }

  // ---------- cores vindas da loja ----------
  function rgb(hex) { var m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return null; var n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function toHex(c) { return '#' + c.map(function (v) { return Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'); }).join(''); }
  function mistura(c, alvo, t) { return c.map(function (v, i) { return v + (alvo[i] - v) * t; }); }
  function lum(c) { var a = c.map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]; }
  function aplicarCores(c) {
    var p = rgb(c && c.p), d = rgb(c && c.d), f = rgb(c && c.f);
    var r = document.documentElement.style;
    if (p) { r.setProperty('--p', toHex(p)); r.setProperty('--p-dark', toHex(mistura(p, [0, 0, 0], 0.42))); r.setProperty('--on-p', lum(p) > 0.4 ? '#2b1d17' : '#ffffff'); }
    if (d) { r.setProperty('--d', toHex(mistura(d, [0, 0, 0], 0.15))); r.setProperty('--d-raw', toHex(d)); r.setProperty('--on-d', lum(d) > 0.4 ? '#2b1d17' : '#ffffff'); }
    if (f) { r.setProperty('--f', toHex(f)); r.setProperty('--bg', toHex(mistura(f, [255, 255, 255], 0.65))); r.setProperty('--on-f', lum(f) > 0.4 ? '#2b1d17' : '#ffffff'); }
    var b = rgb(c && c.b);
    if (b) {
      var escuro = lum(b) < 0.25;
      r.setProperty('--bg', toHex(b));
      r.setProperty('--card', escuro ? toHex(mistura(b, [255, 255, 255], 0.08)) : '#ffffff');
      r.setProperty('--line', escuro ? toHex(mistura(b, [255, 255, 255], 0.2)) : toHex(mistura(b, [0, 0, 0], 0.1)));
      if (escuro) { r.setProperty('--ink', '#f4efe8'); r.setProperty('--muted', '#c9bfb4'); }
    }
    var k = rgb(c && c.k); if (k) r.setProperty('--k', toHex(k));
  }
  var LETRAS = { slab: "'Zilla Slab', 'Rockwell', Georgia, serif", classica: "'Playfair', Georgia, 'Times New Roman', serif", simples: "'Figtree', system-ui, sans-serif" };
  function aplicarLetra(l) { document.documentElement.style.setProperty('--serif', LETRAS[l] || LETRAS.slab); }

  // ---------- dados ----------
  var mapa = {};
  function item(cat, it) {
    var un = !(it.pk > 0) && it.pu > 0 && typeof it.ud === 'string' && it.ud ? { pu: it.pu, ud: it.ud.slice(0, 40) } : null;
    return { chave: it.i ? 'i:' + it.i : cat + '|' + it.n, cat: cat, i: it.i, n: it.n, pk: un ? 0 : it.pk, pu: un ? un.pu : 0, ud: un ? un.ud : '', pa: it.pa, s: it.s,
      f: /^data:image\/(jpeg|png|webp);base64,/.test(it.f || '') ? it.f : null,
      fg: /^foto-[a-z0-9]{6,40}$/.test(it.fg || '') ? it.fg : '',
      fd: /^foto-[a-z0-9]{6,40}$/.test(it.fd || '') ? it.fd : '',
      ha: ['recorte', 'mescla', 'cartao'].indexOf(it.ha) >= 0 ? it.ha : '',
      u: it.u, ig: it.ig, gl: it.gl, al: it.al, mv: it.mv, j: Array.isArray(it.j) ? it.j : [],
      c: /^#[0-9a-f]{6}$/i.test(it.c || '') ? it.c : null,
      ch: typeof it.ch === 'string' ? it.ch.slice(0, 80) : '', ua: it.ua === 1 ? true : Array.isArray(it.ua) ? it.ua.filter(function (x) { return typeof x === 'string'; }).slice(0, 60) : false, gi: typeof it.gi === 'string' ? it.gi : '', eg: it.eg === 1 };
  }
  function indexar() {
    mapa = {};
    dados.categorias.forEach(function (cat) { cat.itens.forEach(function (it) {
      var x = item(cat.nome, it);
      if (x.f && x.fg) FOTOG[x.f] = x.fg;
      if (!(x.pk > 0) && !(x.pu > 0)) return;
      if (!mapa[x.chave] || DESTAQUES[mapa[x.chave].cat]) mapa[x.chave] = x; // guarda a categoria "de verdade"
    }); });
  }
  var kits = [];
  function indexarKits() {
    kits = (Array.isArray(dados.kits) ? dados.kits : []).filter(function (k) {
      return k && typeof k.k === 'string' && typeof k.n === 'string' && k.p > 0 && Array.isArray(k.i) && k.i.length &&
        k.i.every(function (x) { return Array.isArray(x) && mapa['i:' + x[0]] && !mapa['i:' + x[0]].eg && x[1] > 0; });
    }).map(function (k) {
      return { chave: 'k:' + k.k, n: k.n, t: k.t, d: k.d || '', ch: k.ch || '', p: k.p, s: k.s > k.p ? k.s : 0, r: !!k.r,
        f: /^data:image\/(jpeg|png|webp);base64,/.test(k.f || '') ? k.f : null,
        c: k.c === 'p' || k.c === 'd' || /^#[0-9a-f]{6}$/i.test(k.c || '') ? k.c : '',
        partes: k.i.map(function (x) { return { it: mapa['i:' + x[0]], g: x[1] }; }) };
    });
  }
  // combos prontos (produto com preço próprio) e o que vem neles: para "virar combo" no pedido
  var combosR = [];
  function indexarCombos() {
    combosR = (Array.isArray(dados.cb) ? dados.cb : []).map(function (c) {
      var it = c && mapa['i:' + c.i];
      if (!it || it.eg || !porUn(it) || !Array.isArray(c.p)) return null;
      var partes = c.p.map(function (x) { var p = Array.isArray(x) && mapa['i:' + x[0]]; return p && porUn(p) && !p.eg && x[1] > 0 ? { it: p, g: Math.round(x[1]) } : null; });
      return partes.length >= 2 && partes.every(Boolean) ? { chave: it.chave, n: it.n, p: it.pu, partes: partes } : null;
    }).filter(Boolean);
  }
  // "Monte o seu" (Monte sua fritas): a base, os adicionais dela e as versões prontas, que saem das listas
  var montesR = [], escondeMonte = {};
  function indexarMontes() {
    montesR = []; escondeMonte = {};
    (Array.isArray(dados.ms) ? dados.ms : []).forEach(function (m) {
      var base = m && mapa['i:' + m.b];
      if (!base || !porUn(base) || !Array.isArray(m.a)) return;
      var ads = adicionaisR.filter(function (a) { return m.a.indexOf(a.i) >= 0; });
      if (!ads.length) return;
      var prontos = (Array.isArray(m.p) ? m.p : []).map(function (id) { return mapa['i:' + id]; }).filter(function (x) { return x && porUn(x); });
      var idx = montesR.length;
      var fm = typeof m.f === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(m.f) ? m.f : '';
      // a foto da batata costuma estar só no Monte: o produto passa a ter a mesma em todo lugar (pedido, sugestões, arte)
      if (!base.f && fm) base.f = fm;
      montesR.push({ f: fm || base.f || '', idx: idx, n: String(m.n || 'Monte o seu').slice(0, 40), x: String(m.x || '').slice(0, 80), base: base, ads: ads, prontos: prontos, chave: 'm:' + idx });
      escondeMonte[base.chave] = idx; prontos.forEach(function (x) { escondeMonte[x.chave] = idx; });
    });
  }
  /** Produto base sem foto própria (Batata Frita): usa a foto que a loja pôs no "Monte o seu" dele, em vez da letra. */
  function fotoMonteR(it, cls) {
    var m = it && it.i ? montesR.filter(function (x) { return x.base.i === it.i && x.f; })[0] : null;
    return m ? fotoR(m.f, it.n, cls) : null;
  }
  function frasesMonte(m) { return m.x || 'Turbine com ' + m.ads.slice(0, 3).map(function (a) { return a.n.toLowerCase(); }).join(', ') + '.'; }
  /** Cartão largo do "Monte o seu", no lugar das batatas na lista. */
  function cartaoMonteR(m) {
    var href = '#/m/' + m.idx;
    return h('a', { class: 'r-monte', href: href, 'aria-label': m.n + ': montar' },
      m.f ? h('img', { class: 'r-monte-foto', src: m.f, alt: '' }) : h('span', { class: 'r-monte-foto r-sem-ft', 'aria-hidden': 'true' }),
      h('span', { class: 'r-monte-tx' },
        h('span', { class: 'r-monte-selo', text: 'Do seu jeito' }),
        h('strong', { class: 'r-monte-nome', text: m.n }),
        h('span', { class: 'r-monte-frase', text: frasesMonte(m) }),
        h('span', { class: 'r-monte-pe' }, h('span', { class: 'r-preco' }, h('small', { class: 'r-apartir', text: 'a partir de ' }), L.brl(m.base.pu)), h('span', { class: 'r-monte-bt', text: 'Montar' }))));
  }
  /** Slide do carrossel para o "Monte o seu". */
  function slideMonteR(m, n, total) {
    return h('article', { class: 'r-hero' + (m.f ? '' : ' r-sem-foto'), role: 'group', 'aria-roledescription': 'destaque', 'aria-label': n + ' de ' + total + ': ' + m.n },
      m.f ? h('div', { class: 'r-hero-arte foto' + arteDaVez(false), 'aria-hidden': 'true' }, fotoHero(m.f, n)) : null,
      h('div', { class: 'r-hero-tx' },
        h('span', { class: 'r-hero-selo', text: 'Do seu jeito' }),
        h('h2', { class: 'r-hero-nome' }, h('a', { href: '#/m/' + m.idx, text: m.n })),
        h('p', { class: 'r-hero-ch', text: frasesMonte(m) }),
        h('a', { class: 'r-hero-bt', href: '#/m/' + m.idx }, 'Montar · a partir de ' + L.brl(m.base.pu))));
  }
  // "não" do cliente: fechou duas sugestões, o catálogo para de sugerir neste pedido
  var recusas = 0, semCarrinhoSug = false;
  function chaveSug() { return 'orbitei-sug:' + (typeof LOJA !== 'undefined' ? LOJA : ''); }
  var sugLido = false;
  function lerSug() { if (sugLido) return; sugLido = true; try { var salvo = JSON.parse(sessionStorage.getItem(chaveSug()) || 'null'); if (salvo) { recusas = salvo.r || 0; semCarrinhoSug = !!salvo.c; } } catch (e) { /* sem armazenamento */ } }
  function lembrarSug() { try { sessionStorage.setItem(chaveSug(), JSON.stringify({ r: recusas, c: semCarrinhoSug })); } catch (e) { /* ignora */ } }
  function recusou() { lerSug(); recusas++; lembrarSug(); }
  function parouSug() { lerSug(); return recusas >= 2; }
  function kitDe(chave) { for (var i = 0; i < kits.length; i++) if (kits[i].chave === chave) return kits[i]; return null; }
  var ROTULO_KIT = { combo: 'Combo', kit: 'Kit', oferta: 'Oferta', novidade: 'Novidade' };
  function descKit(k) { return k.partes.map(function (x) { return x.it.n + ' ' + L.fmtGramas(x.g); }).join(' · '); }
  /** Vendido inteiro (frasco, litro, pacote…): a quantidade é de unidades, não de gramas. */
  function porUn(it) { return !!(it && it.pu > 0); }
  function precoDe(it, q) { return porUn(it) ? it.pu * q : L.precoItem(q, it.pk); }
  function qtdTxt(it, q) { return porUn(it) ? L.fmtQtd({ g: q, ud: it.ud }) : L.fmtGramas(q); }
  function qtdInicial(it) { return porUn(it) ? 1 : pesoPadrao(it.chave); }
  function todosItens() { return Object.keys(mapa).map(function (k) { return mapa[k]; }).filter(function (x) { return !x.dv; }); }
  /** Brinde do dia: o lanche que está no cartão "Brinde" leva um item grátis. Vale só com o cartão no ar e no prazo. */
  function brindeDe(id) {
    if (!id || !dados || !Array.isArray(dados.dc)) return null;
    var c = casaR().filter(function (x) { return x.casa.t === 'b' && x.casa.br && x.casa.br.n && x.casa.i === id; })[0];
    return c ? c.casa.br : null;
  }
  /** Evita a conversa de "posso trocar?": o brinde é aquele item e pronto. */
  function regraBrinde(b) { return 'O brinde é só ' + b.n + (b.i ? ', sem adicionais e sem troca.' : ', sem troca.'); }
  function notaBrinde(id) { var b = brindeDe(id); return b ? h('small', { class: 'brinde-nota', text: regraBrinde(b) }) : null; }
  function selinhoBrinde(id) { var b = brindeDe(id); return b ? h('span', { class: 'brinde-tag', text: '+ ' + b.n + ' grátis' }) : null; }
  /** O brinde vira uma linha própria no pedido, a R$ 0,00: a cozinha vê e o estoque dele baixa. */
  function comBrindes(its) {
    var extras = its.filter(function (it) { return !it.kit && brindeDe(it.i); }).length;
    if (!extras || its.length + extras > L.LIMITE_ITENS) return its.map(function (it) { var b = !it.kit && brindeDe(it.i); return b ? Object.assign({}, it, { n: it.n + ' + ' + b.n + ' grátis' }) : it; });
    var out = [];
    its.forEach(function (it) {
      out.push(it); var b = !it.kit && brindeDe(it.i); if (!b) return;
      out.push({ chave: it.chave + '|br', i: b.i, n: b.n + (b.i ? ' (grátis)' : ' (grátis no ' + mapa['i:' + it.i].n + ')'), g: it.g, total: 0, ud: 'unidade' });
    });
    return out;
  }
  function itensDoPedido() {
    var out = [];
    Object.keys(carrinho).forEach(function (k) {
      if (k.indexOf('k:') === 0) {
        var kt = kitDe(k), q = Math.round(carrinho[k]);
        if (kt && q > 0) out.push({ chave: k, kit: true, n: kt.n, g: q, total: kt.p * q, desc: descKit(kt) });
        else delete carrinho[k]; // kit que saiu do catálogo
        return;
      }
      var it = mapa[k];
      // o produto mudou de "por peso" para "por unidade" (ou o contrário) desde que entrou no pedido
      if (it && porUn(it) && !(carrinho[k] >= 1 && carrinho[k] <= 99)) carrinho[k] = 1;
      else if (it && !porUn(it) && carrinho[k] < min()) carrinho[k] = pesoPadrao(k);
      if (it) out.push({ chave: k, i: it.i, n: it.n, g: carrinho[k], total: precoDe(it, carrinho[k]), ud: it.ud || undefined });
      else delete carrinho[k]; // item que saiu do catálogo
    });
    return out;
  }
  function min() { return (dados.loja && dados.loja.min) || 50; }
  function pesos() {
    var p = Array.isArray(dados.loja.pesos) && dados.loja.pesos.length ? dados.loja.pesos : [50, 100, 250, 500];
    return p.filter(function (g) { return g >= min(); });
  }
  function pesoPadrao(chave) { var ps = pesos(); return ui.peso[chave] || (ps.indexOf(100) >= 0 ? 100 : ps[0] || min()); }
  function entrega() { return dados.loja.entrega || { ativa: true, taxa: 'combinar', valor: 0, retirada: true }; }
  function modos() { var e = entrega(); var m = []; if (e.ativa) m.push('entrega'); if (e.retirada) m.push('retirada'); return m.length ? m : ['entrega']; }
  function pagamentos() {
    var p = dados.loja.pag || { pix: true, cartao: true, dinheiro: true };
    var out = ['pix', 'cartao', 'dinheiro'].filter(function (k) { return p[k]; });
    return out.length ? out : ['pix', 'cartao', 'dinheiro'];
  }
  /** Entrega grátis: vale quando os produtos chegam no valor que a loja escolheu. */
  function gratisAcima() { var e = entrega(); return e.ativa && e.gratisAcima > 0 ? e.gratisAcima : 0; }
  // pedido mínimo para entrega (em produtos); 0 = sem mínimo
  function minimoEntrega() { var e = entrega(); return e.ativa && e.minimo > 0 ? e.minimo : 0; }
  function faltaMinimo(sub) { var m = minimoEntrega(); return form.modo === 'entrega' && m > 0 && sub < m ? m - sub : 0; }
  // bairros com taxa própria (0 = grátis); quem é de outro bairro segue a regra geral
  function bairros() { var e = entrega(); return e.ativa && Array.isArray(e.bairros) ? e.bairros : []; }
  function bairroDoPedido() { return form.modo === 'entrega' ? bairros().filter(function (b) { return b.nome === form.bairro; })[0] || null : null; }
  function bairrosGratis() { var g = bairros().filter(function (b) { return !(b.taxa > 0); }); return !g.length ? '' : g.length === 1 ? 'Grátis no ' + g[0].nome : 'Grátis em ' + g.length + ' bairros'; }
  function entregaGratis(sub) { var g = gratisAcima(), b = bairroDoPedido(); return form.modo === 'entrega' && ((g > 0 && sub >= g) || (!!b && !(b.taxa > 0))); }
  function taxa(sub) { var e = entrega(); if (sub != null && entregaGratis(sub)) return 0; var b = bairroDoPedido(); if (b) return b.taxa; return form.modo === 'entrega' && e.taxa === 'fixa' && e.valor > 0 ? e.valor : 0; }
  // limite de produtos diferentes por pedido (a loja recebe até 40 linhas; o kit conta as partes dele)
  function linhasDe(chave) { var kt = chave.indexOf('k:') === 0 ? kitDe(chave) : null; return kt ? kt.partes.length : 1; }
  var MSG_LIMITE = 'Seu pedido já tem ' + L.LIMITE_ITENS + ' produtos diferentes, o máximo por pedido. Aumente a quantidade de um deles ou envie este pedido e faça outro depois.';
  function cabe(chave) {
    if (L.cabeNoPedido(carrinho, chave, linhasDe)) return true;
    avisar(MSG_LIMITE, 6000); return false;
  }
  function addKit(kt) { if (!cabe(kt.chave)) return; carrinho[kt.chave] = (carrinho[kt.chave] || 0) + 1; guardar(); avisar(kt.n + ' no pedido'); }
  /** Produto que acabou e a loja vai repor: aparece no catálogo, mas não entra no pedido. */
  function repo(it, cls) { return h('span', { class: 'repo' + (cls ? ' ' + cls : ''), text: 'Em reposição' }); }
  function add(chave, g, silencioso) {
    if (mapa[chave] && mapa[chave].eg) { avisar(mapa[chave].n + ' está em reposição. Volta em breve!'); return false; }
    if (!cabe(chave)) return false;
    carrinho[chave] = (carrinho[chave] || 0) + g; guardar();
    if (!silencioso) avisar(porUn(mapa[chave]) ? qtdTxt(mapa[chave], g) + ' · ' + mapa[chave].n + ' no pedido' : L.fmtGramas(g) + ' de ' + mapa[chave].n + ' no pedido');
    return true;
  }

  // ---------- rotas por # ----------
  function rota() {
    var r = (location.hash || '').replace(/^#\/?/, '');
    if (r === 'pedido') return { tela: 'pedido' };
    if (r === 'loja') return { tela: 'loja' };
    if (r === 'fidelidade') return { tela: 'fidelidade' };
    if (r === 'conta') return { tela: 'conta' };
    if (r.indexOf('p/') === 0) return { tela: 'produto', chave: decodeURIComponent(r.slice(2)) };
    if (r.indexOf('g/') === 0) return { tela: 'grupo', id: decodeURIComponent(r.slice(2)) };
    if (r.indexOf('m/') === 0 && montesR[Number(r.slice(2)) || 0]) return { tela: 'monte', idx: Number(r.slice(2)) || 0 };
    if (r.indexOf('c/') === 0) return { tela: 'categoria', idx: Number(r.slice(2)) || 0 };
    return { tela: 'inicio' };
  }
  function ir(r) { location.hash = r ? '#/' + r : ''; }
  // voltar sem sair do catálogo: quem chegou por um link direto (#/p/…) volta para o início, não para o site de antes
  // cada entrada do histórico guarda a profundidade dentro do catálogo (0 = a de chegada)
  var profund = 0;
  try { if (history.state && typeof history.state.orb === 'number') profund = history.state.orb; else history.replaceState({ orb: 0 }, '', location.href); } catch (e) { /* sem histórico */ }
  window.addEventListener('hashchange', function () {
    try {
      if (history.state && typeof history.state.orb === 'number') profund = history.state.orb;
      else { profund++; history.replaceState({ orb: profund }, '', location.href); }
    } catch (e) { profund++; }
  });
  function voltar() { if (profund > 0) history.back(); else ir(''); }
  var rolagemInicio = 0;
  // guarda a rolagem de cada tela; ao voltar de um produto ou do pedido, volta para onde estava
  var rolagens = {}, hashAnterior = location.hash;
  window.addEventListener('hashchange', function () {
    ui.erro = ''; ui.outro = '';
    if (chegou) aplicarChegou(false);
    var t = document.getElementById('aviso'); if (t) t.classList.remove('on');
    var antes = hashAnterior; hashAnterior = location.hash;
    rolagens[antes] = window.scrollY;
    var veioDe = /#\/(p\/|pedido)/.test(antes);
    var r = rota();
    if (r.tela === 'categoria') { if (/^#?\/?$/.test(antes)) ui.veioDoInicio = true; } else if (r.tela !== 'produto') ui.veioDoInicio = false;
    desenhar();
    window.scrollTo(0, veioDe && r.tela !== 'produto' ? rolagens[location.hash] || 0 : r.tela === 'inicio' && !antes ? 0 : r.tela === 'inicio' ? rolagens[location.hash] || 0 : 0);
  });

  // ---------- montinho de tempero desenhado (a miniatura de quem ainda não tem foto) ----------
  var TONS = [
    [/amendoim/, '#B9824A'],
    [/castanha|caju|amendoa|macadamia|pistache|baru/, '#D8B98C'],
    [/nozes|\bnoz\b|pecan/, '#8A5A30'],
    [/\bmel\b|melado/, '#D9921A'],
    [/molho|tabasco|sriracha/, '#B5201A'],
    [/azeite|oleo/, '#8A8A2A'],
    [/vinagre|shoyu|xarope|melaco/, '#5A2A14'],
    [/chocolate|cacau/, '#4A2A1A'],
    [/passa|ameixa|tamara/, '#4A2030'],
    [/damasco/, '#E08A2A'],
    [/paprica|colorau|urucum|pimenta|chili|calabresa|tomate|goji|hibisco/, '#B5401A'],
    [/curcuma|acafrao|curry|acafr|mostarda/, '#E3A21A'],
    [/lemon|limao/, '#C9B64A'],
    [/oregano|salsa|cebolinha|manjericao|alecrim|tomilho|erva|hortela|louro|chimichurri|cha |cha$|cha\b|camomila|cidreira|boldo|moringa|spirulina|matcha/, '#5E6E2E'],
    [/canela|cominho|cravo|noz|cafe|cacau|granola|amendoim|castanha|linhaca|chia|gergelim|aveia|anis|erva doce|bacon|caldo|defumad/, '#8A4A24'],
    [/beterraba|uva|acai|cranberry/, '#7A2440'],
    [/alho|cebola|sal|gengibre|farinha|coco|banana|batata|fermento|aveia|polvilho|tapioca|arroz/, '#D2B98A'],
  ];
  var PALETA_RESERVA = ['#B5401A', '#E3A21A', '#5E6E2E', '#8A4A24', '#C9853A'];
  function semAcento(t) { return String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
  function tomDe(nome) {
    var n = semAcento(nome);
    for (var i = 0; i < TONS.length; i++) if (TONS[i][0].test(n)) return TONS[i][1];
    var hsh = 0; for (var k = 0; k < n.length; k++) hsh = (hsh * 31 + n.charCodeAt(k)) >>> 0;
    return PALETA_RESERVA[hsh % PALETA_RESERVA.length];
  }
  function misturaHex(hex, alvo, t) {
    var a = parseInt(hex.slice(1), 16), b = parseInt(alvo.slice(1), 16);
    return '#' + [16, 8, 0].map(function (s) { var x = (a >> s) & 255, y = (b >> s) & 255; return Math.round(x + (y - x) * t).toString(16).padStart(2, '0'); }).join('');
  }
  var cacheMonte = {};
  function monteURL(tom, px, fundoFixo) {
    var chave = tom + '|' + px + '|' + (fundoFixo || '');
    if (cacheMonte[chave]) return cacheMonte[chave];
    var c = document.createElement('canvas'); c.width = px; c.height = px;
    var x = c.getContext('2d');
    var fundo = fundoFixo || getComputedStyle(document.documentElement).getPropertyValue('--f').trim() || '#efdfc6';
    x.fillStyle = fundo; x.fillRect(0, 0, px, px);
    var g = x.createRadialGradient(px / 2, px * .55, px * .05, px / 2, px * .55, px * .7);
    g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, px, px);
    var paleta = [tom, misturaHex(tom, '#000000', .25), misturaHex(tom, '#ffffff', .22), misturaHex(tom, '#000000', .1)];
    var seed = 11; function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
    x.fillStyle = 'rgba(43,29,23,.16)'; x.beginPath(); x.ellipse(px / 2, px * .76, px * .4, px * .085, 0, 0, 6.28); x.fill();
    var n = Math.round(Math.min(px * px / 28, 6000)), gr = Math.max(1.2, px / 110) * Math.sqrt(px * px / 28 / n);
    for (var i = 0; i < n; i++) {
      var ang = rnd() * Math.PI, rr = Math.sqrt(rnd());
      var cx = px / 2 + Math.cos(ang) * rr * px * .38, cy = px * .74 - Math.sin(ang) * rr * px * .44 * (1 - Math.abs(Math.cos(ang)) * .25);
      x.fillStyle = paleta[Math.floor(rnd() * paleta.length)];
      x.fillRect(cx, cy, gr + rnd() * gr * 1.4, gr + rnd() * gr * 1.4);
    }
    return (cacheMonte[chave] = c.toDataURL('image/png'));
  }

  /** Tigela vista de cima, cheia do tempero (miniatura de produto e de categoria). */
  var cacheTigela = {};
  function tigelaURL(tom, px, fundoFixo) {
    var chave = tom + '|' + px + '|' + (fundoFixo || '');
    if (cacheTigela[chave]) return cacheTigela[chave];
    var c = document.createElement('canvas'); c.width = px; c.height = px;
    var x = c.getContext('2d');
    if (fundoFixo !== 'transparente') {
      x.fillStyle = fundoFixo || getComputedStyle(document.documentElement).getPropertyValue('--f').trim() || '#efdfc6';
      x.fillRect(0, 0, px, px);
    }
    var cx = px / 2, cy = px / 2, R = px * .42;
    // sombra
    x.fillStyle = 'rgba(43,29,23,.22)'; x.beginPath(); x.ellipse(cx + px * .02, cy + px * .04, R * 1.02, R * 1.0, 0, 0, 6.28); x.fill();
    // tigela de barro
    var gb = x.createRadialGradient(cx - R * .3, cy - R * .35, R * .2, cx, cy, R * 1.05);
    gb.addColorStop(0, '#f3e6d2'); gb.addColorStop(.75, '#d9c3a3'); gb.addColorStop(1, '#a98a66');
    x.fillStyle = gb; x.beginPath(); x.arc(cx, cy, R, 0, 6.28); x.fill();
    // tempero dentro
    var r2 = R * .8;
    x.save(); x.beginPath(); x.arc(cx, cy + R * .03, r2, 0, 6.28); x.clip();
    x.fillStyle = misturaHex(tom, '#000000', .2); x.fillRect(0, 0, px, px);
    var pal = [tom, misturaHex(tom, '#000000', .3), misturaHex(tom, '#ffffff', .25), misturaHex(tom, '#000000', .12)];
    var seed = 5; function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
    var n = Math.round(Math.min(px * px / 9, 6000)), gr = Math.max(1.3, px / 90) * Math.sqrt(px * px / 9 / n);
    for (var i = 0; i < n; i++) { x.fillStyle = pal[Math.floor(rnd() * 4)]; x.fillRect(cx - r2 + rnd() * r2 * 2, cy - r2 + rnd() * r2 * 2, gr + rnd() * gr, gr + rnd() * gr); }
    var luz = x.createRadialGradient(cx - r2 * .35, cy - r2 * .4, 0, cx - r2 * .35, cy - r2 * .4, r2 * 1.2);
    luz.addColorStop(0, 'rgba(255,255,255,.28)'); luz.addColorStop(1, 'rgba(0,0,0,.18)');
    x.fillStyle = luz; x.fillRect(0, 0, px, px);
    x.restore();
    // borda interna
    x.strokeStyle = 'rgba(120,90,60,.35)'; x.lineWidth = Math.max(1, px / 120); x.beginPath(); x.arc(cx, cy + R * .03, r2, 0, 6.28); x.stroke();
    return (cacheTigela[chave] = c.toDataURL('image/png'));
  }

  /**
   * Desenhos sem travar a página: cada desenho tem milhares de grãos, e desenhar todos de uma vez
   * prendia o cardápio por vários segundos. Agora a <img> nasce vazia e o desenho entra quando ela
   * chega perto da tela, um pouco por vez. Os prontos ficam guardados no aparelho (IndexedDB) para a próxima visita.
   * O tamanho segue a tela (retina = 2×), então não fica borrado.
   */
  /**
   * Fotos nítidas: no catálogo vem a pequena (rápida); quando a foto chega perto da tela, entra a grande,
   * lida à parte na nuvem uma vez e guardada no aparelho (o nome muda a cada foto nova, então nunca fica velha).
   */
  var FOTOG = {}, fotosG = {}, esperaFoto = {};
  var olhoFotos = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { olhoFotos.unobserve(e.target); pedirFotoG(e.target.getAttribute('data-fg')); } });
  }, { rootMargin: '400px' }) : null;
  function imgFotoG(el, nome) {
    if (fotosG[nome]) return el.setAttribute('src', fotosG[nome]);
    el.setAttribute('data-fg', nome);
    (esperaFoto[nome] = esperaFoto[nome] || []).push(el);
    if (olhoFotos) olhoFotos.observe(el); else pedirFotoG(nome);
  }
  var pedidasG = {};
  function pedirFotoG(nome) {
    if (!nome || pedidasG[nome]) return;
    pedidasG[nome] = 1;
    var pronto = function (url) {
      if (!url) return;
      fotosG[nome] = url;
      (esperaFoto[nome] || []).forEach(function (el) {
        var im = new Image(); im.onload = function () { el.setAttribute('src', url); }; im.src = url;
      });
      delete esperaFoto[nome];
    };
    bancoArtes(function (db) {
      var daNuvem = function () {
        if (DEMO || !L.lerFoto) return;
        L.lerFoto(window.ORBITEI, LOJA, nome).then(function (url) {
          pronto(url);
          if (url && db) try { db.transaction('fotos', 'readwrite').objectStore('fotos').put(url, nome); } catch (e) { /* sem espaço */ }
        });
      };
      if (!db) return daNuvem();
      try {
        var r = db.transaction('fotos').objectStore('fotos').get(nome);
        r.onsuccess = function () { if (r.result) pronto(r.result); else daNuvem(); };
        r.onerror = daNuvem;
      } catch (e) { daNuvem(); }
    });
  }
  var DPR = Math.min(2, window.devicePixelRatio || 1), VAZIO = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
  var VERSAO_ARTE = 'v2';
  var potesPedidos = {}, filaPotes = [], esperando = {}, potesGuardados = null, potesCarregando = null;
  function codificar(c, fundoFixo) {
    if (fundoFixo === 'transparente') return c.toDataURL('image/png');
    var w = c.toDataURL('image/webp', 0.9);
    return w.indexOf('data:image/webp') === 0 ? w : c.toDataURL('image/jpeg', 0.9);
  }
  function bancoArtes(cb) {
    try {
      var r = indexedDB.open('orbitei-artes', 2);
      r.onupgradeneeded = function () {
        if (!r.result.objectStoreNames.contains('potes')) r.result.createObjectStore('potes');
        if (!r.result.objectStoreNames.contains('fotos')) r.result.createObjectStore('fotos');
      };
      r.onsuccess = function () { cb(r.result); };
      r.onerror = function () { cb(null); };
    } catch (e) { cb(null); }
  }
  function carregarGuardados(pronto) {
    if (potesGuardados) return pronto();
    if (potesCarregando) return potesCarregando.push(pronto);
    potesCarregando = [pronto];
    var fim = function (m) { potesGuardados = m || {}; var l = potesCarregando; potesCarregando = null; l.forEach(function (f) { f(); }); };
    bancoArtes(function (db) {
      if (!db) return fim({});
      try {
        var m = {}, st = db.transaction('potes').objectStore('potes'), cur = st.openCursor();
        cur.onsuccess = function () { var c = cur.result; if (c) { m[c.key] = c.value; c.continue(); } else fim(m); };
        cur.onerror = function () { fim({}); };
      } catch (e) { fim({}); }
    });
  }
  function guardarPote(chave, url) {
    bancoArtes(function (db) { try { if (db) db.transaction('potes', 'readwrite').objectStore('potes').put(url, chave); } catch (e) { /* sem espaço: só não guarda */ } });
  }
  /** Devolve o desenho pronto, ou uma marca "pote:chave" que o h() troca pela imagem quando ela aparece. */
  function poteURL(tom, px, fundoFixo, tipo) {
    var real = Math.min(720, Math.round(px * DPR));
    var chave = VERSAO_ARTE + '|' + tom + '|' + real + '|' + (fundoFixo || getComputedStyle(document.documentElement).getPropertyValue('--f').trim()) + '|' + (tipo || '');
    var pronta = cachePote[chave] || (potesGuardados && potesGuardados[chave]);
    if (pronta) return (cachePote[chave] = pronta);
    potesPedidos[chave] = [tom, real, fundoFixo, tipo];
    return 'pote:' + chave;
  }
  var olhoPotes = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { olhoPotes.unobserve(e.target); pedirPote(e.target.getAttribute('data-pote')); } });
  }, { rootMargin: '300px' }) : null;
  function imgPote(el, chave) {
    el.setAttribute('src', VAZIO);
    el.setAttribute('data-pote', chave);
    (esperando[chave] = esperando[chave] || []).push(el);
    if (olhoPotes) olhoPotes.observe(el); else pedirPote(chave);
  }
  function pedirPote(chave) {
    if (filaPotes.indexOf(chave) < 0) filaPotes.push(chave);
    if (filaPotes.length === 1) carregarGuardados(function () { setTimeout(rodarFila, 0); });
  }
  function rodarFila() {
    var t0 = Date.now();
    while (filaPotes.length && Date.now() - t0 < 12) {
      var chave = filaPotes.shift(), a = potesPedidos[chave], url = cachePote[chave] || potesGuardados[chave];
      if (!url && a) { url = desenharPote(a[0], a[1], a[2], a[3]); cachePote[chave] = url; guardarPote(chave, url); }
      cachePote[chave] = url;
      (esperando[chave] || []).forEach(function (el) { if (url) el.setAttribute('src', url); });
      delete esperando[chave];
    }
    if (filaPotes.length) setTimeout(rodarFila, 16);
  }

  /** Tigela de madeira em 3/4 com o tempero amontoado (desenho realista, sem foto). */
  var cachePote = {};
  function desenharPote(tom, px, fundoFixo, tipo) {
    var chave = tom + '|' + px + '|' + (fundoFixo || '') + '|' + (tipo || '');
    if (cachePote[chave]) return cachePote[chave];
    var c = document.createElement('canvas'); c.width = px; c.height = px;
    var x = c.getContext('2d');
    if (fundoFixo !== 'transparente') {
      x.fillStyle = fundoFixo || getComputedStyle(document.documentElement).getPropertyValue('--f').trim() || '#efdfc6';
      x.fillRect(0, 0, px, px);
    }
    function mh(a, b, t) { var p = parseInt(a.slice(1), 16), q = parseInt(b.slice(1), 16); return '#' + [16, 8, 0].map(function (s) { var u = (p >> s) & 255, v = (q >> s) & 255; return Math.round(u + (v - u) * t).toString(16).padStart(2, '0'); }).join(''); }
    var seed = 7; function r() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
    if (tipo === 'mel' || tipo === 'molho' || tipo === 'garrafa') return (cachePote[chave] = frasco(c, x, tom, px, tipo, mh, fundoFixo));
    var cx = px / 2, topo = px * 0.50, rx = px * 0.40, ry = rx * 0.30, fundoY = px * 0.86;
    // sombra no balcão
    var sg = x.createRadialGradient(cx, fundoY, 0, cx, fundoY, rx * 1.15);
    sg.addColorStop(0, 'rgba(40,25,15,.38)'); sg.addColorStop(1, 'rgba(40,25,15,0)');
    x.fillStyle = sg; x.beginPath(); x.ellipse(cx, fundoY + px * .01, rx * 1.15, ry * 0.75, 0, 0, 6.28); x.fill();
    // corpo da tigela (madeira)
    function corpo() { x.beginPath(); x.moveTo(cx - rx, topo); x.bezierCurveTo(cx - rx, topo + (fundoY - topo) * 0.95, cx - rx * 0.45, fundoY, cx, fundoY); x.bezierCurveTo(cx + rx * 0.45, fundoY, cx + rx, topo + (fundoY - topo) * 0.95, cx + rx, topo); x.ellipse(cx, topo, rx, ry, 0, 0, Math.PI, false); x.closePath(); }
    var madeira = x.createLinearGradient(cx - rx, 0, cx + rx, 0);
    madeira.addColorStop(0, '#5a3418'); madeira.addColorStop(.28, '#9a6334'); madeira.addColorStop(.5, '#b47a44'); madeira.addColorStop(.75, '#8a5528'); madeira.addColorStop(1, '#4a2a12');
    x.fillStyle = madeira; corpo(); x.fill();
    // veios da madeira
    x.save(); corpo(); x.clip();
    for (var v = 0; v < 26; v++) {
      var yy = topo + r() * (fundoY - topo); x.strokeStyle = 'rgba(60,30,10,' + (0.08 + r() * 0.12) + ')'; x.lineWidth = Math.max(.6, px / 300 + r() * px / 260);
      x.beginPath(); x.moveTo(cx - rx, yy); x.bezierCurveTo(cx - rx * .3, yy + (r() - .5) * px * .06, cx + rx * .3, yy + (r() - .5) * px * .06, cx + rx, yy + (r() - .5) * px * .03); x.stroke();
    }
    var brilho = x.createLinearGradient(0, topo, 0, fundoY);
    brilho.addColorStop(0, 'rgba(255,230,200,.18)'); brilho.addColorStop(.5, 'rgba(255,230,200,0)'); brilho.addColorStop(1, 'rgba(0,0,0,.25)');
    x.fillStyle = brilho; x.fillRect(0, 0, px, px);
    x.restore();
    // borda (aro)
    x.fillStyle = '#c48b52'; x.beginPath(); x.ellipse(cx, topo, rx, ry, 0, 0, 6.28); x.fill();
    var irx = rx * 0.9, iry = ry * 0.82;
    x.fillStyle = '#3d2210'; x.beginPath(); x.ellipse(cx, topo + ry * 0.04, irx, iry, 0, 0, 6.28); x.fill();
    // montinho do tempero
    var pico = topo - ry - px * (tipo === 'graos' ? 0.10 : 0.14);
    function monte() { x.beginPath(); x.moveTo(cx - irx, topo + ry * .04); x.bezierCurveTo(cx - irx * .7, topo - ry * .9, cx - irx * .35, pico, cx, pico); x.bezierCurveTo(cx + irx * .35, pico, cx + irx * .7, topo - ry * .9, cx + irx, topo + ry * .04); x.ellipse(cx, topo + ry * .04, irx, iry, 0, 0, Math.PI, false); x.closePath(); }
    var base = x.createRadialGradient(cx - irx * .35, pico + (topo - pico) * .3, px * .02, cx, topo, irx * 1.2);
    base.addColorStop(0, mh(tom, '#ffffff', .28)); base.addColorStop(.55, tom); base.addColorStop(1, mh(tom, '#000000', .38));
    x.fillStyle = base; monte(); x.fill();
    x.save(); monte(); x.clip();
    var pal = [tom, mh(tom, '#000000', .25), mh(tom, '#ffffff', .2), mh(tom, '#000000', .45), mh(tom, '#ffffff', .4)];
    var forma = { castanha: 22, amendoim: 30, folhas: 30, doce: 30, fruta: 26 }[tipo];
    if (forma) {
      // peças grandes, de trás para a frente
      var sz = px / forma, pecas = [];
      var qtd = Math.round((irx * 2 * (topo + iry - pico)) / (sz * sz * (tipo === 'castanha' ? 1.6 : 1.9)));
      for (var q = 0; q < qtd; q++) pecas.push([cx - irx + r() * irx * 2, pico + sz * .4 + r() * (topo + iry - pico), r() * 6.28, .8 + r() * .45, Math.floor(r() * pal.length)]);
      pecas.sort(function (a, b) { return a[1] - b[1]; });
      var doces = [tom, mh(tom, '#ffffff', .3), '#C0392B', '#E8B04A', '#6E8B3D', '#8E4A7A'];
      pecas.forEach(function (pc) {
        var gx = pc[0], gy = pc[1], ang = pc[2], k = pc[3] * sz, cor = pal[pc[4]];
        x.save(); x.translate(gx, gy); x.rotate(ang);
        if (tipo === 'castanha') {
          x.lineCap = 'round'; x.lineWidth = k * .7; x.strokeStyle = mh(cor, '#000000', .25); x.beginPath(); x.arc(0, 0, k, .3, 2.9); x.stroke();
          x.lineWidth = k * .55; x.strokeStyle = mh(tom, '#ffffff', .15 + (pc[4] % 3) * .08); x.beginPath(); x.arc(0, 0, k, .35, 2.85); x.stroke();
          x.lineWidth = k * .14; x.strokeStyle = 'rgba(255,255,255,.35)'; x.beginPath(); x.arc(0, -k * .08, k * 1.05, .7, 2.3); x.stroke();
        } else if (tipo === 'amendoim') {
          x.fillStyle = mh(cor, '#000000', .2); x.beginPath(); x.arc(-k * .45, 0, k * .62, 0, 6.28); x.arc(k * .45, 0, k * .58, 0, 6.28); x.fill();
          x.fillStyle = cor; x.beginPath(); x.arc(-k * .45, -k * .05, k * .52, 0, 6.28); x.arc(k * .45, -k * .05, k * .48, 0, 6.28); x.fill();
          x.fillStyle = 'rgba(255,255,255,.25)'; x.beginPath(); x.arc(-k * .6, -k * .25, k * .16, 0, 6.28); x.fill();
        } else if (tipo === 'folhas') {
          x.fillStyle = mh(cor, '#000000', .1); x.beginPath(); x.ellipse(0, 0, k * 1.1, k * .42, 0, 0, 6.28); x.fill();
          x.strokeStyle = 'rgba(255,255,255,.25)'; x.lineWidth = Math.max(.6, k * .08); x.beginPath(); x.moveTo(-k, 0); x.lineTo(k, 0); x.stroke();
        } else {
          var cd = tipo === 'fruta' ? cor : doces[pc[4] % doces.length]; x.fillStyle = mh(cd, '#000000', .25); x.beginPath(); x.arc(0, k * .08, k * .62, 0, 6.28); x.fill();
          x.fillStyle = cd; x.beginPath(); x.arc(0, 0, k * .58, 0, 6.28); x.fill();
          x.fillStyle = 'rgba(255,255,255,.55)'; x.beginPath(); x.arc(-k * .2, -k * .22, k * .16, 0, 6.28); x.fill();
        }
        x.restore();
      });
    } else {
      // limite de grãos: acima disso o desenho trava celular fraco; os grãos crescem para cobrir igual
    var nIdeal = px * px / (tipo === 'graos' ? 14 : 6), n = Math.round(Math.min(nIdeal, 9000)), gr = Math.max(.7, px / (tipo === 'graos' ? 110 : 260)) * Math.sqrt(nIdeal / n);
      for (var i = 0; i < n; i++) {
        var gx2 = cx - irx + r() * irx * 2, gy2 = pico + r() * (topo + iry - pico);
        x.globalAlpha = .55 + r() * .45; x.fillStyle = pal[Math.floor(r() * pal.length)];
        if (tipo === 'graos') { x.beginPath(); x.ellipse(gx2, gy2, gr * (1 + r()), gr * .6, r() * 3, 0, 6.28); x.fill(); }
        else x.fillRect(gx2, gy2, gr * (1 + r()), gr * (1 + r()));
      }
    }
    x.globalAlpha = 1;
    var sombraMonte = x.createLinearGradient(cx - irx, 0, cx + irx, 0);
    sombraMonte.addColorStop(0, 'rgba(255,255,255,.10)'); sombraMonte.addColorStop(.6, 'rgba(0,0,0,0)'); sombraMonte.addColorStop(1, 'rgba(0,0,0,.28)');
    x.fillStyle = sombraMonte; x.fillRect(0, 0, px, px);
    x.restore();
    // borda da frente por cima do montinho
    x.strokeStyle = 'rgba(205,150,95,.9)'; x.lineWidth = Math.max(1, px / 70); x.beginPath(); x.ellipse(cx, topo, rx * .985, ry * .95, 0, 0.08, Math.PI - 0.08); x.stroke();
    // grãos soltos no balcão
    for (var k = 0; k < Math.round(px / 14); k++) { var a = r() * 6.28, d = rx * (1.02 + r() * .25); x.fillStyle = pal[Math.floor(r() * 3)]; x.beginPath(); x.arc(cx + Math.cos(a) * d, fundoY - px * .02 + Math.sin(a) * ry * .55, Math.max(.8, px / 220) * (1 + r()), 0, 6.28); x.fill(); }
    return (cachePote[chave] = codificar(c, fundoFixo));
  }

  /** Frasco de molho, pote de mel ou garrafa (vidro com o líquido na cor do produto). */
  function frasco(c, x, tom, px, tipo, mh, fundoFixo) {
    var cx = px / 2, base = px * .88;
    var sg = x.createRadialGradient(cx, base, 0, cx, base, px * .32);
    sg.addColorStop(0, 'rgba(40,25,15,.35)'); sg.addColorStop(1, 'rgba(40,25,15,0)');
    x.fillStyle = sg; x.beginPath(); x.ellipse(cx, base, px * .32, px * .05, 0, 0, 6.28); x.fill();
    function rr(x0, y0, w, h, rad) { x.beginPath(); x.roundRect(x0, y0, w, h, rad); }
    var liquido = x.createLinearGradient(cx - px * .3, 0, cx + px * .3, 0);
    liquido.addColorStop(0, mh(tom, '#000000', .35)); liquido.addColorStop(.35, mh(tom, '#ffffff', .18)); liquido.addColorStop(.6, tom); liquido.addColorStop(1, mh(tom, '#000000', .45));
    if (tipo === 'mel') {
      var w = px * .5, t = px * .34;
      x.fillStyle = 'rgba(255,255,255,.35)'; rr(cx - w / 2, t, w, base - t, px * .07); x.fill();
      x.fillStyle = liquido; rr(cx - w / 2 + px * .015, t + px * .05, w - px * .03, base - t - px * .065, px * .06); x.fill();
      // favo no rótulo
      x.fillStyle = '#F4E3C3'; rr(cx - w * .36, t + (base - t) * .38, w * .72, (base - t) * .34, px * .02); x.fill();
      x.strokeStyle = mh(tom, '#000000', .3); x.lineWidth = Math.max(1, px / 160);
      for (var hx = -1; hx <= 1; hx++) { var hcx = cx + hx * w * .17, hcy = t + (base - t) * .55, hr = w * .085; x.beginPath(); for (var a = 0; a < 6; a++) { var aa = Math.PI / 3 * a + Math.PI / 6; x.lineTo(hcx + Math.cos(aa) * hr, hcy + Math.sin(aa) * hr); } x.closePath(); x.stroke(); }
      // tampa de tecido e laço
      x.fillStyle = '#B5793A'; rr(cx - w * .55, t - px * .07, w * 1.1, px * .09, px * .03); x.fill();
      x.fillStyle = '#E9D2A6'; for (var d = 0; d < 7; d++) { x.beginPath(); x.arc(cx - w * .45 + d * w * .15, t - px * .025, px * .012, 0, 6.28); x.fill(); }
      // colher de mel
      x.save(); x.translate(cx + w * .38, t - px * .02); x.rotate(.5);
      x.fillStyle = '#8A5528'; x.fillRect(-px * .012, -px * .26, px * .024, px * .26);
      x.fillStyle = '#A86A3A'; for (var g = 0; g < 4; g++) { x.beginPath(); x.ellipse(0, -px * .27 - g * px * .025, px * .04 - g * px * .004, px * .012, 0, 0, 6.28); x.fill(); }
      x.restore();
      x.fillStyle = 'rgba(255,255,255,.4)'; rr(cx - w / 2 + px * .04, t + px * .07, px * .03, (base - t) * .7, px * .015); x.fill();
    } else {
      var garrafa = tipo === 'garrafa';
      var bw = px * (garrafa ? .24 : .3), topoCorpo = px * (garrafa ? .36 : .4), pesc = px * (garrafa ? .07 : .09), alturaPesc = px * (garrafa ? .14 : .1);
      // corpo e gargalo de vidro
      x.fillStyle = 'rgba(255,255,255,.3)'; rr(cx - bw / 2, topoCorpo, bw, base - topoCorpo, px * .05); x.fill();
      x.fillStyle = liquido; rr(cx - bw / 2 + px * .012, topoCorpo + px * .02, bw - px * .024, base - topoCorpo - px * .032, px * .045); x.fill();
      x.fillStyle = mh(tom, '#000000', .25); x.fillRect(cx - pesc / 2, topoCorpo - alturaPesc, pesc, alturaPesc + px * .02);
      // tampa
      x.fillStyle = garrafa ? '#2B2B2B' : '#F2EDE4'; rr(cx - pesc * .75, topoCorpo - alturaPesc - px * .07, pesc * 1.5, px * .08, px * .015); x.fill();
      if (!garrafa) { x.fillStyle = '#C0392B'; rr(cx - pesc * .75, topoCorpo - alturaPesc - px * .03, pesc * 1.5, px * .03, px * .01); x.fill(); }
      // rótulo
      var ly = topoCorpo + (base - topoCorpo) * .28, lh = (base - topoCorpo) * .42;
      x.fillStyle = '#F4E8D3'; x.fillRect(cx - bw / 2 + px * .012, ly, bw - px * .024, lh);
      x.fillStyle = mh(tom, '#000000', .1);
      if (!garrafa) { x.save(); x.translate(cx, ly + lh * .55); x.rotate(-.5); x.beginPath(); x.ellipse(0, 0, bw * .26, bw * .08, 0, 0, 6.28); x.fill(); x.fillStyle = '#4E7A2E'; x.fillRect(bw * .22, -bw * .03, bw * .1, bw * .06); x.restore(); }
      else { x.beginPath(); x.ellipse(cx, ly + lh * .55, bw * .14, bw * .2, 0, 0, 6.28); x.fill(); }
      x.fillStyle = mh(tom, '#000000', .3); x.fillRect(cx - bw * .3, ly + lh * .14, bw * .6, Math.max(1, lh * .07));
      // brilho do vidro
      x.fillStyle = 'rgba(255,255,255,.45)'; rr(cx - bw / 2 + px * .025, topoCorpo + px * .04, px * .022, (base - topoCorpo) * .75, px * .01); x.fill();
    }
    return codificar(c, fundoFixo);
  }

  /** Como desenhar cada produto: frasco, pote de mel, garrafa, castanhas, amendoins, folhas, doces, grãos ou pó. */
  // O nome principal manda: "Amendoim mel e mostarda" é amendoim (sabor), "Mel com limão" e "Pimenta com mel" são mel.
  var SOLIDOS = [
    [/amendoim/, 'amendoim'],
    [/castanha|caju|nozes|\bnoz\b|amendoa|macadamia|pistache|pecan|baru|avela/, 'castanha'],
    [/granola|chia|linhaca|gergelim|semente|\bgraos?\b|quinoa|aveia|girassol|abobora|mix de/, 'graos'],
  ];
  var LIQUIDOS = [
    [/\bmel\b|melado/, 'mel'],
    [/molho|pimenta liquida|tabasco|sriracha/, 'molho'],
    [/azeite|oleo|vinagre|extrato|essencia|xarope|shoyu|melaco/, 'garrafa'],
  ];
  var OUTROS = [
    [/passa|damasco|tamara|cranberry|goji|banana desidratada|fruta desidratada|ameixa/, 'fruta'],
    [/doce|bala|confeito|goma|jujuba|chocolate|drageado|chips|coco queimado|cocada|pacoca/, 'doce'],
    [/\bcha\b|cha |hortela|camomila|boldo|cidreira|capim|folha|louro|oregano|alecrim|manjericao|salsa|cebolinha|chimichurri|tomilho|\bervas?\b|hibisco|melissa|carqueja|espinheira/, 'folhas'],
    [/cravo|erva doce|anis|coentro|mostarda em grao|pimenta do reino em grao/, 'graos'],
  ];
  /** Categoria de castanhas, sementes, amêndoas, grãos ou petiscos nunca vira pote nem frasco. */
  var CAT_SOLIDA = /castanha|semente|amendoa|amendoim|grao|graos|oleaginosa|nuts|petisco|granola|cereais|cereal|frutas secas/;
  function procura(lista, n) { for (var i = 0; i < lista.length; i++) if (lista[i][0].test(n)) return lista[i][1]; return ''; }
  function tipoDe(nome, cat) {
    var n = semAcento(nome), solidaCat = CAT_SOLIDA.test(semAcento(cat || ''));
    var t = procura(SOLIDOS, n);
    if (t) return t;
    if (!solidaCat) { t = procura(LIQUIDOS, n); if (t) return t; }
    t = procura(OUTROS, n);
    if (t) return t;
    if (solidaCat) return /amendoa|castanha/.test(semAcento(cat)) ? 'castanha' : /amendoim/.test(semAcento(cat)) ? 'amendoim' : 'graos';
    return '';
  }
  function tomPara(it) {
    // numa categoria sólida, o mel do nome não pinta o produto de mel
    if (CAT_SOLIDA.test(semAcento(it.cat || '')) && !procura(SOLIDOS, semAcento(it.n))) {
      var t = tipoDe(it.n, it.cat);
      if (t === 'castanha') return '#D8B98C';
      if (t === 'amendoim') return '#B9824A';
    }
    return tomDe(it.n);
  }
  /** Cor do produto: a escolhida pela loja ou a do tempero pelo nome. */
  function corDe(it) { return it.c || tomPara(it); }
  // ---------- peças ----------
  function foto(it, cls, grande) {
    if (REST) return arteR(it, cls) || fotoMonteR(it, cls) || iniR(it.n, cls);
    if (it.f) return h('img', { class: cls, src: it.f, alt: '', loading: 'lazy' });
    return h('img', { class: cls + ' monte', src: poteURL(corDe(it), grande ? 480 : 200, null, tipoDe(it.n, it.cat)), alt: '' });
  }
  /** Bolinha da lista: a foto redonda ou a cor do tempero. */
  function bolinha(it, cls) {
    if (it.f) return h('img', { class: 'bola ' + (cls || ''), src: it.f, alt: '', loading: 'lazy' });
    if (REST) return fotoMonteR(it, 'bola ' + (cls || '')) || iniR(it.n, 'bola ' + (cls || ''));
    return h('span', { class: 'bola ' + (cls || ''), style: '--cor:' + corDe(it), 'aria-hidden': 'true' });
  }
  /** Novidade da casa: lançamento da loja, com o preço normal (não é promoção: nada riscado, sem selo de oferta). */
  function blocoNovidade() {
    var nv = dados.nv;
    if (!nv || !Array.isArray(nv.i) || ui.busca) return null;
    var its = nv.i.map(function (id) { return mapa['i:' + id]; }).filter(function (x) { return x && !x.dv; }).slice(0, 3);
    if (!its.length) return null;
    var lista = h('ul', { class: 'nov-its' + (its.length === 1 ? ' um' : '') });
    its.forEach(function (x) {
      var href = '#/p/' + encodeURIComponent(x.chave);
      lista.appendChild(h('li', null, h('a', { class: 'nov-it', href: href },
        x.f ? h('img', { class: 'nov-foto', src: x.f, alt: '', loading: 'lazy' }) : foto(x, 'nov-foto'),
        h('span', { class: 'nov-tx' }, h('b', { text: x.n }), h('span', { class: 'nov-preco', text: porUn(x) ? L.brl(x.pu) : por100(x.pk) + ' / 100 g' }), x.eg ? h('small', { text: 'Em reposição' }) : h('span', { class: 'nov-ver', text: COMIDA ? 'Quero provar' : 'Ver' })))));
    });
    return h('section', { class: 'nov', 'aria-label': 'Novidade da casa' },
      h('span', { class: 'nov-selo', text: 'Novo na casa' }),
      h('h2', { class: 'nov-tit', text: nv.t || 'Novidade da casa' }),
      nv.x ? h('p', { class: 'nov-texto', text: nv.x }) : null,
      lista);
  }
  function por100(pk) { return L.brl(Math.round(pk / 10)); }
  /** Preço da lista: "R$ 5,99 / 100 g" ou "R$ 25,00 / frasco 500 ml". */
  function precoPartes(it, sep) {
    if (porUn(it)) return [h('b', { text: L.brl(it.pu) }), it.pa ? h('s', { text: L.brl(it.pa) }) : null, h('small', { text: sep + '/ ' + it.ud })];
    return [h('b', { text: por100(it.pk) }), it.pa ? h('s', { text: por100(it.pa) }) : null, h('small', { text: sep + '/ 100 g' })];
  }
  function precoBloco(it) {
    return h.apply(null, ['span', { class: 'preco' + (it.pa ? ' promo' : '') }].concat(precoPartes(it, '')));
  }
  function botaoLink(icon, texto, href) {
    var a = h('a', { class: 'acao', href: href, target: '_blank', rel: 'noopener noreferrer' }, icone(icon, 20), h('span', { text: texto }));
    if (/^tel:/i.test(href)) { a.removeAttribute('target'); a.removeAttribute('rel'); }
    return a;
  }
  /** O que a loja desmarcou não volta sozinho. */
  function marcarOcultos(tem) { (Array.isArray(dados.loja.oc) ? dados.loja.oc : []).forEach(function (t) { tem[t] = 1; }); }
  function acoes() {
    var lj = dados.loja;
    var nav = h('nav', { class: 'acoes', 'aria-label': 'Fale com a loja' });
    var tem = {};
    (Array.isArray(lj.botoes) ? lj.botoes : []).forEach(function (b) {
      if (!b || b.t === 'cardapio' || typeof b.u !== 'string' || !/^(https?:|tel:)/i.test(b.u)) return;
      tem[b.t] = 1;
      nav.appendChild(botaoLink(ICONES[b.t] ? b.t : 'site', b.r, b.u));
    });
    marcarOcultos(tem);
    if (!tem.whatsapp && lj.whatsapp) nav.insertBefore(botaoLink('whatsapp', 'WhatsApp', L.urlWhatsapp(lj.whatsapp, L.comLoja('Olá, {loja}! Vim pelo catálogo.', lj.nome))), nav.firstChild);
    if (!tem.instagram && lj.instagram) nav.appendChild(botaoLink('instagram', 'Instagram', lj.instagram));
    if (!tem.maps && lj.endereco) nav.appendChild(botaoLink('maps', 'Como chegar', 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(lj.endereco)));
    return nav.childNodes.length ? nav : null;
  }
  function linhaEntrega() {
    var e = entrega(); var p = [];
    if (e.retirada) p.push(h('span', null, icone('loja', 16), 'Retirada na loja'));
    if (e.ativa) p.push(h('span', null, icone('moto', 16), (e.taxa === 'fixa' && e.valor > 0 ? 'Entrega · ' + L.brl(e.valor) : 'Entrega · taxa a combinar') + (e.minimo > 0 ? ' · mínimo ' + L.brl(e.minimo) : '') + (bairrosGratis() ? ' · ' + bairrosGratis().replace('G', 'g') : '') + (e.gratisAcima > 0 ? ' · grátis acima de ' + L.brl(e.gratisAcima) : '')));
    return p.length ? h('p', { class: 'entrega-info' }, p[0], p[1] || null) : null;
  }

  // ---------- tela inicial: topo, busca, carrossel, categorias e a lista logo abaixo ----------
  function logoEl(cls) {
    var lj = dados.loja;
    var ini = h('span', { class: cls + ' logo-ini', 'aria-hidden': 'true', text: (lj.nome || 'L').trim().charAt(0).toUpperCase() });
    // sem logo da loja: a inicial do nome num círculo na cor de destaque (o logo do Orbitei não é da loja)
    if (!lj.logo) return ini;
    var img = h('img', { class: cls, src: lj.logo, alt: 'Logomarca de ' + lj.nome });
    img.addEventListener('error', function () { if (img.parentNode) img.parentNode.replaceChild(ini, img); });
    return img;
  }
  function telaInicio() {
    var lj = dados.loja;
    var st = L.statusHorario(lj.horarios, new Date());
    var topoLoja = h('header', { class: 'topo-loja' },
      h('a', { class: 'topo-logo', href: '#/loja', 'aria-label': 'Sobre a ' + lj.nome }, logoEl('logo-mini')),
      h('div', { class: 'topo-tx' }, h('h1', { text: lj.nome }), st ? h('p', { class: 'topo-st' + (st.aberto ? ' aberto' : '') }, h('i'), st.texto) : lj.slogan ? h('p', { class: 'topo-st', text: lj.slogan }) : null),
      botaoConta('ct-topo'),
      lj.whatsapp ? h('a', { class: 'topo-wa', href: L.urlWhatsapp(lj.whatsapp, L.comLoja('Olá, {loja}! Vim pelo catálogo.', lj.nome)), target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'Falar no WhatsApp' }, icone('whatsapp', 22)) : null);
    var busca = h('input', { class: 'busca', type: 'search', placeholder: 'Buscar no catálogo', value: ui.busca, id: 'busca', autocomplete: 'off', enterkeyhint: 'search' });
    busca.addEventListener('input', function () { ui.busca = busca.value; desenharConteudo(); });
    return h('div', { class: 'wrap' }, topoLoja,
      h('div', { class: 'busca-caixa' }, icone('busca', 18), h('label', { class: 'sr', for: 'busca', text: 'Buscar produto' }), busca),
      h('main', { id: 'conteudo' }),
      h('footer', { class: 'rodape' }, h('strong', { text: lj.nome }), lj.endereco ? h('span', { text: lj.endereco }) : null, h('a', { href: '#/loja', text: 'Horários, contatos e como chegar' })));
  }

  function horariosTexto() {
    var hs = dados.loja.horarios; if (!Array.isArray(hs) || hs.length !== 7) return null;
    var dias = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    var ul = h('ul', { class: 'horarios' });
    [1, 2, 3, 4, 5, 6, 0].forEach(function (d) {
      ul.appendChild(h('li', null, h('span', { text: dias[d] }), h('span', { text: hs[d] ? L.fmtHora(hs[d][0]) + ' às ' + L.fmtHora(hs[d][1]) : 'Fechado' })));
    });
    return ul;
  }
  /** "Seg a sex 7h30–17h30 · Sáb 8h–12h": junta os dias seguidos com o mesmo horário. */
  function resumoHorario() {
    var hs = dados.loja.horarios; if (!Array.isArray(hs) || hs.length !== 7) return '';
    var nomes = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
    var ordem = [1, 2, 3, 4, 5, 6, 0], grupos = [];
    ordem.forEach(function (d) {
      var x = hs[d]; if (!x) return;
      var txt = L.fmtHora(x[0]) + '–' + L.fmtHora(x[1]);
      var ult = grupos[grupos.length - 1];
      if (ult && ult.txt === txt && ordem.indexOf(ult.fim) === ordem.indexOf(d) - 1) ult.fim = d; else grupos.push({ ini: d, fim: d, txt: txt });
    });
    return grupos.map(function (g) {
      var dias = g.ini === g.fim ? nomes[g.ini] : nomes[g.ini] + (ordem.indexOf(g.fim) - ordem.indexOf(g.ini) === 1 ? ' e ' : ' a ') + nomes[g.fim];
      return dias.charAt(0).toUpperCase() + dias.slice(1) + ' ' + g.txt;
    }).join(' · ');
  }

  // cartão pequeno (usado em "quem levou também levou")
  function cartao(it) {
    var g = qtdInicial(it);
    return h('div', { class: 'cartao' },
      h('a', { class: 'cartao-link', href: '#/p/' + encodeURIComponent(it.chave) },
        h('span', { class: 'cartao-foto' }, foto(it, 'img'), it.s ? h('em', { class: 'selo', text: it.s }) : it.mv ? h('em', { class: 'selo d', text: COMIDA ? 'Mais pedido' : 'Mais vendido' }) : null),
        h('strong', { class: 'cartao-nome', text: it.n })),
      h('div', { class: 'cartao-pe' }, precoBloco(it), it.eg ? repo(it, 'mini') :
        h('button', { class: 'mais mini', type: 'button', 'aria-label': 'Adicionar ' + qtdTxt(it, g) + ' de ' + it.n, onclick: function () { add(it.chave, g); desenhar(true); } }, icone('mais', 18))));
  }

  // carrossel que passa sozinho: ofertas e mixes (o próximo cartão aparece na borda)
  var animBanner = 0;
  function bolinhasSlide(cores) {
    var box = h('span', { class: 'slide-bolas', 'aria-hidden': 'true' });
    cores.slice(0, 3).forEach(function (c, i) { box.appendChild(h('i', { class: 'sb' + i, style: '--cor:' + c })); });
    return box;
  }
  function banner() {
    var slides = [];
    kits.filter(function (k) { return k.r; }).forEach(function (kt) {
      slides.push({ selo: ROTULO_KIT[kt.t] || 'Kit', titulo: kt.n, linha: kt.ch || kt.d || descKit(kt), de: kt.s ? L.brl(kt.s) : '', por: L.brl(kt.p), cor: kt.c || 'p',
        arte: kt.f ? h('img', { class: 'slide-foto', src: kt.f, alt: '' }) : bolinhasSlide(kt.partes.map(function (x) { return corDe(x.it); })), kit: kt, bt: kt.t === 'combo' ? 'Adicionar combo' : kt.t === 'oferta' ? 'Adicionar oferta' : 'Adicionar kit' });
    });
    var ofertas = dados.categorias.filter(function (c) { return c.nome === 'Ofertas'; })[0];
    (ofertas ? ofertas.itens : []).slice(0, 4).forEach(function (it) {
      var x = mapa[item('Ofertas', it).chave] || item('Ofertas', it);
      slides.push({ selo: x.s || 'Oferta', titulo: x.n, de: x.pa ? (porUn(x) ? L.brl(x.pa) : por100(x.pa)) : '', por: porUn(x) ? L.brl(x.pu) + ' / ' + x.ud : por100(x.pk) + ' / 100 g', cor: 'd', arte: x.f ? h('img', { class: 'slide-foto', src: x.f, alt: '' }) : bolinhasSlide([corDe(x)]), href: '#/p/' + encodeURIComponent(x.chave), bt: 'Quero' });
    });
    (dados.mixes || []).slice(0, 3).forEach(function (m) {
      var its = m.i.map(function (id) { return mapa['i:' + id]; }).filter(Boolean); if (its.length < 2) return;
      var tot = 0; its.forEach(function (y) { tot += L.precoItem(m.g, y.pk); });
      // diz o que vem no mix: o cliente entende que leva os temperos, não o prato
      var nomesT = (m.t && m.t.length ? m.t : its.map(function (y) { return y.n; }));
      var leva = nomesT.length > 1 ? nomesT.slice(0, -1).join(', ') + ' e ' + nomesT[nomesT.length - 1] : nomesT[0];
      slides.push({ selo: 'Mix de temperos', titulo: m.n, linha: 'Leva ' + leva, sub: L.fmtGramas(m.g) + ' de cada' + (m.d ? ' · ' + m.d : ''), por: L.brl(tot), cor: 'p', arte: bolinhasSlide(its.map(corDe)), mix: m, bt: 'Adicionar combo', compacto: true });
    });
    if (!slides.length) return null;
    var trilho = h('div', { class: 'banner-trilho', role: 'region', 'aria-label': 'Ofertas e mixes' });
    var pontos = h('div', { class: 'banner-pontos', 'aria-hidden': 'true' });
    slides.forEach(function (sl, i) {
      var bt = sl.kit
        ? h('button', { class: 'banner-bt', type: 'button', onclick: function () { addKit(sl.kit); desenhar(true); } }, sl.bt)
        : sl.mix
        ? h('button', { class: 'banner-bt', type: 'button', onclick: function () { var its = sl.mix.i.map(function (id) { return mapa['i:' + id]; }).filter(Boolean); var ok = true; its.forEach(function (y) { if (ok && !add(y.chave, sl.mix.g, true)) ok = false; }); if (ok) avisar('Temperos de ' + sl.mix.n.replace(/^temperos para /i, '') + ' no pedido'); desenhar(true); } }, sl.bt)
        : h('a', { class: 'banner-bt', href: sl.href }, sl.bt);
      var corHex = /^#/.test(sl.cor) ? sl.cor : '';
      trilho.appendChild(h('article', { class: 'banner-slide c-' + (corHex ? 'x' : sl.cor) + (sl.compacto ? ' compacto' : ''), style: corHex ? 'background:' + corHex + ';color:' + (lumHex(corHex) > 0.4 ? '#2b1d17' : '#ffffff') : null },
        h('div', { class: 'banner-tx' }, h('em', { text: sl.selo }), h('strong', { text: sl.titulo }), sl.linha ? h('span', { text: sl.linha }) : null, sl.sub ? h('small', { class: 'banner-sub', text: sl.sub }) : null,
          h('span', { class: 'banner-preco' }, sl.de ? h('s', { text: sl.de }) : null, h('b', { text: sl.por })), bt),
        sl.arte));
      pontos.appendChild(h('i', { class: i ? '' : 'on' }));
    });
    trilho.addEventListener('scroll', function () {
      var w = trilho.firstChild ? trilho.firstChild.getBoundingClientRect().width + 10 : trilho.clientWidth;
      var i = Math.round(trilho.scrollLeft / Math.max(1, w));
      Array.prototype.forEach.call(pontos.children, function (p, k) { p.className = k === i ? 'on' : ''; });
    }, { passive: true });
    clearInterval(animBanner);
    var reduzir = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (slides.length > 1) {
      var parado = false;
      trilho.addEventListener('touchstart', function () { parado = true; }, { passive: true });
      animBanner = setInterval(function () {
        if (parado || !trilho.isConnected) return;
        var w = trilho.firstChild.getBoundingClientRect().width + 10;
        var i = Math.round(trilho.scrollLeft / w);
        trilho.scrollTo({ left: ((i + 1) % slides.length) * w, behavior: reduzir ? 'auto' : 'smooth' });
      }, reduzir ? 7000 : 5000);
    }
    return h('section', { class: 'banner' }, trilho, slides.length > 1 ? pontos : null);
  }

  // ícones de traço das categorias (escolhidos pelo nome)
  var ICONES_CAT = [
    [/^mais vendidos$/, '<path d="M12 3c2 4 6 6 6 11a6 6 0 01-12 0c0-3 2-5 3-7 .5 2 1.5 3 3 3.5C12 8 11 6 12 3z"/>'],
    [/^kits/, '<rect x="4" y="10" width="16" height="10" rx="1.5"/><path d="M3 7h18v3H3zM12 7v13M12 7C10 3 6 3.5 6.5 5.5S10 7 12 7zM12 7c2-4 6-3.5 5.5-1.5S14 7 12 7z"/>'],
    [/^ofertas$/, '<path d="M3.5 12.5V4.5a1 1 0 011-1h8l8 8-9 9z"/><circle cx="8" cy="8" r="1.4"/>'],
    [/^chegou agora$/, '<path d="M12 3v5M12 16v5M3 12h5M16 12h5M6.5 6.5l2.5 2.5M15 15l2.5 2.5M17.5 6.5L15 9M9 15l-2.5 2.5"/>'],
    [/\bchas?\b|infus|ervas/, '<path d="M5 9h12v4a6 6 0 01-6 6 6 6 0 01-6-6zM17 10h1.5a2.5 2.5 0 010 5H17M9 3c-1 1.5 1 2.5 0 4M13 3c-1 1.5 1 2.5 0 4"/>'],
    [/farinha|fecula|amido|polvilho/, '<path d="M12 21V7M12 9c-2.5-.5-4-2.5-4-5 2.5.5 4 2.5 4 5zM12 9c2.5-.5 4-2.5 4-5-2.5.5-4 2.5-4 5zM12 14c-2.5-.5-4-2.5-4-5 2.5.5 4 2.5 4 5zM12 14c2.5-.5 4-2.5 4-5-2.5.5-4 2.5-4 5z"/>'],
    [/semente|castanha|grao|graos|amendoim|oleaginosa|granola|cereal/, '<path d="M7 9c2-3 6-2 6 2s-4 8-6 6-2-5 0-8zM15 6c3-2 6 0 5 4s-4 6-6 4-1-6 1-8z"/>'],
    [/argila|cosmet|beleza|banho|sabonete/, '<path d="M8 4h8M9 4v3c-3 1.5-4 4-4 7 0 4 3 6 7 6s7-2 7-6c0-3-1-5.5-4-7V4M6.5 13c3.5 1.2 7.5 1.2 11 0"/>'],
    [/\bmel\b|doce|chocolate/, '<path d="M12 3s6 6.5 6 11a6 6 0 01-12 0c0-4.5 6-11 6-11z"/>'],
    [/tempero|especiaria|condimento|pimenta|sal\b|molho/, '<path d="M5 19C5 10 11 5 20 4c0 9-5 15-15 15zM5 19l9-9"/>'],
    // lojas de comida pronta e outros ramos: cada tipo com o seu ícone (nada de sacola repetida)
    [/hamburg|burguer|burger|lanche|sanduiche|smash/, '<path d="M4 11a8 6 0 0116 0zM3.5 14h17M5 17h14a1 1 0 01-1 2H6a1 1 0 01-1-2z"/>'],
    [/combo|promoc|kit/, '<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M8 8V6a2 2 0 012-2h4a2 2 0 012 2v2M3 13h18"/>'],
    [/acompanha|batata|porc|frita/, '<path d="M6 10h12l-1.5 10h-9zM8 10l-1-6M11 10V3M14 10l1-6M17 10l1.5-4"/>'],
    [/bebida|refri|suco|agua|cerveja|drink|cafe/, '<path d="M7 4h10l-1.5 16h-7zM6.5 9h11M14 4l2-2"/>'],
    [/adiciona|extra|opcoe|opcao|complemento/, '<circle cx="12" cy="12" r="8"/><path d="M12 8v8M8 12h8"/>'],
    [/pizza/, '<path d="M12 21L3.5 6a14 14 0 0117 0zM9 9h.01M14 11h.01M11 14h.01"/>'],
    [/sobremesa|sorvete|acai|aca/, '<path d="M8 11a4 4 0 118 0M7 11h10l-5 10zM12 3v2"/>'],
    [/salgad|pastel|esfiha|coxinha|padaria|pao|paes|bolo/, '<path d="M4 14c0-5 4-8 8-8s8 3 8 8v2H4zM8 10l1 3M12 9v4M16 10l-1 3"/>'],
    [/carne|frango|churras|espeto|peixe/, '<path d="M14 4c4 0 6 3 6 6 0 5-6 10-11 10-3 0-5-2-5-5 0-6 5-11 10-11zM9 15h.01"/>'],
    [/fruta|verdura|legume|horti|salada|natural/, '<path d="M12 7c-4 0-7 3-7 7s3 7 7 7 7-3 7-7-3-7-7-7zM12 7c0-2 1-4 3-4"/>'],
  ];
  function iconeCat(nome) {
    var n = semAcento(nome), p = '<path d="M5 9h14l-1.5 11h-11zM9 9V7a3 3 0 016 0v2"/>';
    if (n === 'todos') p = '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>';
    else
    for (var i = 0; i < ICONES_CAT.length; i++) if (ICONES_CAT[i][0].test(n)) { p = ICONES_CAT[i][1]; break; }
    var s = icone('mais', 26); s.innerHTML = p; return s; // caminhos fixos deste arquivo
  }
  /** Quadradinhos lado a lado: Mais vendidos primeiro, depois ofertas, novidades e as categorias da loja. */
  function abasInicio() {
    var out = [];
    ['Mais vendidos', 'Ofertas', 'Chegou agora'].forEach(function (nome) {
      dados.categorias.forEach(function (c, idx) { if (c.nome === nome && c.itens.length) out.push({ chave: 'c' + idx, c: c }); });
      if (nome === 'Mais vendidos' && kits.length) out.push({ chave: 'kits', c: { nome: 'Kits e combos', itens: [] }, kits: true });
    });
    var reais = categoriasReais();
    reais.forEach(function (x) { out.push({ chave: 'c' + x.idx, c: x.c }); });
    // "Todos": a loja inteira numa lista, separada por categoria (logo depois de Mais vendidos)
    if (reais.length > 1) out.splice(out.length && out[0].c.nome === 'Mais vendidos' ? 1 : 0, 0, { chave: 'todos', c: { nome: 'Todos', itens: [] }, todos: reais });
    return out;
  }
  /**
   * Faixa que rola para o lado (abas): setas nas pontas e um esmaecido mostram que tem mais.
   * No celular dá para arrastar; no computador, as setas e a roda do mouse levam para o lado.
   */
  function rolavel(el) {
    var esq = h('button', { class: 'rol-seta esq', type: 'button', 'aria-label': 'Ver as categorias anteriores' }, icone('voltar', 18));
    var dir = h('button', { class: 'rol-seta dir', type: 'button', 'aria-label': 'Ver mais categorias' }, icone('voltar', 18));
    var box = h('div', { class: 'rol' }, el, esq, dir);
    function upd() {
      var max = el.scrollWidth - el.clientWidth;
      box.classList.toggle('tem-esq', el.scrollLeft > 4);
      box.classList.toggle('tem-dir', el.scrollLeft < max - 4);
    }
    function passo(d) { el.scrollBy({ left: d * Math.max(160, el.clientWidth * 0.7), behavior: 'smooth' }); }
    esq.addEventListener('click', function () { passo(-1); });
    dir.addEventListener('click', function () { passo(1); });
    el.addEventListener('scroll', upd, { passive: true });
    // roda do mouse (para cima/baixo) rola a faixa para o lado enquanto ainda tem para onde ir
    el.addEventListener('wheel', function (e) {
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      var max = el.scrollWidth - el.clientWidth;
      if (max <= 0 || (e.deltaY > 0 && el.scrollLeft >= max - 1) || (e.deltaY < 0 && el.scrollLeft <= 0)) return;
      e.preventDefault(); el.scrollLeft += e.deltaY;
    }, { passive: false });
    if (window.ResizeObserver) new ResizeObserver(upd).observe(el);
    setTimeout(upd, 0); setTimeout(upd, 400);
    return box;
  }
  function quadradinhos(abas, atual) {
    var nav = h('nav', { class: 'quads', 'aria-label': 'Categorias', id: 'categorias' });
    abas.forEach(function (a) {
      var on = a.chave === atual;
      nav.appendChild(h('button', { class: 'quad' + (on ? ' on' : ''), type: 'button', 'aria-pressed': on ? 'true' : 'false',
        onclick: function () { ui.cat = a.chave; desenharConteudo(true); var el = document.querySelector('.quad.on'); if (el && el.scrollIntoView) el.scrollIntoView({ inline: 'nearest', block: 'nearest' }); } },
        iconeCat(a.c.nome), h('span', { text: a.c.nome })));
    });
    return rolavel(nav);
  }

  function linha(it) {
    if (porUn(it)) return linhaUn(it);
    var g = carrinho[it.chave];
    var passo = Math.max(50, min());
    var href = '#/p/' + encodeURIComponent(it.chave);
    function refazer() {
      var novo = linha(it);
      if (li.parentNode) li.parentNode.replaceChild(novo, li);
      var b = novo.querySelector('.stp-bt:last-child, .mais'); if (b) b.focus();
      desenharBarra();
    }
    var dir;
    if (it.eg) dir = repo(it);
    else if (g) {
      var tira = g - passo < min();
      dir = h('div', { class: 'stp', role: 'group', 'aria-label': it.n + ' no pedido' },
        h('button', { type: 'button', class: 'stp-bt', 'aria-label': tira ? 'Tirar ' + it.n + ' do pedido' : 'Menos ' + L.fmtGramas(passo) + ' de ' + it.n,
          onclick: function () { if (tira) delete carrinho[it.chave]; else carrinho[it.chave] = g - passo; guardar(); refazer(); } }, tira ? icone('x', 16) : '−'),
        h('span', { class: 'stp-v', text: L.fmtGramas(g) }),
        h('button', { type: 'button', class: 'stp-bt', 'aria-label': 'Mais ' + L.fmtGramas(passo) + ' de ' + it.n, onclick: function () { carrinho[it.chave] = g + passo; guardar(); refazer(); } }, '+'));
    } else {
      var ini = pesoPadrao(it.chave);
      dir = h('button', { class: 'mais', type: 'button', 'aria-label': 'Adicionar ' + L.fmtGramas(ini) + ' de ' + it.n, onclick: function () { add(it.chave, ini); refazer(); } }, icone('mais', 20));
    }
    var li = h('li', { class: 'linha' + (g ? ' no-pedido' : '') },
      h('a', { class: 'linha-foto', href: href, tabindex: '-1', 'aria-hidden': 'true' }, bolinha(it)),
      h('a', { class: 'linha-meio', href: href },
        h('span', { class: 'linha-nome' }, it.n, tiquete(it, true), it.s && !tiquete(it) ? h('em', { class: 'selo', text: it.s }) : null),
        h('span', { class: 'linha-preco' + (it.pa ? ' promo' : '') }, h('b', { text: por100(it.pk) }), it.pa ? h('s', { text: por100(it.pa) }) : null, h('small', { text: ' / 100 g' }))),
      dir);
    return li;
  }
  /** Linha de quem é vendido inteiro: "R$ 25,00 / frasco 500 ml" e − 2 +. */
  function linhaUn(it) {
    var q = carrinho[it.chave];
    var href = '#/p/' + encodeURIComponent(it.chave);
    function refazer() {
      var novo = linhaUn(it);
      if (li.parentNode) li.parentNode.replaceChild(novo, li);
      var b = novo.querySelector('.stp-bt:last-child, .mais'); if (b) b.focus();
      desenharBarra();
    }
    var comAd = !it.eg && adsDo(it).length;
    var dir = it.eg ? repo(it) : q && !comAd ? stepperQtd(it, refazer)
      : h('button', { class: 'mais', type: 'button', 'aria-label': 'Adicionar 1 ' + it.ud + ' de ' + it.n, onclick: function () { if (comAd) return perguntarAdicionais(it, refazer); add(it.chave, 1); refazer(); } }, icone('mais', 20));
    var li = h('li', { class: 'linha' + (q || totalCom(it.chave) ? ' no-pedido' : '') },
      h('a', { class: 'linha-foto', href: href, tabindex: '-1', 'aria-hidden': 'true' }, bolinha(it)),
      h.apply(null, ['a', { class: 'linha-meio', href: href },
        h('span', { class: 'linha-nome' }, it.n, tiquete(it, true), it.s && !tiquete(it) ? h('em', { class: 'selo', text: it.s }) : null),
        h.apply(null, ['span', { class: 'linha-preco' + (it.pa ? ' promo' : '') }].concat(precoPartes(it, ' ')))]),
      dir);
    return li;
  }
  /** − n + de um item vendido por unidade. */
  function stepperQtd(it, refazer) {
    var q = carrinho[it.chave];
    return h('div', { class: 'stp', role: 'group', 'aria-label': it.n + ' no pedido' },
      h('button', { type: 'button', class: 'stp-bt', 'aria-label': q <= 1 ? 'Tirar ' + it.n + ' do pedido' : 'Um a menos de ' + it.n, onclick: function () { if (q <= 1) delete carrinho[it.chave]; else carrinho[it.chave] = q - 1; guardar(); refazer(); } }, q <= 1 ? icone('x', 16) : '−'),
      h('span', { class: 'stp-v', text: String(q) }),
      h('button', { type: 'button', class: 'stp-bt', 'aria-label': 'Mais um de ' + it.n, disabled: q >= 99, onclick: function () { carrinho[it.chave] = Math.min(99, q + 1); guardar(); refazer(); } }, '+'));
  }

  function bolasMini(kt) {
    if (kt.f) return h('img', { class: 'bola', src: kt.f, alt: '' });
    var b = h('span', { class: 'bolas-mini', 'aria-hidden': 'true' });
    kt.partes.slice(0, 3).forEach(function (x) { b.appendChild(h('i', { style: '--cor:' + corDe(x.it) })); });
    return b;
  }
  function stepperUn(chave, nome, refazer) {
    var q = carrinho[chave];
    return h('div', { class: 'stp', role: 'group', 'aria-label': nome + ' no pedido' },
      h('button', { type: 'button', class: 'stp-bt', 'aria-label': q <= 1 ? 'Tirar ' + nome + ' do pedido' : 'Um ' + nome + ' a menos', onclick: function () { if (q <= 1) delete carrinho[chave]; else carrinho[chave] = q - 1; guardar(); refazer(); } }, q <= 1 ? icone('x', 16) : '−'),
      h('span', { class: 'stp-v', text: q + (q === 1 ? ' kit' : ' kits') }),
      h('button', { type: 'button', class: 'stp-bt', 'aria-label': 'Mais um ' + nome, onclick: function () { carrinho[chave] = q + 1; guardar(); refazer(); } }, '+'));
  }
  function linhaKit(kt) {
    function refazer() { var novo = linhaKit(kt); if (li.parentNode) li.parentNode.replaceChild(novo, li); var b = novo.querySelector('.stp-bt:last-child, .mais'); if (b) b.focus(); desenharBarra(); }
    var dir = carrinho[kt.chave] ? stepperUn(kt.chave, kt.n, refazer)
      : h('button', { class: 'mais', type: 'button', 'aria-label': 'Adicionar ' + kt.n, onclick: function () { addKit(kt); refazer(); } }, icone('mais', 20));
    var li = h('li', { class: 'linha linha-kit' + (carrinho[kt.chave] ? ' no-pedido' : '') },
      h('span', { class: 'linha-foto' }, bolasMini(kt)),
      h('div', { class: 'linha-meio' },
        h('span', { class: 'linha-nome' }, kt.n, h('em', { class: 'selo d', text: ROTULO_KIT[kt.t] || 'Kit' })),
        h('span', { class: 'linha-kit-itens', text: descKit(kt) }),
        h('span', { class: 'linha-preco' }, kt.s ? h('s', { text: L.brl(kt.s) }) : null, h('b', { text: ' ' + L.brl(kt.p) }))),
      dir);
    return li;
  }

  function desenharConteudo(manter) {
    var main = document.getElementById('conteudo'); if (!main) return;
    if (REST) return desenharConteudoR(main, manter);
    var y = window.scrollY;
    main.textContent = '';
    var q = semAcento(ui.busca.trim());
    if (q) {
      var achou = todosItens().filter(function (i) { return semAcento(i.n).indexOf(q) >= 0 || semAcento(i.cat).indexOf(q) >= 0; });
      var ul = h('ul', { class: 'lista' });
      achou.forEach(function (i) { ul.appendChild(linha(i)); });
      main.appendChild(h('section', { class: 'secao' }, h('h2', { class: 'secao-cab', text: achou.length ? 'Resultados' : 'Nada encontrado' }),
        achou.length ? ul : h('p', { class: 'vazio', text: 'Tente outro nome ou fale com a gente no WhatsApp.' })));
    } else {
      var ult = blocoUltimo(); if (ult) main.appendChild(ult);
      var nov = blocoNovidade(); if (nov) main.appendChild(nov);
      var casaE = heroR(true); if (casaE) main.appendChild(casaE);
      var b = banner(); if (b) main.appendChild(b);
      var abas = abasInicio();
      if (!abas.length) { main.appendChild(h('p', { class: 'vazio', text: 'O catálogo está sem produtos no momento.' })); if (manter) window.scrollTo(0, y); return; }
      if (!abas.some(function (a) { return a.chave === ui.cat; })) ui.cat = abas[0].chave;
      var atual = abas.filter(function (a) { return a.chave === ui.cat; })[0];
      main.appendChild(quadradinhos(abas, ui.cat));
      if (atual.todos) {
        var total = 0;
        var secoes = atual.todos.map(function (x) {
          var ul = h('ul', { class: 'lista' });
          x.c.itens.forEach(function (it) { total++; ul.appendChild(linha(mapa[item(x.c.nome, it).chave] || item(x.c.nome, it))); });
          var porPeso = x.c.itens.every(function (i) { return i.pk > 0; });
          return h('section', { class: 'todos-cat', 'aria-label': x.c.nome },
            h('div', { class: 'todos-cab' }, h('h3', { text: x.c.nome }), h('span', { text: x.c.itens.length + (x.c.itens.length === 1 ? ' produto' : ' produtos') + (porPeso ? ' · preço por 100 g' : '') })),
            ul);
        });
        main.appendChild(h.apply(null, ['section', { class: 'secao', 'aria-live': 'polite' },
          h('div', { class: 'secao-topo' }, h('h2', { class: 'secao-cab', text: 'Todos os produtos' }), h('span', { text: total + ' produtos' }))].concat(secoes)));
        if (manter) window.scrollTo(0, y);
        return;
      }
      var lista = h('ul', { class: 'lista' });
      if (atual.kits) kits.forEach(function (kt) { lista.appendChild(linhaKit(kt)); });
      else atual.c.itens.forEach(function (it) { lista.appendChild(linha(mapa[item(atual.c.nome, it).chave] || item(atual.c.nome, it))); });
      main.appendChild(h('section', { class: 'secao', 'aria-live': 'polite' },
        h('div', { class: 'secao-topo' }, h('h2', { class: 'secao-cab', text: atual.c.nome }), h('span', { text: atual.kits ? 'preço do kit' : atual.c.itens.some(function (x) { return x.pu > 0 && !(x.pk > 0); }) ? '' : 'preço por 100 g' })),
        lista));
      // destaque (Mais vendidos, Ofertas, kits): depois dele vêm todas as categorias, para o cliente rolar o catálogo inteiro
      var reais = categoriasReais();
      if (atual.kits || DESTAQUES[atual.c.nome]) {
        reais.forEach(function (x) {
          var ul2 = h('ul', { class: 'lista' });
          x.c.itens.forEach(function (it) { ul2.appendChild(linha(mapa[item(x.c.nome, it).chave] || item(x.c.nome, it))); });
          var porPeso = x.c.itens.every(function (i) { return i.pk > 0; });
          main.appendChild(h('section', { class: 'secao secao-seguinte', 'aria-label': x.c.nome },
            h('div', { class: 'secao-topo' }, h('h2', { class: 'secao-cab', text: x.c.nome }), h('span', { text: porPeso ? 'preço por 100 g' : '' })),
            ul2));
        });
      }
    }
    if (manter) window.scrollTo(0, y);
  }

  // ---------- restaurante: combos com escolha, adicionais e sugestão ao adicionar ----------
  var gruposR = {}, adicionaisR = [], sugeridos = {};
  function indexarExtrasR() {
    gruposR = {}; adicionaisR = [];
    (Array.isArray(dados.gr) ? dados.gr : []).forEach(function (g) {
      if (!g || typeof g.id !== 'string' || !Array.isArray(g.o)) return;
      var ops = g.o.map(function (o) { var it = mapa['i:' + o.i]; return it ? { it: it, r: String(o.r || it.n).slice(0, 60) } : null; }).filter(Boolean);
      if (ops.length < (g.sb === 1 ? 1 : 2)) return;
      if (g.sb !== 1) ops.sort(function (a, b) { return a.it.pu - b.it.pu; });
      else ops.sort(function (a, b) { return (a.it.eg ? 1 : 0) - (b.it.eg ? 1 : 0); });
      var pus = ops.map(function (o) { return o.it.pu; });
      var ft = ops.filter(function (o) { return o.it.f; })[0];
      var fm = typeof g.f === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(g.f) ? g.f : '';
      if (fm && /^foto-[a-z0-9]{6,40}$/.test(g.fg || '')) FOTOG[fm] = g.fg;
      gruposR[g.id] = { id: g.id, n: String(g.n || '').slice(0, 60), d: String(g.d || '').slice(0, 160), q: String(g.q || 'Escolha uma opção').slice(0, 60), s: typeof g.s === 'string' ? g.s.slice(0, 24) : '', o: ops, sb: g.sb === 1, f: fm || (ft ? ft.it.f : null), min: Math.min.apply(null, pus), igual: g.sb === 1 && Math.min.apply(null, pus) === Math.max.apply(null, pus) };
    });
    (Array.isArray(dados.ad) ? dados.ad : []).forEach(function (a) {
      if (a && typeof a.i === 'string' && typeof a.n === 'string' && a.p >= 0) adicionaisR.push({ i: a.i, n: a.n.slice(0, 40), p: Math.round(a.p), m: Math.max(1, Math.min(10, a.m || 1)) });
    });
  }
  function adDe(id) { for (var i = 0; i < adicionaisR.length; i++) if (adicionaisR[i].i === id) return adicionaisR[i]; return null; }
  function somaAd(sel) { return Object.keys(sel).reduce(function (t, id) { var a = adDe(id); return t + (a ? a.p * sel[id] : 0); }, 0); }
  function chaveComAd(chave, sel) {
    var ps = Object.keys(sel).filter(function (id) { return sel[id] > 0 && adDe(id); }).sort().map(function (id) { return id + '.' + sel[id]; });
    return ps.length ? chave + '|a=' + ps.join(',') : chave;
  }
  /** Lanche com adicionais: vira uma linha própria do pedido ("Smash + Bacon, 2x Requeijão"), com o preço somado. */
  function derivar(k) {
    if (mapa[k]) return mapa[k];
    var p = k.indexOf('|a='); if (p < 0) return null;
    var base = mapa[k.slice(0, p)]; if (!base || !porUn(base)) return null;
    var nomes = [], soma = 0, ok = true;
    k.slice(p + 3).split(',').forEach(function (x) {
      var m = /^(.+)\.(\d+)$/.exec(x), a = m && adDe(m[1]), q = m ? Number(m[2]) : 0;
      if (!a || !(q >= 1 && q <= a.m)) { ok = false; return; }
      nomes.push((q > 1 ? q + 'x ' : '') + a.n); soma += a.p * q;
    });
    if (!ok || !nomes.length) return null;
    var d = Object.assign({}, base, { chave: k, n: (base.n + ' + ' + nomes.join(', ')).slice(0, 118), pu: base.pu + soma, pa: 0, s: '', dv: true });
    mapa[k] = d;
    return d;
  }
  /**
   * Confere uma linha guardada (pedido anterior ou deixado aberto) com o catálogo de hoje.
   * Devolve { chave, faltou } já sem o adicional que saiu, ou null se o produto ou o kit não existe mais.
   */
  function conferirLinha(k) {
    if (k.indexOf('k:') === 0) return kitDe(k) ? { chave: k, faltou: 0 } : null;
    var p = k.indexOf('|a='), base = mapa[p < 0 ? k : k.slice(0, p)];
    if (!base || base.eg) return null;
    if (p < 0) return { chave: k, faltou: 0 };
    var sel = {}, faltou = 0;
    k.slice(p + 3).split(',').forEach(function (x) { var m = /^(.+)\.(\d+)$/.exec(x), a = m && adDe(m[1]); if (a) sel[a.i] = Math.min(a.m, Number(m[2])); else faltou++; });
    var nova = chaveComAd(base.chave, sel);
    if (nova !== base.chave && !derivar(nova)) return null;
    return { chave: nova, faltou: faltou };
  }
  /** Pedido deixado aberto: tira o que saiu do catálogo e conta para a pessoa (nada some calado). */
  function conferirCarrinho(calado) {
    var fora = 0, semAd = 0, novo = {};
    Object.keys(carrinho).forEach(function (k) {
      var r = conferirLinha(k);
      if (!r) { fora++; return; }
      if (r.faltou) semAd++;
      novo[r.chave] = (novo[r.chave] || 0) + carrinho[k];
    });
    if (!fora && !semAd) return;
    carrinho = novo;
    if (calado) return; // quem chamou conta item por item
    guardar();
    var msg = [fora ? (fora === 1 ? '1 item saiu' : fora + ' itens saíram') + ' do cardápio' : '', semAd ? 'um adicional não está disponível hoje' : ''].filter(Boolean).join(' e ');
    setTimeout(function () { avisar('Seu pedido mudou: ' + msg + '. Confira antes de enviar.', 6000); }, 600);
  }
  /** Adicionais que este produto aceita: todos (ua = true) ou só os da lista. */
  function adsDo(it) { return it.ua === true ? adicionaisR : Array.isArray(it.ua) ? adicionaisR.filter(function (a) { return it.ua.indexOf(a.i) >= 0; }) : []; }
  function blocoAdicionais(sel, mudou, ads, titulo, curta) {
    var lista = h('ul', { class: 'ad-lista' });
    (ads || adicionaisR).forEach(function (a) {
      var ja = sel[a.i] || 0;
      var v = h('b', { text: String(ja), 'aria-live': 'polite' });
      var menos = h('button', { type: 'button', 'aria-label': 'Tirar ' + a.n, disabled: ja <= 0 }, icone('menos', 18));
      var mais = h('button', { type: 'button', 'aria-label': 'Adicionar ' + a.n }, icone('mais', 18));
      function pintar() { var q = sel[a.i] || 0; v.textContent = String(q); menos.disabled = q <= 0; mais.disabled = q >= a.m; li.classList.toggle('on', q > 0); mudou(); }
      menos.addEventListener('click', function () { sel[a.i] = Math.max(0, (sel[a.i] || 0) - 1); if (!sel[a.i]) delete sel[a.i]; pintar(); });
      mais.addEventListener('click', function () { sel[a.i] = Math.min(a.m, (sel[a.i] || 0) + 1); pintar(); });
      var li = h('li', null, h('span', { class: 'ad-nome' }, a.n, h('small', { text: '+ ' + L.brl(a.p) })), h('span', { class: 'ad-stp' }, menos, v, mais));
      if (ja) { li.classList.add('on'); mais.disabled = ja >= a.m; }
      lista.appendChild(li);
    });
    // lista comprida não pode ficar entre o cliente e o botão: 4 à vista, o resto a um toque
    var resto = curta && lista.children.length > 5 ? lista.children.length - 4 : 0, ver = null;
    if (resto) {
      lista.classList.add('curta');
      ver = h('button', { type: 'button', class: 'ad-ver', 'aria-expanded': 'false', onclick: function () { lista.classList.remove('curta'); ver.remove(); var p = lista.children[4].querySelector('button:last-child'); if (p) p.focus({ preventScroll: true }); } }, 'Ver todos os ' + lista.children.length + ' adicionais');
    }
    return h('section', { class: 'ad' + (curta ? ' enxuto' : '') }, h('h3', { text: titulo || 'Turbine seu lanche' }), curta ? null : h('p', { class: 'ad-dica', text: 'Opcional. Toque no + para acrescentar.' }), lista, ver);
  }
  /** Quantos deste produto há no pedido, somando os com adicionais. */
  function totalCom(chave) { return Object.keys(carrinho).reduce(function (t, k) { return k === chave || k.indexOf(chave + '|a=') === 0 ? t + carrinho[k] : t; }, 0); }
  /** Lanche que aceita adicionais: antes de entrar no pedido, a folha pergunta. Um toque segue sem nada. */
  function perguntarAdicionais(it, depois) {
    var velho = document.getElementById('pergunta-ad'); if (velho) velho.remove();
    var ups = document.getElementById('ups'); if (ups) ups.remove();
    var sel = {};
    var botao = h('button', { class: 'b', type: 'button' });
    function pintar() {
      var com = Object.keys(sel).length > 0;
      botao.textContent = (com ? 'Adicionar · ' : 'Sem adicionais · ') + L.brl(it.pu + somaAd(sel));
    }
    var bloco = blocoAdicionais(sel, pintar, adsDo(it), 'Quer turbinar?');
    var titulo = h('h2', { id: 'pad-titulo', text: it.n });
    var dlg = h('dialog', { id: 'pergunta-ad', class: 'pad', 'aria-labelledby': 'pad-titulo' },
      h('div', { class: 'pad-topo' }, it.f ? h('img', { src: it.f, alt: '' }) : null, h('div', null, titulo, h('span', { text: L.brl(it.pu) }), selinhoBrinde(it.i), notaBrinde(it.i)),
        h('button', { type: 'button', class: 'ups-x', 'aria-label': 'Fechar', onclick: function () { dlg.close(); } }, icone('x', 20))),
      h('div', { class: 'pad-corpo' }, bloco),
      h('div', { class: 'pad-pe' }, botao));
    botao.addEventListener('click', function () {
      var k = chaveComAd(it.chave, sel);
      if (k !== it.chave) derivar(k);
      if (!add(k, 1)) return;
      dlg.close();
      depois();
      setTimeout(function () { sugerirApos(it); }, 350);
    });
    function mudou() { dlg.close(); }
    dlg.addEventListener('click', function (ev) { if (ev.target === dlg) dlg.close(); });
    dlg.addEventListener('close', function () { window.removeEventListener('hashchange', mudou); document.documentElement.classList.remove('ct-sem-rolar'); dlg.remove(); });
    window.addEventListener('hashchange', mudou);
    pintar();
    document.body.appendChild(dlg);
    document.documentElement.classList.add('ct-sem-rolar');
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
  }
  function linhaGrupoR(g, soTexto) {
    var href = '#/g/' + encodeURIComponent(g.id);
    var noPed = g.o.some(function (o) { return Object.keys(carrinho).some(function (k) { return k === o.it.chave || k.indexOf(o.it.chave + '|') === 0; }); });
    return h('article', { class: 'r-linha r-grupo' + (soTexto ? ' r-linha-tx' : '') + (noPed ? ' no-pedido' : '') },
      soTexto ? null : h('a', { class: 'r-linha-foto', href: href, tabindex: '-1', 'aria-hidden': 'true' }, g.f ? fotoR(g.f, g.n) : h('span', { class: 'r-sem-ft' })),
      h('div', { class: 'r-linha-meio' },
        g.s ? h('em', { class: 'r-selo r-selo-linha', text: g.s }) : null,
        h('a', { class: 'r-card-nome', href: href, text: g.n }),
        g.d ? h('p', { class: 'r-card-desc', text: g.d }) : null,
        h('span', { class: 'r-preco' }, g.igual ? null : h('small', { class: 'r-apartir', text: 'a partir de ' }), L.brl(g.min))),
      h('a', { class: 'r-mais', href: href, 'aria-label': 'Escolher o ' + g.n }, icone('mais', 22)));
  }
  /** O mesmo combo em pé, para a grade de duas colunas (Mais pedidos): foto em cima, como os lanches. */
  function cartaoGrupoR(g) {
    var href = '#/g/' + encodeURIComponent(g.id);
    var noPed = g.o.some(function (o) { return Object.keys(carrinho).some(function (k) { return k === o.it.chave || k.indexOf(o.it.chave + '|') === 0; }); });
    return h('article', { class: 'r-card' + (noPed ? ' no-pedido' : '') },
      h('a', { class: 'r-card-link', href: href },
        g.f ? fotoR(g.f, g.n, 'r-card-foto') : h('span', { class: 'r-card-foto r-sem-ft', 'aria-hidden': 'true' }),
        g.s ? h('em', { class: 'r-selo', text: g.s }) : null,
        h('strong', { class: 'r-card-nome', text: g.n }),
        g.d ? h('span', { class: 'r-card-desc', text: g.d }) : null),
      h('div', { class: 'r-card-pe' },
        h('span', { class: 'r-preco' }, g.igual ? null : h('small', { class: 'r-apartir', text: 'a partir de ' }), L.brl(g.min)),
        h('a', { class: 'r-mais', href: href, 'aria-label': 'Escolher o ' + g.n }, icone('mais', 22))));
  }
  /** Modelo com sabores (pote de doce, açaí…): a foto do modelo e, embaixo, cada sabor com a quantidade. */
  function telaSabores(g) {
    var qs = {}, comFoto = g.o.some(function (o) { return o.it.f; });
    var botao = h('button', { class: 'b', type: 'button' });
    var foto = h('img', { class: 'hero-img', src: g.f || '', alt: '' });
    function total() { return g.o.reduce(function (t, o) { return t + (qs[o.it.chave] || 0) * o.it.pu; }, 0); }
    function quantos() { return g.o.reduce(function (t, o) { return t + (qs[o.it.chave] || 0); }, 0); }
    function atualizar() {
      var n = quantos();
      botao.disabled = !n;
      botao.textContent = n ? 'Adicionar ' + n + ' · ' + L.brl(total()) : g.q;
    }
    var lista = h('ul', { class: 'sb-ops' + (comFoto ? '' : ' sem-ft') });
    g.o.forEach(function (o) {
      var it = o.it, k = it.chave, val = h('b', { class: 'sb-n', text: '0', 'aria-live': 'polite' });
      var li = h('li', { class: 'sb-op' + (it.eg ? ' fora' : '') });
      function muda(d) {
        var n = Math.max(0, Math.min(99, (qs[k] || 0) + d)); if (n) qs[k] = n; else delete qs[k];
        val.textContent = String(n); li.classList.toggle('on', n > 0); menos.disabled = !n; atualizar();
      }
      var menos = h('button', { type: 'button', disabled: true, 'aria-label': 'Tirar um ' + o.r, onclick: function () { muda(-1); } }, '−');
      var mais = h('button', { type: 'button', 'aria-label': 'Pôr um ' + o.r, onclick: function () { muda(1); } }, '+');
      if (comFoto) li.appendChild(it.f ? fotoR(it.f, o.r, 'sb-ft') : iniR(o.r, 'sb-ft r-ft'));
      li.appendChild(h('div', { class: 'sb-tx' }, h('strong', { text: o.r }), it.pa ? h('s', { text: L.brl(it.pa) }) : null, g.igual ? null : h('span', { text: L.brl(it.pu) })));
      li.appendChild(it.eg ? h('span', { class: 'sb-fora', text: 'Em reposição' }) : h('div', { class: 'sb-stp', role: 'group', 'aria-label': 'Quantos de ' + o.r }, menos, val, mais));
      lista.appendChild(li);
    });
    botao.addEventListener('click', function () {
      var n = 0;
      for (var i = 0; i < g.o.length; i++) {
        var k = g.o[i].it.chave; if (!qs[k]) continue;
        if (!cabe(k)) break;
        carrinho[k] = Math.min(99, (carrinho[k] || 0) + qs[k]); n += qs[k];
      }
      if (!n) return;
      guardar(); avisar(n + ' · ' + g.n + ' no pedido'); voltar();
    });
    atualizar();
    return h('div', { class: 'wrap' + (COMIDA ? ' det-novo' : '') },
      h('div', { class: 'hero-prod' + (g.f ? '' : ' sem') }, g.f ? h('img', { class: 'hero-fundo', src: g.f, alt: '' }) : null, g.f ? foto : null,
        h('button', { class: 'voltar-flut', type: 'button', 'aria-label': 'Voltar', onclick: function () { voltar(); } }, icone('voltar'))),
      h('div', { class: 'det' },
        g.s ? h('div', { class: 'tags' }, h('span', { class: 'tag p', text: g.s })) : null,
        h('h1', { text: g.n }),
        g.igual ? h('p', { class: 'sb-preco', text: L.brl(g.min) + ' cada' }) : null,
        g.d ? h('p', { class: 'det-chamada', text: g.d }) : null,
        h('h3', { text: g.q }),
        lista),
      h('div', { class: 'det-barra' }, botao));
  }
  function telaGrupo(id) {
    var g = gruposR[id];
    if (!g) return h('div', { class: 'wrap' }, topo('Combo', ''), h('p', { class: 'vazio', text: 'Esta opção não está mais no catálogo.' }));
    if (g.sb) return telaSabores(g);
    var escolhido = ui.grupo && ui.grupo[id] && g.o.some(function (o) { return o.it.chave === ui.grupo[id]; }) ? ui.grupo[id] : g.o[0].it.chave;
    var q = 1, adSel = {};
    var botao = h('button', { class: 'b', type: 'button' });
    var valor = h('span', { class: 'stp-v', text: '1', 'aria-live': 'polite' });
    var menos = h('button', { type: 'button', class: 'stp-bt', 'aria-label': 'Um a menos' }, '−');
    var mais = h('button', { type: 'button', class: 'stp-bt', 'aria-label': 'Mais um' }, '+');
    var foto = h('img', { class: 'hero-img', src: g.f || '', alt: '' });
    var opcoes = h('div', { class: 'gr-ops', role: 'radiogroup', 'aria-label': g.q });
    function it() { return mapa[escolhido]; }
    // adicionais do combo escolhido: trocar de lanche mantém os que ele também aceita
    var caixaAd = h('div', { class: 'gr-ad' }), qtLanches = /(\d+)\s*(lanche|hamb|burg)/i.exec(g.d || '');
    function turbinar() {
      var ads = adsDo(it());
      Object.keys(adSel).forEach(function (i) { if (!ads.some(function (a) { return a.i === i; })) delete adSel[i]; });
      caixaAd.textContent = '';
      if (!ads.length) return;
      caixaAd.appendChild(blocoAdicionais(adSel, atualizar, ads, 'Turbine seu combo', true));
      if (qtLanches && Number(qtLanches[1]) > 1) caixaAd.appendChild(h('p', { class: 'ad-dica', text: 'Escreva na observação do pedido em qual lanche vai cada adicional.' }));
    }
    function atualizar() {
      var x = it();
      valor.textContent = String(q); menos.disabled = q <= 1; mais.disabled = q >= 99;
      botao.disabled = !!x.eg;
      botao.textContent = x.eg ? 'Em reposição · escolha outra opção' : 'Adicionar · ' + L.brl((x.pu + somaAd(adSel)) * q);
      if (x.f) foto.src = x.f;
      Array.prototype.forEach.call(opcoes.children, function (b) { var on = b.getAttribute('data-k') === escolhido; b.setAttribute('aria-checked', on ? 'true' : 'false'); b.classList.toggle('on', on); });
    }
    g.o.forEach(function (o) {
      opcoes.appendChild(h('button', { type: 'button', role: 'radio', class: 'gr-op', 'data-k': o.it.chave, onclick: function () { escolhido = o.it.chave; ui.grupo = ui.grupo || {}; ui.grupo[id] = escolhido; turbinar(); atualizar(); } },
        h('span', { class: 'gr-bola', 'aria-hidden': 'true' }), h('span', { class: 'gr-tx' }, h('span', { class: 'gr-nome' }, h('b', { text: o.r }), COMIDA && vemNoLanche(o.r) ? h('span', { class: 'gr-vem', text: vemNoLanche(o.r) }) : null), h('small', { text: o.it.eg ? 'Em reposição' : L.brl(o.it.pu) }))));
    });
    menos.addEventListener('click', function () { q = Math.max(1, q - 1); atualizar(); });
    mais.addEventListener('click', function () { q = Math.min(99, q + 1); atualizar(); });
    botao.addEventListener('click', function () {
      var k = chaveComAd(escolhido, adSel);
      if (k !== escolhido && !derivar(k)) return;
      if (it().eg || !cabe(k)) return; carrinho[k] = Math.min(99, (carrinho[k] || 0) + q); guardar(); avisar(q + ' · ' + (mapa[k] || it()).n + ' no pedido');
      voltar();
    });
    turbinar();
    atualizar();
    var stpG = h('div', { class: 'stp grande', role: 'group', 'aria-label': 'Quantidade' }, menos, valor, mais);
    return h('div', { class: 'wrap' + (COMIDA ? ' det-novo' : '') },
      h('div', { class: 'hero-prod' + (g.f ? '' : ' sem') }, g.f ? h('img', { class: 'hero-fundo', src: g.f, alt: '' }) : null, foto,
        h('button', { class: 'voltar-flut', type: 'button', 'aria-label': 'Voltar', onclick: function () { voltar(); } }, icone('voltar'))),
      h('div', { class: 'det' },
        g.s ? h('div', { class: 'tags' }, h('span', { class: 'tag p', text: g.s })) : null,
        h('h1', { text: g.n }),
        g.d ? h('p', { class: 'det-chamada', text: 'Vem: ' + g.d }) : null,
        h('h3', { text: g.q }),
        opcoes,
        caixaAd,
        COMIDA ? null : h('h3', { text: 'Quantos?' }),
        COMIDA ? null : h('div', { class: 'escolha escolha-un' }, stpG),
        COMIDA ? null : botao),
      COMIDA ? barraPor(stpG, botao) : null);
  }
  /** Combo: os ingredientes do lanche de mesmo nome no cardápio. Sem lanche com esse nome, não inventa. */
  function vemNoLanche(nome) {
    var n = semAcento(nome).trim(), x = todosItens().filter(function (i) { return !i.gi && i.ig && semAcento(i.n).trim() === n; })[0];
    return x ? String(x.ig).trim() : '';
  }
  /** Depois de pôr algo no pedido: sugere o que costuma acompanhar (lanche → batata, batata → bebida). Uma vez por tipo. */
  var TIPOS_SUG = [
    { de: /hamb|lanche|burg|smash|sanduich|x-/, para: /acompanh|batata|frita|porc/, msg: 'Que tal uma batata crocante?' },
    { de: /acompanh|batata|frita|porc/, para: /bebida|refri|suco|drink/, msg: 'Complete com uma bebida gelada' },
  ];
  function sugerirApos(it) {
    if (!COMIDA || (dados.loja && dados.loja.sg === 0) || !it || parouSug()) return;
    var cat = semAcento(it.cat || '');
    var regra = TIPOS_SUG.filter(function (r) { return r.de.test(cat); })[0];
    if (!regra || sugeridos[regra.msg]) return;
    // já ganhou batata? não oferece outra: passa para a próxima sugestão (a bebida)
    var bri = brindeDe(it.i), ganhou = bri && bri.i && mapa['i:' + bri.i];
    if (ganhou && regra.para.test(semAcento(ganhou.cat || ''))) return sugerirApos(ganhou);
    var candidatos = todosItens().filter(function (x) { return x.pu > 0 && !x.gi && regra.para.test(semAcento(x.cat || '')); });
    if (!candidatos.length) return;
    if (Object.keys(carrinho).some(function (k) { var x = mapa[k]; return x && regra.para.test(semAcento(x.cat || '')); })) return;
    sugeridos[regra.msg] = 1;
    candidatos.sort(function (a, b) { return (b.f ? 1 : 0) - (a.f ? 1 : 0) || a.pu - b.pu; });
    var velho = document.getElementById('ups'); if (velho) velho.remove();
    var caixa = h('aside', { id: 'ups', class: 'ups', role: 'dialog', 'aria-label': regra.msg },
      h('div', { class: 'ups-cab' }, h('strong', { text: regra.msg }), h('button', { type: 'button', class: 'ups-x', 'aria-label': 'Agora não', onclick: function () { recusou(); caixa.remove(); } }, icone('x', 18))),
      candidatos.slice(0, 3).reduce(function (d, x) {
        d.appendChild(h('button', { type: 'button', class: 'ups-it', onclick: function () { if (add(x.chave, 1)) { caixa.remove(); desenharBarra(); sugerirApos(x); } } },
          x.f ? h('img', { src: x.f, alt: '' }) : h('span', { class: 'ups-sem' }), h('span', { class: 'ups-tx' }, h('b', { text: x.n }), h('small', { text: '+ ' + L.brl(x.pu) })), h('span', { class: 'ups-mais', 'aria-hidden': 'true' }, icone('mais', 18))));
        return d;
      }, h('div', { class: 'ups-its' })));
    document.body.appendChild(caixa);
    // Esc fecha (conta como "agora não"); passar o mouse ou focar segura o cartão na tela
    function fechar() { recusou(); caixa.remove(); document.removeEventListener('keydown', tecla); }
    function tecla(ev) { if (ev.key === 'Escape' && caixa.parentNode) fechar(); }
    document.addEventListener('keydown', tecla);
    var segurar = false;
    caixa.addEventListener('pointerenter', function () { segurar = true; });
    caixa.addEventListener('pointerleave', function () { segurar = false; });
    caixa.addEventListener('focusin', function () { segurar = true; });
    caixa.addEventListener('focusout', function (ev) { if (!caixa.contains(ev.relatedTarget)) segurar = false; });
    clearTimeout(sugerirApos.t);
    (function sumir() { sugerirApos.t = setTimeout(function () { if (!caixa.parentNode) return document.removeEventListener('keydown', tecla); if (segurar) return sumir(); caixa.classList.add('sai'); setTimeout(function () { if (caixa.parentNode) caixa.remove(); document.removeEventListener('keydown', tecla); }, 300); }, 12000); })();
  }

  /** Restaurante: os ingredientes viram uma lista fácil de ler ("O que vem"); null quando não dá para separar. */
  function blocoVem(it) {
    var partes = REST && it.ig ? partesIngredientes(it.ig) : [];
    if (partes.length < 2) return null;
    return h('section', { class: 'det-vem', 'aria-label': 'O que vem' }, h('h3', { text: 'O que vem' }),
      COMIDA ? h('p', { text: String(it.ig).trim() }) : h.apply(null, ['ul', { class: 'det-vem-lista' }].concat(partes.map(function (x) { return h('li', { text: x }); }))));
  }
  /** "Pão, 2 carnes de 120g, requeijão e bacon." -> ["Pão", "2 carnes de 120g", "Requeijão", "Bacon"] */
  function partesIngredientes(t) {
    return String(t || '').replace(/[.;]\s*$/, '').split(/\s*[,;]\s*|\s+e\s+(?=[^,]+$)|\s*\+\s*/).map(function (x) { x = x.trim(); return x ? x.charAt(0).toUpperCase() + x.slice(1) : ''; }).filter(Boolean).slice(0, 20);
  }

  // ---------- cartão de visitas da loja (#/loja): o link da bio ----------
  function telaLoja() {
    var lj = dados.loja;
    var st = statusLoja();
    var resumo = resumoHorario();
    var nav = h('nav', { class: 'cv-botoes', 'aria-label': 'Fale com a loja' });
    var tem = {}, ordem = Array.isArray(lj.botoes) && lj.botoes.length ? lj.botoes : [{ t: 'cardapio', r: 'Ver catálogo e pedir', u: '#cardapio' }];
    function bt(tipo, texto, href, cls) {
      // Instagram e WhatsApp com o ícone e a cor de cada rede (reconhecíveis de longe, como no cartão do JottaV)
      var marca = tipo === 'instagram' ? 'cv-insta' : tipo === 'whatsapp' ? 'cv-zap' : '';
      var a = h('a', { class: 'cv-bt ' + (marca || cls), href: href }, marca ? h('span', { class: 'cv-rede', 'aria-hidden': 'true' }) : icone(ICONES[tipo] ? tipo : tipo === 'cardapio' ? 'cesta' : 'site', 20), h('span', { text: texto }));
      if (/^https?:/i.test(href)) { a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener noreferrer'); }
      return a;
    }
    var primeiro = true;
    ordem.forEach(function (b) {
      if (!b || typeof b.u !== 'string') return;
      if (b.t === 'cardapio') { nav.appendChild(bt('cardapio', !b.r || b.r === 'Catálogo' || b.r === 'Cardápio' ? 'Ver catálogo e pedir' : b.r, '#/', 'cv-p')); tem.cardapio = 1; return; }
      if (!/^(https?:|tel:)/i.test(b.u)) return;
      tem[b.t] = 1;
      nav.appendChild(bt(b.t, b.r, b.u, b.t === 'whatsapp' && primeiro ? 'cv-d' : 'cv-o'));
      if (b.t === 'whatsapp') primeiro = false;
    });
    if (!tem.cardapio) nav.insertBefore(bt('cardapio', 'Ver catálogo e pedir', '#/', 'cv-p'), nav.firstChild);
    marcarOcultos(tem);
    if (!tem.whatsapp && lj.whatsapp) nav.appendChild(bt('whatsapp', 'WhatsApp', L.urlWhatsapp(lj.whatsapp, L.comLoja('Olá, {loja}! Vim pelo cartão da loja.', lj.nome)), 'cv-d'));
    if (!tem.instagram && lj.instagram) nav.appendChild(bt('instagram', 'Instagram', lj.instagram, 'cv-o'));
    if (!tem.maps && lj.endereco) nav.appendChild(bt('maps', 'Como chegar', 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(lj.endereco), 'cv-o'));
    if (lj.cv && lj.cv.f) return cartaoAbre(lj, st, nav);
    // cartão: capa na cor da loja (logo grande, nome e frase) e, embaixo, os botões; no computador fica centralizado
    return h('div', { class: 'wrap cv' },
      h('article', { class: 'cv-cartao' },
        h('header', { class: 'cv-topo cv-capa' }, h('span', { class: 'cv-boia' }, logoEl('cv-logo')),
          h('h1', { text: lj.nome }), lj.slogan ? h('p', { class: 'cv-frase', text: lj.slogan }) : null,
          st ? h('span', { class: 'cv-st' + (st.aberto ? ' aberto' : '') }, h('i'), st.aberto ? 'Aberto agora' : 'Fechado agora') : null,
          resumo ? h('p', { class: 'cv-hora', text: resumo }) : null),
        h('div', { class: 'cv-corpo' },
          nav,
          linhaEntrega(),
          lj.endereco ? h('p', { class: 'cv-end', text: lj.endereco }) : null,
          horariosTexto() ? h('details', { class: 'cv-horarios' }, h('summary', { text: 'Ver todos os horários' }), horariosTexto()) : null)));
  }

  /** Cartão que abre: o produto da loja, em adesivo, é a capa; os contatos ficam dentro. Sem a foto, aparece só o miolo. */
  var cartaoJaAbriu = '';
  function cartaoAbre(lj, st, nav) {
    var pedir = [].filter.call(nav.children, function (a) { return a.classList.contains('cv-p'); })[0];
    var redes = h('nav', { class: 'ca-redes', 'aria-label': 'Fale com a loja' });
    [].slice.call(nav.children).forEach(function (a) { if (a !== pedir) redes.appendChild(a); });
    [].forEach.call(redes.children, function (a, i) {
      a.className = 'ca-rede ' + (a.classList.contains('cv-zap') ? 'ca-zap' : a.classList.contains('cv-insta') ? 'ca-insta' : /google\.[a-z.]+\/maps|maps\.app|goo\.gl\/maps/.test(a.href) ? 'ca-mapa' : 'ca-outro');
      a.style.setProperty('--i', i);
      a.firstChild.className.baseVal != null ? a.replaceChild(h('span', { class: 'ca-ico', 'aria-hidden': 'true' }, a.firstChild.cloneNode(true)), a.firstChild) : (a.firstChild.className = 'ca-ico');
      if (a.classList.contains('ca-mapa')) a.firstChild.textContent = '';
      if (lj.cv.i) {
        var qual = a.classList.contains('ca-zap') ? 'whatsapp' : a.classList.contains('ca-insta') ? 'instagram' : a.classList.contains('ca-mapa') ? 'maps' : '';
        if (qual && ICONES[qual]) { a.firstChild.textContent = ''; a.firstChild.appendChild(icone(qual, 28)); }
      }
      a.firstChild.appendChild(h('i'));
    });
    var en = entrega();
    var dentro = h('div', { class: 'ca-dentro', id: 'ca-dentro' },
      h('section', { class: 'ca-aba ca-1' }, logoEl('ca-logo'), h('h1', { class: lj.logo ? 'ca-so-leitor' : null, text: lj.nome }), lj.slogan ? h('p', { class: 'ca-frase', text: lj.slogan }) : null, pedir || null),
      h('section', { class: 'ca-aba ca-2' }, redes,
        h('p', { class: 'ca-inf' },
          st ? h('span', { class: 'ca-st' + (st.aberto ? ' aberto' : '') }, h('i'), st.aberto ? 'Aberto agora' : 'Fechado agora') : null,
          h('span', { text: [en.ativa && en.retirada ? 'Entrega e retirada' : en.ativa ? 'Entrega' : en.retirada ? 'Retirada na loja' : ''].concat(lj.endereco || []).filter(Boolean).join(' · ') })),
        horariosTexto() ? h('details', { class: 'ca-horas' }, h('summary', { text: 'Horários' }), horariosTexto()) : null));
    var cima = h('button', { class: 'ca-m ca-cima', type: 'button', 'aria-controls': 'ca-dentro', 'aria-expanded': 'false', 'aria-label': 'Abrir ou fechar o cartão' });
    var baixo = h('button', { class: 'ca-m ca-baixo', type: 'button', tabindex: '-1', 'aria-hidden': 'true' });
    var c = h('article', { class: 'ca espera' }, h('i', { class: 'ca-tr ca-t1', 'aria-hidden': 'true' }), h('i', { class: 'ca-tr ca-t2', 'aria-hidden': 'true' }), cima, h('div', { class: 'ca-miolo' }, dentro), baixo, h('p', { class: 'ca-dica', 'aria-hidden': 'true', text: 'Toque para abrir' }));
    c.style.setProperty('--r', String(Math.min(1.4, Math.max(0.4, Number(lj.cv.r) || 1))));
    function abrir(on) { c.classList.toggle('aberto', on); cima.setAttribute('aria-expanded', on ? 'true' : 'false'); }
    var tocou = false;
    cima.onclick = baixo.onclick = function () { tocou = true; abrir(!c.classList.contains('aberto')); };
    var resolvido = false;
    function comFoto(url) {
      if (!/^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(url || '')) return semFoto();
      c.style.setProperty('--foto', 'url("' + url + '")');
      c.classList.remove('espera', 'so-miolo');
      if (resolvido) return;
      resolvido = true;
      // abre sozinho só na primeira vez; a prévia do sistema redesenha a cada letra digitada
      if (cartaoJaAbriu === lj.cv.f) return abrir(true);
      setTimeout(function () { cartaoJaAbriu = lj.cv.f; if (!tocou) abrir(true); }, 900);
    }
    function semFoto() { if (resolvido) return; resolvido = true; c.classList.remove('espera'); c.classList.add('so-miolo'); abrir(true); }
    if (lj.cv.d) comFoto(lj.cv.d);
    else {
      var im = document.createElement('img');
      im.addEventListener('load', function () { comFoto(im.getAttribute('src')); });
      imgFotoG(im, lj.cv.f);
      pedirFotoG(lj.cv.f);
      setTimeout(semFoto, 1800);
    }
    if (lj.cv.i) c.classList.add('ca-pretos');
    var tela = h('div', { class: 'wrap cv ca-tela' }, c);
    // fundo escolhido pela loja: o texto e os traços se ajustam para aparecer em qualquer cor
    if (/^#[0-9a-f]{6}$/i.test(lj.cv.b || '')) {
      tela.style.setProperty('background', lj.cv.b, 'important');
      var mt = document.querySelector('meta[name="theme-color"]'); if (mt) setTimeout(function () { mt.setAttribute('content', lj.cv.b); }, 0);
      var luz = function (cor) { var v = [1, 3, 5].map(function (i) { var x = parseInt(cor.substr(i, 2), 16) / 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
      var razao = function (a, b) { return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); };
      var lf = luz(lj.cv.b), texto = razao(lf, luz('#211613')) >= razao(lf, 1) ? '#211613' : '#ffffff';
      c.style.setProperty('--ca-texto', texto);
      var pal = [lj.cores && lj.cores.d, lj.cores && lj.cores.p, texto].filter(function (x) { return /^#[0-9a-f]{6}$/i.test(x || '') && razao(lf, luz(x)) >= 1.7; });
      c.style.setProperty('--ca-traco', pal[0] || texto);
    }
    return tela;
  }

  // ---------- cartão fidelidade (#/fidelidade): só a regra, nada do cliente ----------
  function telaFidelidade() {
    var lj = dados.loja, f = lj.fid;
    var raiz = h('div', { class: 'wrap' }, topo('Cartão fidelidade', ''));
    if (!f) { raiz.appendChild(h('p', { class: 'vazio', text: 'A loja ainda não tem cartão fidelidade.' })); return raiz; }
    var bolas = h('div', { class: 'fid-bolas', 'aria-hidden': 'true' });
    for (var i = 0; i < Math.min(f.n, 12); i++) bolas.appendChild(h('i', { class: i === Math.min(f.n, 12) - 1 ? 'premio' : '' }));
    raiz.appendChild(h('div', { class: 'pg' }, h('section', { class: 'bloco fid' },
      h('h2', { text: 'Cartão ' + lj.nome }),
      bolas,
      h('p', { class: 'fid-regra' }, 'A cada ', h('b', { text: f.n + ' compras' }), f.m > 0 ? ' a partir de ' + L.brl(f.m) : '', ', você ganha ', h('b', { text: f.p }), '.'),
      blocoCarimbos() || h('p', { class: 'dica-bloco', text: 'Não precisa se cadastrar: a loja conta pelo WhatsApp que você escreve no pedido.' }),
      lj.whatsapp ? h('a', { class: 'b', href: L.urlWhatsapp(lj.whatsapp, L.comLoja('Olá, {loja}! Quantas compras eu já tenho no cartão fidelidade?', lj.nome)), target: '_blank', rel: 'noopener noreferrer' }, icone('whatsapp'), 'Perguntar no WhatsApp') : null)));
    return raiz;
  }

  // ---------- categoria (tela própria, pintada na cor dela) ----------
  function categoriasReais() {
    var out = [];
    dados.categorias.forEach(function (c, idx) { if (!DESTAQUES[c.nome] && c.itens.length) out.push({ c: c, idx: idx }); });
    return out;
  }
  function tomCategoria(c) {
    var conta = {};
    c.itens.forEach(function (it) { var t = tomPara({ n: it.n, cat: c.nome }); conta[t] = (conta[t] || 0) + 1; });
    var melhor = null; Object.keys(conta).forEach(function (t) { if (!melhor || conta[t] > conta[melhor]) melhor = t; });
    return melhor || tomDe(c.nome);
  }
  function tipoCategoria(c) {
    var conta = {};
    c.itens.forEach(function (it) { var t = tipoDe(it.n, c.nome); conta[t] = (conta[t] || 0) + 1; });
    var melhor = ''; Object.keys(conta).forEach(function (t) { if (conta[t] > (conta[melhor] || 0)) melhor = t; });
    return melhor;
  }
  function telaCategoria(idx) {
    var reais = categoriasReais();
    var pos = 0; reais.forEach(function (x, i) { if (x.idx === idx) pos = i; });
    var atual = reais[pos];
    if (!atual) return h('div', { class: 'wrap' }, topo('Categoria', ''), h('p', { class: 'vazio', text: 'Esta categoria não está mais no catálogo.' }));
    var c = atual.c, tom = tomCategoria(c);
    var escuro = lumHex(tom) > 0.42;
    var abas = h('nav', { class: 'cat-abas', 'aria-label': 'Categorias' });
    reais.forEach(function (x) {
      abas.appendChild(h('a', { class: 'cat-aba' + (x.idx === atual.idx ? ' on' : ''), href: '#/c/' + x.idx, 'aria-current': x.idx === atual.idx ? 'page' : null, onclick: function (e) { e.preventDefault(); location.replace('#/c/' + x.idx); } }, x.c.nome));
    });
    var ul = h('ul', { class: 'lista' });
    c.itens.forEach(function (it) { ul.appendChild(linha(mapa[item(c.nome, it).chave] || item(c.nome, it))); });
    var corpo = h('div', { class: 'cat-corpo' }, ul,
      reais.length > 1 ? h('p', { class: 'cat-dica', text: '‹ arraste para o lado para trocar de categoria ›' }) : null);
    var raiz = h('div', { class: 'wrap cat-tela' + (escuro ? ' cat-clara' : ''), style: '--tom:' + tom },
      h('header', { class: 'cat-top' },
        h('button', { class: 'voltar-cat', type: 'button', onclick: function () { if (ui.veioDoInicio) history.back(); else ir(''); } }, icone('voltar', 18), 'Catálogo'),
        h('div', { class: 'cat-top-in' },
          h('div', null, h('h1', { text: c.nome }), h('p', { text: c.itens.length + (c.itens.length === 1 ? ' produto' : ' produtos') + (c.itens.every(function (x) { return x.pk > 0; }) ? ' · pesados na hora' : '') })),
          h('img', { class: 'cat-monte', src: poteURL(tom, 260, 'transparente', tipoCategoria(c)), alt: '' })),
        rolavel(abas)),
      corpo);
    // arrastar para o lado troca de categoria
    var x0 = null, y0 = null;
    raiz.addEventListener('touchstart', function (e) { if (e.target.closest('.cat-abas')) return; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    raiz.addEventListener('touchend', function (e) {
      if (x0 == null) return;
      var dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
      if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.6 && reais.length > 1) {
        var prox = reais[(pos + (dx < 0 ? 1 : -1) + reais.length) % reais.length];
        ui.direcao = dx < 0 ? 'esq' : 'dir';
        location.replace('#/c/' + prox.idx);
      }
    });
    if (ui.direcao) { corpo.classList.add('entra-' + ui.direcao); ui.direcao = ''; }
    var meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.setAttribute('content', tom);
    setTimeout(function () { var on = abas.querySelector('.on'); if (on && on.scrollIntoView) on.scrollIntoView({ inline: 'center', block: 'nearest' }); }, 0);
    return raiz;
  }
  function lumHex(hex) { var n = parseInt(hex.slice(1), 16); var c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }

  // ---------- produto ----------
  function telaProduto(chave) {
    var it = mapa[chave];
    if (!it) return h('div', { class: 'wrap' }, topo('Produto', ''), h('p', { class: 'vazio', text: 'Este produto não está mais no catálogo.' }));
    if (porUn(it)) return telaProdutoUn(it, chave);
    var escolhido = pesoPadrao(chave);
    var tags = h('div', { class: 'tags' });
    if (it.s && !L.descontoPct(it.pa, porUn(it) ? it.pu : it.pk)) tags.appendChild(h('span', { class: 'tag p', text: it.s }));
    if (it.mv) tags.appendChild(h('span', { class: 'tag', text: 'Mais vendido' }));
    if (it.gl === 'n') tags.appendChild(h('span', { class: 'tag', text: 'Sem glúten' }));
    if (it.eg) tags.appendChild(h('span', { class: 'tag repo-tag', text: 'Em reposição' }));
    tags.appendChild(h('span', { class: 'tag', text: 'Pesado na hora' }));

    var grade = h('div', { class: 'grade-pesos', role: 'radiogroup', 'aria-label': 'Quantidade' });
    var outro = h('input', { id: 'outro', type: 'text', inputmode: 'numeric', autocomplete: 'off', placeholder: 'Outra quantidade (g)', value: ui.outro });
    var erro = h('p', { class: 'erro', role: 'alert' });
    var botao = h('button', { class: 'b', type: 'button' });
    function valor() { var g = L.parseGramas(ui.outro); return ui.outro.trim() ? g : escolhido; }
    function atualizar() {
      var g = valor();
      var ok = g && g >= min();
      erro.textContent = ui.outro.trim() && !ok ? (g ? 'O mínimo é ' + L.fmtGramas(min()) + '.' : 'Digite só números, por exemplo 300.') : '';
      botao.disabled = !ok || it.eg;
      botao.textContent = it.eg ? 'Em reposição · volta em breve' : ok ? 'Adicionar ' + L.fmtGramas(g) + ' · ' + L.brl(L.precoItem(g, it.pk)) : 'Adicionar ao pedido';
      Array.prototype.forEach.call(grade.children, function (b) { var on = !ui.outro.trim() && Number(b.getAttribute('data-g')) === escolhido; b.className = 'peso-g' + (on ? ' on' : ''); b.setAttribute('aria-checked', on ? 'true' : 'false'); });
    }
    pesos().forEach(function (p) {
      grade.appendChild(h('button', { type: 'button', role: 'radio', 'data-g': String(p), onclick: function () { escolhido = p; ui.peso[chave] = p; ui.outro = ''; outro.value = ''; atualizar(); } },
        h('span', { text: L.fmtGramas(p) }), h('b', { text: L.brl(L.precoItem(p, it.pk)) })));
    });
    outro.addEventListener('input', function () { ui.outro = outro.value; atualizar(); });
    botao.addEventListener('click', function () { var g = valor(); if (!g || g < min()) return; if (!add(chave, g)) return; ui.outro = ''; voltar(); });
    atualizar();

    // pedir por valor: "quero 10 reais de páprica"
    var modoSeg = seg('Como escolher', [{ id: 'peso', rotulo: 'Por peso' }, { id: 'valor', rotulo: 'Por valor' }], ui.porValor ? 'valor' : 'peso', function (m) { ui.porValor = m === 'valor'; desenhar(true); });
    var gradeV = h('div', { class: 'grade-pesos', role: 'radiogroup', 'aria-label': 'Valor' });
    var campoV = h('input', { id: 'valor', type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: 'Outro valor (R$)', value: ui.valorTxt || '' });
    var infoV = h('p', { class: 'por-valor', role: 'status' });
    var botaoV = h('button', { class: 'b', type: 'button' });
    function centsV() {
      var t = String(ui.valorTxt || '').trim();
      if (t) { var n = Number(t.replace(/[^\d,.]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); return isFinite(n) && n > 0 ? Math.round(n * 100) : 0; }
      return ui.valorEsc || 1000;
    }
    function gramasV(c) { return Math.floor((c * 1000) / it.pk); }
    function atualizarV() {
      var c = centsV(), g = gramasV(c), ok = c > 0 && g >= min();
      infoV.textContent = ok ? L.brl(c) + ' dá ' + L.fmtGramas(g) + ' de ' + it.n.charAt(0).toLowerCase() + it.n.slice(1) + '.' : c ? 'O mínimo é ' + L.fmtGramas(min()) + ' (' + L.brl(L.precoItem(min(), it.pk)) + ').' : 'Digite um valor, por exemplo 10.';
      botaoV.disabled = !ok || it.eg;
      botaoV.textContent = it.eg ? 'Em reposição · volta em breve' : ok ? 'Pôr no pedido · ' + L.fmtGramas(g) + ' · ' + L.brl(L.precoItem(g, it.pk)) : 'Pôr no pedido';
      Array.prototype.forEach.call(gradeV.children, function (b) { var on = !String(ui.valorTxt || '').trim() && Number(b.getAttribute('data-c')) === (ui.valorEsc || 1000); b.className = 'peso-g' + (on ? ' on' : ''); b.setAttribute('aria-checked', on ? 'true' : 'false'); });
    }
    [500, 1000, 1500, 2000].forEach(function (c) {
      gradeV.appendChild(h('button', { type: 'button', role: 'radio', 'data-c': String(c), onclick: function () { ui.valorEsc = c; ui.valorTxt = ''; campoV.value = ''; atualizarV(); } },
        h('b', { text: L.brl(c).replace(',00', '') }), h('span', { text: L.fmtGramas(gramasV(c)) })));
    });
    campoV.addEventListener('input', function () { ui.valorTxt = campoV.value; atualizarV(); });
    botaoV.addEventListener('click', function () { var g = gramasV(centsV()); if (!g || g < min()) return; if (!add(chave, g)) return; ui.valorTxt = ''; voltar(); });
    atualizarV();

    var junto = (it.j || []).map(function (id) { return mapa['i:' + id]; }).filter(Boolean);
    var hero = h('div', { class: 'hero-prod' + (it.f ? '' : ' sem'), style: it.f ? null : 'background:radial-gradient(70% 70% at 50% 45%, ' + misturaHex(corDe(it), '#ffffff', .55) + ', ' + misturaHex(corDe(it), '#000000', .15) + ')' }, it.f ? h('img', { class: 'hero-fundo', src: it.f, alt: '' }) : null, foto(it, 'hero-img', true),
      h('button', { class: 'voltar-flut', type: 'button', 'aria-label': 'Voltar', onclick: function () { voltar(); } }, icone('voltar')));
    var info = [];
    if (it.u) info.push(h('h3', { text: 'Combina com' }), h('p', { text: it.u }));
    var rot = [];
    var oQueVem = blocoVem(it);
    if (it.ig && !oQueVem) rot.push(h('span', null, h('b', { text: 'Ingredientes: ' }), it.ig));
    if (it.gl) rot.push(h('b', { text: it.gl === 'c' ? 'CONTÉM GLÚTEN.' : 'NÃO CONTÉM GLÚTEN.' }));
    if (it.al) rot.push(h('span', { text: 'Alérgicos: ' + it.al }));
    var tem = carrinho[chave];

    return h('div', { class: 'wrap' }, hero,
      h('div', { class: 'det' },
        h('h1', { text: it.n }),
        h('p', { class: 'det-preco' + (it.pa ? ' promo' : '') }, h('b', { text: por100(it.pk) }), it.pa ? h('s', { text: por100(it.pa) }) : null, h('small', { text: ' / 100 g · ' + L.brl(it.pk) + ' / kg' })),
        tiquete(it),
        tags,
        oQueVem,
        info.length ? h('div', { class: 'det-info' }, info[0], info[1]) : null,
        rot.length ? h('div', { class: 'rotulo' }, rot.reduce(function (f, el, i) { if (i) f.appendChild(h('br')); f.appendChild(el); return f; }, document.createDocumentFragment())) : null,
        h('h3', { text: 'Quanto você quer?' }), modoSeg,
        ui.porValor ? h('div', { class: 'escolha' }, gradeV, h('label', { class: 'sr', for: 'valor', text: 'Outro valor em reais' }), campoV, infoV)
          : h('div', { class: 'escolha' }, grade, h('label', { class: 'sr', for: 'outro', text: 'Outra quantidade em gramas' }), outro, erro),
        tem ? h('p', { class: 'no-ped' }, icone('check', 14), 'Você já tem ' + L.fmtGramas(tem) + ' no pedido. ', h('button', { class: 'link', type: 'button', onclick: function () { delete carrinho[chave]; guardar(); desenhar(); } }, 'Tirar')) : null,
        ui.porValor ? botaoV : botao,
        junto.length ? h('section', { class: 'junto' }, h('h3', { text: 'Quem levou também levou' }),
          junto.reduce(function (d, x) { d.appendChild(cartao(x)); return d; }, h('div', { class: 'trilho' }))) : null));
  }

  /** Produto vendido inteiro: escolhe quantos (frascos, litros, pacotes). */
  function telaProdutoUn(it, chave, mt) {
    var q = ui.qtdUn[chave] || 1;
    var botao = h('button', { class: 'b', type: 'button' });
    var valor = h('span', { class: 'stp-v', text: String(q), 'aria-live': 'polite' });
    var menos = h('button', { type: 'button', class: 'stp-bt', 'aria-label': 'Um a menos' }, '−');
    var mais = h('button', { type: 'button', class: 'stp-bt', 'aria-label': 'Mais um' }, '+');
    function atualizar() {
      valor.textContent = String(q); menos.disabled = q <= 1; mais.disabled = q >= 99;
      botao.disabled = !!it.eg;
      botao.textContent = it.eg ? 'Em reposição · volta em breve' : 'Adicionar ' + (COMIDA ? '' : qtdTxt(it, q) + ' ') + '· ' + L.brl(precoDe(it, q));
    }
    menos.addEventListener('click', function () { q = Math.max(1, q - 1); ui.qtdUn[chave] = q; atualizar(); });
    mais.addEventListener('click', function () { q = Math.min(99, q + 1); ui.qtdUn[chave] = q; atualizar(); });
    var adSel = {};
    var adsIt = mt ? mt.ads : adsDo(it);
    var blocoAd = adsIt.length ? blocoAdicionais(adSel, function () { atualizar(); }, adsIt, mt ? 'Turbine sua ' + (/fritas|batata/i.test(mt.n) ? 'batata' : 'escolha') : null, COMIDA && !mt) : null;
    // "Monte o seu": as versões prontas, com o preço delas, num toque
    var blocoProntos = mt && mt.prontos.length ? h('section', { class: 'ad prontas' }, h('h3', { text: 'Mais pedidas' }), h('p', { class: 'ad-dica', text: 'Prontas para pedir, ou monte a sua abaixo.' }),
      mt.prontos.reduce(function (ul, x) {
        ul.appendChild(h('li', null, h('span', { class: 'ad-nome' }, x.n, h('small', { text: L.brl(x.pu) })),
          h('button', { type: 'button', class: 'b sec mini-b', disabled: !!x.eg, onclick: function () { if (add(x.chave, 1)) { voltar(); setTimeout(function () { sugerirApos(x); }, 350); } } }, x.eg ? 'Em reposição' : 'Pôr')));
        return ul;
      }, h('ul', { class: 'ad-lista' }))) : null;
    function precoUn() { return it.pu + somaAd(adSel); }
    var atualizar0 = atualizar;
    atualizar = function () { atualizar0(); if (blocoAd && !it.eg) botao.textContent = 'Adicionar ' + (COMIDA ? '' : qtdTxt(it, q) + ' ') + '· ' + L.brl(precoUn() * q); };
    botao.addEventListener('click', function () {
      if (it.eg) return;
      var k = blocoAd ? chaveComAd(chave, adSel) : chave;
      if (k !== chave) derivar(k);
      if (!cabe(k)) return; var antesQ = carrinho[k] || 0; carrinho[k] = Math.min(99, antesQ + q); guardar(); var entrou = carrinho[k] - antesQ; avisar(entrou < q ? 'Chegou ao máximo de 99 · ' + mapa[k].n : qtdTxt(it, q) + ' · ' + mapa[k].n + ' no pedido'); ui.qtdUn[chave] = 1;
      voltar();
      setTimeout(function () { sugerirApos(it); }, 350);
    });
    atualizar();
    var tags = h('div', { class: 'tags' });
    if (it.s && !L.descontoPct(it.pa, porUn(it) ? it.pu : it.pk)) tags.appendChild(h('span', { class: 'tag p', text: it.s }));
    if (it.mv) tags.appendChild(h('span', { class: 'tag', text: COMIDA ? 'Mais pedido' : 'Mais vendido' }));
    if (it.eg) tags.appendChild(h('span', { class: 'tag repo-tag', text: 'Em reposição' }));
    if (it.gl === 'n') tags.appendChild(h('span', { class: 'tag', text: 'Sem glúten' }));
    var junto = (it.j || []).map(function (id) { return mapa['i:' + id]; }).filter(Boolean);
    var hero = h('div', { class: 'hero-prod' + (it.f ? '' : ' sem'), style: it.f ? null : 'background:radial-gradient(70% 70% at 50% 45%, ' + misturaHex(corDe(it), '#ffffff', .55) + ', ' + misturaHex(corDe(it), '#000000', .15) + ')' }, it.f ? h('img', { class: 'hero-fundo', src: it.f, alt: '' }) : null, foto(it, 'hero-img', true),
      h('button', { class: 'voltar-flut', type: 'button', 'aria-label': 'Voltar', onclick: function () { voltar(); } }, icone('voltar')));
    var rot = [];
    var oQueVem = blocoVem(it);
    if (it.ig && !oQueVem) rot.push(h('span', null, h('b', { text: 'Ingredientes: ' }), it.ig));
    if (it.gl) rot.push(h('b', { text: it.gl === 'c' ? 'CONTÉM GLÚTEN.' : 'NÃO CONTÉM GLÚTEN.' }));
    if (it.al) rot.push(h('span', { text: 'Alérgicos: ' + it.al }));
    var tem = Object.keys(carrinho).reduce(function (t, k) { return k === chave || k.indexOf(chave + '|a=') === 0 ? t + carrinho[k] : t; }, 0);
    var stp = h('div', { class: 'stp grande', role: 'group', 'aria-label': 'Quantidade de ' + it.n }, menos, valor, mais);
    return h('div', { class: 'wrap' + (COMIDA ? ' det-novo' : '') }, hero,
      h('div', { class: 'det' },
        h('h1', { text: mt ? mt.n : it.n }),
        h.apply(null, ['p', { class: 'det-preco' + (it.pa ? ' promo' : '') }].concat(precoPartes(it, ' '))),
        mt ? null : tiquete(it),
        mt ? null : selinhoBrinde(it.i), mt ? null : notaBrinde(it.i),
        tags.childNodes.length ? tags : null,
        mt ? h('p', { class: 'det-chamada', text: frasesMonte(mt).replace(/[.!]?$/, '.') + ' A base é ' + it.n.toLowerCase() + '.' }) : it.ch ? h('p', { class: 'det-chamada', text: it.ch }) : null,
        oQueVem,
        it.u ? h('div', { class: 'det-info' }, h('h3', { text: 'Combina com' }), h('p', { text: it.u })) : null,
        rot.length ? h('div', { class: 'rotulo' }, rot.reduce(function (f, el, i) { if (i) f.appendChild(h('br')); f.appendChild(el); return f; }, document.createDocumentFragment())) : null,
        blocoProntos,
        blocoAd,
        COMIDA ? null : h('h3', { text: 'Quantos você quer?' }),
        COMIDA ? null : h('div', { class: 'escolha escolha-un' }, stp, h('span', { class: 'escolha-ud', text: it.ud })),
        tem ? h('p', { class: 'no-ped' }, icone('check', 14), 'Você já tem ' + qtdTxt(it, tem) + ' no pedido. ', h('button', { class: 'link', type: 'button', onclick: function () { Object.keys(carrinho).forEach(function (k) { if (k === chave || k.indexOf(chave + '|a=') === 0) delete carrinho[k]; }); guardar(); desenhar(); } }, 'Tirar')) : null,
        COMIDA ? null : botao,
        junto.length ? h('section', { class: 'junto' }, h('h3', { text: 'Quem levou também levou' }),
          junto.reduce(function (d, x) { d.appendChild(cartao(x)); return d; }, h('div', { class: 'trilho' }))) : null),
      COMIDA ? barraPor(stp, botao) : null);
  }
  /** Quantidade e botão presos embaixo: dá para pedir a qualquer altura da página. */
  function barraPor(stp, botao) { return h('div', { class: 'det-barra' }, stp, botao); }

  function topo(titulo, voltarPara) {
    return h('header', { class: 'topo' },
      h('button', { class: 'voltar', type: 'button', onclick: function () { ir(voltarPara); } }, icone('voltar'), 'Catálogo'),
      h('h1', { text: titulo }));
  }

  // ---------- pedido ----------
  function seg(nome, opcoes, atual, mudar) {
    var g = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': nome });
    opcoes.forEach(function (o) {
      g.appendChild(h('button', { type: 'button', role: 'radio', 'aria-checked': o.id === atual ? 'true' : 'false', class: o.id === atual ? 'on' : '', onclick: function () { mudar(o.id); } }, o.icone ? icone(o.icone, 18) : null, o.rotulo));
    });
    return g;
  }

  function telaPedido() {
    var its = itensDoPedido();
    var raiz = h('div', { class: 'wrap' }, topo('Seu pedido', ''));
    if (!its.length) {
      raiz.appendChild(h('div', { class: 'pg' }, h('p', { class: 'vazio', text: 'Seu pedido está vazio. Volte ao catálogo e escolha os produtos.' }), h('button', { class: 'b', type: 'button', onclick: function () { ir(''); } }, 'Ver o catálogo')));
      return raiz;
    }
    var ms = modos(); if (ms.indexOf(form.modo) < 0) form.modo = ms[0];
    var ps = pagamentos(); if (ps.indexOf(form.pagamento) < 0) form.pagamento = ps[0];
    var sub = L.subtotal(its), tx = taxa(sub), gratis = entregaGratis(sub);
    var cup = cupomAplicado(sub), desc = cup && cup.ok ? cup.desconto : 0, tot = sub - desc + tx;
    var e = entrega();
    var pg = h('div', { class: 'pg' });
    if (form.enviadoEm) {
      var hr = new Date(form.enviadoEm);
      pg.appendChild(h('section', { class: 'enviado', role: 'status' },
        h('p', null, h('b', { text: 'Pedido enviado às ' + String(hr.getHours()).padStart(2, '0') + 'h' + String(hr.getMinutes()).padStart(2, '0') + '.' }), lojaViu() ? null : ' Se o WhatsApp não abriu, toque em “Enviar pedido” de novo: a loja não recebe repetido.'),
        blocoAndamento(),
        h('button', { class: 'b sec', type: 'button', onclick: novoPedido }, 'Fazer um pedido novo')));
      var cv = conviteConta(); if (cv) pg.appendChild(cv);
    }
    function bloco(titulo, conteudo) { return h('section', { class: 'bloco' }, h('h2', { text: titulo }), conteudo); }

    // 1. itens: foto, nome, preço por 100 g, − quantidade +, valor e "tirar"
    var passo = Math.max(50, min());
    var lista = h('ul', { class: 'ped-lista' });
    its.forEach(function (it) {
      if (it.kit) {
        var kt = kitDe(it.chave);
        lista.appendChild(h('li', { class: 'ped-item' },
          h('span', { class: 'ped-kit-arte' }, bolasMini(kt)),
          h('div', { class: 'ped-meio' }, h('strong', { text: it.n }), h('span', { class: 'ped-sub', text: it.desc }),
            h('div', { class: 'qtd-kit' }, stepperUn(it.chave, it.n, function () { desenhar(true); }))),
          h('div', { class: 'ped-dir' }, h('b', { text: L.brl(it.total) }),
            h('button', { class: 'tirar', type: 'button', 'aria-label': 'Tirar ' + it.n + ' do pedido', onclick: function () { delete carrinho[it.chave]; guardar(); desenhar(true); } }, icone('x', 16), 'Tirar'))));
        return;
      }
      var x = mapa[it.chave];
      if (porUn(x)) {
        lista.appendChild(h('li', { class: 'ped-item' },
          foto(x, 'img'),
          h('div', { class: 'ped-meio' }, h('strong', { text: it.n }), h('span', { class: 'ped-sub', text: L.brl(x.pu) + ' / ' + x.ud }), selinhoBrinde(it.i), notaBrinde(it.i),
            h('div', { class: 'qtd-kit' }, stepperQtd(x, function () { desenhar(true); }))),
          h('div', { class: 'ped-dir' }, h('b', { text: L.brl(it.total) }),
            h('button', { class: 'tirar', type: 'button', 'aria-label': 'Tirar ' + it.n + ' do pedido', onclick: function () { delete carrinho[it.chave]; guardar(); desenhar(true); } }, icone('x', 16), 'Tirar'))));
        return;
      }
      function mudar(g) { if (g < min()) return; carrinho[it.chave] = g; guardar(); desenhar(true); }
      var campo = h('input', { class: 'qtd-campo', type: 'text', inputmode: 'numeric', value: String(it.g), 'aria-label': 'Gramas de ' + it.n });
      campo.addEventListener('change', function () {
        var g = L.parseGramas(campo.value);
        if (!g || g < min()) { campo.value = String(it.g); avisar('O mínimo é ' + L.fmtGramas(min())); return; }
        mudar(g);
      });
      campo.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') campo.blur(); });
      lista.appendChild(h('li', { class: 'ped-item' },
        foto(x, 'img'),
        h('div', { class: 'ped-meio' },
          h('strong', { text: it.n }),
          h('span', { class: 'ped-sub', text: por100(x.pk) + ' / 100 g' }),
          h('div', { class: 'qtd' },
            h('button', { type: 'button', class: 'qtd-bt', 'aria-label': 'Menos ' + L.fmtGramas(passo) + ' de ' + it.n, disabled: it.g - passo < min(), onclick: function () { mudar(it.g - passo); } }, '−'),
            h('label', { class: 'qtd-valor' }, campo, h('span', { text: 'g' })),
            h('button', { type: 'button', class: 'qtd-bt', 'aria-label': 'Mais ' + L.fmtGramas(passo) + ' de ' + it.n, onclick: function () { mudar(it.g + passo); } }, '+'))),
        h('div', { class: 'ped-dir' },
          h('b', { text: L.brl(it.total) }),
          h('button', { class: 'tirar', type: 'button', 'aria-label': 'Tirar ' + it.n + ' do pedido', onclick: function () { delete carrinho[it.chave]; guardar(); desenhar(true); } }, icone('x', 16), 'Tirar'))));
    });
    var linhas = L.linhasNoPedido(carrinho, linhasDe), passou = linhas - L.LIMITE_ITENS;
    var avisoLimite = passou > 0
      ? h('p', { class: 'aviso limite', role: 'alert', text: 'Este pedido passou de ' + L.LIMITE_ITENS + ' produtos diferentes, o máximo por pedido. Tire ' + (passou === 1 ? '1 produto' : passou + ' produtos') + ' para enviar; o que ficar de fora vai num próximo pedido.' })
      : linhas === L.LIMITE_ITENS ? h('p', { class: 'aviso limite', text: 'Seu pedido chegou a ' + L.LIMITE_ITENS + ' produtos diferentes, o máximo por pedido. Ainda dá para aumentar a quantidade dos que já estão aqui.' }) : null;
    pg.appendChild(bloco('Itens (' + its.length + ')', h('div', null, lista, avisoLimite,
      linhas < L.LIMITE_ITENS ? h('button', { class: 'link-add', type: 'button', onclick: function () { ir(''); } }, icone('mais', 16), 'Adicionar mais produtos') : null)));
    var sug = sugestoesCarrinho();
    if (sug) pg.appendChild(sug);

    // 2. como receber
    var receber = h('div', { class: 'bloco-in' });
    if (ms.length > 1) receber.appendChild(seg('Como receber', [{ id: 'retirada', rotulo: 'Retirada na loja', icone: 'loja' }, { id: 'entrega', rotulo: 'Pedido para entrega', icone: 'moto' }], form.modo, function (m) { form.modo = m; guardar(); desenhar(true); }));
    var dicaReceber = form.modo === 'retirada' ? 'Avisamos pelo WhatsApp quando estiver pronto para retirar.' : gratis ? 'Entrega grátis neste pedido.' : bairros().length && !form.bairro ? 'Escolha o seu bairro para ver a taxa.' : (tx ? 'Taxa de entrega: ' + L.brl(tx) + '.' : 'A taxa de entrega é combinada com a gente pelo WhatsApp.');
    if (form.modo === 'entrega' && bairros().length) {
      if (form.bairro && form.bairro !== OUTRO_BAIRRO && !bairroDoPedido()) form.bairro = '';
      var selB = h('select', { id: 'f-bairro' }, h('option', { value: '', text: 'Escolha o bairro' }));
      bairros().forEach(function (b) { selB.appendChild(h('option', { value: b.nome, text: b.nome + ' · ' + (b.taxa > 0 ? L.brl(b.taxa) : 'entrega grátis') })); });
      selB.appendChild(h('option', { value: OUTRO_BAIRRO, text: 'Outro bairro' + (e.taxa === 'fixa' && e.valor > 0 ? ' · ' + L.brl(e.valor) : ' · taxa a combinar') }));
      selB.value = form.bairro || '';
      if (ui.tentou && !form.bairro) selB.className = 'invalido';
      selB.addEventListener('change', function () { form.bairro = selB.value; if (form.bairro) ui.erro = ''; guardar(); desenhar(true); });
      receber.appendChild(h('label', { class: 'campo', for: 'f-bairro' }, h('span', { text: 'Seu bairro' }), selB));
    }
    receber.appendChild(h('p', { class: 'dica-bloco', text: dicaReceber }));
    if (faltaMinimo(sub)) receber.appendChild(barraMinimo(sub));
    else if (form.modo === 'entrega' && gratisAcima() && !gratis) receber.appendChild(barraGratis(sub));
    pg.appendChild(bloco('Como receber', receber));

    // 3. seus dados
    var erroEl = h('p', { class: 'erro', role: 'alert', text: ui.erro });
    function limpaErro() { if (ui.erro) { ui.erro = ''; erroEl.textContent = ''; } }
    function campoTexto(id, rotulo, chave, attrs, dica) {
      var el = attrs.tag === 'textarea' ? h('textarea', { id: id, rows: attrs.rows || 2, autocomplete: attrs.ac || null, placeholder: attrs.ph || null }) : h('input', { id: id, type: attrs.type || 'text', inputmode: attrs.im || null, autocomplete: attrs.ac || null, placeholder: attrs.ph || null });
      el.value = form[chave] || '';
      if (attrs.obrig && ui.tentou && !String(form[chave] || '').trim()) el.className = 'invalido';
      if (chave === 'telefone' && ui.telErro) el.className = 'invalido';
      el.addEventListener('input', function () { form[chave] = el.value; guardar(); limpaErro(); if (chave === 'telefone') ui.telErro = false; if (el.value.trim()) el.classList.remove('invalido'); });
      return h('label', { class: 'campo', for: id }, h('span', { text: rotulo }), dica ? h('small', { text: dica }) : null, el);
    }
    pg.appendChild(bloco('Seus dados', h('div', { class: 'bloco-in' },
      campoTexto('f-nome', 'Nome', 'nome', { ac: 'name', obrig: true }),
      campoTexto('f-tel', 'WhatsApp', 'telefone', { type: 'tel', im: 'tel', ac: 'tel', obrig: true, ph: '(86) 9 9999-9999' }),
      form.modo === 'entrega' ? campoTexto('f-end', 'Endereço de entrega', 'endereco', { tag: 'textarea', ac: 'street-address', obrig: true, ph: 'Rua, número, bairro e ponto de referência' }) : null)));

    // cupom (só aparece quando a loja tem algum valendo), antes do pagamento para o Pix já vir com desconto
    if (temCupom()) pg.appendChild(bloco('Cupom de desconto', blocoCupom(cup, desc)));

    // 4. pagamento
    var pag = h('div', { class: 'bloco-in' });
    var rot = { pix: 'Pix', cartao: 'Cartão', dinheiro: 'Dinheiro' };
    pag.appendChild(seg('Pagamento', ps.map(function (p) { return { id: p, rotulo: rot[p] }; }), form.pagamento, function (p) { form.pagamento = p; guardar(); desenhar(true); }));
    if (form.pagamento === 'cartao') pag.appendChild(h('p', { class: 'dica-bloco', text: form.modo === 'retirada' ? 'Pague com cartão na hora de retirar.' : 'Levamos a maquininha na entrega.' }));
    if (form.pagamento === 'dinheiro') pag.appendChild(campoTexto('f-troco', 'Troco para quanto? (opcional)', 'troco', { im: 'decimal', ph: 'Ex.: 100' }));
    if (form.pagamento === 'pix') {
      var pix = L.pixCopiaECola(dados.loja.pix, tot, 'CARDAPIO');
      if (pix) {
        var cod = h('code', { class: 'pix-cod', text: pix });
        pag.appendChild(h('div', { class: 'pix' },
          h('p', { text: (form.modo === 'entrega' && !tx && !gratis ? 'Valor dos produtos (a entrega é combinada à parte). ' : '') + 'Pague no app do seu banco e mande o comprovante no WhatsApp.' }),
          cod,
          h('button', { class: 'b sec', type: 'button', onclick: function () {
            (navigator.clipboard ? navigator.clipboard.writeText(pix) : Promise.reject()).then(function () { avisar('Código Pix copiado'); }, function () {
              var r = document.createRange(); r.selectNodeContents(cod); var sl = getSelection(); sl.removeAllRanges(); sl.addRange(r); avisar('Selecione e copie o código');
            });
          } }, icone('copiar', 18), 'Copiar código Pix · ' + L.brl(tot))));
      } else pag.appendChild(h('p', { class: 'dica-bloco', text: 'Mandamos a chave Pix pelo WhatsApp junto da confirmação.' }));
    }
    pg.appendChild(bloco('Pagamento', pag));

    // 5. observações
    pg.appendChild(bloco('Observações', h('div', { class: 'bloco-in' }, campoTexto('f-obs', 'Algum recado? (opcional)', 'obs', { tag: 'textarea', ph: COMIDA ? 'Ex.: sem cebola, carne ao ponto, tocar a campainha' : 'Ex.: moído bem fininho, entregar depois das 17h' }))));

    // o que a loja mudou enquanto o pedido estava aberto: a pessoa lê antes de enviar
    if (ui.mudou && ui.mudou.length) pg.appendChild(h('section', { class: 'bloco aviso mudou', role: 'alert' }, h('strong', { text: 'O cardápio mudou' }),
      h('ul', null, ui.mudou.map(function (t) { return h('li', { text: t }); }).reduce(function (f, li) { f.appendChild(li); return f; }, document.createDocumentFragment())),
      h('button', { class: 'b sec', type: 'button', onclick: function () { ui.mudou = null; desenhar(true); } }, 'Entendi')));

    // 6. resumo e enviar
    var st = statusLoja();
    pg.appendChild(h('section', { class: 'bloco resumo-bloco' },
      h('div', { class: 'resumo' },
        h('div', null, h('span', { text: 'Produtos' }), h('span', { text: L.brl(sub) })),
        desc ? h('div', { class: 'desc' }, h('span', { text: 'Cupom ' + cup.codigo }), h('span', { text: '− ' + L.brl(desc) })) : null,
        form.modo === 'entrega' ? h('div', null, h('span', { text: 'Entrega' }), h('span', { text: gratis ? 'grátis' : tx ? L.brl(tx) : 'a combinar' })) : h('div', null, h('span', { text: 'Retirada na loja' }), h('span', { text: 'grátis' })),
        h('div', { class: 'total' }, h('span', { text: 'Total' }), h('span', { text: L.brl(tot) + (form.modo === 'entrega' && !tx && !gratis ? ' + entrega' : '') }))),
      st && !st.aberto ? h('p', { class: 'aviso fechado', text: 'Estamos fechados agora (' + st.texto.replace(/^Fechado · /, '') + '). Pode mandar: respondemos assim que abrirmos.' }) : null,
      erroEl,
      h('button', { class: 'b enviar', type: 'button', onclick: finalizar }, icone('whatsapp'), 'Enviar pedido pelo WhatsApp'),
      h('p', { class: 'nota', text: 'Você confirma tudo com a gente pelo WhatsApp.' })));
    raiz.appendChild(pg);
    return raiz;
  }

  // banco da loja que está no link (null: o pedido segue só pelo WhatsApp)
  var LOJA = L.lojaDoLink(location.search);
  var NUVEM_LOJA = L.nuvemDaLoja(window.ORBITEI, LOJA);
  var OUTRO_BAIRRO = '*';
  function finalizar() {
    var its = itensDoPedido();
    ui.tentou = true;
    if (!its.length) return;
    var passou = L.linhasNoPedido(carrinho, linhasDe) - L.LIMITE_ITENS;
    if (passou > 0) { ui.erro = 'Tire ' + (passou === 1 ? '1 produto' : passou + ' produtos') + ' do pedido: o máximo é ' + L.LIMITE_ITENS + ' produtos diferentes por pedido.'; desenhar(true); return; }
    var falta = [];
    if (!form.nome.trim()) falta.push('seu nome');
    if (!form.telefone.trim()) falta.push('seu WhatsApp');
    else if (form.telefone.replace(/\D/g, '').length < 10) { ui.erro = 'Confira o WhatsApp: escreva com o DDD, ex.: (86) 9 9999-9999.'; ui.tentou = true; ui.telErro = true; desenhar(true); return; }
    if (form.modo === 'entrega' && bairros().length && !form.bairro) falta.push('o bairro');
    if (form.modo === 'entrega' && !form.endereco.trim()) falta.push('o endereço');
    if (falta.length) { ui.erro = 'Preencha ' + falta.join(', ').replace(/, ([^,]*)$/, ' e $1') + '.'; desenhar(true); return; }
    var fm = faltaMinimo(L.subtotal(its));
    if (fm) { ui.erro = 'O pedido mínimo para entrega é ' + L.brl(minimoEntrega()) + '. Adicione mais ' + L.brl(fm) + (modos().indexOf('retirada') >= 0 ? ' ou escolha Retirada na loja.' : '.'); desenhar(true); return; }
    if (DEMO) { ui.erro = 'Isto é uma demonstração: na sua loja, o pedido chega pronto no seu WhatsApp e na tela Pedidos.'; desenhar(true); return; }
    if (!dados.loja.whatsapp) { ui.erro = 'O WhatsApp da loja ainda não foi configurado.'; desenhar(true); return; }
    var sub0 = L.subtotal(its), cup0 = cupomAplicado(sub0);
    var brs = its.map(function (it) { return !it.kit && brindeDe(it.i); }).filter(Boolean);
    var base = { aviso: brs.length ? regraBrinde(brs[0]) : '', itens: comBrindes(its), nome: form.nome, telefone: form.telefone, endereco: enderecoComBairro(), obs: form.obs, origem: ORIGEM, modo: form.modo, taxa: taxa(sub0), gratis: entregaGratis(sub0), pagamento: form.pagamento, troco: form.troco, cupom: cup0 && cup0.ok ? cup0.codigo : '', desconto: cup0 && cup0.ok ? cup0.desconto : 0 };
    // tocou de novo sem mudar nada: só reabre o WhatsApp (a loja não recebe o pedido duas vezes).
    // Mudou depois de enviar: vai um pedido novo, dizendo que vale este no lugar do outro
    var marca = marcaDoPedido(base), jaFoi = form.enviadoEm && form.mandado ? form.mandado : null;
    var igual = !!jaFoi && jaFoi.m === marca, repetido = igual && (jaFoi.ok === 1 || (jaFoi.ok == null && Date.now() - jaFoi.em < 60000));
    if (jaFoi && !igual && jaFoi.ok !== 0) base.obs = (NO_LUGAR + ' no lugar do que mandei às ' + horaCurta(jaFoi.em) + '.\n' + String(base.obs || '')).trim();
    else if (igual && jaFoi.n) base.obs = (jaFoi.n + '\n' + String(base.obs || '')).trim();
    var texto = L.montarMensagem(Object.assign({ loja: dados.loja.nome, abertura: dados.loja.abertura, fechamento: base.modo === 'entrega' && !base.gratis && !base.taxa ? dados.loja.fechamento : String(dados.loja.fechamento || '').replace(' e do valor da entrega', '') }, base));
    // o pedido também cai na tela "Pedidos" da loja; não segura o WhatsApp se falhar
    if (!PREVIEW && NUVEM_LOJA && !repetido) try {
      var envio = form.mandado = { m: marca, em: Date.now(), n: base.obs.indexOf(NO_LUGAR) === 0 ? base.obs.split('\n')[0] : '' };
      // só conta como recebido se a nuvem respondeu que sim: sem internet, tocar de novo manda outra vez
      enviarPedido(Object.assign({}, base, { itens: itensParaLoja(comBrindes(its)) })).then(function (r) {
        envio.ok = r && r.ok ? 1 : 0; envio.modo = base.modo;
        if (form.mandado === envio) guardar();
        // o número do pedido vem na resposta: com ele o cliente acompanha as etapas
        if (envio.ok) return r.json().then(function (d) { envio.id = String((d && d.name) || '').split('/').pop(); if (form.mandado === envio) { guardar(); verAndamento(true); } });
      }).catch(function () { /* sem resposta: o pedido segue pelo WhatsApp */ });
    } catch (e) { /* navegador antigo: segue só pelo WhatsApp */ }
    guardarNoPerfil();
    guardarUltimo(its);
    var a = h('a', { href: L.urlWhatsapp(dados.loja.whatsapp, texto), target: '_blank', rel: 'noopener noreferrer' });
    document.body.appendChild(a); a.click(); a.remove();
    form.enviadoEm = Date.now(); guardar(); desenhar(true);
  }
  var NO_LUGAR = 'Mudei o pedido: vale este'; // o painel procura este texto (src/core/pedidoVenda.ts)
  /** A loja precisa ver o bairro que deu a taxa: vai junto do endereço, se o cliente não escreveu. */
  function enderecoComBairro() {
    var b = bairroDoPedido(), t = String(form.endereco || '').trim();
    function liso(x) { return x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
    return !b || liso(t).indexOf(liso(b.nome)) >= 0 ? t : t.slice(0, 250) + ', ' + b.nome;
  }
  function horaCurta(ms) { var d = new Date(ms); return String(d.getHours()).padStart(2, '0') + 'h' + String(d.getMinutes()).padStart(2, '0'); }
  /** O pedido inteiro num texto só: serve para saber se o cliente mudou algo depois de enviar. */
  function marcaDoPedido(b) {
    return JSON.stringify([b.itens.map(function (i) { return [i.chave || i.i, i.n, i.g, i.total]; }), b.nome.trim(), b.telefone, b.modo === 'entrega' ? b.endereco.trim() : '', b.modo, b.pagamento, b.pagamento === 'dinheiro' ? b.troco : '', b.cupom, b.desconto, b.taxa, String(b.obs || '').trim()]);
  }
  /**
   * Grava o pedido na nuvem. Sem conta: como sempre. Com conta confirmada: leva o uid e o token do login;
   * se a nuvem recusar o pedido com conta, manda de novo sem conta (o pedido nunca se perde por causa do login).
   */
  function enviarPedido(dados) {
    function semConta() {
      return fetch(NUVEM_LOJA.doc('pedidos'), { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(L.pedidoNuvem(dados)) }).catch(function () {});
    }
    var u = CONTA.user;
    if (!u || !u.verificado || !window.CardapioConta) return semConta();
    function comConta(tk) {
      if (!tk) return semConta();
      return fetch(NUVEM_LOJA.doc('pedidos'), { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tk }, body: JSON.stringify(L.pedidoNuvem(Object.assign({}, dados, { uid: u.uid }))) })
        .then(function (r) { if (!r.ok) return semConta(); CONTA.pedidos = null; return r; }, semConta);
    }
    var ja = window.CardapioConta.tokenJa();
    if (ja) return comConta(ja);
    return window.CardapioConta.token().then(comConta, semConta);
  }
  /** Para a tela Pedidos e o PDV: o kit vira os produtos dele, com o preço do kit dividido entre eles. */
  function itensParaLoja(its) {
    var out = [];
    its.forEach(function (it) {
      if (!it.kit) { out.push(it); return; }
      var kt = kitDe(it.chave); if (!kt) return;
      var seps = kt.partes.map(function (x) { return L.precoItem(x.g, x.it.pk) * it.g; });
      var partes = L.ratearKit(it.total, seps);
      kt.partes.forEach(function (x, i) { out.push({ i: x.it.i, n: x.it.n + ' (' + kt.n + ')', g: x.g * it.g, total: partes[i] }); });
    });
    return out;
  }
  /** Sugestões opcionais no pedido: completar um kit ou um produto que costuma ir junto. Nada é marcado sozinho. */
  /** Melhor combo ou kit para o que já está no pedido: falta 1 item, ou já tem tudo e sai mais barato junto. */
  function melhorOferta() {
    var ofertas = kits.map(function (kt) { return { chave: kt.chave, n: kt.n, p: kt.p, partes: kt.partes, kit: true }; }).concat(combosR);
    var melhor = null;
    ofertas.forEach(function (o) {
      if (o.partes.length < 2 || o.partes.some(function (x) { return brindeDe(x.it.i); })) return;
      var tem = o.partes.filter(function (x) { return (carrinho[x.it.chave] || 0) >= x.g; });
      var falta = o.partes.filter(function (x) { return (carrinho[x.it.chave] || 0) < x.g; });
      if (!tem.length || falta.length > 1) return;
      var soma = o.partes.reduce(function (t, x) { return t + precoDe(x.it, x.g); }, 0);
      var temSoma = tem.reduce(function (t, x) { return t + precoDe(x.it, x.g); }, 0);
      var economia = soma - o.p;
      if (falta.length === 0 && economia <= 0) return;
      var nota = (falta.length === 0 ? 1e6 : 0) + economia;
      if (!melhor || nota > melhor.nota) melhor = { o: o, tem: tem, falta: falta[0] || null, economia: economia, aMais: o.p - temSoma, nota: nota };
    });
    return melhor;
  }
  function trocarPelaOferta(m) {
    var antes = Object.assign({}, carrinho);
    m.tem.forEach(function (x) { var q = (carrinho[x.it.chave] || 0) - x.g; if (q > 0) carrinho[x.it.chave] = q; else delete carrinho[x.it.chave]; });
    if (!cabe(m.o.chave)) { carrinho = antes; return; }
    carrinho[m.o.chave] = (carrinho[m.o.chave] || 0) + 1; guardar(); avisar(m.o.n + ' no pedido'); desenhar(true);
  }
  function botaoAgoraNao() { return h('button', { class: 'link-nao', type: 'button', onclick: function () { recusou(); semCarrinhoSug = true; lembrarSug(); desenhar(true); } }, 'Agora não'); }
  function sugestoesCarrinho() {
    var cards = [];
    if (parouSug() || semCarrinhoSug) return null; // parouSug() lê a sessão antes
    var m = melhorOferta();
    if (m) {
      var nomeF = m.falta ? m.falta.it.n.charAt(0).toLowerCase() + m.falta.it.n.slice(1) : '';
      var eco = m.economia > 0 ? ' e você economiza ' + L.brl(m.economia) : '';
      cards.push(h('div', { class: 'sug sug-kit' },
        m.falta
          ? h('p', null, h('b', { text: 'Falta só ' + nomeF }), ' para virar o ' + m.o.n + ': mais ' + L.brl(m.aMais) + eco + '.')
          : h('p', null, h('b', { text: 'Junte no ' + m.o.n }), ': sai por ' + L.brl(m.o.p) + eco + '.'),
        h('div', { class: 'sug-acoes' }, h('button', { class: 'b sec', type: 'button', onclick: function () { trocarPelaOferta(m); } }, m.falta ? 'Virar combo · + ' + L.brl(m.aMais) : 'Juntar no combo'), botaoAgoraNao())));
    }
    var ids = Object.keys(carrinho).filter(function (k) { return k.indexOf('i:') === 0 && mapa[k]; });
    outer: for (var i = 0; i < ids.length; i++) {
      var de = mapa[ids[i]];
      for (var j = 0; j < (de.j || []).length; j++) {
        var x = mapa['i:' + de.j[j]];
        if (x && !carrinho[x.chave]) {
          (function (de, x) {
            var g = qtdInicial(x);
            cards.push(h('div', { class: 'sug' },
              h('span', { class: 'sug-arte' }, bolinha(x)),
              h('p', null, 'Quem levou ' + de.n.charAt(0).toLowerCase() + de.n.slice(1) + ' também levou ', h('b', { text: x.n.charAt(0).toLowerCase() + x.n.slice(1) }), '.'),
              h('button', { class: 'b sec', type: 'button', onclick: function () { add(x.chave, g); desenhar(true); } }, 'Pôr ' + qtdTxt(x, g) + ' · ' + L.brl(precoDe(x, g)))));
          })(de, x);
          break outer;
        }
      }
    }
    // "Peça também": sem bebida no pedido, uma linha com até 3 bebidas (sem pergunta)
    var BEB = /bebida|refri|suco|drink/;
    var temCombo = Object.keys(carrinho).some(function (k) { var x = mapa[k] || derivar(k); return x && /combo/.test(semAcento(x.cat || '') + ' ' + semAcento(x.n || '')); });
    var jaBebida = cards.some(function (c) { return BEB.test(semAcento(c.textContent || '')); });
    if (REST && !temCombo && !jaBebida && cards.length < 2 && !Object.keys(carrinho).some(function (k) { var x = mapa[k] || derivar(k); return x && BEB.test(semAcento(x.cat || '')); })) {
      var bebs = todosItens().filter(function (x) { return porUn(x) && !x.gi && !x.eg && BEB.test(semAcento(x.cat || '')); })
        .sort(function (a, b) { return (b.f ? 1 : 0) - (a.f ? 1 : 0) || a.pu - b.pu; }).slice(0, 3);
      if (bebs.length) cards.push(h('div', { class: 'sug sug-tambem' },
        h('p', null, h('b', { text: 'Peça também' }), ' uma bebida gelada'),
        h.apply(null, ['div', { class: 'sug-acoes' }].concat(bebs.map(function (x) { return h('button', { class: 'b sec mini-b', type: 'button', onclick: function () { add(x.chave, 1); desenhar(true); } }, x.n + ' · ' + L.brl(x.pu)); }), [botaoAgoraNao()]))));
    }
    return cards.length ? h('section', { class: 'bloco sugestoes', 'aria-label': 'Sugestões' }, h('h2', { text: 'Para completar' }), cards[0], cards[1] || null) : null;
  }
  function barraMinimo(sub) {
    var m = minimoEntrega(), pct = Math.max(4, Math.min(100, Math.round((sub / m) * 100)));
    return h('div', { class: 'gratis minimo', role: 'status' },
      h('p', null, 'Pedido mínimo para entrega: ', h('b', { text: L.brl(m) }), '. Faltam ', h('b', { text: L.brl(m - sub) }), '.'),
      h('span', { class: 'gratis-trilho', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(m), 'aria-valuenow': String(sub), 'aria-label': 'Quanto falta para o pedido mínimo de entrega' }, h('i', { style: 'width:' + pct + '%' })),
      modos().indexOf('retirada') >= 0 ? h('small', { text: 'Ou escolha Retirada na loja, que não tem mínimo.' }) : null);
  }
  function barraGratis(sub) {
    var g = gratisAcima(), pct = Math.max(4, Math.min(100, Math.round((sub / g) * 100)));
    return h('div', { class: 'gratis' },
      h('p', null, 'Faltam ', h('b', { text: L.brl(g - sub) }), ' para a entrega grátis'),
      h('span', { class: 'gratis-trilho', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(g), 'aria-valuenow': String(sub), 'aria-label': 'Quanto falta para a entrega grátis' }, h('i', { style: 'width:' + pct + '%' })));
  }
  function novoPedido() { carrinho = {}; recusas = 0; semCarrinhoSug = false; lembrarSug(); sugeridos = {}; form.enviadoEm = 0; form.mandado = null; form.obs = ''; form.cupom = ''; ui.tentou = false; guardar(); ir(''); }

  // ---------- cupom ----------
  function hojeISO() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function temCupom() { return !!(dados.loja.cup && dados.loja.cup.length); }
  function cupomAplicado(sub) { return form.cupom && temCupom() ? L.avaliarCupom(dados.loja.cup, form.cupom, sub, hojeISO()) : null; }
  function blocoCupom(cup, desc) {
    var caixa = h('div', { class: 'bloco-in cupom' });
    if (cup && cup.ok) {
      caixa.appendChild(h('p', { class: 'cupom-ok', role: 'status' }, icone('check', 18), h('span', null, 'Cupom ', h('b', { text: cup.codigo }), ' aplicado: ', h('b', { class: 'nw', text: '− ' + L.brl(desc) }))));
      caixa.appendChild(h('button', { class: 'b sec', type: 'button', onclick: function () { form.cupom = ''; ui.cupomErro = ''; guardar(); desenhar(true); } }, 'Tirar o cupom'));
      return caixa;
    }
    var inp = h('input', { id: 'f-cupom', type: 'text', autocomplete: 'off', autocapitalize: 'characters', placeholder: 'Ex.: PRIMEIRA10' });
    inp.value = ui.cupomTxt || form.cupom || '';
    inp.addEventListener('input', function () { ui.cupomTxt = inp.value; });
    function aplicar() {
      var its = itensDoPedido(), r = L.avaliarCupom(dados.loja.cup, inp.value, L.subtotal(its), hojeISO());
      if (r.ok) { form.cupom = r.codigo; ui.cupomTxt = ''; ui.cupomErro = ''; } else { form.cupom = ''; ui.cupomErro = r.erro; }
      guardar(); desenhar(true);
      if (!r.ok) { var el = document.getElementById('f-cupom'); if (el) el.focus(); }
    }
    inp.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); aplicar(); } });
    var erro = cup && !cup.ok ? cup.erro : ui.cupomErro;
    if (erro) { inp.setAttribute('aria-invalid', 'true'); inp.setAttribute('aria-describedby', 'f-cupom-erro'); }
    caixa.appendChild(h('label', { class: 'campo', for: 'f-cupom' }, h('span', { text: 'Tem um cupom?' }),
      h('div', { class: 'cupom-linha' }, inp, h('button', { class: 'b sec', type: 'button', onclick: aplicar }, 'Aplicar'))));
    if (erro) caixa.appendChild(h('p', { id: 'f-cupom-erro', class: 'cupom-erro', role: 'alert', text: erro }));
    return caixa;
  }


  // ================= modo restaurante (loja.estilo = 'restaurante') =================
  // Cartões com foto, destaque grande, categorias em bolinhas e tema escuro ou claro.
  // As outras telas (produto, pedido, loja, fidelidade) são as mesmas: só as cores e as letras mudam.
  var REST = false; // visual de cartões (restaurante ou vitrine)
  var COMIDA = false; // palavras de cardápio (restaurante); a vitrine fala de catálogo
  /** Aberto/fechado: o restaurante entende horário que passa da meia-noite; o empório continua como sempre. */
  function statusLoja() { return REST ? L.statusRestaurante(dados.loja.horarios, new Date()) : L.statusHorario(dados.loja.horarios, new Date()); }
  var VARS_R = { '--bg': '--r-bg', '--card': '--r-sup', '--ink': '--r-texto', '--muted': '--r-texto2', '--line': '--r-linha',
    '--p': '--r-acao', '--on-p': '--r-acao-t', '--p-dark': '--r-acao-tx', '--d': '--r-dest', '--d-raw': '--r-dest', '--on-d': '--r-dest-t',
    '--f': '--r-sup2', '--on-f': '--r-texto', '--k': '--r-faixa', '--ok': '--r-ok', '--danger': '--r-fechado' };
  function aplicarRestaurante(lj) {
    var html = document.documentElement;
    var antes = html.classList.contains('rest');
    REST = lj.estilo === 'restaurante' || lj.estilo === 'vitrine';
    COMIDA = lj.estilo === 'restaurante';
    html.classList.toggle('rest', REST);
    if (!REST) {
      // prévia do sistema: voltou para empório sem recarregar a página. Limpa o que o restaurante pôs e refaz as cores de sempre.
      if (antes) {
        Object.keys(L.temaRestaurante({}, 'escuro').v).concat(Object.keys(VARS_R), ['--serif', '--sans']).forEach(function (k) { html.style.removeProperty(k); });
        html.style.colorScheme = ''; html.removeAttribute('data-tema'); html.classList.remove('chapado');
        aplicarCores(lj.cores); aplicarLetra(lj.letra);
      }
      return;
    }
    var t = L.temaRestaurante(lj.cores, lj.tema);
    html.setAttribute('data-tema', t.escuro ? 'escuro' : 'claro');
    html.classList.toggle('chapado', !!t.chapado);
    Object.keys(t.v).forEach(function (k) { html.style.setProperty(k, t.v[k]); });
    Object.keys(VARS_R).forEach(function (k) { html.style.setProperty(k, t.v[VARS_R[k]]); });
    // letra: "clássica" ou "simples" quando a loja escolhe; a padrão (slab) no restaurante é a Kanit do modo
    html.style.setProperty('--serif', lj.letra && lj.letra !== 'slab' && LETRAS[lj.letra] ? LETRAS[lj.letra] : "'Kanit', system-ui, sans-serif");
    html.style.setProperty('--sans', "'Poppins', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif");
    html.style.colorScheme = t.escuro ? 'dark' : 'light';
  }
  /** Quadrado com a inicial (produto sem foto): nada de desenho de tempero num lanche. */
  function iniR(nome, cls) { return h('span', { class: (cls || '') + ' r-ini', 'aria-hidden': 'true', text: String(nome || '?').trim().charAt(0).toUpperCase() }); }
  /** Foto com a inicial por baixo: enquanto carrega (ou se falhar) aparece a letra, nunca um quadrado vazio. */
  /** Vitrine (empório e loja): sem foto, entra a arte do pote na cor do produto. No restaurante, só foto de verdade. */
  function temArte(x) { return !!(x && (x.f || (!COMIDA && !x.grupo && (x.pk || x.pu)))); }
  function arteR(it, cls) {
    if (it.f) return fotoR(it.f, it.n, cls);
    if (!COMIDA && (it.pk || it.pu)) return fotoR(poteURL(corDe(it), 240, null, tipoDe(it.n, it.cat)), it.n, cls);
    return null;
  }
  function fotoR(src, nome, cls, lazy) {
    var bloco = iniR(nome, (cls || '') + ' r-ft');
    var img = h('img', { src: src, alt: '', loading: lazy === false ? null : 'lazy' });
    img.addEventListener('error', function () { if (img.parentNode) img.parentNode.removeChild(img); });
    img.addEventListener('load', function () { img.classList.toggle('solta', semFundo(img)); });
    bloco.appendChild(img);
    return bloco;
  }
  /** Promoção: o tíquete com o selo da loja, a % e quanto se economiza. Fora de promoção, nada. */
  function corTiquete() {
    var c = dados.loja.cores || {}, ok = function (x) { return /^#[0-9a-f]{6}$/i.test(x || ''); };
    var d = ok(c.d) ? c.d : '#FFB81C', cs = getComputedStyle(document.documentElement);
    var fundo = [cs.getPropertyValue('--r-sup').trim(), cs.getPropertyValue('--r-bg').trim(), cs.getPropertyValue('--card').trim()].filter(ok)[0];
    // o destaque da loja é quase a cor do cartão: o tíquete inverte para não sumir
    if (fundo && L.contraste(d, fundo) < 1.35) d = L.textoSobre(fundo, '#FFFFFF', '#141210');
    return '--tf:' + d + ';--tt:' + L.textoSobre(d, '#FFFFFF', '#141210');
  }
  function tiquete(it, mini) {
    var un = porUn(it), agora = un ? it.pu : it.pk, pct = L.descontoPct(it.pa, agora);
    if (!pct) return null;
    var eco = it.pa - agora, txt = un ? L.brl(eco) : por100(eco) + ' em 100 g';
    return h('span', { class: 'tq' + (mini ? ' mini' : ''), style: corTiquete() },
      h('i', { text: it.s && it.s !== 'Promoção' ? it.s : 'Aproveite' }),
      h('b', null, pct + '% ', h('u', { text: 'OFF' })),
      h('span', { text: 'economize ' + txt.replace('R$ ', 'R$\u00a0') }));
  }
  function descR(it) { return String(it.ig || it.u || '').trim(); }
  function precoR(it) { return porUn(it) ? L.brl(it.pu) : por100(it.pk) + ' / 100 g'; }

  /** Nome e horário ficam sobre a faixa colorida da loja: claro ou escuro, o que ler melhor. */
  function topoTexto() {
    var f = (getComputedStyle(document.documentElement).getPropertyValue('--r-faixa') || '').trim();
    if (!/^#[0-9a-f]{6}$/i.test(f)) return 'var(--r-texto)';
    return (lumHex(f) + .05) / (lumHex('#141210') + .05) >= 1.05 / (lumHex(f) + .05) ? '#141210' : '#ffffff';
  }
  /** Topo "com o hambúrguer": a foto sem fundo escolhida, ou a primeira que o cardápio tiver. */
  function lancheDoTopo(nome) {
    var ok = /^foto-[a-z0-9]{6,40}$/;
    if (ok.test(nome || '')) return nome;
    var x = todosItens().filter(function (i) { return i.fd; })[0];
    return x ? x.fd : '';
  }
  // ---------- abertura grande (só no computador, quando a loja liga) ----------
  var TELA_GRANDE = window.matchMedia ? window.matchMedia('(min-width: 1000px)') : { matches: false };
  /** O lanche da abertura: o da promoção que está no ar, senão o que a loja escolheu, senão o primeiro com foto sem fundo. */
  function daAbertura() {
    var w = dados && dados.loja.wb;
    if (!COMIDA || !w || !TELA_GRANDE.matches) return null;
    function serve(x) { return x && !x.eg && x.fd && porUn(x); }
    var casa = casaR().filter(function (c) { return c.casa.t !== 'r' && serve(c.it); })[0];
    if (casa) return { it: casa.it, casa: casa.casa };
    var it = mapa['i:' + w.i];
    if (!serve(it)) it = todosItens().filter(serve)[0];
    return it ? { it: it } : null;
  }
  /** Nome em até duas linhas, com as duas o mais parecidas possível no tamanho. */
  function duasLinhas(nome) {
    var p = nome.trim().split(/\s+/), melhor = [nome.trim()], tam = Infinity;
    for (var i = 1; i < p.length; i++) { var a = p.slice(0, i).join(' '), b = p.slice(i).join(' '), m = Math.max(a.length, b.length); if (m < tam) { tam = m; melhor = [a, b]; } }
    return melhor;
  }
  function telaAbertura(ab) {
    var it = ab.it, w = dados.loja.wb, casa = ab.casa;
    var linhas = duasLinhas(it.n).map(function (t) { return h('span', { 'aria-hidden': 'true' }, h('i', { text: t })); });
    var tit = h.apply(null, ['h2', { class: 'wa-tit', 'aria-label': it.n }].concat(linhas));
    function ajustar() {
      var W = tit.clientWidth; if (!W) return;
      linhas.forEach(function (s) { s.style.fontSize = '100px'; });
      var maior = Math.max.apply(null, linhas.map(function (s) { return s.firstChild.offsetWidth; }));
      var px = Math.min(196, 99 * W / Math.max(1, maior));
      linhas.forEach(function (s) { s.style.fontSize = px + 'px'; });
    }
    requestAnimationFrame(ajustar);
    if (document.fonts && document.fonts.load) document.fonts.load('40px Anton').then(ajustar, function () {});
    window.removeEventListener('resize', telaAbertura.r); telaAbertura.r = ajustar; window.addEventListener('resize', ajustar);
    var img = document.createElement('img'); img.alt = '';
    var caixa = h('div', { class: 'wa-img', 'aria-hidden': 'true' }, img);
    img.addEventListener('load', function () { if (img.naturalWidth) caixa.style.setProperty('--r', String(img.naturalWidth / img.naturalHeight)); });
    imgFotoG(img, it.fd); pedirFotoG(it.fd);
    // setinhas: só o ingrediente que ainda está na descrição, no ponto que a loja marcou na foto
    var vem = partesIngredientes(it.ig), marcas = it.i === w.i && Array.isArray(w.m) ? w.m.filter(function (m) { return Array.isArray(m) && vem.indexOf(m[0]) >= 0 && m[1] >= 0 && m[1] <= 100 && m[2] >= 0 && m[2] <= 100; }).slice(0, 4).sort(function (a, b) { return a[2] - b[2]; }) : [];
    if (marcas.length) {
      var sv = svgNs('svg', { class: 'wa-fios', viewBox: '0 0 100 100', preserveAspectRatio: 'none' }), ult = -20;
      caixa.appendChild(sv);
      marcas.forEach(function (m) {
        var y = Math.max(m[2], ult + 11); ult = y;
        sv.appendChild(svgNs('path', { d: 'M' + m[1] + ' ' + m[2] + 'L104 ' + y }));
        var p = h('i', { class: 'wa-pt' }); p.style.left = m[1] + '%'; p.style.top = m[2] + '%'; caixa.appendChild(p);
        var t = h('span', { class: 'wa-mk', text: m[0] }); t.style.top = y + '%'; caixa.appendChild(t);
      });
    }
    var pedir = h('button', { class: 'wa-bt', type: 'button', 'aria-label': 'Pedir agora: ' + it.n + ', ' + L.brl(it.pu), onclick: function () {
      function pos() { desenharConteudo(true); desenharBarra(); }
      if (adsDo(it).length) return perguntarAdicionais(it, pos);
      if (add(it.chave, 1)) { pos(); sugerirApos(it); }
    } }, 'Pedir agora');
    return h('section', { class: 'wa' + (marcas.length ? ' com-mk' : ''), 'aria-label': casa ? 'Promoção' : 'Destaque' }, h('div', { class: 'wa-in' },
      h('div', { class: 'wa-tx' }, tit,
        selinhoBrinde(it.i), casa && casa.x ? h('p', { class: 'wa-aviso', text: casa.x }) : brindeDe(it.i) ? h('p', { class: 'wa-aviso', text: regraBrinde(brindeDe(it.i)) }) : null,
        h('div', { class: 'wa-cta' }, pedir, h('span', { class: 'wa-preco' }, it.pa > it.pu ? h('s', { text: L.brl(it.pa) }) : null, h('b', { text: L.brl(it.pu) })))),
      caixa));
  }
  /** Combo desenhado com a quantidade certa de lanches (1, 2, 4), usando a foto sem fundo do lanche mais em conta dele. */
  function lancheDoCombo(g) {
    var q = /(\d+)\s*(lanche|hamb|burg)/i.exec(g.d || ''), o = g.o.slice().sort(function (a, b) { return a.it.pu - b.it.pu; })[0];
    if (!q || !o || !(q[1] >= 1 && q[1] <= 4)) return null;
    var n = semAcento(o.r).trim(), x = todosItens().filter(function (i) { return !i.gi && i.fd && semAcento(i.n).trim() === n; })[0];
    return x ? { q: Number(q[1]), fd: x.fd } : null;
  }
  function comboW(g) {
    var l = lancheDoCombo(g), pil = h('div', { class: 'wc-pil wc-' + l.q, 'aria-hidden': 'true' });
    for (var i = 0; i < l.q; i++) { var im = document.createElement('img'); im.alt = ''; imgFotoG(im, l.fd); pil.appendChild(im); }
    pedirFotoG(l.fd);
    return h('article', { class: 'wc' }, pil, g.s ? h('em', { class: 'r-selo', text: g.s }) : null,
      h('h3', { text: g.n }), g.d ? h('p', { text: g.d }) : null,
      h('span', { class: 'wc-pr' }, h('small', { text: 'a partir de' }), h('b', { text: L.brl(g.min) })),
      h('a', { class: 'wa-bt', href: '#/g/' + encodeURIComponent(g.id), 'aria-label': 'Escolher o ' + g.n }, 'Escolher o lanche'));
  }
  function fimW() {
    var lj = dados.loja, res = resumoHorario(), e = entrega();
    return h('section', { class: 'wf', 'aria-label': 'Horário e contato' }, h('div', { class: 'wf-in' },
      res ? h('div', null, icone('relogio', 28), h('p', null, h('b', { text: 'Horário' }), h('span', { text: res }))) : null,
      lj.endereco ? h('div', null, icone('maps', 28), h('p', null, h('b', { text: lj.endereco }), h('span', { text: e.ativa && e.retirada ? 'Entrega ou retirada na loja' : e.ativa ? 'Entrega' : 'Retirada na loja' }))) : null,
      lj.whatsapp ? h('a', { class: 'wa-bt', href: L.urlWhatsapp(lj.whatsapp, L.comLoja('Olá, {loja}! Vim pelo cardápio.', lj.nome)), target: '_blank', rel: 'noopener noreferrer' }, icone('whatsapp', 20), 'Falar no WhatsApp') : null));
  }

  function telaInicioR() {
    var lj = dados.loja, e = entrega();
    var st = L.statusRestaurante(lj.horarios, new Date());
    var info = [];
    if (st) info.push(h('span', { class: 'r-st' + (st.aberto ? ' aberto' : '') }, h('i', { 'aria-hidden': 'true' }), st.texto));
    if (e.ativa) info.push(h('span', { text: e.taxa === 'fixa' && e.valor > 0 ? 'Entrega ' + L.brl(e.valor) : 'Entrega a combinar' }));
    else if (e.retirada) info.push(h('span', { text: 'Só retirada' }));
    if (e.ativa && bairrosGratis()) info.push(h('span', { text: bairrosGratis() }));
    if (e.ativa && e.minimo > 0) info.push(h('span', { text: 'Pedido mínimo ' + L.brl(e.minimo) }));
    if (e.ativa && e.gratisAcima > 0) info.push(h('span', { text: 'Grátis acima de ' + L.brl(e.gratisAcima) }));
    var tt = topoTexto(), lanche = COMIDA && lj.tp === 'lanche' ? lancheDoTopo(lj.tpf) : '';
    return h('div', { class: 'r-wrap' },
      h('header', { class: 'r-topo' + (COMIDA ? ' tp tp-' + (lj.tp === 'lanche' && !lanche ? 'raios' : lj.tp || 'raios') : ''), style: '--topo-t:' + tt + ';--topo-i:' + (tt === '#141210' ? '#ffffff' : '#141210') },
        h('div', { class: 'r-faixa', 'aria-hidden': 'true' }),
        botaoConta('ct-topo ct-r'),
        h('a', { class: 'r-logo', href: '#/loja', 'aria-label': 'Sobre a ' + lj.nome }, logoEl('r-logo-img')),
        h('h1', { class: 'r-nome', text: lj.nome }),
        lj.slogan ? h('p', { class: 'r-slogan', text: lj.slogan }) : null,
        info.length ? h.apply(null, ['p', { class: 'r-info' }].concat(info)) : null,
        lanche ? h('span', { class: 'tp-foto', 'aria-hidden': 'true' }, fotoSolta(lanche)) : null),
      ui.ab ? telaAbertura(ui.ab) : null,
      h('main', { id: 'conteudo', class: 'r-in' }),
      ui.ab ? fimW() : null,
      h('footer', { class: 'r-rodape' }, h('a', { href: '#/loja', text: 'Horários, contatos e como chegar' }), h('span', { text: 'Feito com Orbitei' })));
  }

  /** Seções do cardápio na ordem publicada; "Mais vendidos" vira "Mais pedidos". */
  function secoesR() {
    var out = [];
    montesR.forEach(function (m) { m.secao = null; });
    dados.categorias.forEach(function (c, idx) {
      var vistos = {};
      var monteAqui = null;
      var its = c.itens.map(function (it) { return mapa[item(c.nome, it).chave]; }).filter(Boolean).filter(function (x) {
        if (escondeMonte[x.chave] == null || c.nome === 'Mais vendidos') return escondeMonte[x.chave] == null;
        if (!montesR[escondeMonte[x.chave]].secao) { montesR[escondeMonte[x.chave]].secao = 's' + idx; monteAqui = montesR[escondeMonte[x.chave]]; }
        return false;
      }).reduce(function (a, x) {
        if (!x.gi || !gruposR[x.gi]) { a.push(x); return a; }
        if (!vistos[x.gi]) { vistos[x.gi] = 1; a.push({ grupo: gruposR[x.gi], chave: 'g:' + x.gi, n: gruposR[x.gi].n, f: gruposR[x.gi].f }); }
        return a;
      }, []);
      // cartões de grupo na ordem em que a loja montou (Individual, Casal, Família)
      var posG = [], gs = [];
      its.forEach(function (x, i) { if (x.grupo) { posG.push(i); gs.push(x); } });
      var ordemG = (dados.gr || []).map(function (g) { return g.id; });
      gs.sort(function (a, b) { return ordemG.indexOf(a.grupo.id) - ordemG.indexOf(b.grupo.id); });
      posG.forEach(function (pi, k) { its[pi] = gs[k]; });
      if (its.length || monteAqui) out.push({ id: 's' + idx, nome: c.nome === 'Mais vendidos' && COMIDA ? 'Mais pedidos' : c.nome, its: its, monte: monteAqui,
        // poucas fotos ou nome de combo: cartão deitado; com fotos: grade
        lista: /combo|adiciona|extra|opç|opc/i.test(c.nome) || its.filter(temArte).length * 2 < its.length,
        // nenhuma foto na seção: lista só de texto (nada de parede de iniciais)
        texto: !its.some(temArte) });
    });
    if (kits.length) out.splice(Math.min(1, out.length), 0, { id: 'kits', nome: 'Combos e kits', kits: true, lista: true, its: [] });
    // "Promo": primeira bolinha, com o que está em promoção ou com brinde agora. Sem nada ativo, não existe.
    var promos = [], ja = {}, ofertas = out.filter(function (x) { return x.nome === 'Ofertas'; })[0];
    function promo(x) { if (x && !x.eg && !ja[x.i || x.chave]) { ja[x.i || x.chave] = 1; promos.push(x); } }
    casaR().forEach(function (c) { if (ui.ab && ui.ab.casa === c.casa) return; if (c.casa.t === 'b' || (c.casa.t === 'p' && c.it && c.it.pa > c.it.pu)) promo(c.it); });
    if (ofertas) ofertas.its.forEach(promo);
    if (promos.length) {
      if (ofertas) out.splice(out.indexOf(ofertas), 1);
      out.unshift({ id: 'promo', nome: 'Promo', titulo: promos.length > 1 ? 'Promoções de agora' : 'Promoção de agora', promo: true, its: promos, lista: true });
    }
    // abertura grande e cardápio curto: "Mais pedidos" só repetiria os mesmos lanches
    if (ui.ab && out.reduce(function (t, x) { return t + (x.nome === 'Mais pedidos' || x.promo ? 0 : x.its.length); }, 0) <= 20) out = out.filter(function (x) { return x.nome !== 'Mais pedidos' || x.monte; });
    return out;
  }
  /** O destaque do topo: a primeira oferta, senão o mais pedido, senão o primeiro com foto. Sem nenhum, não aparece. */
  function destaqueR() {
    var achar = function (nome) { var c = dados.categorias.filter(function (x) { return x.nome === nome; })[0]; return c && c.itens.length ? mapa[item(nome, c.itens[0]).chave] : null; };
    var it = achar('Ofertas') || achar('Mais vendidos');
    if (!it) { var com = todosItens().filter(function (x) { return x.f; }); it = com[0] || null; }
    return it;
  }

  function botaoR(it, refazer) {
    if (it.eg) return repo(it, 'r');
    if (!porUn(it)) return h('a', { class: 'r-mais', href: '#/p/' + encodeURIComponent(it.chave), 'aria-label': 'Escolher quantidade de ' + it.n }, icone('mais', 22));
    // com adicionais, cada toque pergunta de novo (um com bacon, outro sem); o número é o total no pedido
    if (adsDo(it).length) {
      var n = totalCom(it.chave);
      return h('button', { class: 'r-mais', type: 'button', 'aria-label': 'Adicionar ' + it.n + ', ' + L.brl(it.pu) + (n ? '. Já tem ' + n + ' no pedido' : ''), onclick: function () { perguntarAdicionais(it, function () { refazer('mais'); }); } }, icone('mais', 22), n ? h('b', { class: 'r-mais-n', 'aria-hidden': 'true', text: String(n) }) : null);
    }
    var q = carrinho[it.chave];
    if (q) return h('div', { class: 'r-stp', role: 'group', 'aria-label': it.n + ' no pedido' },
      h('button', { type: 'button', 'aria-label': q <= 1 ? 'Tirar ' + it.n + ' do pedido' : 'Um a menos de ' + it.n, onclick: function () { if (q <= 1) delete carrinho[it.chave]; else carrinho[it.chave] = q - 1; guardar(); refazer('menos'); } }, q <= 1 ? icone('x', 18) : icone('menos', 20)),
      h('b', { text: String(q), 'aria-live': 'polite' }),
      h('button', { type: 'button', 'aria-label': 'Mais um de ' + it.n, disabled: q >= 99, onclick: function () { carrinho[it.chave] = Math.min(99, q + 1); guardar(); refazer('mais'); } }, icone('mais', 20)));
    return h('button', { class: 'r-mais', type: 'button', 'aria-label': 'Adicionar ' + it.n + ', ' + L.brl(it.pu), onclick: function () { if (add(it.chave, 1)) { refazer('mais'); sugerirApos(it); } } }, icone('mais', 22));
  }
  /** Troca só o cartão (sem redesenhar a página) e devolve o foco ao botão certo. */
  function trocavel(fazer) {
    var el;
    function refazer(qual) {
      var novo = fazer(refazer);
      if (el && el.parentNode) el.parentNode.replaceChild(novo, el);
      el = novo;
      var alvo = qual === 'menos' ? novo.querySelector('.r-stp button') : novo.querySelector('.r-stp button:last-child, .r-mais');
      if (alvo && !alvo.disabled) alvo.focus(); else if (alvo) { var o = novo.querySelector('.r-stp button, .r-mais'); if (o) o.focus(); }
      desenharBarra();
    }
    el = fazer(refazer);
    return el;
  }
  function cartaoR(it) {
    return trocavel(function (refazer) {
      var href = '#/p/' + encodeURIComponent(it.chave), d = descR(it);
      return h('article', { class: 'r-card' + (totalCom(it.chave) ? ' no-pedido' : '') },
        h('a', { class: 'r-card-link', href: href },
          arteR(it, 'r-card-foto') || h('span', { class: 'r-card-foto r-sem-ft', 'aria-hidden': 'true' }),
          it.s && !tiquete(it) ? h('em', { class: 'r-selo', text: it.s }) : null,
          h('strong', { class: 'r-card-nome', text: it.n }),
          tiquete(it), selinhoBrinde(it.i), it.ch ? h('span', { class: 'r-chamada', text: it.ch }) : null,
          d ? h('span', { class: 'r-card-desc', text: d }) : null,
          d && d.length > 52 ? h('span', { class: 'r-card-mais', text: 'Ver o que vem' }) : null),
        h('div', { class: 'r-card-pe' },
          h('span', { class: 'r-preco' }, it.pa ? h('s', { text: porUn(it) ? L.brl(it.pa) : por100(it.pa) }) : null, precoR(it)),
          botaoR(it, refazer)));
    });
  }
  function linhaR(it, soTexto) {
    return trocavel(function (refazer) {
      var href = '#/p/' + encodeURIComponent(it.chave), d = descR(it);
      return h('article', { class: 'r-linha' + (soTexto ? ' r-linha-tx' : '') + (totalCom(it.chave) ? ' no-pedido' : '') },
        soTexto ? null : h('a', { class: 'r-linha-foto', href: href, tabindex: '-1', 'aria-hidden': 'true' }, arteR(it) || h('span', { class: 'r-sem-ft' })),
        h('div', { class: 'r-linha-meio' },
          h('a', { class: 'r-card-nome', href: href, text: it.n }),
          tiquete(it, true), selinhoBrinde(it.i), it.ch ? h('span', { class: 'r-chamada', text: it.ch }) : null,
          d ? h('p', { class: 'r-card-desc', text: d }) : null,
          h('span', { class: 'r-preco' }, it.pa ? h('s', { text: porUn(it) ? L.brl(it.pa) : por100(it.pa) }) : null, precoR(it))),
        botaoR(it, refazer));
    });
  }
  function linhaKitR(kt, soTexto) {
    return trocavel(function (refazer) {
      var q = carrinho[kt.chave];
      var bt = q ? h('div', { class: 'r-stp', role: 'group', 'aria-label': kt.n + ' no pedido' },
          h('button', { type: 'button', 'aria-label': q <= 1 ? 'Tirar ' + kt.n + ' do pedido' : 'Um ' + kt.n + ' a menos', onclick: function () { if (q <= 1) delete carrinho[kt.chave]; else carrinho[kt.chave] = q - 1; guardar(); refazer('menos'); } }, q <= 1 ? icone('x', 18) : icone('menos', 20)),
          h('b', { text: String(q) }),
          h('button', { type: 'button', 'aria-label': 'Mais um ' + kt.n, onclick: function () { carrinho[kt.chave] = q + 1; guardar(); refazer('mais'); } }, icone('mais', 20)))
        : h('button', { class: 'r-mais', type: 'button', 'aria-label': 'Adicionar ' + kt.n + ', ' + L.brl(kt.p), onclick: function () { addKit(kt); refazer('mais'); } }, icone('mais', 22));
      return h('article', { class: 'r-linha' + (soTexto ? ' r-linha-tx' : '') + (q ? ' no-pedido' : '') },
        soTexto ? null : h('span', { class: 'r-linha-foto' }, kt.f ? fotoR(kt.f, kt.n) : h('span', { class: 'r-sem-ft' })),
        h('div', { class: 'r-linha-meio' }, h('strong', { class: 'r-card-nome', text: kt.n }), h('p', { class: 'r-card-desc', text: kt.d || descKit(kt) }),
          h('span', { class: 'r-preco' }, kt.s ? h('s', { text: L.brl(kt.s) }) : null, L.brl(kt.p))),
        bt);
    });
  }

  /** Destaques do carrossel: ofertas, depois os mais vendidos, depois o que tem foto. Até 5, sem repetir e sem os que acabaram. */
  function destaquesR() {
    var out = [], vistos = {};
    function por(x) { if (x && !x.eg && !vistos[x.chave] && out.length < 5) { vistos[x.chave] = 1; out.push(x); } }
    ['Ofertas', 'Mais vendidos'].forEach(function (nome) {
      var c = dados.categorias.filter(function (x) { return x.nome === nome; })[0];
      if (c) c.itens.slice(0, 3).forEach(function (i) { por(mapa[item(nome, i).chave]); });
    });
    if (out.length < 3) todosItens().filter(function (x) { return x.f; }).forEach(por);
    if (!out.length) { var d = destaqueR(); if (d) out.push(d); }
    // quem tem foto de verdade aparece primeiro
    return out.filter(function (x) { return x.f; }).concat(out.filter(function (x) { return !x.f; }));
  }
  /** Foto do destaque. Produto sem fundo (PNG) fica solto sobre a cor; foto comum ocupa o lado direito inteiro. */
  var vezArte = 0;
  /** Classe da arte deste destaque: produto solto quando há foto sem fundo; senão alterna foto na cor e foto inteira. */
  function arteDaVez(temRecorte, so) {
    if (!document.documentElement.classList.contains('chapado')) return '';
    var a = so || dados.loja.ha; // a escolha do produto vale mais que a da loja
    if (temRecorte && a !== 'mescla' && a !== 'cartao') return ' recorte';
    if (a === 'mescla' || a === 'recorte') return '';
    return a === 'cartao' || vezArte++ % 2 ? ' cheia' : '';
  }
  /** Produto sem fundo, lido à parte; enquanto não chega (ou se faltar), nada pisca: entra a foto normal. */
  function fotoSolta(nome, src, n) {
    var img = document.createElement('img');
    img.alt = ''; img.style.opacity = '0';
    img.addEventListener('load', function () { img.style.opacity = ''; });
    imgFotoG(img, nome); pedirFotoG(nome);
    setTimeout(function () {
      if (img.getAttribute('src') || !img.parentNode) return;
      if (!src) return;
      img.parentNode.classList.remove('recorte'); img.parentNode.replaceChild(fotoHero(src, n), img);
    }, 3500);
    return img;
  }
  function fotoHero(src, n) {
    if (!/^data:/.test(src)) return h('img', { src: src, alt: '', loading: n > 1 ? 'lazy' : null }); // arte do pote
    var img = document.createElement('img');
    img.alt = '';
    img.addEventListener('load', function () { var a = img.parentNode; if (!a) return; var solta = semFundo(img); a.classList.toggle('recorte', solta); if (solta) a.classList.remove('cheia'); });
    if (n > 1) img.setAttribute('loading', 'lazy');
    img.setAttribute('src', src);
    if (FOTOG[src]) {
      // a pequena tem fundo branco: no tema chapado espera a nítida para não piscar um quadrado
      if (document.documentElement.classList.contains('chapado') && !fotosG[FOTOG[src]]) {
        img.style.opacity = '0';
        var mostra = function () { img.style.opacity = ''; };
        img.addEventListener('load', function () { if (img.getAttribute('src') !== src) mostra(); });
        setTimeout(mostra, 2500);
      }
      imgFotoG(img, FOTOG[src]);
    }
    return img;
  }
  var semFundoVisto = {};
  function semFundo(img) {
    var s = img.getAttribute('src') || '';
    if (!/^data:image\/(png|webp)/.test(s)) return false;
    var k = s.length + s.slice(-60);
    if (semFundoVisto[k] != null) return semFundoVisto[k];
    try {
      var c = document.createElement('canvas'); c.width = c.height = 24;
      var x = c.getContext('2d'); x.drawImage(img, 0, 0, 24, 24);
      var d = x.getImageData(0, 0, 24, 24).data, vazios = [0, 23, 552, 575].filter(function (i) { return d[i * 4 + 3] < 40; }).length;
      return (semFundoVisto[k] = vazios >= 3);
    } catch (e) { return false; }
  }
  function slideR(it, n, total) {
    var d = descR(it);
    var bt = it.eg ? repo(it, 'r') : porUn(it)
      ? h('button', { class: 'r-hero-bt', type: 'button', onclick: function () {
        function pos() { ui.heroFoco = it.chave; desenharConteudo(true); desenharBarra(); }
        if (adsDo(it).length) return perguntarAdicionais(it, pos);
        add(it.chave, 1); pos(); sugerirApos(it);
      } }, 'Adicionar · ' + L.brl(it.pu))
      : h('a', { class: 'r-hero-bt', href: '#/p/' + encodeURIComponent(it.chave) }, 'Escolher · ' + por100(it.pk) + ' / 100 g');
    var usaSolta = it.fd && document.documentElement.classList.contains('chapado') ? arteDaVez(true, it.ha) === ' recorte' : false;
    var src = it.f || (!COMIDA && (it.pk || it.pu) ? poteURL(corDe(it), 480, 'transparente', tipoDe(it.n, it.cat)) : '');
    return h('article', { class: 'r-hero' + (src || usaSolta ? '' : ' r-sem-foto'), role: 'group', 'aria-roledescription': 'destaque', 'aria-label': n + ' de ' + total + ': ' + it.n },
      usaSolta ? h('div', { class: 'r-hero-arte foto recorte', 'aria-hidden': 'true' }, fotoSolta(it.fd, src, n))
        : src ? h('div', { class: 'r-hero-arte' + (it.f ? ' foto' + arteDaVez(false, it.ha) : ''), 'aria-hidden': 'true' }, fotoHero(src, n)) : null,
      h('div', { class: 'r-hero-tx' },
        h('span', { class: 'r-hero-selo', text: it.s || (it.pa ? 'Oferta' : it.mv ? (COMIDA ? 'Mais pedido' : 'Mais vendido') : 'Destaque') }),
        h('h2', { class: 'r-hero-nome' }, h('a', { href: '#/p/' + encodeURIComponent(it.chave), text: it.n })),
        it.ch ? h('p', { class: 'r-hero-ch', text: it.ch }) : d ? h('p', { text: d }) : null,
        it.pa ? h('p', { class: 'r-hero-de' }, 'De ', h('s', { text: porUn(it) ? L.brl(it.pa) : por100(it.pa) })) : null,
        bt));
  }
  // ---------- Destaques da casa: novidade, promoção, combo e recado, com a arte montada na hora ----------
  var RASGO = 'M0 17.5L10 22.7L19 18.9L29 16.1L39 20.9L50 16.0L59 16.3L70 22.8L77 26.0L89 23.2L100 18.6L106 22.5L112 19.4L120 18.0L129 22.4L141 23.6L151 23.7L162 23.6L170 29.2L183 28.0L194 23.0L202 22.9L208 27.8L217 28.7L226 30.0L237 20.6L245 29.8L254 30.6L263 21.6L273 28.7L281 21.8L290 30.6L301 22.2L309 22.0L315 28.9L322 26.5L331 22.8L343 22.1L353 21.8L362 22.7L370 30.2L382 23.3L394 22.1L402 28.4L413 20.6L426 21.4L434 26.8L442 21.8L449 19.5L459 20.8L469 21.7L478 27.3L487 23.1L499 18.8L507 25.7L518 18.7L526 23.3L538 17.4L551 23.7L561 18.7L568 14.6L581 16.1L591 15.8L603 18.7L611 14.2L622 12.6L630 17.2L642 17.3L650 20.0L657 10.7L665 14.6L672 11.7L680 15.3L687 13.0L699 18.7L710 15.4L720 9.6L726 8.1L739 14.6L751 7.4L762 11.7L773 9.8L786 7.0L796 13.4L808 13.2L819 13.6L831 9.0L842 14.3L854 9.4L866 13.7L876 11.3L884 10.8L895 5.8L905 14.9L917 12.3L926 12.5L936 9.6L948 6.1L959 5.7L969 10.4L977 12.7L987 12.0L999 8.7L1005 9.3L1016 8.6L1023 15.8L1034 11.4L1046 10.7L1057 9.7L1066 16.1L1078 17.2L1087 14.6L1095 10.4L1104 17.7L1116 16.9L1129 13.1L1136 15.1L1144 13.1L1153 17.6L1162 14.8L1174 22.0L1183 13.3L1190 21.6L1196 20.2L1200 44L0 44Z';
  var ESTRELA = '50.0,0.0 57.9,10.1 68.5,5.2 73.1,15.5 84.0,16.0 84.3,27.1 95.3,31.2 89.3,42.2 100.8,50.0 88.1,57.6 98.0,69.9 81.9,71.3 86.5,86.5 71.8,82.6 69.2,96.4 57.9,89.8 50.0,98.6 41.9,90.7 31.6,94.4 27.0,84.4 15.4,84.6 16.5,72.4 3.3,69.4 11.8,57.6 -1.8,50.0 12.3,42.5 2.2,30.2 17.5,28.3 14.4,14.4 27.6,16.4 31.3,5.0 41.9,9.4';
  function svgNs(tag, a) { var e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (var k in a) e.setAttribute(k, a[k]); return e; }
  /** Os que valem hoje: dentro do prazo e com o produto no catálogo. No máximo 3. */
  function casaR() {
    var hoje = L.diaBrasilia();
    return (Array.isArray(dados.dc) ? dados.dc : []).map(function (d) {
      if (!d || typeof d.a !== 'string' || (d.u && d.u < hoje)) return null;
      var it = d.i ? mapa['i:' + d.i] : null;
      if (d.t !== 'r' && (!it || it.eg)) return null;
      return { casa: d, it: it, n: (d.a + ' ' + (d.b || '')).trim() };
    }).filter(Boolean).slice(0, 3);
  }
  /** Letra do título: cresce até ocupar a largura do cartão, sem passar da altura. */
  function encaixarTitulo(tit) {
    var W = tit.clientWidth; if (!W) return;
    var max = parseFloat(getComputedStyle(tit).getPropertyValue('--max')) || 120;
    [].forEach.call(tit.children, function (s) { s.style.fontSize = '100px'; var w = s.firstChild.offsetWidth; s.style.fontSize = Math.max(26, Math.min(max, 98 * W / Math.max(1, w))) + 'px'; });
  }
  var FONTES_CASA = { gorda: ['Bowlby One'], pincel: ['Permanent Marker'], spray: ['Arte Spray'], cartaz: ['Anton', 'Arte Slab'], corte: ['Arte Corte'], rabisco: ['Arte Rabisco'] };
  /** Cartaz de rua: letras de larguras misturadas na mesma altura. As outras letras são texto comum. */
  function letrasCasa(t, letra) {
    if (letra !== 'cartaz') return h('i', { text: t });
    var i = h('i'), k = 0;
    t.split('').forEach(function (ch) { if (ch === ' ') { i.appendChild(document.createTextNode(' ')); return; } i.appendChild(h('span', { class: 'lt' + [0, 1, 0, 2, 0, 0, 1][(k++ + t.length) % 7], text: ch })); });
    return i;
  }
  /** Tinta escorrendo: acha onde a letra termina embaixo e pendura o pingo ali (nunca no vão entre letras). */
  function pingosCasa(tit) {
    [].forEach.call(tit.querySelectorAll('.dc-pg'), function (x) { x.remove(); });
    try {
      var c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
      [].forEach.call(tit.children, function (sp, n) {
        if (sp.className === 'dc-0') return;
        var i = sp.firstChild, t = i.textContent.toUpperCase(); c.height = 130; x.font = '100px "Arte Spray"'; c.width = Math.ceil(x.measureText(t).width) + 4; x.font = '100px "Arte Spray"'; x.fillText(t, 0, 90);
        var W = c.width, d = x.getImageData(0, 0, W, 130).data, livre = 0;
        for (var px = 6, k = n * 5 + t.length; px < W - 6; px += 2) {
          if (px < livre) continue;
          var y = 104; while (y > 74 && d[(y * W + px) * 4 + 3] < 200) y--;
          if (y <= 74) continue;
          k++; var alt = [.5, .22, .36, .16, .62, .28][k % 6];
          sp.firstChild.appendChild(h('u', { class: 'dc-pg', style: 'left:' + (px / 100).toFixed(2) + 'em;top:' + ((y - 90) / 100).toFixed(2) + 'em;height:' + alt + 'em' }));
          livre = px + 22 + (k * 17) % 26;
        }
      });
    } catch (e) { /* sem pingos */ }
  }
  /** Riscos de giz do muro: desenho nosso, só enfeite. */
  function muroCasa() {
    var sv = svgNs('svg', { class: 'dc-muro', viewBox: '0 0 360 500', preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': 'true' });
    ['M14 262l14 20m2-22l-16 24m24-22l14 20m0-22l-14 22', 'M12 312c22-16 44 2 26 16s-34-8-12-16 44 16 24 30', 'M306 208l8 24 9-20 8 22 10-26', 'M300 262c18-12 46-8 40 6s-36 8-24-6', 'M22 214l7-10 8 9 8-10 8 10', 'M318 306l10 10m0-10l-10 10m22-14l10 10m0-10l-10 10', 'M10 366q12-10 22 0t22 0', 'M312 346q10 14 34 4'].forEach(function (p) { sv.appendChild(svgNs('path', { d: p })); });
    return sv;
  }
  /** Setas à mão apontando para o lanche. */
  function setasCasa() {
    var sv = svgNs('svg', { class: 'dc-setas', viewBox: '0 0 360 200', preserveAspectRatio: 'xMidYMid meet', 'aria-hidden': 'true' });
    ['M18 40c10 26 26 40 50 46m-14-12l15 13-19 7', 'M344 28c-8 30-24 44-50 54m18-14l-19 15 22 5', 'M22 158c14 2 28-4 42-16m-17-1l18 0-5 17'].forEach(function (p) { sv.appendChild(svgNs('path', { d: p })); });
    return sv;
  }
  function ajustarCasa(tit, letra) {
    function ja() { if (document.contains(tit)) { encaixarTitulo(tit); if (letra === 'spray') pingosCasa(tit); } }
    requestAnimationFrame(ja);
    if (document.fonts && document.fonts.load) { var fs = FONTES_CASA[letra] || ['Anton']; Promise.all(fs.map(function (f) { return document.fonts.load('40px "' + f + '"'); })).then(ja, ja); }
    if (window.ResizeObserver) { var larg = 0; new ResizeObserver(function () { var w = tit.clientWidth; if (w && w !== larg) { larg = w; encaixarTitulo(tit); } }).observe(tit.parentNode); }
  }
  /** Cores da arte: a cor forte da loja, sempre com texto que se lê (também quando a loja é escura ou clara demais). */
  function coresCasa() {
    var st = getComputedStyle(document.documentElement), d = (st.getPropertyValue('--r-dest') || '').trim(), t = (st.getPropertyValue('--r-dest-t') || '').trim();
    if (!/^#[0-9a-f]{6}$/i.test(d)) d = (dados.loja.cores && /^#[0-9a-f]{6}$/i.test(dados.loja.cores.d || '') ? dados.loja.cores.d : '#D9A441');
    var E = '#141210', C = '#F6E7C8';
    function con(a, b) { var x = lumHex(a), y = lumHex(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }
    if (!/^#[0-9a-f]{6}$/i.test(t) || con(d, t) < 4.5) t = con(d, E) >= con(d, C) ? E : C;
    var escura = con(d, E) < 3;
    return { '--d': d, '--dt': t, '--t2': escura ? C : d, '--b2': escura ? C : E, '--b2t': escura ? E : C };
  }
  /** Três cores escolhidas pela loja: dominante (fundo), base (faixa) e contraste (título e preço). O texto se ajusta para sempre dar leitura. */
  function tresCores(co) {
    if (!Array.isArray(co) || co.length !== 3 || !co.every(function (x) { return /^#[0-9a-f]{6}$/i.test(x); })) return null;
    var E = '#141210', C = '#FFF6E4', D = co[0], B = co[1], K = co[2];
    function con(a, b) { var x = lumHex(a), y = lumHex(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }
    function le(f) { return con(f, C) >= 4.5 || con(f, C) >= con(f, E) ? C : E; }
    // letra grande: o creme já lê bem com contraste 3
    var t1 = con(D, C) >= 3 ? C : E, tb = le(B);
    // a etiqueta do preço tem de saltar da faixa: contraste, senão dominante, senão a cor do texto
    var et = con(K, B) >= 1.6 ? K : con(D, B) >= 1.6 ? D : tb;
    var bt = tb === C ? C : E;
    return { '--esc': D, '--t1': t1, '--l2': con(K, D) >= 2.6 ? K : t1, '--base': B, '--baset': tb, '--et': et, '--ett': le(et), '--k': K, '--kt': le(K), '--bt': bt, '--btt': bt === C ? E : C, '--bk': con(K, B) >= 1.6 ? K : bt, '--bkt': con(K, B) >= 1.6 ? le(K) : bt === C ? E : C, '--giz': t1 };
  }
  function precoCasa(it) {
    var v = L.brl(it.pu).replace(/[^\d.,]/g, '').split(',');
    return h('span', { class: 'dc-et', 'aria-label': L.brl(it.pu) + (it.pa ? ', antes ' + L.brl(it.pa) : '') },
      it.pa ? h('s', { 'aria-hidden': 'true', text: L.brl(it.pa) }) : null,
      h('span', { class: 'dc-v', 'aria-hidden': 'true' }, h('i', { text: 'R$' }), h('b', { text: v[0] }), h('em', { text: ',' + (v[1] || '00') })));
  }
  /** O recorte termina reto na borda direita? (a foto original acabava ali) */
  function cortadaNaDireita(img) {
    try {
      var c = document.createElement('canvas'); c.width = 40; c.height = 40;
      var x = c.getContext('2d'); x.drawImage(img, 0, 0, 40, 40);
      var d = x.getImageData(39, 0, 1, 40).data, cheios = 0;
      for (var i = 0; i < 40; i++) if (d[i * 4 + 3] > 200) cheios++;
      return cheios >= 6;
    } catch (e) { return false; }
  }
  function slideCasaR(c, n, total) {
    var d = c.casa, it = c.it, un = it && porUn(it);
    // a promoção só mostra o "de" e a % quando o preço promocional está ligado no produto
    var pct = d.t === 'p' && un && it.pa > it.pu ? L.descontoPct(it.pa, it.pu) : 0;
    // selo escrito pela loja: a última palavra é a grande ("Fritas grátis")
    var sp = typeof d.s === 'string' ? d.s.trim().split(/\s+/).filter(Boolean) : [];
    var selo = sp.length ? [sp.slice(0, -1).join(' '), sp[sp.length - 1]] : d.br ? [d.br.n, 'grátis'] : d.t === 'n' ? ['novo na', 'casa'] : pct ? ['menos', pct + '%'] : null;
    var acentos = /[ÁÀÂÃÉÊÍÓÔÕÚÜ]/, linhaT = function (t, cl) { return h('span', { class: cl || null, 'aria-hidden': 'true' }, letrasCasa(t, d.l)); };
    var tit = h('h2', { class: 'dc-tit' + (acentos.test((d.b || '').toUpperCase()) ? ' ac' : '') + (d.z ? ' tem-0' + (d.b ? ' tres' : '') + (acentos.test(d.a.toUpperCase()) ? ' ac1' : '') : ''), 'aria-label': (d.z ? d.z + ' ' : '') + c.n }, d.z ? linhaT(d.z, 'dc-0') : null, linhaT(d.a, 'dc-1'), d.b ? linhaT(d.b, 'dc-2') : null);
    var solta = it && it.fd;
    var arte = solta ? h('div', { class: 'dc-foto', 'aria-hidden': 'true' }) : it && it.f ? h('div', { class: 'dc-foto quadro', 'aria-hidden': 'true' }, fotoR(it.f, '')) : null;
    if (solta) {
      var img = document.createElement('img'); img.alt = '';
      img.addEventListener('load', function () { arte.classList.toggle('beira', !arte.classList.contains('com-br') && cortadaNaDireita(img)); });
      imgFotoG(img, it.fd); pedirFotoG(it.fd); arte.appendChild(img);
      // o brinde aparece ao lado, se tiver foto sem fundo
      if (d.br && /^foto-[a-z0-9]{6,40}$/.test(d.br.fd || '')) { var ib = document.createElement('img'); ib.alt = ''; ib.className = 'dc-br'; ib.addEventListener('load', function () { arte.classList.add('com-br'); arte.classList.remove('beira'); }); imgFotoG(ib, d.br.fd); pedirFotoG(d.br.fd); arte.appendChild(ib); }
      // sem internet boa para a foto recortada: entra a normal, na moldura
      setTimeout(function () { if (!img.getAttribute('src') && it.f && img.parentNode) { arte.textContent = ''; arte.classList.add('quadro'); arte.appendChild(fotoR(it.f, '')); } }, 4000);
    }
    var acao = d.k || { b: 'Quero o meu', n: 'Quero provar', p: 'Aproveitar', c: 'Quero esse combo', r: 'Pedir agora' }[d.t];
    var bt = !it ? h('button', { class: 'dc-bt', type: 'button', onclick: function () { var a = document.getElementById('categorias') || document.querySelector('.r-secao, .secao'); if (a) a.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }, acao)
      : !un ? h('a', { class: 'dc-bt', href: '#/p/' + encodeURIComponent(it.chave) }, acao)
        : h('button', { class: 'dc-bt', type: 'button', 'aria-label': acao + ': ' + it.n + ', ' + L.brl(it.pu), onclick: function () {
          function pos() { desenharConteudo(true); desenharBarra(); }
          if (adsDo(it).length) return perguntarAdicionais(it, pos);
          if (add(it.chave, 1)) { pos(); sugerirApos(it); }
        } }, acao);
    var rasgo = svgNs('svg', { class: 'dc-rasgo', viewBox: '0 0 1200 44', preserveAspectRatio: 'xMidYMax slice', 'aria-hidden': 'true' }); rasgo.appendChild(svgNs('path', { d: RASGO }));
    var star = null;
    if (selo) { star = h('div', { class: 'dc-selo' }); var sv = svgNs('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' }); sv.appendChild(svgNs('polygon', { points: ESTRELA })); star.appendChild(sv); star.appendChild(h('span', null, selo[0] ? h('small', { text: selo[0] }) : null, h('b', { class: selo[1].length > 5 ? 'longo' : null, text: selo[1] }))); }
    var texto = d.x || (d.br ? 'Leva ' + d.br.n + ' grátis. ' + regraBrinde(d.br).replace(/^O brinde é só [^,]+, s/, 'S') : '') || (it && d.t !== 'r' ? it.ch || descR(it) : '');
    var art = h('article', { class: 'dc dc-' + d.t + ((d.t === 'p' || d.t === 'r') !== !!d.f ? ' claro' : '') + (/^(lisa|gorda|pincel|spray|cartaz|corte|rabisco)$/.test(d.l || '') ? ' dc-l-' + d.l : '') + (/^(raios|liso|muro)$/.test(d.g || '') ? ' dc-g-' + d.g : '') + (d.z && d.b ? ' dc-tres' : '') + (arte ? '' : ' sem-foto'), role: 'group', 'aria-roledescription': 'destaque', 'aria-label': n + ' de ' + total + ': ' + c.n },
      h('div', { class: 'dc-tex', 'aria-hidden': 'true' }), d.g === 'muro' ? muroCasa() : null, d.l === 'rabisco' && arte ? setasCasa() : null, h('div', { class: 'dc-base' }, rasgo), tit, arte, star,
      h('div', { class: 'dc-pe' }, texto ? h('p', { text: texto }) : null, h('div', { class: 'dc-acoes' }, un && d.t !== 'r' ? precoCasa(it) : null, bt)));
    var tri = tresCores(d.co), cores = tri || coresCasa(); if (tri) { art.classList.remove('claro'); art.classList.add('tri'); if (tri['--t1'] === '#141210') art.classList.add('tri-claro'); }
    for (var k in cores) art.style.setProperty(k, cores[k]);
    ajustarCasa(tit, d.l);
    return art;
  }
  /**
   * O cartão vira imagem (1080 de largura) para mandar no WhatsApp ou pôr no Instagram.
   * Lê a posição de cada peça já montada na tela e desenha igual num canvas: o que a loja vê é o que sai.
   */
  function arteImagem(art, letra, pedido) {
    var E = 3, base = null;
    function carregar(src) { return new Promise(function (ok) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { ok(null); }; i.src = src; }); }
    function espera(img) { return new Promise(function (ok) { var n = 0; (function ve() { if (img.complete && img.naturalWidth) return ok(); if (n++ > 60) return ok(); setTimeout(ve, 100); })(); }); }
    var tit = art.querySelector('.dc-tit'), fontes = (FONTES_CASA[letra] || ['Anton']).concat(['Anton']);
    var sans = getComputedStyle(art.querySelector('.dc-bt')).fontFamily.split(',')[0];
    Promise.all([carregar('arte/papel.webp'), carregar('arte/gasto.webp'), document.fonts.load('600 14px ' + sans), document.fonts.load('700 14px ' + sans)]
      .concat(fontes.map(function (f) { return document.fonts.load('40px "' + f + '"'); })).concat([].map.call(art.querySelectorAll('.dc-foto img'), espera)))
      .then(function (r) {
        encaixarTitulo(tit); if (letra === 'spray') pingosCasa(tit);
        art.classList.add('medindo'); base = art.getBoundingClientRect();
        var c = document.createElement('canvas'); c.width = Math.round(base.width * E); c.height = Math.round(base.height * E);
        pintar(c.getContext('2d'), c, r[0], r[1]);
        art.classList.remove('medindo');
        window.parent.postMessage({ tipo: 'arte-pronta', pedido: pedido, img: c.toDataURL('image/jpeg', .92) }, location.origin);
      }).catch(function () { art.classList.remove('medindo'); window.parent.postMessage({ tipo: 'arte-pronta', pedido: pedido, img: '' }, location.origin); });
    function cs(el) { return getComputedStyle(el); }
    function cx(el) { var b = el.getBoundingClientRect(); return { x: b.left - base.left, y: b.top - base.top, w: b.width, h: b.height }; }
    /** letra por letra, na posição exata em que a página pôs */
    function texto(x, el, limite) {
      var anda = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), no, faixa = document.createRange();
      while ((no = anda.nextNode())) {
        var s = cs(no.parentNode); x.font = s.fontStyle + ' ' + s.fontWeight + ' ' + s.fontSize + ' ' + s.fontFamily; x.fillStyle = s.color; x.textBaseline = 'alphabetic'; x.textAlign = 'left';
        var asc = x.measureText('A').fontBoundingBoxAscent, mai = s.textTransform === 'uppercase', op = Number(s.opacity) || 1, aperta = no.parentNode.className === 'lt2' ? .82 : 1;
        for (var i = 0; i < no.length; i++) {
          var ch = no.data.charAt(i); if (!ch.trim()) continue;
          faixa.setStart(no, i); faixa.setEnd(no, i + 1); var b = faixa.getBoundingClientRect(); if (!b.width || (limite && b.bottom - base.top > limite + 2)) continue;
          var px = b.left - base.left, w = b.width; x.save(); x.globalAlpha *= op;
          if (aperta !== 1) { var r = no.parentNode.getBoundingClientRect(); px = r.left - base.left + r.width * (1 - aperta) / 2; }
          x.translate(px, b.top - base.top + asc); x.scale(aperta, 1); x.fillText(mai ? ch.toUpperCase() : ch, 0, 0); x.restore();
          if (s.textDecorationLine === 'line-through' || cs(el).textDecorationLine === 'line-through') x.fillRect(px - .5, b.top - base.top + b.height * .55, w + 1, 1);
        }
      }
    }
    function caixa(x, el) { var b = cx(el), r = Math.min(parseFloat(cs(el).borderTopLeftRadius) || 0, b.h / 2); x.fillStyle = cs(el).backgroundColor; x.beginPath(); x.moveTo(b.x + r, b.y); x.arcTo(b.x + b.w, b.y, b.x + b.w, b.y + b.h, r); x.arcTo(b.x + b.w, b.y + b.h, b.x, b.y + b.h, r); x.arcTo(b.x, b.y + b.h, b.x, b.y, r); x.arcTo(b.x, b.y, b.x + b.w, b.y, r); x.closePath(); x.fill(); }
    function riscos(x, sv, cheio) {
      if (!sv || cs(sv).display === 'none') return;
      [].forEach.call(sv.querySelectorAll('path'), function (p) {
        if (cs(p).display === 'none') return;
        var m = p.getScreenCTM(); x.save(); x.globalAlpha = Number(cs(sv).opacity) || 1; x.transform(m.a, m.b, m.c, m.d, m.e - base.left, m.f - base.top); var d = new Path2D(p.getAttribute('d'));
        if (cheio) { x.fillStyle = cs(p).fill; x.fill(d); } else { x.strokeStyle = cs(p).stroke; x.lineWidth = parseFloat(cs(p).strokeWidth); x.lineCap = x.lineJoin = 'round'; x.stroke(d); }
        x.restore();
      });
    }
    function ladrilho(x, img, lado, px, py, W, H) { var h = lado * img.height / img.width, x0 = ((W - lado) * px) % lado, y0 = ((H - h) * py) % h; if (x0 > 0) x0 -= lado; if (y0 > 0) y0 -= h; for (var a = x0; a < W; a += lado) for (var b = y0; b < H; b += h) x.drawImage(img, a, b, lado, h); }
    function gira(x, el, graus, faz) { var b = cx(el), mx = b.x + b.w / 2, my = b.y + b.h / 2; x.save(); x.translate(mx, my); x.rotate(graus * Math.PI / 180); x.translate(-mx, -my); faz(b); x.restore(); }
    function pintar(x, c, papel, gasto) {
      var W = base.width, H = base.height; x.scale(E, E);
      x.fillStyle = cs(art).backgroundColor; x.fillRect(0, 0, W, H);
      var tex = art.querySelector('.dc-tex'), st = cs(tex);
      if (st.display !== 'none') {
        x.save(); x.globalAlpha = Number(st.opacity);
        if (art.classList.contains('dc-g-raios')) {
          var b = cx(tex), ox = b.x + b.w * .5, oy = b.y + b.h * .52, R = W + H; x.fillStyle = st.color;
          for (var g = 0; g < 360; g += 15) { x.beginPath(); x.moveTo(ox, oy); x.arc(ox, oy, R, (g - 90) * Math.PI / 180, (g - 83) * Math.PI / 180); x.closePath(); x.fill(); }
        } else if (papel) {
          var t = document.createElement('canvas'); t.width = c.width; t.height = c.height; var tx = t.getContext('2d'); tx.scale(E, E); ladrilho(tx, papel, parseFloat(st.backgroundSize) || 560, .5, .5, W, H);
          if (/invert/.test(st.filter)) { var fr = document.createElement('canvas'); fr.width = t.width; fr.height = t.height; fr.getContext('2d').drawImage(t, 0, 0); tx.globalCompositeOperation = 'difference'; tx.fillStyle = '#fff'; tx.fillRect(0, 0, W, H); tx.globalCompositeOperation = 'destination-in'; tx.drawImage(fr, 0, 0, W, H); }
          x.drawImage(t, 0, 0, W, H);
        }
        x.restore();
      }
      riscos(x, art.querySelector('.dc-muro'));
      // título (com o gasto da letra, quando tem)
      var l = document.createElement('canvas'); l.width = c.width; l.height = c.height; var lx = l.getContext('2d'); lx.scale(E, E); texto(lx, tit);
      [].forEach.call(tit.querySelectorAll('.dc-pg'), function (p) { var b = cx(p); lx.fillStyle = cs(p).backgroundColor; lx.fillRect(b.x, b.y, b.w, b.h); lx.beginPath(); lx.ellipse(b.x + b.w / 2, b.y + b.h, b.w * .85, b.w * 1.1, 0, 0, 7); lx.fill(); });
      var ms = cs(tit), mask = ms.maskImage || ms.webkitMaskImage;
      if (gasto && mask && mask !== 'none') { var tb = cx(tit), gm = document.createElement('canvas'); gm.width = c.width; gm.height = c.height; var gx = gm.getContext('2d'); gx.scale(E, E); gx.translate(tb.x, tb.y); ladrilho(gx, gasto, 520, .4, .3, tb.w, tb.h + 40); lx.globalCompositeOperation = 'destination-in'; lx.drawImage(gm, 0, 0, W, H); }
      var faixa = art.querySelector('.dc-base'), fb = cx(faixa);
      // a faixa fica atrás do título, como na página
      x.fillStyle = cs(faixa).backgroundColor; x.fillRect(fb.x, fb.y, fb.w, fb.h + 1); riscos(x, art.querySelector('.dc-rasgo'), true);
      x.drawImage(l, 0, 0, W, H);
      riscos(x, art.querySelector('.dc-setas'));
      // fotos: o brinde atrás, o lanche na frente
      var q = art.querySelector('.dc-foto');
      if (q && q.classList.contains('quadro')) gira(x, q.firstChild, -3, function (b) {
        var im = q.querySelector('img'); x.save(); x.shadowColor = 'rgba(0,0,0,.4)'; x.shadowBlur = 22 * E; x.shadowOffsetY = 14 * E; x.fillStyle = cs(q.firstChild).borderTopColor; x.fillRect(b.x, b.y, b.w, b.h); x.restore();
        if (im && im.naturalWidth) { var k = Math.min(im.naturalWidth, im.naturalHeight); x.drawImage(im, (im.naturalWidth - k) / 2, (im.naturalHeight - k) / 2, k, k, b.x + 6, b.y + 6, b.w - 12, b.h - 12); }
      }); else if (q) [q.querySelector('.dc-br'), q.querySelector('img:not(.dc-br)')].forEach(function (im) {
        if (!im || !im.naturalWidth || cs(im).display === 'none') return;
        var b = cx(im), k = Math.min(b.w / im.naturalWidth, b.h / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k, op = cs(im).objectPosition.split(' ').map(function (v) { return parseFloat(v) / 100; });
        var px = b.x + (b.w - w) * op[0], py = b.y + (b.h - h) * (op[1] == null ? .5 : op[1]);
        x.save();
        if (art.classList.contains('dc-l-spray')) {
          var cor = cs(im).getPropertyValue('--cont').trim(), sil = document.createElement('canvas'); sil.width = Math.ceil(w * E); sil.height = Math.ceil(h * E); var sx = sil.getContext('2d'); sx.drawImage(im, 0, 0, sil.width, sil.height); sx.globalCompositeOperation = 'source-in'; sx.fillStyle = cor; sx.fillRect(0, 0, sil.width, sil.height);
          x.save(); x.shadowColor = cor; x.shadowBlur = 14 * E; x.drawImage(sil, px, py, w, h); x.restore();
          for (var a = 0; a < 24; a++) x.drawImage(sil, px + Math.cos(a / 12 * Math.PI) * 2.8, py + Math.sin(a / 12 * Math.PI) * 2.8, w, h);
        } else { x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 24 * E; x.shadowOffsetY = 14 * E; }
        x.drawImage(im, px, py, w, h); x.restore();
      });
      var selo = art.querySelector('.dc-selo');
      if (selo) gira(x, selo, 9, function (b) {
        var pts = ESTRELA.split(' ').map(function (p) { return p.split(',').map(Number); });
        x.save(); x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 7 * E; x.shadowOffsetY = 5 * E; x.fillStyle = cs(selo.querySelector('svg')).fill; x.beginPath(); pts.forEach(function (p, i) { x[i ? 'lineTo' : 'moveTo'](b.x + p[0] * b.w / 100, b.y + p[1] * b.h / 100); }); x.closePath(); x.fill(); x.restore();
        texto(x, selo.querySelector('span'));
      });
      var p = art.querySelector('.dc-pe p'); if (p) { var pb = cx(p); texto(x, p, pb.y + pb.h); }
      var et = art.querySelector('.dc-et'); if (et) gira(x, et, -2, function () { caixa(x, et); texto(x, et); });
      var bt = art.querySelector('.dc-bt'); caixa(x, bt); texto(x, bt);
    }
  }
  /** Carrossel de destaques: passa sozinho a cada 5 s, para quando a pessoa mexe, e não anda para quem pediu menos movimento. */
  function heroR(soCasa, menos) {
    vezArte = 0;
    clearInterval(heroR.t);
    var nvIds = dados.nv && Array.isArray(dados.nv.i) ? dados.nv.i.map(function (id) { return 'i:' + id; }) : [];
    var lista = destaquesR().filter(function (x) { return escondeMonte[x.chave] == null && nvIds.indexOf(x.chave) < 0; });
    // o "Monte o seu" entra como o 2º destaque
    montesR.forEach(function (m, k) { lista.splice(Math.min(lista.length, 1 + k), 0, { monte: m, n: m.n }); });
    // Destaques da casa (promoção, brinde, recado...) vêm primeiro; depois seguem os destaques automáticos, sem repetir o lanche
    var casa = casaR();
    if (soCasa) { casa = casa.filter(function (x) { return x.casa !== menos; }); if (!casa.length) return null; lista = casa; }
    else if (casa.length) { var naCasa = casa.map(function (x) { return x.it && x.it.i; }); lista = casa.concat(lista.filter(function (x) { return x.monte || naCasa.indexOf(x.i) < 0; })).slice(0, 6); }
    if (!lista.length) return null;
    var trilho = h('div', { class: 'r-hero-trilho' });
    lista.forEach(function (it, i) { trilho.appendChild(it.casa ? slideCasaR(it, i + 1, lista.length) : it.monte ? slideMonteR(it.monte, i + 1, lista.length) : slideR(it, i + 1, lista.length)); });
    var car = h('section', { class: 'r-hero-car', 'aria-roledescription': 'carrossel', 'aria-label': 'Destaques' }, trilho);
    if (lista.length < 2) return car;
    var pontos = h('div', { class: 'r-hero-pontos' }), atual = Math.min(ui.heroAtual || 0, lista.length - 1), parado = false, volta;
    function ir(i, suave) { atual = (i + lista.length) % lista.length; trilho.scrollTo({ left: trilho.clientWidth * atual, behavior: suave === false ? 'auto' : 'smooth' }); marcar(); }
    function marcar() { ui.heroAtual = atual; [].forEach.call(pontos.children, function (b, k) { b.classList.toggle('on', k === atual); b.setAttribute('aria-current', k === atual ? 'true' : 'false'); }); }
    lista.forEach(function (it, i) { pontos.appendChild(h('button', { type: 'button', 'aria-label': 'Ver destaque ' + (i + 1) + ': ' + it.n, onclick: function () { pausar(); ir(i); } }, h('i'))); });
    car.appendChild(pontos);
    trilho.addEventListener('scroll', function () { var i = Math.round(trilho.scrollLeft / Math.max(1, trilho.clientWidth)); if (i !== atual) { atual = i; marcar(); } }, { passive: true });
    function pausar() { parado = true; clearTimeout(volta); volta = setTimeout(function () { parado = false; }, 9000); }
    ['pointerdown', 'focusin', 'wheel', 'touchstart'].forEach(function (ev) { car.addEventListener(ev, pausar, { passive: true }); });
    car.addEventListener('pointerenter', function () { parado = true; });
    car.addEventListener('pointerleave', function () { parado = false; });
    marcar();
    // redesenhado (ex.: depois de adicionar pelo slide): volta ao mesmo slide e ao mesmo botão
    if (atual) requestAnimationFrame(function () { trilho.scrollTo({ left: trilho.clientWidth * atual, behavior: 'auto' }); });
    if (ui.heroFoco) { var fk = ui.heroFoco; ui.heroFoco = null; parado = true; volta = setTimeout(function () { parado = false; }, 9000); requestAnimationFrame(function () { var bt = trilho.children[atual] && trilho.children[atual].querySelector('.r-hero-bt'); if (bt && lista[atual] && lista[atual].chave === fk) bt.focus({ preventScroll: true }); }); }
    // com "reduzir movimento" ligado (comum no Windows e no modo economia), continua passando, só que sem deslizar e mais devagar
    var calmo = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    heroR.t = setInterval(function () { if (!parado && document.contains(car) && !document.hidden) ir(atual + 1, !calmo); else if (!document.contains(car)) clearInterval(heroR.t); }, calmo ? 7000 : 5000);
    return car;
  }

  /** Cartão fidelidade: só a regra (a contagem é com a loja). Sem cartão configurado, não aparece. */
  function fidR() {
    var f = dados.loja.fid; if (!f || !(f.n > 0) || !f.p) return null;
    var n = Math.min(f.n, 12);
    // quem entrou na conta do catálogo vê o próprio progresso (pedidos entregues); os outros veem a regra
    if (contaLigada() && CONTA.user && CONTA.user.verificado && !CONTA.pedidos && !CONTA.carregando) carregarPedidos();
    var cb = (f.n <= 12 && meusCarimbos()) || (CONTA.pedidos && f.n <= 12 ? L.carimbos(CONTA.pedidos, f) : null);
    var selos = h('div', { class: 'r-fid-selos', role: cb ? 'img' : null, 'aria-hidden': cb ? null : 'true', 'aria-label': cb ? cb.marcados + ' de ' + cb.n + ' compras no cartão' : null });
    for (var i = 0; i < n; i++) selos.appendChild(i === n - 1 ? h('i', { class: 'premio' + (cb && i < cb.marcados ? ' on' : '') }, icone('check', 14)) : h('i', { class: cb && i < cb.marcados ? 'on' : '' }));
    var titulo = !cb ? 'Cartão fidelidade' : cb.pronto ? 'Você ganhou o seu prêmio' : cb.faltam === 1 ? 'Falta 1 para o seu prêmio' : 'Faltam ' + cb.faltam + ' para o seu prêmio';
    return h('section', { class: 'r-fid', 'aria-label': 'Cartão fidelidade' },
      h('h2', { text: titulo }),
      h('p', null, 'A cada ', h('b', { text: f.n + (f.n === 1 ? ' compra' : ' compras') }), f.m > 0 ? ' a partir de ' + L.brl(f.m) : '', ', você ganha ', h('b', { text: f.p }), '.'),
      selos,
      h('a', { class: 'r-fid-link', href: '#/fidelidade' }, 'Como funciona'));
  }

  function abrirBusca() {
    ui.buscando = true;
    if (rota().tela !== 'inicio') { ir(''); setTimeout(focarBusca, 60); } else { desenharConteudo(); desenharBarra(); focarBusca(); }
  }
  function focarBusca() { var b = document.getElementById('busca'); if (b) { b.focus(); b.scrollIntoView({ block: 'center' }); } }

  var obsSecoes = null;
  function desenharConteudoR(main, manter) {
    var y = window.scrollY;
    main.textContent = '';
    if (obsSecoes) { obsSecoes.disconnect(); obsSecoes = null; }
    var q = semAcento(ui.busca.trim());
    if (ui.buscando || q) {
      var inp = h('input', { class: 'r-busca-in', type: 'search', id: 'busca', placeholder: COMIDA ? 'Buscar no cardápio' : 'Buscar no catálogo', value: ui.busca, autocomplete: 'off', enterkeyhint: 'search' });
      inp.addEventListener('input', function () { ui.busca = inp.value; desenharConteudo(); var b = document.getElementById('busca'); if (b) { b.focus(); try { b.setSelectionRange(b.value.length, b.value.length); } catch (e) { /* ignora */ } } });
      main.appendChild(h('div', { class: 'r-busca' }, icone('busca', 20), h('label', { class: 'sr', for: 'busca', text: COMIDA ? 'Buscar no cardápio' : 'Buscar no catálogo' }), inp,
        h('button', { class: 'r-busca-x', type: 'button', 'aria-label': 'Fechar a busca', onclick: function () { ui.busca = ''; ui.buscando = false; desenharConteudo(); desenharBarra(); } }, icone('x', 20))));
      if (q) {
        var achou = todosItens().filter(function (i) { return semAcento(i.n).indexOf(q) >= 0 || semAcento(i.cat).indexOf(q) >= 0 || semAcento(descR(i)).indexOf(q) >= 0; });
        var semFt = !achou.some(temArte);
        var lst = h('div', { class: 'r-lista' }); achou.forEach(function (i) { lst.appendChild(linhaR(i, semFt)); });
        main.appendChild(h('section', { class: 'r-secao' }, h('h2', { class: 'r-tit', text: achou.length ? (achou.length === 1 ? '1 resultado' : achou.length + ' resultados') : 'Nada encontrado' }),
          achou.length ? lst : h('p', { class: 'r-vazio', text: 'Tente outro nome ou fale com a gente no WhatsApp.' })));
        if (manter) window.scrollTo(0, y);
        return;
      }
    }
    var secs = secoesR();
    if (!secs.length) { main.appendChild(h('p', { class: 'r-vazio', text: COMIDA ? 'O cardápio está sem produtos no momento.' : 'O catálogo está sem produtos no momento.' })); return; }
    var ultR = blocoUltimo();
    var novR = blocoNovidade(); if (novR) main.appendChild(novR);
    var hero = heroR(!!ui.ab, ui.ab && ui.ab.casa); if (hero) main.appendChild(hero);
    if (ultR) main.appendChild(ultR);
    var nav = h('nav', { class: 'r-cats', 'aria-label': 'Categorias', id: 'categorias' });
    var botoes = {};
    function marcar(id) {
      ui.secR = id;
      Object.keys(botoes).forEach(function (k) { botoes[k].classList.toggle('on', k === id); if (k === id) botoes[k].setAttribute('aria-current', 'true'); else botoes[k].removeAttribute('aria-current'); });
      marcarTopoR(id);
    }
    secs.forEach(function (sc, i) {
      // sem foto nos produtos da seção, usa a do "Monte o seu" que está nela
      var com = sc.its.filter(function (x) { return x.f; })[0] || (sc.monte && sc.monte.f ? sc.monte : null);
      var pote = !com && !COMIDA ? sc.its.filter(function (x) { return x.pk || x.pu; })[0] : null;
      var b = h('button', { class: 'r-cat' + (sc.promo ? ' r-cat-promo' + (sc.its.some(function (x) { return x.pa > x.pu; }) ? '' : ' gratis') : '') + (i === 0 ? ' on' : ''), type: 'button', onclick: function () {
        if (!COMIDA && !ui.abertas[sc.id]) { ui.abertas[sc.id] = true; desenharConteudo(true); }
        marcar(sc.id); var alvo = document.getElementById(sc.id); if (alvo) alvo.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
      } }, com ? h('img', { class: 'r-cat-bola', src: com.f, alt: '' }) : pote ? h('img', { class: 'r-cat-bola', src: poteURL(corDe(pote), 160, null, tipoDe(pote.n, pote.cat)), alt: '' }) : h('span', { class: 'r-cat-bola', 'aria-hidden': 'true', text: sc.nome.trim().charAt(0).toUpperCase() }), h('span', { class: 'r-cat-nome', text: sc.nome }));
      botoes[sc.id] = b; nav.appendChild(b);
    });
    main.appendChild(rolavel(nav));
    var fid = fidR();
    secs.forEach(function (sc, i) {
      var kitsTx = sc.kits && !kits.some(function (kt) { return kt.f; });
      // com o "Monte o seu" em cima, o que sobra vira cartão deitado, dois lado a lado na largura dele
      if (sc.monte) sc.lista = true;
      var corpo = h('div', { class: sc.lista || sc.texto ? 'r-lista' + (sc.texto || kitsTx ? ' r-lista-tx' : '') : 'r-grade' });
      // empório e loja têm muitas categorias: a vitrine mostra um pouco de cada (como o cardápio do restaurante)
      // e "Ver todos" abre o resto ali mesmo. Restaurante mostra tudo, como sempre.
      // a primeira (Mais vendidos) em grade de 4; as outras numa fileira que corre para o lado (até 8)
      var fileira = !COMIDA && !sc.kits && !ui.abertas[sc.id] && i > 0 && !(sc.lista || sc.texto);
      var lim = COMIDA || sc.kits || ui.abertas[sc.id] ? Infinity : sc.lista || sc.texto ? 5 : fileira ? 8 : 4;
      if (fileira && sc.its.length > 2) corpo.className = 'r-grade r-fileira';
      // bebida em cartão gigante rouba a vez do lanche
      if (ui.ab && corpo.className === 'r-grade' && /bebid|refri|suco|drink|cervej|acompanh/i.test(sc.nome)) corpo.className = 'r-grade r-peq';
      var its = sc.its.slice(0, lim), resto = sc.its.length - its.length;
      if (ui.ab && its.length && !sc.monte && its.every(function (x) { return x.grupo && lancheDoCombo(x.grupo); })) { corpo.className = 'wc-lista'; its.forEach(function (x) { corpo.appendChild(comboW(x.grupo)); }); }
      else if (sc.kits) kits.forEach(function (kt) { corpo.appendChild(linhaKitR(kt, kitsTx)); });
      else its.forEach(function (it) { corpo.appendChild(it.grupo ? (sc.lista || sc.texto ? linhaGrupoR(it.grupo, sc.texto) : cartaoGrupoR(it.grupo)) : sc.lista || sc.texto ? linhaR(it, sc.texto) : cartaoR(it)); });
      var cab = h('div', { class: 'r-tit-linha' }, h('h2', { class: 'r-tit', text: sc.titulo || sc.nome }),
        resto > 0 ? h('button', { class: 'r-ver-todos', type: 'button', 'aria-label': 'Ver todos os ' + sc.its.length + ' de ' + sc.nome, onclick: function () { ui.abertas[sc.id] = true; desenharConteudo(true); } }, 'Ver todos (' + sc.its.length + ')') : null);
      var sec = h('section', { class: 'r-secao', id: sc.id, 'aria-label': sc.nome }, cab, sc.monte ? cartaoMonteR(sc.monte) : null, sc.its.length ? corpo : null);
      if (resto > 0 && corpo.className.indexOf('r-fileira') < 0) sec.appendChild(h('button', { class: 'r-ver-mais', type: 'button', onclick: function () { ui.abertas[sc.id] = true; desenharConteudo(true); } }, 'Ver mais ' + resto + (resto === 1 ? ' produto' : ' produtos') + ' de ' + sc.nome));
      main.appendChild(sec);
      if (i === 0 && fid) main.appendChild(fid);
    });
    if (secs.length > 1 && window.IntersectionObserver) {
      obsSecoes = new IntersectionObserver(function (ents) { ents.forEach(function (en) { if (en.isIntersecting) marcar(en.target.id); }); }, { rootMargin: '-30% 0px -60% 0px' });
      secs.forEach(function (sc) { var el = document.getElementById(sc.id); if (el) obsSecoes.observe(el); });
    }
    if (manter) window.scrollTo(0, y);
  }

  // ---------- restaurante no computador: barra fixa no topo (categorias à esquerda, pedido à direita) ----------
  function marcarTopoR(id) {
    document.querySelectorAll('.r-tb-cat').forEach(function (b) {
      var on = b.getAttribute('data-sec') === id;
      b.classList.toggle('on', on);
      if (on) { b.setAttribute('aria-current', 'true'); var pai = b.parentNode; if (pai && (b.offsetLeft < pai.scrollLeft || b.offsetLeft + b.offsetWidth > pai.scrollLeft + pai.clientWidth)) pai.scrollTo({ left: b.offsetLeft - 16 }); }
      else b.removeAttribute('aria-current');
    });
  }
  function barraTopoR(tl, its) {
    var lj = dados.loja;
    function irSecao(id) {
      function rola() { var o = document.getElementById(id); if (o) o.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); }
      if (tl !== 'inicio' || ui.buscando || ui.busca) { ui.busca = ''; ui.buscando = false; if (tl !== 'inicio') ir(''); else { desenharConteudo(); desenharBarra(); } setTimeout(rola, 80); } else rola();
    }
    var cats = h('div', { class: 'r-tb-cats' });
    if (REST) {
      var secs = secoesR(), atual = ui.secR || (secs[0] && secs[0].id);
      secs.forEach(function (sc) {
        cats.appendChild(h('button', { class: 'r-tb-cat' + (tl === 'inicio' && sc.id === atual ? ' on' : ''), type: 'button', 'data-sec': sc.id, onclick: function () { irSecao(sc.id); } }, sc.nome));
      });
    } else {
      // empório: as mesmas abas do início (Mais vendidos, Todos, categorias)
      abasInicio().forEach(function (a) {
        var on = tl === 'inicio' && !ui.busca && a.chave === ui.cat;
        cats.appendChild(h('button', { class: 'r-tb-cat' + (on ? ' on' : ''), type: 'button', 'aria-current': on ? 'true' : null, onclick: function () {
          ui.cat = a.chave; ui.busca = '';
          if (tl !== 'inicio') ir(''); else { var b = document.getElementById('busca'); if (b) b.value = ''; desenharConteudo(); desenharBarra(); }
          window.scrollTo({ top: 0 });
        } }, a.c.nome));
      });
    }
    var stTopo = statusLoja();
    var marca = h('a', { class: 'r-tb-marca', href: '#', 'aria-label': lj.nome + ': início', onclick: function (e) { e.preventDefault(); if (tl !== 'inicio') ir(''); else window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } },
      logoEl('r-tb-logo'),
      h('span', { class: 'r-tb-nome' }, h('b', { text: lj.nome }),
        !REST && stTopo ? h('small', { class: 'r-tb-st' + (stTopo.aberto ? ' aberto' : '') }, stTopo.texto) : null));
    function bt(rotulo, ic, ativo, acao) {
      return h('button', { class: 'r-tb-ic' + (ativo ? ' on' : ''), type: 'button', 'aria-label': rotulo, title: rotulo, 'aria-current': ativo ? 'page' : null, onclick: acao }, icone(ic, 22));
    }
    var pedido = h('button', { class: 'r-tb-pedido', type: 'button', 'aria-label': its.length ? 'Ver pedido: ' + its.length + ' itens, ' + L.brl(L.subtotal(its)) : 'Pedido vazio', onclick: function () { ir('pedido'); } },
      icone('cesta', 20), h('span', { text: its.length ? 'Pedido · ' + L.brl(L.subtotal(its)) : 'Pedido' }), its.length ? h('b', { text: String(its.length) }) : null);
    return h('div', { class: 'r-tb' }, h('div', { class: 'r-tb-in' },
      marca,
      rolavel(cats),
      h('div', { class: 'r-tb-dir' },
        ui.ab && stTopo ? h('span', { class: 'r-tb-ab' + (stTopo.aberto ? ' aberto' : '') }, h('i', { 'aria-hidden': 'true' }), stTopo.texto) : null,
        bt(COMIDA ? 'Buscar no cardápio' : 'Buscar no catálogo', 'busca', REST && tl === 'inicio' && ui.buscando, REST ? abrirBusca : function () { if (tl !== 'inicio') { ir(''); setTimeout(focarBusca, 60); } else focarBusca(); }),
        !REST && lj.whatsapp ? h('a', { class: 'r-tb-ic', href: L.urlWhatsapp(lj.whatsapp, L.comLoja('Olá, {loja}! Vim pelo catálogo.', lj.nome)), target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'Falar no WhatsApp', title: 'Falar no WhatsApp' }, icone('whatsapp', 22)) : null,
        lj.fid ? bt('Cartão fidelidade', 'cartao', tl === 'fidelidade', function () { ir('fidelidade'); }) : null,
        bt('Horários, contatos e como chegar', 'maps', tl === 'loja', function () { ir('loja'); }),
        botaoConta('r-tb-conta' + (tl === 'conta' ? ' on' : '')),
        pedido)));
  }

  // ---------- barra do pedido ----------
  function desenharBarra() {
    var velha = document.getElementById('barra'); if (velha) velha.remove();
    var tl = rota().tela;
    // cartão que abre: a tela é só o cartão, sem barra em cima nem embaixo (o caminho é o botão do catálogo)
    var soCartao = tl === 'loja' && !!(dados.loja.cv && dados.loja.cv.f);
    document.documentElement.classList.toggle('so-cartao', soCartao);
    if (soCartao || tl === 'pedido' || tl === 'produto' || tl === 'grupo' || tl === 'monte') return;
    var its = itensDoPedido();
    var lj = dados.loja;
    function item(rotulo, ic, ativo, acao) {
      var b = h('button', { class: 'nav-it' + (ativo ? ' on' : ''), type: 'button', onclick: acao, 'aria-current': ativo ? 'page' : null }, icone(ic, 22), h('span', { text: rotulo }));
      return b;
    }
    function irCategorias() {
      function rola() { var o = document.getElementById('categorias'); if (o) o.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
      if (tl !== 'inicio') { ir(''); setTimeout(rola, 80); } else rola();
    }
    var carrinhoBt = h('button', { class: 'nav-carrinho', type: 'button', 'aria-label': its.length ? 'Ver pedido: ' + its.length + ' itens, ' + L.brl(L.subtotal(its)) : 'Pedido vazio', onclick: function () { ir('pedido'); } },
      icone('cesta', 26), its.length ? h('b', { class: 'nav-qtd', text: String(its.length) }) : null);
    var quarto = lj.fid
      ? item('Cartão', 'cartao', tl === 'fidelidade', function () { ir('fidelidade'); })
      : lj.whatsapp ? h('a', { class: 'nav-it', href: L.urlWhatsapp(lj.whatsapp, L.comLoja('Olá, {loja}! Vim pelo catálogo.', lj.nome)), target: '_blank', rel: 'noopener noreferrer' }, icone('whatsapp', 22), h('span', { text: 'Contato' })) : h('span');
    app.appendChild(h('nav', { class: 'nav', id: 'barra', 'aria-label': 'Navegação' }, barraTopoR(tl, its), h('div', { class: 'nav-in' },
      item('Início', 'casa', tl === 'inicio', function () { if (tl === 'inicio') window.scrollTo({ top: 0, behavior: 'smooth' }); else ir(''); }),
      REST ? item('Busca', 'busca', tl === 'inicio' && ui.buscando, abrirBusca) : item('Catálogo', 'grade', tl === 'categoria', irCategorias),
      h('div', { class: 'nav-meio' }, carrinhoBt, h('small', { text: its.length ? L.brl(L.subtotal(its)) : 'Pedido' })),
      quarto,
      item('Loja', 'maps', tl === 'loja', function () { ir('loja'); }))));
  }

  // ---------- grãos flutuando na capa ----------
  var animGraos = 0;
  function iniciarGraos() {
    cancelAnimationFrame(animGraos);
    var cv = document.querySelector('.capa-graos'); if (!cv) return;
    var reduzir = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var W = cv.clientWidth, H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr;
    var ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var tons = ['#C9461A', '#E6A52A', '#7D8C3A', '#F1D9B5'];
    var gs = []; for (var i = 0; i < Math.round(Math.min(70, W * H / 2600)); i++) gs.push({ x: Math.random() * W, y: Math.random() * H, r: .8 + Math.random() * 2.6, vy: .12 + Math.random() * .35, a: Math.random() * 6.28, t: i % 4 });
    function q() {
      if (!cv.isConnected) return;
      ctx.clearRect(0, 0, W, H);
      gs.forEach(function (g) {
        if (!reduzir) { g.y += g.vy; g.x += Math.sin(g.a += .012) * .25; if (g.y > H + 4) { g.y = -4; g.x = Math.random() * W; } }
        ctx.globalAlpha = .5 + g.r / 6; ctx.fillStyle = tons[g.t];
        ctx.beginPath(); if (g.t === 2) ctx.ellipse(g.x, g.y, g.r * 1.8, g.r * .8, g.a, 0, 6.28); else ctx.arc(g.x, g.y, g.r, 0, 6.28); ctx.fill();
      });
      if (!reduzir) animGraos = requestAnimationFrame(q);
    }
    q();
  }


  // ================= conta OPCIONAL do comprador =================
  // Pedir sem conta continua igual. Com conta (Google ou e-mail e senha), os dados salvos preenchem o pedido,
  // aparecem "Meus pedidos" desta loja e o cartão fidelidade com os carimbos dos pedidos entregues.
  // O login (conta.js + Firebase Auth do CDN) só é baixado quando a pessoa toca em "Entrar".
  var CONTA = { user: null, perfil: null, pedidos: null, carregando: false, erro: '' };
  var folha = { aberta: false, modo: 'entrar', erro: '', ok: '', tentou: false, enviando: false, nome: '', email: '', senha: '', volta: null };
  function contaLigada() { return !PREVIEW && !!NUVEM_LOJA && !!(window.ORBITEI && window.ORBITEI.chave); }
  /**
   * Depois do pedido enviado, convida (sem obrigar) a criar a conta: os dados que a pessoa acabou de digitar
   * viram o perfil, e os próximos pedidos contam no cartão fidelidade. "Agora não" some com o convite nesta loja.
   */
  function chaveConvite() { return 'cardapio-convite-nao:' + (LOJA || location.pathname); }
  function conviteConta() {
    if (!contaLigada() || CONTA.user || lembraConta()) return null;
    try { if (localStorage.getItem(chaveConvite())) return null; } catch (e) { /* sem armazenamento: mostra */ }
    var cv = dados.loja.conv; if (cv === 0) return null;
    var f = dados.loja.fid, temFid = f && f.n > 0 && f.p;
    // sem conta o cardápio já lembra os dados, mostra as etapas e conta os carimbos pelo WhatsApp:
    // só convida quando a própria loja escreveu um convite
    if (!(cv && (cv.t || cv.x))) return null;
    var compras = temFid ? f.n + (f.n === 1 ? ' compra' : ' compras') : '';
    var titulo = (cv && cv.t) || (temFid ? 'Quer juntar carimbos?' : 'Quer pedir mais rápido na próxima?');
    var corpo;
    if (cv && cv.x) corpo = h('p', { text: cv.x.replace(/\{compras\}/g, compras || 'algumas compras').replace(/\{premio\}/g, temFid ? f.p : 'um prêmio') });
    else corpo = temFid
      ? h('p', null, 'Com a conta, seus próximos pedidos contam no cartão: a cada ', h('b', { text: compras }), ', você ganha ', h('b', { text: f.p }), '. Nome, WhatsApp e endereço ficam salvos.')
      : h('p', { text: 'Com a conta, nome, WhatsApp e endereço já vêm preenchidos e você acompanha seus pedidos.' });
    var caixa = h('section', { class: 'convite', 'aria-label': 'Criar conta' },
      h('h2', { text: titulo }),
      corpo,
      h('div', { class: 'convite-bts' },
        h('button', { class: 'b', type: 'button', onclick: function () { if (!folha.nome) folha.nome = form.nome; abrirEntrar('criar'); } }, 'Criar minha conta'),
        h('button', { class: 'b sec', type: 'button', onclick: function () { try { localStorage.setItem(chaveConvite(), '1'); } catch (e) { /* ok */ } caixa.remove(); } }, 'Agora não')));
    return caixa;
  }
  function lembraConta() { try { return localStorage.getItem(L.chaveConta(LOJA)) === '1'; } catch (e) { return false; } }
  function lembrar(sim) { try { if (sim) localStorage.setItem(L.chaveConta(LOJA), '1'); else localStorage.removeItem(L.chaveConta(LOJA)); } catch (e) { /* ignora */ } }
  var promessaConta = null;
  function carregarConta() {
    if (window.CardapioConta) return Promise.resolve(window.CardapioConta);
    if (promessaConta) return promessaConta;
    promessaConta = new Promise(function (ok, falha) {
      var fim = setTimeout(function () { falha(new Error('carregar')); }, 20000);
      window.addEventListener('cardapio-conta-pronta', function () { clearTimeout(fim); ok(window.CardapioConta); }, { once: true });
      var cs = document.querySelector('script[src*="cardapio.js"]');
      var v = cs && /\?v=([a-z0-9]+)/.exec(cs.getAttribute('src') || '');
      var sc = document.createElement('script');
      sc.type = 'module'; sc.src = './conta.js' + (v ? '?v=' + v[1] : '');
      sc.onerror = function () { clearTimeout(fim); falha(new Error('carregar')); };
      document.head.appendChild(sc);
    }).then(function (c) { c.aoMudar(mudouConta); mudouConta(c.atual()); return c; }, function (e) { promessaConta = null; throw e; });
    return promessaConta;
  }
  function mudouConta(u) {
    var antes = CONTA.user && CONTA.user.uid;
    CONTA.user = u;
    lembrar(!!u);
    if (!u) { CONTA.perfil = null; CONTA.pedidos = null; }
    if (folha.aberta && u) {
      if (u.verificado) { fecharFolha(); avisar('Você entrou como ' + (u.nome || u.email)); }
      else { folha.modo = 'confirmar'; desenharFolha(); }
    }
    if (u && u.verificado && antes !== u.uid) carregarPerfil();
    if (dados) desenhar(true);
  }
  /** Firestore REST com o token do login. Resolve o JSON (null no 404). */
  function api(metodo, url, corpo) {
    return window.CardapioConta.token().then(function (tk) {
      return fetch(url, { method: metodo, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tk }, body: corpo ? JSON.stringify(corpo) : undefined });
    }).then(function (r) {
      if (r.status === 404) return null;
      if (!r.ok) throw new Error('nuvem ' + r.status);
      return r.json();
    });
  }
  function urlPerfil() { return NUVEM_LOJA.doc('compradores/' + encodeURIComponent(CONTA.user.uid)); }
  function carregarPerfil() {
    var u = CONTA.user;
    return api('GET', urlPerfil()).then(function (d) {
      if (!CONTA.user || CONTA.user.uid !== u.uid) return;
      if (d) { CONTA.perfil = L.perfilComprador(L.docFs(d)); preencherPedido(); if (dados) desenhar(true); return; }
      // primeira vez nesta loja: cria o perfil com o nome do login e o que já estava no pedido
      var p = L.perfilComprador({ nome: form.nome || u.nome, telefone: form.telefone, endereco: form.endereco });
      return api('PATCH', urlPerfil(), L.perfilNuvem(p)).then(function () { CONTA.perfil = p; preencherPedido(); if (dados) desenhar(true); });
    }).catch(function () { /* sem perfil: o pedido segue normal */ });
  }
  /** Dados salvos preenchem o pedido (só o que está em branco: nada do que a pessoa digitou é trocado). */
  function preencherPedido() {
    var p = CONTA.perfil; if (!p) return;
    var mudou = false;
    ['nome', 'telefone', 'endereco'].forEach(function (k) { if (!String(form[k] || '').trim() && p[k]) { form[k] = p[k]; mudou = true; } });
    if (mudou) guardar();
  }
  /** Depois de pedir: o que ainda faltava no perfil entra com o que a pessoa digitou no pedido. */
  function guardarNoPerfil() {
    var p = CONTA.perfil; if (!p || !CONTA.user || !CONTA.user.verificado) return;
    var novo = Object.assign({}, p), mudou = false;
    ['nome', 'telefone', 'endereco'].forEach(function (k) { if (!p[k] && String(form[k] || '').trim()) { novo[k] = form[k]; mudou = true; } });
    if (!mudou) return;
    novo = L.perfilComprador(novo);
    api('PATCH', urlPerfil(), L.perfilNuvem(novo)).then(function () { CONTA.perfil = novo; }, function () {});
  }
  function carregarPedidos() {
    if (CONTA.carregando || !CONTA.user || !CONTA.user.verificado) return;
    CONTA.carregando = true; CONTA.erro = '';
    var u = CONTA.user;
    api('POST', NUVEM_LOJA.consulta, L.consultaPedidos(u.uid)).then(function (r) {
      if (CONTA.user && CONTA.user.uid === u.uid) CONTA.pedidos = L.pedidosDaConsulta(r || []);
    }, function () { CONTA.erro = 'Não deu para abrir seus pedidos agora. Confira a internet e tente de novo.'; })
      .then(function () { CONTA.carregando = false; var t = rota().tela; if (t === 'conta' || (t === 'inicio' && REST)) desenhar(true); });
  }

  /** Botão do topo: "Entrar" para quem está sem conta, "Minha conta" para quem entrou. */
  function botaoConta(cls) {
    if (!contaLigada()) return null;
    var dentro = !!CONTA.user || lembraConta();
    return h('button', { class: 'ct-bt ' + (cls || ''), type: 'button', title: dentro ? 'Minha conta' : 'Entrar', onclick: function () { if (dentro) ir('conta'); else abrirEntrar('entrar'); } },
      icone('pessoa', 18), h('span', { text: dentro ? 'Minha conta' : 'Entrar' }));
  }

  // ---------- folha de entrar (Google, e-mail e senha, criar conta, esqueci a senha) ----------
  function logoGoogle() {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('width', '20'); s.setAttribute('height', '20'); s.setAttribute('viewBox', '0 0 48 48'); s.setAttribute('aria-hidden', 'true');
    // "G" oficial do Google nas quatro cores (texto fixo deste arquivo)
    s.innerHTML = '<path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>';
    return s;
  }
  function abrirEntrar(modo) {
    folha.volta = document.activeElement;
    folha.aberta = true; folha.modo = modo || 'entrar'; folha.erro = ''; folha.ok = ''; folha.tentou = false; folha.enviando = false;
    desenharFolha();
    // já começa a baixar o login enquanto a pessoa lê
    carregarConta().catch(function () { if (folha.aberta) { folha.erro = L.erroLogin('carregar'); desenharFolha(); } });
  }
  function fecharFolha() {
    folha.aberta = false; folha.senha = '';
    var f = document.getElementById('ct-folha'); if (f) f.remove();
    document.documentElement.classList.remove('ct-sem-rolar');
    if (folha.volta && folha.volta.isConnected && folha.volta.focus) folha.volta.focus();
  }
  function trocarModo(m) { folha.modo = m; folha.erro = ''; folha.ok = ''; folha.tentou = false; desenharFolha(); }
  function acaoConta(fazer) {
    folha.enviando = true; folha.erro = ''; folha.ok = ''; desenharFolha();
    return carregarConta().then(fazer).then(function (r) { folha.enviando = false; if (folha.aberta) desenharFolha(); return r; }, function (e) {
      folha.enviando = false; folha.erro = L.erroLogin((e && e.code) || (e && e.message)); if (folha.aberta) desenharFolha();
    });
  }
  function campoFolha(id, rotulo, chave, tipo, ac, erro, extra) {
    var el = h('input', { id: id, type: tipo, autocomplete: ac, spellcheck: 'false', autocapitalize: chave === 'nome' ? 'words' : 'none', 'aria-invalid': erro ? 'true' : null, 'aria-describedby': erro ? id + '-e' : null, class: erro ? 'invalido' : null });
    el.value = folha[chave] || '';
    el.addEventListener('input', function () { folha[chave] = el.value; });
    return h('div', { class: 'campo ct-campo' },
      h('div', { class: 'ct-campo-topo' }, h('label', { for: id, text: rotulo }), extra || null),
      el,
      erro ? h('small', { id: id + '-e', class: 'ct-erro-campo', text: erro }) : null);
  }
  function desenharFolha() {
    var velha = document.getElementById('ct-folha'); if (velha) velha.remove();
    if (!folha.aberta) return;
    var m = folha.modo, u = CONTA.user;
    var titulo = { entrar: 'Entrar na sua conta', criar: 'Criar conta', esqueci: 'Criar senha nova', confirmar: 'Confirme seu e-mail' }[m];
    var corpo = h('div', { class: 'ct-folha-corpo' });
    var lgpd = h('p', { class: 'ct-lgpd' }, 'Seus dados (nome, WhatsApp e endereço) ficam só com ' + dados.loja.nome + ', para preencher seus pedidos. Você pode apagar quando quiser em Minha conta. Ao criar a conta, você concorda com a ', h('a', { href: '../privacidade/', target: '_blank', rel: 'noreferrer', text: 'Política de privacidade' }), '.');
    if (m === 'confirmar') {
      corpo.appendChild(h('p', { class: 'ct-dica' }, 'Mandamos um link para ', h('b', { text: (u && u.email) || folha.email }), '. Abra o e-mail, toque no link e volte aqui. Enquanto isso, você pode pedir normalmente, sem conta.'));
      if (folha.erro) corpo.appendChild(h('p', { class: 'erro', role: 'alert', text: folha.erro }));
      if (folha.ok) corpo.appendChild(h('p', { class: 'ct-ok', role: 'status', text: folha.ok }));
      corpo.appendChild(h('button', { class: 'b', type: 'button', disabled: folha.enviando, onclick: function () {
        acaoConta(function (c) { return c.conferir(); }).then(function (ok) { if (ok === false) { folha.erro = 'Ainda não aparece confirmado. Abra o e-mail, toque no link e tente de novo.'; desenharFolha(); } });
      } }, folha.enviando ? 'Conferindo…' : 'Já confirmei'));
      corpo.appendChild(h('button', { class: 'b sec', type: 'button', disabled: folha.enviando, onclick: function () {
        acaoConta(function (c) { return c.reenviar(); }).then(function () { if (!folha.erro) { folha.ok = 'Mandamos de novo. Olhe a caixa de entrada e o spam.'; desenharFolha(); } });
      } }, 'Mandar o e-mail de novo'));
      corpo.appendChild(h('button', { class: 'ct-link', type: 'button', onclick: function () { carregarConta().then(function (c) { return c.sair(); }).then(fecharFolha, fecharFolha); } }, 'Sair e pedir sem conta'));
    } else {
      corpo.appendChild(h('p', { class: 'ct-dica', text: m === 'esqueci' ? 'Escreva o e-mail da sua conta. Mandamos um link para você criar uma senha nova.' : 'Com conta, seus dados preenchem o pedido sozinhos e você acompanha seus pedidos. Pedir sem conta continua valendo.' }));
      if (m !== 'esqueci') {
        var noApp = L.dentroDeApp(navigator.userAgent);
        if (noApp) corpo.appendChild(h('p', { class: 'ct-dica' }, h('b', { text: 'Quer entrar com o Google?' }), ' Toque nos três pontinhos lá em cima e escolha “Abrir no navegador”. Aqui dentro o Google não deixa.'));
        else corpo.appendChild(h('button', { class: 'ct-google', type: 'button', disabled: folha.enviando, onclick: function () { acaoConta(function (c) { return c.google(); }); } }, logoGoogle(), 'Continuar com o Google'));
        if (!noApp) corpo.appendChild(h('p', { class: 'ct-ou' }, h('span', { text: 'ou com e-mail' })));
      }
      var ce = folha.tentou ? L.conferirLogin(folha.email, folha.senha, m) : { email: '', senha: '' };
      var form0 = h('form', { class: 'ct-form', novalidate: true });
      if (m === 'criar') form0.appendChild(campoFolha('ct-nome', 'Seu nome', 'nome', 'text', 'name', ''));
      form0.appendChild(campoFolha('ct-email', 'E-mail', 'email', 'email', 'email', ce.email));
      if (m !== 'esqueci') form0.appendChild(campoFolha('ct-senha', 'Senha', 'senha', 'password', m === 'criar' ? 'new-password' : 'current-password', ce.senha,
        m === 'entrar' ? h('button', { class: 'ct-link', type: 'button', onclick: function () { trocarModo('esqueci'); } }, 'Esqueci a senha') : null));
      if (m === 'criar' && !ce.senha) form0.appendChild(h('small', { class: 'ct-dica-campo', text: 'Pelo menos 8 caracteres.' }));
      if (folha.erro) form0.appendChild(h('p', { class: 'erro', role: 'alert', text: folha.erro }));
      if (folha.ok) form0.appendChild(h('p', { class: 'ct-ok', role: 'status', text: folha.ok }));
      form0.appendChild(h('button', { class: 'b', type: 'submit', disabled: folha.enviando }, folha.enviando ? 'Aguarde…' : m === 'entrar' ? 'Entrar' : m === 'criar' ? 'Criar conta' : 'Mandar o link'));
      form0.addEventListener('submit', function (ev) {
        ev.preventDefault();
        folha.tentou = true;
        var c0 = L.conferirLogin(folha.email, folha.senha, m);
        if (c0.email || c0.senha) { folha.erro = ''; desenharFolha(); var inv = document.querySelector('#ct-folha .invalido'); if (inv) inv.focus(); return; }
        if (m === 'entrar') acaoConta(function (c) { return c.entrar(folha.email, folha.senha); });
        else if (m === 'criar') acaoConta(function (c) { return c.criar(folha.email, folha.senha, folha.nome); });
        else acaoConta(function (c) { return c.esqueci(folha.email); }).then(function () {
          if (!folha.erro) { folha.ok = 'Se ' + folha.email.trim() + ' tiver conta, chega em instantes um e-mail com o link. Olhe também o spam.'; desenharFolha(); }
        });
      });
      corpo.appendChild(form0);
      corpo.appendChild(h('p', { class: 'ct-troca' },
        m === 'entrar' ? 'Ainda não tem conta? ' : m === 'criar' ? 'Já tem conta? ' : '',
        h('button', { class: 'ct-link', type: 'button', onclick: function () { trocarModo(m === 'entrar' ? 'criar' : 'entrar'); } }, m === 'entrar' ? 'Criar conta' : m === 'criar' ? 'Entrar' : 'Voltar para entrar')));
      if (m !== 'esqueci') corpo.appendChild(lgpd);
    }
    var caixa = h('div', { class: 'ct-folha', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ct-titulo' },
      h('div', { class: 'ct-folha-topo' }, h('h2', { id: 'ct-titulo', text: titulo }),
        h('button', { class: 'ct-fechar', type: 'button', 'aria-label': 'Fechar', onclick: fecharFolha }, icone('x', 20))),
      corpo);
    var fundo = h('div', { id: 'ct-folha', class: 'ct-fundo', onclick: function (e) { if (e.target === fundo) fecharFolha(); } }, caixa);
    fundo.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { fecharFolha(); return; }
      if (e.key !== 'Tab') return;
      var foc = caixa.querySelectorAll('button:not([disabled]), input');
      if (!foc.length) return;
      var a = foc[0], z = foc[foc.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    });
    document.body.appendChild(fundo);
    document.documentElement.classList.add('ct-sem-rolar');
    var foco = caixa.querySelector('.invalido') || (m === 'confirmar' ? caixa.querySelector('.b') : caixa.querySelector(m === 'esqueci' ? '#ct-email' : '.ct-google') || caixa.querySelector('#ct-email'));
    if (foco) foco.focus();
  }

  // ---------- Minha conta (#/conta) ----------
  function telaConta() {
    var raiz = h('div', { class: 'wrap' }, topo('Minha conta', ''));
    var pg = h('div', { class: 'pg' });
    raiz.appendChild(pg);
    var u = CONTA.user;
    if (!contaLigada()) { pg.appendChild(h('p', { class: 'vazio', text: 'A conta não está disponível nesta página.' })); return raiz; }
    if (!u) {
      if (lembraConta() && !window.CardapioConta) {
        pg.appendChild(h('p', { class: 'vazio', role: 'status', text: 'Abrindo sua conta…' }));
        carregarConta().catch(function () { lembrar(false); desenhar(true); });
        return raiz;
      }
      pg.appendChild(h('section', { class: 'bloco ct-bloco' },
        h('h2', { text: 'Sua conta nesta loja' }),
        h('p', { class: 'dica-bloco', text: 'Com conta, seus dados preenchem o pedido sozinhos e você vê seus pedidos. É opcional: dá para pedir sem conta.' }),
        h('button', { class: 'b', type: 'button', onclick: function () { abrirEntrar('entrar'); } }, icone('pessoa', 20), 'Entrar ou criar conta')));
      return raiz;
    }
    if (!u.verificado) {
      pg.appendChild(h('section', { class: 'bloco ct-bloco' },
        h('h2', { text: 'Confirme seu e-mail' }),
        h('p', { class: 'dica-bloco' }, 'Falta tocar no link que mandamos para ', h('b', { text: u.email }), '. Depois disso, seus dados e pedidos aparecem aqui.'),
        h('button', { class: 'b', type: 'button', onclick: function () { abrirEntrar('confirmar'); } }, 'Já confirmei'),
        h('button', { class: 'b sec', type: 'button', onclick: sairDaConta }, 'Sair')));
      return raiz;
    }
    var p = CONTA.perfil || L.perfilComprador({ nome: u.nome });
    // dados
    var vals = { nome: p.nome, telefone: p.telefone, endereco: p.endereco };
    function campo(id, rotulo, k, attrs) {
      var el = attrs.tag === 'textarea' ? h('textarea', { id: id, rows: 2, autocomplete: attrs.ac, placeholder: attrs.ph || null }) : h('input', { id: id, type: attrs.type || 'text', inputmode: attrs.im || null, autocomplete: attrs.ac, placeholder: attrs.ph || null });
      el.value = vals[k] || '';
      el.addEventListener('input', function () { vals[k] = el.value; });
      return h('label', { class: 'campo', for: id }, h('span', { text: rotulo }), el);
    }
    var msg = h('p', { class: 'ct-ok', role: 'status' });
    var salvar = h('button', { class: 'b', type: 'button', onclick: function () {
      var novo = L.perfilComprador(Object.assign({}, p, vals));
      salvar.disabled = true; msg.className = 'ct-ok'; msg.textContent = '';
      api('PATCH', urlPerfil(), L.perfilNuvem(novo)).then(function () {
        CONTA.perfil = novo;
        ['nome', 'telefone', 'endereco'].forEach(function (k) { form[k] = novo[k]; }); guardar();
        msg.textContent = 'Dados salvos. Eles já preenchem o seu próximo pedido.';
      }, function () { msg.className = 'erro'; msg.textContent = 'Não deu para salvar agora. Confira a internet e tente de novo.'; })
        .then(function () { salvar.disabled = false; });
    } }, 'Salvar meus dados');
    pg.appendChild(h('section', { class: 'bloco ct-bloco' },
      h('div', { class: 'ct-quem' }, h('span', { class: 'ct-avatar', 'aria-hidden': 'true', text: (p.nome || u.email || '?').trim().charAt(0).toUpperCase() }),
        h('div', null, h('b', { text: p.nome || 'Sua conta' }), h('small', { text: u.email }))),
      h('div', { class: 'bloco-in' },
        campo('ct-f-nome', 'Nome', 'nome', { ac: 'name' }),
        campo('ct-f-tel', 'WhatsApp', 'telefone', { type: 'tel', im: 'tel', ac: 'tel', ph: '(86) 9 9999-9999' }),
        campo('ct-f-end', 'Endereço de entrega', 'endereco', { tag: 'textarea', ac: 'street-address', ph: 'Rua, número, bairro e ponto de referência' }),
        msg, salvar,
        h('p', { class: 'ct-lgpd', text: 'Seus dados ficam só com ' + dados.loja.nome + ', para preencher seus pedidos. Outras lojas do Orbitei não veem.' }))));
    // pedidos e fidelidade
    if (!CONTA.pedidos && !CONTA.erro) carregarPedidos();
    var f = dados.loja.fid;
    // a conta da loja (pelo WhatsApp) vale mais que a dos pedidos desta conta: um número só para o cliente
    var daLoja = blocoCarimbos();
    if (daLoja) pg.appendChild(h('section', { class: 'bloco ct-bloco' }, daLoja));
    var cb = !daLoja && CONTA.pedidos ? L.carimbos(CONTA.pedidos, f) : null;
    if (cb) {
      var selos = h('div', { class: 'ct-selos', role: 'img', 'aria-label': cb.marcados + ' de ' + cb.n + ' carimbos' });
      for (var i = 0; i < Math.min(cb.n, 20); i++) selos.appendChild(h('i', { class: i < cb.marcados ? 'on' : '' }, i < cb.marcados ? icone('check', 14) : null));
      pg.appendChild(h('section', { class: 'bloco ct-bloco' },
        h('h2', { text: 'Cartão fidelidade' }),
        selos,
        h('p', { class: 'dica-bloco' }, h('b', { text: cb.marcados + ' de ' + cb.n }), ' · falta' + (cb.faltam === 1 ? '' : 'm') + ' ' + cb.faltam + ' para ganhar ' + f.p + '.'),
        cb.ganhos ? h('p', { class: 'dica-bloco', text: 'Você já completou ' + (cb.ganhos === 1 ? '1 cartão' : cb.ganhos + ' cartões') + '. Combine o prêmio com a loja.' }) : null,
        h('p', { class: 'ct-lgpd', text: 'Contamos os pedidos entregues feitos com esta conta' + (f.m > 0 ? ', a partir de ' + L.brl(f.m) : '') + '. Compras no balcão a loja marca à parte.' })));
    }
    var lista = h('section', { class: 'bloco ct-bloco' }, h('h2', { text: 'Meus pedidos' }));
    if (CONTA.erro) lista.appendChild(h('div', null, h('p', { class: 'erro', text: CONTA.erro }), h('button', { class: 'b sec', type: 'button', onclick: function () { CONTA.erro = ''; carregarPedidos(); desenhar(true); } }, 'Tentar de novo')));
    else if (!CONTA.pedidos) lista.appendChild(h('p', { class: 'dica-bloco', role: 'status', text: 'Abrindo seus pedidos…' }));
    else if (!CONTA.pedidos.length) lista.appendChild(h('p', { class: 'dica-bloco', text: 'Os pedidos que você fizer com a conta aparecem aqui.' }));
    else {
      var ul = h('ul', { class: 'ct-pedidos' });
      CONTA.pedidos.slice(0, 30).forEach(function (pd) {
        ul.appendChild(h('li', { class: 'ct-pedido' },
          h('div', { class: 'ct-pedido-topo' }, h('b', { text: L.fmtDataHora(pd.criado) }), h('span', { class: 'ct-sit ' + pd.situacao, text: L.SITUACOES[pd.situacao] })),
          h('p', { text: L.resumoItens(pd.itens) }),
          h('div', { class: 'ct-pedido-pe' }, h('b', { text: L.brl(pd.total) }),
            // só oferece quando algum produto do pedido ainda está no catálogo
            pd.itens.some(function (x) { return x.i && mapa['i:' + x.i]; }) ? h('button', { class: 'b sec', type: 'button', onclick: function () { pedirDeNovoTela(pd); } }, 'Pedir de novo') : h('small', { class: 'ct-saiu', text: 'Fora do catálogo' }))));
      });
      lista.appendChild(ul);
    }
    pg.appendChild(lista);
    // sair e apagar
    var apagar = h('section', { class: 'bloco ct-bloco ct-fim' });
    if (ui.apagarConta) {
      apagar.appendChild(h('h2', { text: 'Apagar minha conta nesta loja?' }));
      apagar.appendChild(h('p', { class: 'dica-bloco', text: 'Apagamos seu nome, WhatsApp e endereço salvos aqui e tiramos a ligação dos seus pedidos com a conta. Os pedidos continuam com a loja (sem a conta), porque fazem parte das vendas dela. Seu login continua valendo em outras lojas do Orbitei.' }));
      var errA = h('p', { class: 'erro', role: 'alert' });
      apagar.appendChild(errA);
      apagar.appendChild(h('div', { class: 'ct-linha' },
        h('button', { class: 'b ct-perigo', type: 'button', onclick: function (e) { e.currentTarget.disabled = true; apagarConta().catch(function () { errA.textContent = 'Não deu para apagar agora. Confira a internet e tente de novo.'; e.currentTarget.disabled = false; }); } }, 'Apagar meus dados'),
        h('button', { class: 'b sec', type: 'button', onclick: function () { ui.apagarConta = false; desenhar(true); } }, 'Cancelar')));
    } else {
      apagar.appendChild(h('div', { class: 'ct-linha' },
        h('button', { class: 'b sec', type: 'button', onclick: sairDaConta }, 'Sair'),
        h('button', { class: 'ct-link ct-apagar', type: 'button', onclick: function () { ui.apagarConta = true; desenhar(true); } }, 'Apagar minha conta')));
    }
    pg.appendChild(apagar);
    return raiz;
  }
  function sairDaConta() {
    ui.apagarConta = false;
    carregarConta().then(function (c) { return c.sair(); }).then(function () { lembrar(false); avisar('Você saiu da conta'); ir(''); }, function () { avisar('Não deu para sair agora. Tente de novo.'); });
  }
  /** LGPD: apaga o perfil desta loja e tira o uid dos pedidos (os pedidos ficam com a loja, sem ligação com a pessoa). */
  function apagarConta() {
    var u = CONTA.user;
    return api('POST', NUVEM_LOJA.consulta, L.consultaPedidos(u.uid)).then(function (r) {
      var ids = L.pedidosDaConsulta(r || []).map(function (x) { return x.id; });
      return Promise.all(ids.map(function (id) { return api('PATCH', NUVEM_LOJA.doc('pedidos/' + encodeURIComponent(id)) + '&updateMask.fieldPaths=uid', { fields: {} }); }));
    }).then(function () { return api('DELETE', urlPerfil()); }).then(function () {
      CONTA.perfil = null; CONTA.pedidos = null; ui.apagarConta = false;
      ['nome', 'telefone', 'endereco'].forEach(function (k) { form[k] = ''; }); guardar();
      return window.CardapioConta.sair();
    }).then(function () { lembrar(false); avisar('Seus dados foram apagados desta loja'); ir(''); });
  }
  // ---------- último pedido neste aparelho: "pedir de novo" sem precisar de conta ----------
  function chaveUltimo() { return 'cardapio-ultimo:' + (LOJA || location.pathname); }
  function guardarUltimo(its) {
    // k = a linha do pedido como ela é (com os adicionais, ou o kit inteiro)
    var itens = its.map(function (x) { var it = x.kit ? null : mapa['i:' + x.i]; return { k: x.chave, i: x.i, n: x.n, g: x.g, u: it && porUn(it) ? 1 : 0 }; });
    var ant = lerUltimo();
    try { localStorage.setItem(chaveUltimo(), JSON.stringify({ em: Date.now(), itens: itens, vezes: (ant ? ant.vezes || 1 : 0) + 1 })); } catch (e) { /* sem armazenamento: tudo bem */ }
  }
  function lerUltimo() {
    try { var u = JSON.parse(localStorage.getItem(chaveUltimo()) || 'null'); return u && Array.isArray(u.itens) && u.itens.length ? u : null; } catch (e) { return null; }
  }
  function blocoUltimo() {
    if (PREVIEW || DEMO || Object.keys(carrinho).length) return null;
    var u = lerUltimo(); if (!u || Date.now() - u.em > 180 * 864e5) return null;
    var vivos = u.itens.filter(function (x) { return x.k ? conferirLinha(x.k) : x.i && mapa['i:' + x.i]; });
    if (!vivos.length) return null;
    var nomes = vivos.map(function (x) { return x.n.replace(/ \(.*\)$/, ''); }).filter(function (n, i, a) { return a.indexOf(n) === i; });
    var d = new Date(u.em);
    return h('section', { class: 'ultimo', 'aria-label': 'Seu último pedido' },
      h('div', { class: 'ultimo-tx' },
        h('strong', { text: 'Pedir de novo?' }),
        h('span', null, h('span', { class: 'ultimo-dia', text: 'Seu pedido de ' + String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + ': ' }), nomes.slice(0, 3).join(', ') + (nomes.length > 3 ? ' e mais ' + (nomes.length - 3) : ''))),
      h('button', { class: 'b', type: 'button', onclick: function () { pedirDeNovoTela({ itens: u.itens }); } }, 'Repetir'));
  }

  /**
   * Monta de novo um pedido antigo, com os adicionais e os kits. Os deste aparelho guardam a linha exata (k);
   * os da conta vêm da nuvem só com o nome ("Smash + Bacon", "Café (Kit Manhã)"), e o nome diz o resto.
   */
  function remontar(itens) {
    var carr = {}, faltaram = [], kitsFeitos = {};
    function falta(n) { if (faltaram.indexOf(n) < 0) faltaram.push(n); }
    function por(k, q) { if (carr[k] || Object.keys(carr).length < L.LIMITE_ITENS) carr[k] = (carr[k] || 0) + q; }
    (itens || []).forEach(function (x) {
      if (!x) return;
      if (x.k) {
        var c = conferirLinha(x.k); if (!c) return falta(x.n);
        var b = mapa[c.chave];
        if (b && !!porUn(b) !== !!x.u) return falta(x.n);
        por(c.chave, Math.round(x.g)); if (c.faltou) falta('um adicional de ' + b.n.split(' + ')[0]);
        return;
      }
      if (/ \(grátis( no .*)?\)$/.test(x.n || '')) return; // o brinde volta sozinho, se a promoção ainda valer
      var it = x.i ? mapa['i:' + x.i] : null;
      var nk = / \(([^()]+)\)$/.exec(x.n || ''), kt = nk && kits.filter(function (y) { return y.n === nk[1]; })[0];
      if (kt) {
        if (kitsFeitos[kt.chave]) return;
        var pt = kt.partes.filter(function (y) { return y.it.i === x.i; })[0];
        if (pt) { kitsFeitos[kt.chave] = 1; por(kt.chave, Math.max(1, Math.round(x.g / pt.g))); return; }
      }
      if (!it || it.eg || !!porUn(it) !== !!x.u) return falta(x.n);
      var chave = it.chave, resto = String(x.n || '');
      if (resto.indexOf(it.n + ' + ') === 0) {
        var sel = {};
        resto.slice(it.n.length + 3).replace(/ \+ [^+]* grátis$/, '').split(', ').forEach(function (t) {
          var m = /^(?:(\d+)x )?(.+)$/.exec(t), a = m && adicionaisR.filter(function (y) { return y.n === m[2]; })[0];
          if (a) sel[a.i] = Math.min(a.m, Number(m[1] || 1)); else falta(t);
        });
        chave = chaveComAd(chave, sel); if (chave !== it.chave && !derivar(chave)) chave = it.chave;
      }
      por(chave, Math.round(x.g));
    });
    Object.keys(carr).forEach(function (k) { var it = mapa[k]; carr[k] = k.indexOf('k:') === 0 || (it && porUn(it)) ? Math.max(1, Math.min(99, carr[k])) : Math.max(min(), carr[k]); });
    return { carrinho: carr, faltaram: faltaram };
  }
  function pedirDeNovoTela(pd) {
    var r = remontar(pd.itens);
    var chaves = Object.keys(r.carrinho);
    if (!chaves.length) { avisar('Os produtos desse pedido não estão mais no catálogo.', 4000); return; }
    var antes = carrinho; carrinho = Object.assign({}, carrinho);
    chaves.forEach(function (k) { carrinho[k] = r.carrinho[k]; });
    if (L.linhasNoPedido(carrinho, linhasDe) > L.LIMITE_ITENS) { carrinho = antes; avisar(MSG_LIMITE, 6000); return; }
    form.enviadoEm = 0; guardar(); preencherPedido();
    ir('pedido');
    avisar(r.faltaram.length ? 'Pedido montado, mas confira. Não tem mais: ' + r.faltaram.slice(0, 3).join(', ') + (r.faltaram.length > 3 ? '…' : '') : 'Pedido montado de novo. Confira e envie.', r.faltaram.length ? 5000 : 2600);
  }

  // ---------- desenho ----------
  function desenhar(manterRolagem) {
    // prévia de uma arte só (sistema → Destaques da casa): desenha o cartão e mais nada
    if (PREVIEW && dados && dados.so) {
      document.documentElement.classList.add('so-arte');
      var umaCasa = casaR()[0];
      document.documentElement.classList.toggle('arte-post', dados.img === 'post'); document.documentElement.classList.toggle('arte-story', dados.img === 'story');
      app.textContent = ''; app.appendChild(umaCasa ? slideCasaR(umaCasa, 1, 1) : h('div', { class: 'dc-vazio', text: 'Preencha o nome, o preço e o título para ver a arte.' }));
      if (dados.img && umaCasa) arteImagem(app.firstChild, umaCasa.casa.l, dados.pedido);
      return;
    }
    var sugVelha = document.getElementById('ups'); if (sugVelha) sugVelha.remove();
    if (!dados) return;
    var y = window.scrollY;
    var r = rota();
    var foco = document.activeElement && document.activeElement.id;
    app.textContent = '';
    ui.ab = daAbertura();
    document.documentElement.classList.toggle('web-g', !!ui.ab);
    if (ui.ab) { var tW = topoTexto(); document.documentElement.style.setProperty('--topo-t', tW); document.documentElement.style.setProperty('--topo-i', tW === '#141210' ? '#ffffff' : '#141210'); }
    var meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue(REST ? '--r-faixa' : '--k').trim() || '#2b1d17');
    app.appendChild(r.tela === 'pedido' ? telaPedido() : r.tela === 'produto' ? telaProduto(r.chave) : r.tela === 'grupo' ? telaGrupo(r.id) : r.tela === 'monte' ? (montesR[r.idx] ? telaProdutoUn(Object.assign({}, montesR[r.idx].base, { f: montesR[r.idx].f || montesR[r.idx].base.f }), montesR[r.idx].base.chave, montesR[r.idx]) : telaInicioR()) : r.tela === 'categoria' ? telaCategoria(r.idx) : r.tela === 'loja' ? telaLoja() : r.tela === 'fidelidade' ? telaFidelidade() : r.tela === 'conta' ? telaConta() : REST ? telaInicioR() : telaInicio());
    if (r.tela === 'inicio') desenharConteudo();
    desenharBarra();
    if (foco) { var el = document.getElementById(foco); if (el && el.focus) { el.focus(); if (el.setSelectionRange && el.value != null) try { var l = el.value.length; el.setSelectionRange(l, l); } catch (e) { /* ignora */ } } }
    if (manterRolagem) window.scrollTo(0, y);
  }
  // a janela passou do tamanho de tablet para o de computador (ou o contrário): troca a página
  if (TELA_GRANDE.addEventListener) TELA_GRANDE.addEventListener('change', function () { if (dados && dados.loja && dados.loja.wb) desenhar(true); });
  // guarda a rolagem do início antes de abrir um produto
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a[href^="#/p/"]');
    if (a && rota().tela === 'inicio') rolagemInicio = window.scrollY;
  }, true);

  function indisponivel(msg) {
    document.documentElement.classList.remove('site-aviso-pg');
    app.textContent = '';
    app.appendChild(h('div', { class: 'wrap' }, h('p', { class: 'vazio', text: msg })));
  }

  function lojaParada(lj) {
    var nome = String((lj && lj.nome) || 'A loja');
    document.title = nome + ' · Orbitei';
    aviso(nome, 'Este cardápio está pausado no momento.', lj.whatsapp ? h('a', { class: 'site-aviso-bt', href: L.urlWhatsapp(lj.whatsapp, L.comLoja('Olá, {loja}!', nome)), target: '_blank', rel: 'noopener noreferrer' }, 'Falar no WhatsApp') : null);
  }
  /** Tela de aviso do site (loja não encontrada, sem conexão, sem produtos), nas cores do Orbitei. */
  function aviso(titulo, texto, acao) {
    document.documentElement.classList.remove('rest');
    document.documentElement.classList.add('site-aviso-pg');
    app.textContent = '';
    app.appendChild(h('main', { class: 'site-aviso' }, h('h1', { text: titulo }), h('p', { text: texto }), acao || null));
  }
  function naoAchou() {
    document.title = 'Loja não encontrada · Orbitei';
    aviso('Loja não encontrada', 'Confira o link que você recebeu. Ele tem o formato orbitei.com.br/nomedaloja.',
      h('a', { class: 'site-aviso-bt', href: '../inicio/' }, 'Conhecer o Orbitei'));
  }
  function semConexao(denovo) {
    aviso('Não deu para abrir o catálogo', 'Confira a internet do aparelho e tente de novo.',
      h('button', { class: 'site-aviso-bt', type: 'button', onclick: denovo }, 'Tentar de novo'));
  }
  function semProdutos(lj) {
    var nome = String((lj && lj.nome) || 'A loja');
    document.title = nome + ' · Orbitei';
    var wa = lj && lj.whatsapp ? h('a', { class: 'site-aviso-bt', href: L.urlWhatsapp(lj.whatsapp, L.comLoja('Olá, {loja}! Vi o catálogo de vocês.', nome)), target: '_blank', rel: 'noopener noreferrer' }, 'Falar no WhatsApp') : null;
    aviso(nome, 'O catálogo ainda está sem produtos. Volte em breve' + (wa ? ' ou fale com a loja pelo WhatsApp.' : '.'), wa);
  }

  function validar(j) {
    return j && j.v === 1 && j.loja && typeof j.loja.nome === 'string' && Array.isArray(j.categorias);
  }

  /** Dados da loja no formato que o Google e os assistentes de IA leem (schema.org). */
  function dadosEstruturados() {
    if (PREVIEW) return;
    var lj = dados.loja;
    var ld = { '@context': 'https://schema.org', '@type': 'Store', name: lj.nome, url: location.origin + location.pathname };
    if (lj.slogan) ld.description = lj.slogan;
    try { ld.image = /^https?:/.test(lj.logo || '') ? lj.logo : new URL('../logo.jpg', location.href).href; } catch (e) { /* ignora */ }
    if (lj.endereco) ld.address = { '@type': 'PostalAddress', streetAddress: lj.endereco, addressCountry: 'BR' };
    if (lj.whatsapp) ld.telephone = '+' + lj.whatsapp;
    var mesmo = [lj.instagram, lj.facebook].filter(function (u) { return /^https:\/\//.test(u || ''); });
    if (mesmo.length) ld.sameAs = mesmo;
    var dias = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    if (Array.isArray(lj.horarios) && lj.horarios.length === 7) {
      ld.openingHoursSpecification = lj.horarios.map(function (x, i) { return x ? { '@type': 'OpeningHoursSpecification', dayOfWeek: 'https://schema.org/' + dias[i], opens: x[0], closes: x[1] } : null; }).filter(Boolean);
    }
    ld.hasOfferCatalog = { '@type': 'OfferCatalog', name: 'Catálogo', itemListElement: todosItens().slice(0, 80).map(function (it) {
      return { '@type': 'Offer', itemOffered: { '@type': 'Product', name: it.n, category: it.cat }, price: ((porUn(it) ? it.pu : Math.round(it.pk / 10)) / 100).toFixed(2), priceCurrency: 'BRL', eligibleQuantity: porUn(it) ? { '@type': 'QuantitativeValue', value: 1, unitText: it.ud } : { '@type': 'QuantitativeValue', value: 100, unitCode: 'GRM' } };
    }) };
    var el = document.getElementById('ld-loja') || document.head.appendChild(h('script', { id: 'ld-loja', type: 'application/ld+json' }));
    el.textContent = JSON.stringify(ld);
    var desc = document.querySelector('meta[name="description"]');
    if (desc) desc.setAttribute('content', (lj.slogan ? lj.slogan + '. ' : '') + 'Catálogo de ' + lj.nome + (lj.endereco ? ', ' + lj.endereco : '') + '. Peça pelo WhatsApp.');
  }

  /** Soma 1 visita no dia da loja (uma vez por aba). Só números, sem cookie e sem saber quem é. Falhar não atrapalha nada. */
  function contarVisita() {
    try {
      var cfg = window.ORBITEI;
      if (PREVIEW || contarVisita.feito || !cfg || !cfg.projeto || !cfg.chave || !LOJA) return;
      contarVisita.feito = true;
      // aparelho de quem trabalha na loja (já entrou no sistema neste navegador): não conta
      try { if (localStorage.getItem('orbitei-equipe-' + LOJA)) return; } catch (e) { /* sem acesso: segue */ }
      var k = 'orbitei-visita-' + LOJA;
      try { if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, '1'); } catch (e) { /* aba anônima: conta mesmo assim */ }
      var corpo = L.escritaVisita(cfg.projeto, LOJA, L.diaBrasilia(), L.origemDaVisita(location.search, document.referrer));
      fetch('https://firestore.googleapis.com/v1/projects/' + cfg.projeto + '/databases/(default)/documents:commit?key=' + cfg.chave,
        { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }).catch(function () {});
    } catch (e) { /* nunca atrapalha o catálogo */ }
  }

  // ---------- acompanhar o pedido enviado ----------
  var andamento = null, viuEm = 0;
  function lojaViu() { return !!(andamento && form.mandado && andamento.id === form.mandado.id && andamento.a && (andamento.a.v || andamento.a.s)); }
  function blocoAndamento() {
    if (!andamento || !form.mandado || andamento.id !== form.mandado.id) return null;
    var e = L.etapasDoPedido(andamento.a, form.mandado.modo === 'retirada');
    var hora = e.em && !isNaN(Date.parse(e.em)) ? ' às ' + horaCurta(Date.parse(e.em)) : '';
    if (e.cancelado) return h('div', { class: 'etapas' }, h('p', null, h('b', { text: e.agora + hora + '.' }), ' Chame a loja no WhatsApp para saber o motivo.'));
    var falta = e.passos.filter(function (p) { return !p.ok; })[0];
    return h('div', { class: 'etapas' }, h('p', { class: 'etapa-agora' }, h('b', { text: e.agora + (e.agora === 'Enviado' ? '' : hora) }), h('small', { text: e.agora === 'Enviado' ? 'A loja ainda não abriu o pedido.' : falta ? 'Depois: ' + falta.t.toLowerCase() : COMIDA ? 'Bom apetite!' : 'Obrigado!' })),
      e.passos.reduce(function (ol, p) { ol.appendChild(h('li', { class: p.ok ? 'ok' : '', 'aria-label': p.t + (p.ok ? ': feito' : ': falta') }, h('span', { text: p.t }))); return ol; }, h('ol', null)), blocoCarimbos());
  }
  /** Carimbos que a loja contou para este WhatsApp: aparecem sozinhos, sem conta. */
  function chaveCarimbos() { return 'orbitei-carimbos:' + LOJA; }
  function meusCarimbos() { try { var x = JSON.parse(localStorage.getItem(chaveCarimbos()) || 'null'); return x ? L.cartaoDaLoja(x.c, dados.loja.fid) : null; } catch (e) { return null; } }
  function blocoCarimbos() {
    var c = meusCarimbos(); if (!c) return null;
    var f = dados.loja.fid, selos = h('div', { class: 'ct-selos', 'aria-hidden': 'true' });
    for (var i = 0; i < Math.min(c.n, 20); i++) selos.appendChild(h('i', { class: i < c.marcados ? 'on' : '' }, i < c.marcados ? icone('check', 14) : null));
    return h('div', { class: 'meus-carimbos' }, h('p', null, h('b', { text: 'Cartão fidelidade: ' + c.marcados + ' de ' + c.n }), h('small', { text: c.pronto ? 'Você ganhou ' + f.p + '. Combine com a loja.' : (c.faltam === 1 ? 'Falta 1 compra' : 'Faltam ' + c.faltam + ' compras') + ' para ganhar ' + f.p + '.' })), selos);
  }
  /** Pergunta a etapa enquanto a pessoa está na tela do pedido; para quando entregou, cancelou ou passou de 4 horas. */
  function verAndamento(ja) {
    var m = form.mandado;
    if (PREVIEW || DEMO || !dados || !form.enviadoEm || !m || !m.id || document.hidden || rota().tela !== 'pedido' || Date.now() - m.em > 4 * 36e5) return;
    if (andamento && andamento.id === m.id && (L.etapasDoPedido(andamento.a, false).fim)) return;
    if (!ja && Date.now() - viuEm < 25000) return;
    viuEm = Date.now();
    L.lerAndamento(window.ORBITEI, LOJA, m.id).then(function (r) {
      if (form.mandado !== m) return;
      if (!r.ok) { if (!andamento || andamento.id !== m.id) andamento = null; return; }
      var antes = andamento && andamento.id === m.id ? JSON.stringify(andamento.a) : '-';
      andamento = { id: m.id, a: r.a };
      if (r.a && r.a.c != null) try { localStorage.setItem(chaveCarimbos(), JSON.stringify({ c: r.a.c })); } catch (e) { /* sem armazenamento: aparece só agora */ }
      if (antes !== JSON.stringify(r.a) && !document.querySelector('dialog[open]')) desenhar(true);
    });
  }
  document.addEventListener('visibilitychange', function () { verAndamento(true); });
  window.addEventListener('hashchange', function () { verAndamento(true); });
  setInterval(function () { verAndamento(false); }, 30000);

  // ---------- catálogo sempre atual: a página pode ficar horas aberta no celular ----------
  /** Os preços e o cupom que a pessoa está vendo no pedido. */
  function retratoDoPedido() {
    if (!dados) return null;
    var itens = {};
    Object.keys(carrinho).forEach(function (k) {
      var x = k.indexOf('k:') === 0 ? kitDe(k) : mapa[k];
      if (x) itens[k] = k.indexOf('k:') === 0 ? { n: x.n, p: x.p } : porUn(x) ? { n: x.n, p: x.pu } : { n: x.n, p: x.pk, kg: 1 };
    });
    var c = form.cupom && temCupom() ? L.avaliarCupom(dados.loja.cup, form.cupom, 1e9, hojeISO()) : null;
    return { itens: itens, cupom: c && c.ok ? c.codigo : '' };
  }
  function contarMudancas(antes) {
    // pedido já enviado: vale o que foi combinado (o cupom de panfleto, por exemplo, some depois de usado)
    if (!antes || form.enviadoEm) return;
    var l = L.mudancasDoPedido(antes, retratoDoPedido());
    if (!l.length) return;
    if (antes.cupom && l[l.length - 1].indexOf('O cupom ') === 0) form.cupom = '';
    ui.mudou = l; guardar();
    if (rota().tela !== 'pedido' || !Object.keys(carrinho).length) setTimeout(function () { avisar(l.length === 1 ? l[0] : 'O cardápio mudou. Confira seu pedido.', 6000); }, 700);
  }
  var versao = '', conferiuEm = 0, conferindo = false, chegou = null, vistoAntes = null;
  function montarDados(j) {
    dados = j;
    if (!Array.isArray(dados.mixes)) dados.mixes = [];
    indexar(); indexarKits(); indexarCombos();
    aplicarCores(j.loja.cores); aplicarLetra(j.loja.letra); aplicarRestaurante(j.loja);
    indexarExtrasR(); indexarMontes();
  }
  function aplicarChegou(redesenha) {
    var j = chegou, antes = retratoDoPedido(); chegou = null;
    montarDados(j); conferirCarrinho(true); contarMudancas(antes); guardar();
    if (redesenha) desenhar(true);
  }
  /** Pergunta só a data da última mudança; se a loja mexeu, baixa e troca sem perder o pedido nem o que a pessoa digitou. */
  function conferirAtual() {
    if (PREVIEW || DEMO || !dados || !versao || conferindo || document.hidden || Date.now() - conferiuEm < 40000) return;
    conferindo = true; conferiuEm = Date.now();
    L.versaoPublica(window.ORBITEI, LOJA, 'cardapio').then(function (v) {
      if (!v || v === versao) return;
      return L.lerPublico(window.ORBITEI, LOJA, 'cardapio').then(function (r) {
        if (r.status !== 200 || !r.v || r.v === versao || seguirLinkNovo(r.dados) || !validar(r.dados)) return;
        if (L.situacaoCatalogo(LOJA, 200, r.dados) === 'parada') return lojaParada(r.dados.loja);
        versao = r.v; chegou = r.dados;
        // escolhendo adicionais ou com uma janela aberta: troca quando a pessoa sair dali
        if (['produto', 'grupo', 'monte'].indexOf(rota().tela) < 0 && !document.querySelector('dialog[open]')) aplicarChegou(true);
      });
    }).then(function () { conferindo = false; }, function () { conferindo = false; });
  }
  document.addEventListener('visibilitychange', conferirAtual);
  window.addEventListener('pageshow', conferirAtual);
  window.addEventListener('hashchange', function () { if (rota().tela === 'pedido') conferirAtual(); });
  setInterval(function () { if (rota().tela === 'pedido') conferirAtual(); }, 45000);

  /** A loja trocou de link: leva o cliente para o endereço novo, na mesma tela. */
  function seguirLinkNovo(j) {
    if (!j || typeof j.mudou !== 'string' || !/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(j.mudou)) return false;
    var u = new URL(location.href); u.searchParams.set('loja', j.mudou); location.replace(u.toString()); return true;
  }
  function iniciar(j) {
    if (seguirLinkNovo(j)) return;
    if (!validar(j)) return indisponivel('O catálogo não está disponível agora. Tente de novo em instantes.');
    document.documentElement.classList.remove('site-aviso-pg');
    montarDados(j);
    document.title = 'Catálogo e pedidos · ' + j.loja.nome;
    recuperar();
    conferirCarrinho(!!vistoAntes);
    contarMudancas(vistoAntes); vistoAntes = null;
    if (CUPOM_URL && form.cupom !== CUPOM_URL) { form.cupom = CUPOM_URL; ui.cupomTxt = ''; guardar(); }
    dadosEstruturados();
    desenhar();
    verAndamento(true);
    contarVisita();
    // quem já entrou neste aparelho: carrega o login depois que o catálogo apareceu (quem nunca entrou não baixa nada)
    if (contaLigada() && lembraConta()) setTimeout(function () { carregarConta().catch(function () {}); }, 300);
  }

  if (PREVIEW) {
    indisponivel('Montando a prévia…');
    window.addEventListener('message', function (e) {
      if (e.origin !== location.origin || !e.data || e.data.tipo !== 'cardapio-previa') return;
      if (e.data.fotos && typeof e.data.fotos === 'object') Object.keys(e.data.fotos).forEach(function (k) { if (/^foto-[a-z0-9]{6,40}$/.test(k) && /^data:image\/(webp|png|jpeg);base64,/.test(e.data.fotos[k])) fotosG[k] = e.data.fotos[k]; });
      // várias mudanças seguidas (digitando no sistema) viram um desenho só
      var novos = e.data.dados;
      clearTimeout(iniciar.t);
      iniciar.t = setTimeout(function () { iniciar.feito = true; iniciar(novos); }, iniciar.feito ? 250 : 0);
    });
    if (window.parent !== window) window.parent.postMessage({ tipo: 'cardapio-pronto' }, location.origin);
  } else if (DEMO) {
    indisponivel('Abrindo a demonstração…');
    fetch('demo/' + DEMO + '.json').then(function (r) { return r.json(); }).then(function (d) {
      // cada foto vem uma vez só no arquivo ("@nome"), mesmo aparecendo em duas seções
      var poe = function (x) { if (x && /^@/.test(x.f || '')) x.f = (d.fotos || {})[x.f.slice(1)] || ''; };
      (d.categorias || []).forEach(function (c) { c.itens.forEach(poe); });
      (d.gr || []).forEach(poe);
      iniciar(d);
    }).catch(function () { indisponivel('Não foi possível abrir a demonstração.'); });
  } else {
    // o catálogo vem só da nuvem, da loja que está no link (nada de arquivo comum a todas as lojas)
    var carregar = function () {
      indisponivel('Abrindo o catálogo…');
      L.lerPublico(window.ORBITEI, LOJA, 'cardapio').then(function (r) {
        if (r.status === 200 && seguirLinkNovo(r.dados)) return;
        var sit = L.situacaoCatalogo(LOJA, r.status, r.dados);
        if (sit === 'sem-loja') return naoAchou();
        if (sit === 'erro') return semConexao(carregar);
        if (sit === 'parada') return lojaParada(r.dados.loja);
        if (sit === 'vazio') return semProdutos(r.dados.loja);
        versao = r.v || ''; conferiuEm = Date.now();
        iniciar(r.dados);
      });
    };
    carregar();
  }
})();
