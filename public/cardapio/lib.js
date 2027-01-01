/* Funções puras do catálogo (sem tela). Também são testadas no projeto, em tests/vitrine.test.ts. */
(function (root) {
  'use strict';

  /** 12345 -> "R$ 123,45" */
  function brl(cents) {
    var neg = cents < 0;
    var c = Math.abs(Math.round(cents));
    var inteiro = Math.floor(c / 100);
    var dec = String(c % 100);
    if (dec.length < 2) dec = '0' + dec;
    return (neg ? '-' : '') + 'R$ ' + String(inteiro).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + dec;
  }

  /** 250 -> "250 g" · 1500 -> "1,5 kg" */
  function fmtGramas(g) {
    if (g >= 1000) return String(Number((g / 1000).toFixed(3))).replace('.', ',') + ' kg';
    return g + ' g';
  }

  /** Quantidade de uma linha do pedido: "250 g" ou, no vendido por unidade, "2 × frasco 500 ml". */
  function fmtQtd(it) {
    if (!it.ud) return fmtGramas(it.g);
    var ud = String(it.ud).trim();
    var plural = { unidade: 'unidades', litro: 'litros' };
    if (plural[ud]) return it.g + ' ' + (it.g === 1 ? ud : plural[ud]);
    return it.g + ' × ' + ud;
  }

  /** Desconto em %, sempre para baixo: 24,7% vira 24. Sem desconto de verdade, 0. */
  function descontoPct(antes, agora) { return antes > agora && agora > 0 ? Math.floor(((antes - agora) / antes) * 100 + 1e-9) : 0; }

  /** Preço de g gramas, em centavos, com meio para cima. pk = centavos por quilo. Só usa números inteiros. */
  function precoItem(g, pk) {
    return Math.floor((g * pk + 500) / 1000);
  }

  /** Divide o preço do kit entre os itens, proporcional ao preço separado (soma exata). */
  function ratearKit(preco, seps) {
    var soma = 0; seps.forEach(function (x) { soma += x; });
    if (!seps.length) return [];
    if (soma <= 0) return seps.map(function (_, i) { return i === 0 ? preco : 0; });
    var partes = seps.map(function (x) { return Math.floor((x * preco) / soma); });
    var usado = 0; partes.forEach(function (x) { usado += x; });
    partes[partes.length - 1] += preco - usado;
    return partes;
  }

  /** "250", "250 g", "1,5 kg", "1kg" -> gramas (inteiro). Texto que não dá para entender = null. */
  function parseGramas(texto) {
    var m = String(texto == null ? '' : texto)
      .toLowerCase()
      .trim()
      .match(/^(\d+(?:[.,]\d+)?)\s*(kg|quilos?|g|gr|gramas?)?$/);
    if (!m) return null;
    var n = Number(m[1].replace(',', '.'));
    if (!isFinite(n)) return null;
    var g = Math.round(m[2] && m[2].charAt(0) === 'k' || (m[2] && m[2].indexOf('quilo') === 0) ? n * 1000 : n);
    return g > 0 ? g : null;
  }

  function subtotal(itens) {
    var t = 0;
    for (var i = 0; i < itens.length; i++) t += itens[i].total;
    return t;
  }

  var ROTULO_ORIGEM = { instagram: 'Instagram', facebook: 'Facebook', whatsapp: 'WhatsApp', panfleto: 'panfleto', placa: 'QR da loja' };

  function normalizarOrigem(o) {
    var k = String(o || '').toLowerCase();
    return ROTULO_ORIGEM[k] ? k : '';
  }

  var PAGAMENTOS = { pix: 'Pix', cartao: 'Cartão na entrega', dinheiro: 'Dinheiro' };

  /** Texto curto de como o cliente recebe e paga (vai junto do pedido para a loja). */
  function resumoEntrega(d) {
    var p = [];
    if (d.modo === 'retirada') p.push('Retirada na loja');
    else if (d.modo === 'entrega') p.push(d.gratis ? 'Entrega (grátis)' : d.taxa > 0 ? 'Entrega (taxa ' + brl(d.taxa) + ')' : 'Entrega (taxa a combinar)');
    if (PAGAMENTOS[d.pagamento]) p.push('Pagamento: ' + PAGAMENTOS[d.pagamento] + (d.pagamento === 'dinheiro' && String(d.troco || '').trim() ? ' (troco para ' + String(d.troco).trim() + ')' : ''));
    var desc = descontoDe(d, subtotal(d.itens || []));
    if (desc) p.push('Cupom ' + d.cupom + ' (− ' + brl(desc) + ')');
    return p.join(' · ');
  }

  /** Desconto do cupom já conferido (nunca passa dos produtos). */
  function descontoDe(d, sub) {
    var x = Math.round(Number(d.desconto) || 0);
    return d.cupom && x > 0 ? Math.min(x, sub) : 0;
  }

  /** "primeira 10" -> "PRIMEIRA10" */
  function limparCodigo(c) {
    return String(c || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);
  }

  /** Resumo do código (FNV-1a 32 bits, base 36), igual ao sistema: os cupons de panfleto vêm só assim. */
  function resumoCodigo(c) {
    var h = 0x811c9dc5;
    for (var i = 0; i < c.length; i++) { h ^= c.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(36);
  }

  /** Confere o cupom (mesma conta do sistema). cupons: [{ c, h?, t: 'p'|'v', v, m, a? }] */
  function avaliarCupom(cupons, codigo, sub, hoje) {
    var cod = limparCodigo(codigo);
    if (!cod) return { ok: false, erro: 'Digite o cupom.' };
    var c = null, r = resumoCodigo(cod);
    for (var i = 0; i < (cupons || []).length; i++) {
      var x = cupons[i];
      if (x.h ? x.h.indexOf(r) >= 0 : x.c === cod) { c = x; break; }
    }
    if (!c) return { ok: false, erro: 'Esse cupom não existe ou já foi usado. Confira as letras.' };
    if (c.a && c.a < hoje) return { ok: false, erro: 'Esse cupom já venceu.' };
    if (c.m > 0 && sub < c.m) return { ok: false, erro: 'Esse cupom vale para pedidos a partir de ' + brl(c.m) + '.' };
    var desc = Math.min(sub, c.t === 'p' ? Math.round(sub * c.v / 100) : c.v);
    return { ok: true, codigo: cod, desconto: desc };
  }

  /** "86994953216" -> "(86) 99495-3216"; outros formatos ficam como vieram. */
  function fmtTelefone(t) {
    var d = String(t || '').replace(/\D/g, '');
    if (d.length === 13 && d.indexOf('55') === 0) d = d.slice(2);
    if (d.length === 11) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7);
    if (d.length === 10) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 6) + '-' + d.slice(6);
    return String(t || '').trim();
  }

  /**
   * Põe o nome da loja no texto ({loja}). Nome que já termina em pontuação não ganha outra:
   * "Olá, {loja}!" com "Empório Dona Zica!" vira "Olá, Empório Dona Zica!" (nunca "!!").
   */
  function comLoja(modelo, loja) {
    var nome = String(loja || '').trim();
    var fim = /[!?.…]$/.test(nome);
    return String(modelo || '').replace(/\{loja\}([!.]?)/g, function (_, p) { return nome + (fim ? '' : p); });
  }

  /**
   * Situação do catálogo publicado, para a tela saber o que mostrar.
   * loja: id vindo do link ('' se não veio). status: código HTTP da leitura (0 = sem internet/erro de rede).
   * dados: o catálogo já lido (ou null).
   * Devolve 'sem-loja' (sem loja no link, loja inexistente ou não publicada), 'erro' (tentar de novo),
   * 'vazio' (publicado sem nenhum produto) ou 'ok'.
   */
  function situacaoCatalogo(loja, status, dados) {
    if (!loja) return 'sem-loja';
    if (status === 404 || status === 403 || status === -1) return 'sem-loja';
    if (status !== 200) return 'erro';
    if (!dados || dados.v !== 1 || !dados.loja || typeof dados.loja.nome !== 'string' || !Array.isArray(dados.categorias)) return 'erro';
    // teste grátis terminado sem plano, ou loja pausada
    if (dados.loja.ate > 0 && Date.now() >= dados.loja.ate) return 'parada';
    var temItem = dados.categorias.some(function (c) { return c && Array.isArray(c.itens) && c.itens.length; });
    var temKit = Array.isArray(dados.kits) && dados.kits.length;
    return temItem || temKit ? 'ok' : 'vazio';
  }

  /**
   * Lê um documento público da loja (cardapio ou entrada). Resolve { status, dados }; nunca rejeita. -1 = site sem banco.
   * Guarda uma cópia no aparelho: na volta, pergunta só a data da última mudança (resposta minúscula) e,
   * se a loja não mexeu em nada, usa a cópia, sem baixar fotos e produtos de novo. Sem internet, usa a cópia.
   */
  function lerPublico(cfg, loja, doc, guarda) {
    var lido = lerDoc(cfg, loja, doc, guarda);
    return doc === 'cardapio' ? lido.then(function (r) { return comPrazo(cfg, loja, r); }) : lido;
  }
  /**
   * A data do link passou: antes de mostrar "pausado", confere se a loja já pagou (o Orbitei anota em publico/prazo).
   * Assim quem está em dia não para porque ninguém abriu o painel. Só lê nesse caso. ate = 0: sem data para pausar.
   */
  function comPrazo(cfg, loja, r) {
    var l = r && r.dados && r.dados.loja;
    var temItens = l && Array.isArray(r.dados.categorias) && r.dados.categorias.length;
    if (!temItens || !(l.ate > 0) || Date.now() < l.ate) return r;
    return fetch(nuvemDaLoja(cfg, loja).doc('publico/prazo'), { cache: 'no-store' })
      .then(function (x) { return x.ok ? x.json() : null; })
      .then(function (d) {
        var v = d && d.fields && d.fields.ate && d.fields.ate.integerValue;
        if (v != null && (Number(v) === 0 || Number(v) > Date.now())) l.ate = Number(v);
        return r;
      })
      .catch(function () { return r; });
  }
  function lerDoc(cfg, loja, doc, guarda) {
    var nuvem = nuvemDaLoja(cfg, loja);
    if (!nuvem) return Promise.resolve({ status: loja ? -1 : 0, dados: null });
    var g = guarda || armazem();
    var k = 'orbitei-pub:' + loja + ':' + doc;
    var c = null;
    try { c = JSON.parse(g.getItem(k) || 'null'); } catch (e) { c = null; }
    var url = nuvem.doc('publico/' + doc);
    function campo(d, n) { return d && d.fields && d.fields[n] ? d.fields[n].stringValue || '' : ''; }
    function daCopia() { try { return { status: 200, dados: JSON.parse(c.json), v: c.v }; } catch (e) { return null; } }
    function cheio() {
      return fetch(url, { cache: 'no-store' })
        .then(function (r) {
          if (!r.ok) { if (r.status === 404) try { g.removeItem(k); } catch (e) { /* ignora */ } return { status: r.status, dados: null }; }
          return r.json().then(function (d) {
            var json = campo(d, 'json'), v = campo(d, 'atualizado');
            try { if (v) g.setItem(k, JSON.stringify({ v: v, json: json })); } catch (e) { try { g.removeItem(k); } catch (e2) { /* sem espaço: tudo bem */ } }
            return { status: 200, dados: JSON.parse(json), v: v };
          });
        })
        .catch(function () { return (c && daCopia()) || { status: 0, dados: null }; });
    }
    if (!c || !c.v || !c.json) return cheio();
    return fetch(url + '&mask.fieldPaths=atualizado', { cache: 'no-store' })
      .then(function (r) {
        if (!r.ok) return cheio();
        return r.json().then(function (d) { var v = campo(d, 'atualizado'); return v && v === c.v ? daCopia() || cheio() : cheio(); });
      })
      .catch(function () { return daCopia() || { status: 0, dados: null }; });
  }
  /**
   * As etapas do pedido para o cliente. a = {v, s, em} que a loja gravou (null = ela ainda não abriu o pedido).
   * Devolve { agora, em, fim, cancelado, passos: [{ t, ok }] }.
   */
  function etapasDoPedido(a, retirada) {
    var s = (a && a.s) || '';
    var passos = retirada
      ? [['Enviado', 0], ['A loja viu', 1], ['Pronto para retirar', 2], ['Retirado', 4]]
      : [['Enviado', 0], ['A loja viu', 1], ['Pronto', 2], ['Saiu para entrega', 3], ['Entregue', 4]];
    var n = s === 'entregue' ? 4 : s === 'saiu' ? 3 : s === 'pronto' ? 2 : a && a.v ? 1 : 0;
    var feitos = passos.filter(function (p) { return p[1] <= n; });
    return { agora: s === 'cancelado' ? 'A loja cancelou este pedido' : feitos[feitos.length - 1][0], em: s ? a.em || '' : (a && a.v) || '',
      fim: n === 4 || s === 'cancelado', cancelado: s === 'cancelado', passos: passos.map(function (p) { return { t: p[0], ok: p[1] <= n }; }) };
  }
  /** O cartão fidelidade pela conta da loja: { marcados, n, faltam, pronto } (null = a loja não tem cartão ou não contou). */
  function cartaoDaLoja(c, fid) {
    if (!(c >= 0) || !fid || !(fid.n > 0) || !fid.p) return null;
    return { marcados: Math.min(c, fid.n), n: fid.n, faltam: Math.max(0, fid.n - c), pronto: c >= fid.n };
  }
  /** Navegador de dentro de outro app (Instagram, Facebook, TikTok…): o Google não deixa entrar por ele. */
  function dentroDeApp(ua) { return /Instagram|FBAN|FBAV|FB_IAB|musical_ly|BytedanceWebview|TikTok|Snapchat|Line\//i.test(ua || ''); }
  /** Lê a etapa. Resolve { ok, a }: ok falso = não deu para saber (sem internet ou loja sem este recurso). */
  function lerAndamento(cfg, loja, id) {
    var nuvem = nuvemDaLoja(cfg, loja);
    if (!nuvem || !/^[A-Za-z0-9_-]{8,64}$/.test(id || '')) return Promise.resolve({ ok: false, a: null });
    return fetch(nuvem.doc('andamento/' + id), { cache: 'no-store' }).then(function (r) {
      if (r.status === 404) return { ok: true, a: null };
      if (!r.ok) return { ok: false, a: null };
      return r.json().then(function (d) { var f = (d && d.fields) || {}, t = function (k) { return f[k] ? f[k].stringValue || '' : ''; }; var a = { v: t('v'), s: t('s'), em: t('em') }; if (f.c && f.c.integerValue != null) a.c = Number(f.c.integerValue); return { ok: true, a: a }; });
    }).catch(function () { return { ok: false, a: null }; });
  }
  /** Só a data da última mudança do catálogo (resposta minúscula). '' = não deu para saber. */
  function versaoPublica(cfg, loja, doc) {
    var nuvem = nuvemDaLoja(cfg, loja);
    if (!nuvem) return Promise.resolve('');
    return fetch(nuvem.doc('publico/' + doc) + '&mask.fieldPaths=atualizado', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { return d && d.fields && d.fields.atualizado ? d.fields.atualizado.stringValue || '' : ''; })
      .catch(function () { return ''; });
  }
  /**
   * O que mudou no pedido aberto. antes/agora: { itens: { chave: { n, p, kg } }, cupom }. `p` = preço de 1 (ou do quilo).
   * Devolve as frases para o cliente; lista vazia = nada mudou.
   */
  function mudancasDoPedido(antes, agora) {
    var out = [], a = (antes && antes.itens) || {}, b = (agora && agora.itens) || {};
    Object.keys(a).forEach(function (k) {
      var x = a[k], y = b[k];
      if (!x || typeof x.n !== 'string' || !(x.p > 0)) return;
      // saiu só o adicional: o lanche continua no pedido, com outra chave
      var base = k.split('|a=')[0];
      if (!y && base !== k && Object.keys(b).some(function (z) { return z.split('|a=')[0] === base && !a[z]; })) out.push('Um adicional de ' + x.n.split(' + ')[0] + ' não está disponível agora.');
      else if (!y) out.push(x.n + ' não está mais disponível e saiu do pedido.');
      else if (y.p !== x.p) out.push(y.n + ' agora custa ' + brl(y.p) + (y.kg ? ' o quilo' : '') + ' (era ' + brl(x.p) + ').');
    });
    if (antes && antes.cupom && !(agora && agora.cupom)) out.push('O cupom ' + antes.cupom + ' não vale mais.');
    return out;
  }
  /** Foto grande de um produto (publico/foto-…): o data URL, ou '' se não existe. Uma leitura por foto. */
  function lerFoto(cfg, loja, nome) {
    var nuvem = nuvemDaLoja(cfg, loja);
    if (!nuvem || !/^foto-[a-z0-9]{6,40}$/.test(nome || '')) return Promise.resolve('');
    return fetch(nuvem.doc('publico/' + nome) + '&mask.fieldPaths=d')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { var v = d && d.fields && d.fields.d ? d.fields.d.stringValue || '' : ''; return /^data:image\/(webp|jpeg|png);base64,/.test(v) ? v : ''; })
      .catch(function () { return ''; });
  }
  /** localStorage quando existe; senão uma guarda que não guarda nada. */
  function armazem() {
    try { if (typeof localStorage !== 'undefined' && localStorage) return localStorage; } catch (e) { /* bloqueado */ }
    return { getItem: function () { return null; }, setItem: function () {}, removeItem: function () {} };
  }

  /**
   * Mensagem do pedido para o WhatsApp: abertura, um item por linha (nome inteiro, peso e valor),
   * totais, dados do cliente e fechamento. Só letras, números e traços: emoji pode chegar quebrado no WhatsApp.
   * dados: { loja, abertura, fechamento, itens: [{ n, g, total }], nome, telefone?, endereco, obs, origem,
   *          modo?: 'entrega' | 'retirada', taxa?: centavos (0 = a combinar), pagamento?: 'pix' | 'cartao' | 'dinheiro', troco? }
   */
  function montarMensagem(d) {
    var abertura = comLoja(d.abertura, d.loja);
    var n = d.itens.length;
    var linhas = ['*Pedido · ' + n + (n === 1 ? ' item' : ' itens') + '*', ''];
    for (var i = 0; i < n; i++) {
      var it = d.itens[i];
      if (it.kit) linhas.push((i + 1) + '. ' + '*' + (it.g > 1 ? it.g + 'x ' : '') + String(it.n).trim() + '* · ' + brl(it.total) + (it.desc ? '\n     ' + String(it.desc).trim() : ''));
      else linhas.push((i + 1) + '. ' + '*' + String(it.n).trim() + '* · ' + fmtQtd(it) + ' · ' + brl(it.total));
    }
    if (d.aviso) linhas.push('_' + d.aviso + '_');
    var sub0 = subtotal(d.itens);
    var desc = descontoDe(d, sub0);
    var sub = sub0 - desc;
    linhas.push('');
    linhas.push('- Subtotal: ' + brl(sub0));
    if (desc) linhas.push('- Cupom ' + d.cupom + ': -' + brl(desc));
    if (d.modo === 'retirada') { linhas.push('- Retirada na loja'); linhas.push('> *Total: ' + brl(sub) + '*'); }
    else if (d.gratis) { linhas.push('- Entrega: grátis'); linhas.push('> *Total: ' + brl(sub) + '*'); }
    else if (d.taxa > 0) { linhas.push('- Entrega: ' + brl(d.taxa)); linhas.push('> *Total: ' + brl(sub + d.taxa) + '*'); }
    else { linhas.push('- Entrega: a combinar'); linhas.push('> *Total: ' + brl(sub) + ' + entrega*'); }

    var partes = [abertura, '', linhas.join('\n'), ''];
    partes.push('*Cliente*');
    partes.push('- Nome: *' + String(d.nome || '').trim() + '*');
    if (String(d.telefone || '').trim()) partes.push('- WhatsApp: ' + fmtTelefone(d.telefone));
    if (d.modo !== 'retirada') partes.push('- Endereço: ' + String(d.endereco || '').trim());
    if (PAGAMENTOS[d.pagamento]) partes.push('- Pagamento: ' + PAGAMENTOS[d.pagamento] + (d.pagamento === 'dinheiro' && String(d.troco || '').trim() ? ' (troco para ' + String(d.troco).trim() + ')' : ''));
    if (String(d.obs || '').trim()) partes.push('- Observação: *' + String(d.obs).trim().replace(/\s*\n\s*/g, ' ') + '*');
    var o = normalizarOrigem(d.origem);
    if (o) partes.push('- _Cheguei pelo ' + ROTULO_ORIGEM[o] + '_');
    if (String(d.fechamento || '').trim()) {
      partes.push('');
      partes.push(String(d.fechamento).trim());
    }
    return partes.join('\n');
  }

  /** Valor no formato da API REST do Firestore. */
  function campoFs(v) {
    if (Array.isArray(v)) return { arrayValue: { values: v.map(campoFs) } };
    if (v && typeof v === 'object') {
      var f = {};
      Object.keys(v).forEach(function (k) { if (v[k] !== undefined) f[k] = campoFs(v[k]); });
      return { mapValue: { fields: f } };
    }
    if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
    return { stringValue: String(v == null ? '' : v) };
  }

  /**
   * Pedido para gravar na nuvem (a loja vê na hora, na tela Pedidos).
   * dados: { itens: [{ i, n, g, total }], nome, telefone, endereco, obs, origem }
   */
  /** Máximo de produtos diferentes num pedido (as regras da nuvem guardam até 40 linhas). */
  var LIMITE_ITENS = 40;
  /**
   * Linhas que o pedido ocupa: cada produto conta 1; um kit conta as partes dele (vira um produto por parte na loja).
   * linhasDe(chave) devolve quantas linhas aquela chave ocupa (padrão 1).
   */
  function linhasNoPedido(carrinho, linhasDe) {
    return Object.keys(carrinho || {}).reduce(function (s, k) { return s + (carrinho[k] ? Math.max(1, (linhasDe && linhasDe(k)) || 1) : 0); }, 0);
  }
  /** Ainda cabe esta chave no pedido? O que já está no pedido sempre cabe (só muda a quantidade). */
  function cabeNoPedido(carrinho, chave, linhasDe) {
    if (carrinho && carrinho[chave]) return true;
    var novo = Math.max(1, (linhasDe && linhasDe(chave)) || 1);
    return linhasNoPedido(carrinho, linhasDe) + novo <= LIMITE_ITENS;
  }

  function pedidoNuvem(d) {
    var itens = d.itens.slice(0, LIMITE_ITENS).map(function (it) {
      var x = { n: String(it.n).slice(0, 120), g: Math.round(it.g), t: Math.round(it.total) };
      if (it.i) x.i = String(it.i).slice(0, 64);
      if (it.ud) x.u = String(it.ud).slice(0, 40);
      return x;
    });
    var resumo = resumoEntrega(d);
    var obs = [resumo, String(d.obs || '').trim()].filter(Boolean).join('\n');
    var dados = {
      criado: new Date().toISOString(),
      nome: String(d.nome || '').trim().slice(0, 80),
      telefone: String(d.telefone || '').trim().slice(0, 30),
      endereco: (d.modo === 'retirada' ? 'Retirada na loja' : String(d.endereco || '').trim()).slice(0, 300),
      obs: obs.slice(0, 500),
      itens: itens,
      total: subtotal(d.itens) - descontoDe(d, subtotal(d.itens)),
      origem: normalizarOrigem(d.origem),
      situacao: 'novo',
    };
    // cliente com conta (opcional): o pedido leva o uid de quem está logado; as regras conferem que é o mesmo do login
    if (typeof d.uid === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(d.uid)) dados.uid = d.uid;
    return { fields: campoFs(dados).mapValue.fields };
  }

  // ---------- Orbitei: qual loja abrir e onde ler ----------
  /** A loja vem do link (?loja=jottav; o 404.html transforma orbitei.com.br/jottav nisso). */
  function lojaDoLink(busca) {
    var m = /[?&]loja=([a-z0-9-]{3,30})(?:&|$)/.exec(busca || '');
    return m ? m[1] : '';
  }
  /** Endereço do banco para a loja (vazio se o site ainda não tiver projeto ou a loja não vier no link). */
  function nuvemDaLoja(cfg, loja) {
    if (!cfg || !cfg.projeto || !cfg.chave || !loja) return null;
    var base = 'https://firestore.googleapis.com/v1/projects/' + cfg.projeto + '/databases/(default)/documents/lojas/' + loja + '/';
    var chave = '?key=' + cfg.chave;
    return {
      doc: function (caminho) { return base + caminho + chave; },
      // consulta (runQuery) nas coleções da loja
      consulta: base.slice(0, -1) + ':runQuery' + chave,
    };
  }

  // ---------- contador de visitas (só números: nada de quem é a pessoa) ----------
  var ORIGENS = ['bio', 'qr', 'zap', 'exp', 'busca', 'dir', 'out'];
  /** De onde a pessoa veio: ?de=bio|qr|zap|exp ou ?o=... no link; senão pelo site anterior. */
  function origemDaVisita(busca, ref) {
    var m = /[?&]de=([a-z]{2,5})(?:&|$)/.exec(busca || '');
    if (m && ORIGENS.indexOf(m[1]) >= 0) return m[1];
    // os links prontos da loja marcam com ?o=instagram|facebook|whatsapp|panfleto|placa
    var o = /[?&]o=([a-z]{4,9})(?:&|$)/.exec(busca || '');
    var deO = o && { instagram: 'bio', facebook: 'bio', whatsapp: 'zap', panfleto: 'qr', placa: 'qr' }[o[1]];
    if (deO) return deO;
    var r = String(ref || '').toLowerCase();
    if (!r) return 'dir';
    if (/instagram\.|facebook\.|fb\.|threads\.|tiktok\./.test(r)) return 'bio';
    if (/whatsapp\.|wa\.me/.test(r)) return 'zap';
    if (/google\.|bing\.|duckduckgo\./.test(r)) return 'busca';
    if (/github\.io\/orbitei\/explorar|orbitei\.github\.io\/explorar|orbitei\.com\.br\/explorar/.test(r)) return 'exp';
    if (/github\.io\/orbitei|orbitei\.github\.io|orbitei\.com\.br/.test(r)) return 'dir';
    return 'out';
  }
  /** Dia no horário de Brasília (AAAA-MM-DD), para somar as visitas por dia. */
  function diaBrasilia(agora) {
    var d = new Date((agora || Date.now()) - 3 * 3600000);
    return d.toISOString().slice(0, 10);
  }
  /** Gravação que soma 1 visita (e 1 na origem) no dia, sem ler nada antes. */
  function escritaVisita(projeto, loja, dia, origem) {
    var um = { integerValue: '1' };
    return { writes: [{ transform: {
      document: 'projects/' + projeto + '/databases/(default)/documents/lojas/' + loja + '/visitas/' + dia,
      fieldTransforms: [{ fieldPath: 'v', increment: um }, { fieldPath: origem, increment: um }],
    } }] };
  }

  // ---------- Pix copia e cola (mesmo cálculo do sistema) ----------
  function crc16(t) {
    var crc = 0xffff;
    for (var i = 0; i < t.length; i++) {
      crc ^= t.charCodeAt(i) << 8;
      for (var b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
    return ('0000' + crc.toString(16).toUpperCase()).slice(-4);
  }
  /** pix = { k: chave formatada, n: nome, c: cidade } (já em ASCII, vindos do sistema). */
  function pixCopiaECola(pix, valorCentavos, txid) {
    if (!pix || !pix.k || !pix.n || !pix.c || !(valorCentavos > 0)) return null;
    var f = function (id, v) { return id + ('0' + v.length).slice(-2) + v; };
    var tx = String(txid || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***';
    var corpo = f('00', '01') + f('26', f('00', 'br.gov.bcb.pix') + f('01', pix.k)) + f('52', '0000') + f('53', '986') +
      f('54', (valorCentavos / 100).toFixed(2)) + f('58', 'BR') + f('59', String(pix.n).slice(0, 25)) + f('60', String(pix.c).slice(0, 15)) + f('62', f('05', tx)) + '6304';
    return corpo + crc16(corpo);
  }

  // ---------- aberto / fechado ----------
  var DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  function minutos(h) { var m = /^(\d{2}):(\d{2})$/.exec(h || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null; }
  function fmtHora(h) { var m = /^(\d{2}):(\d{2})$/.exec(h || ''); return m ? Number(m[1]) + 'h' + (m[2] === '00' ? '' : m[2]) : h; }
  /** horarios: 7 dias (domingo = 0), cada um [abre, fecha] ou null. Devolve { aberto, texto } ou null sem horários. */
  function statusHorario(horarios, agora) {
    if (!Array.isArray(horarios) || horarios.length !== 7) return null;
    var d = agora.getDay();
    var min = agora.getHours() * 60 + agora.getMinutes();
    var hoje = horarios[d];
    if (hoje && minutos(hoje[0]) <= min && min < minutos(hoje[1])) return { aberto: true, texto: 'Aberto agora · fecha às ' + fmtHora(hoje[1]) };
    if (hoje && min < minutos(hoje[0])) return { aberto: false, texto: 'Fechado · abre às ' + fmtHora(hoje[0]) };
    for (var k = 1; k <= 7; k++) {
      var h = horarios[(d + k) % 7];
      if (h) return { aberto: false, texto: 'Fechado · abre ' + (k === 1 ? 'amanhã' : DIAS[(d + k) % 7]) + ' às ' + fmtHora(h[0]) };
    }
    return { aberto: false, texto: 'Fechado no momento' };
  }

  // ---------- modo restaurante ----------
  /** horário "HH:MM" (como o sistema publica). Outra coisa = null. */
  function hm(h) { var m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(h || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null; }
  /** Dia válido: [abre, fecha] com as duas horas certas e diferentes. Fecha antes de abrir = vira a noite (18h às 2h). */
  function janela(x) { if (!Array.isArray(x)) return null; var a = hm(x[0]), f = hm(x[1]); return a == null || f == null || a === f ? null : { a: a, f: f, noite: f < a, fecha: x[1], abre: x[0] }; }
  /**
   * Aberto ou fechado agora, em texto curto para o topo do cardápio ("Aberto até 23h").
   * horarios: 7 dias (domingo = 0), cada um [abre, fecha] ou null. Sem horários (ou nenhum dia válido) = null: a tela esconde o status.
   * Entende horário que passa da meia-noite (sexta 18h às 2h vale até 2h de sábado).
   */
  function statusRestaurante(horarios, agora) {
    if (!Array.isArray(horarios) || horarios.length !== 7) return null;
    var js = horarios.map(janela);
    if (!js.some(Boolean)) return null;
    var d = agora.getDay(), min = agora.getHours() * 60 + agora.getMinutes();
    var ontem = js[(d + 6) % 7], hoje = js[d];
    if (ontem && ontem.noite && min < ontem.f) return { aberto: true, texto: 'Aberto até ' + fmtHora(ontem.fecha) };
    if (hoje && min >= hoje.a && (hoje.noite || min < hoje.f)) return { aberto: true, texto: 'Aberto até ' + fmtHora(hoje.fecha) };
    if (hoje && min < hoje.a) return { aberto: false, texto: 'Fechado · abre às ' + fmtHora(hoje.abre) };
    for (var k = 1; k <= 7; k++) {
      var x = js[(d + k) % 7];
      if (x) return { aberto: false, texto: 'Fechado · abre ' + (k === 1 ? 'amanhã' : k === 7 ? (DIAS[d] === 'sábado' || DIAS[d] === 'domingo' ? 'no próximo ' : 'na próxima ') + DIAS[d] : DIAS[(d + k) % 7]) + ' às ' + fmtHora(x.abre) };
    }
    return null;
  }

  function corRgb(hex) { var m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return null; var n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function rgbHex(c) { return '#' + c.map(function (v) { var x = Math.max(0, Math.min(255, Math.round(v))).toString(16); return x.length < 2 ? '0' + x : x; }).join('').toUpperCase(); }
  function misturar(a, b, t) { var x = corRgb(a), y = corRgb(b); return rgbHex(x.map(function (v, i) { return v + (y[i] - v) * t; })); }
  function luminancia(hex) {
    var c = corRgb(hex); if (!c) return 0;
    var a = c.map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
  }
  /** Contraste WCAG entre duas cores (1 a 21). */
  function contraste(a, b) { var x = luminancia(a), y = luminancia(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  /** A cor mais parecida com `cor` que tem pelo menos `alvo` de contraste com `fundo` (escurece ou clareia aos poucos). */
  function ajustarContraste(cor, fundo, alvo) {
    if (contraste(cor, fundo) >= alvo) return cor;
    var rumo = luminancia(fundo) > 0.18 ? '#000000' : '#FFFFFF';
    for (var t = 0.05; t <= 1.0001; t += 0.05) { var c = misturar(cor, rumo, t); if (contraste(c, fundo) >= alvo) return c; }
    return rumo;
  }
  /** Texto por cima de uma cor cheia: o claro ou o escuro do tema, o que contrastar mais. */
  function textoSobre(fundo, claro, escuro) { return contraste(fundo, claro) >= contraste(fundo, escuro) ? claro : escuro; }
  /** Fundo cheio com texto legível (AA): se nenhum dos dois textos passar, a cor do fundo é escurecida/clareada. */
  function cheio(cor, claro, escuro) {
    var t = textoSobre(cor, claro, escuro), c = cor;
    for (var i = 0; i < 20 && contraste(c, t) < 4.5; i++) c = misturar(c, t === claro ? '#000000' : '#FFFFFF', 0.06);
    return { cor: c, texto: t };
  }

  /**
   * Cores do modo restaurante a partir do par da loja (p = primária, d = secundária, f = papel, k = escuro).
   * Escuro: fundo escuro, destaque na primária e botões na secundária. Claro: o contrário.
   * Todo texto sai com contraste AA (4,5) sobre o fundo em que aparece.
   */
  function temaRestaurante(cores, tema) {
    cores = cores || {};
    var p = corRgb(cores.p) ? rgbHex(corRgb(cores.p)) : '#C8231C';
    var d = corRgb(cores.d) ? rgbHex(corRgb(cores.d)) : '#F3B229';
    var papel = corRgb(cores.f) && luminancia(cores.f) > 0.72 ? rgbHex(corRgb(cores.f)) : '#F6EEDD';
    var noite = corRgb(cores.k) && luminancia(cores.k) < 0.03 ? rgbHex(corRgb(cores.k)) : misturar(p, '#000000', 0.86);
    var escuro = tema !== 'claro';
    var bg = escuro ? noite : papel;
    // no escuro, as superfícies puxam um pouco da primária (fica quente, não cinza)
    var sup = escuro ? misturar(misturar(bg, p, 0.08), '#FFFFFF', 0.05) : misturar(bg, '#FFFFFF', 0.8);
    var sup2 = escuro ? misturar(misturar(bg, p, 0.12), '#FFFFFF', 0.11) : misturar(bg, '#000000', 0.08);
    var linha = escuro ? misturar(misturar(bg, p, 0.1), '#FFFFFF', 0.17) : misturar(bg, '#000000', 0.14);
    // tema pronto: uma cor forte só, e o resto em preto, branco e cinza neutro
    var forte = cores.u && corRgb(cores.s) ? rgbHex(corRgb(cores.s)) : '';
    if (forte) {
      noite = corRgb(cores.k) ? rgbHex(corRgb(cores.k)) : '#121212';
      papel = corRgb(cores.f) ? rgbHex(corRgb(cores.f)) : '#FFFFFF';
      bg = escuro ? noite : papel;
      sup = escuro ? misturar(bg, '#FFFFFF', 0.055) : '#FFFFFF';
      sup2 = escuro ? misturar(bg, '#FFFFFF', 0.11) : misturar(bg, '#000000', 0.05);
      linha = escuro ? misturar(bg, '#FFFFFF', 0.17) : misturar(bg, '#000000', 0.11);
    }
    var tinta = escuro ? papel : noite;
    var tintaClara = papel, tintaEscura = noite;
    // o texto também aparece nos cartões e nas bolinhas (sup2): confere contra a superfície mais difícil
    var texto = ajustarContraste(tinta, sup2, 7);
    var texto2 = ajustarContraste(misturar(texto, bg, 0.32), sup2, 4.5);
    var acao = cheio(escuro ? d : p, tintaClara, tintaEscura);
    // regra 60-30-10: o destaque grande (banner, fidelidade) é sempre a cor principal; a outra cor fica só nos detalhes (selo e botão do banner)
    var dest = cheio(p, tintaClara, tintaEscura);
    var selo = escuro ? acao : cheio(d, tintaClara, tintaEscura);
    var ok = ajustarContraste(escuro ? '#6CCB8F' : '#2F7D4F', sup2, 4.5);
    var fechado = ajustarContraste(escuro ? '#FF8A7A' : '#A3261A', sup2, 4.5);
    var faixa = cheio(p, tintaClara, tintaEscura);
    if (forte) {
      dest = cheio(forte, '#FFFFFF', noite);
      var pretoNoDest = dest.texto === noite;
      selo = pretoNoDest ? { cor: noite, texto: '#FFFFFF' } : { cor: '#FFFFFF', texto: noite };
      // cor clara (mostarda) some no fundo claro: aí o botão é preto
      acao = contraste(dest.cor, bg) >= 3 ? dest : { cor: noite, texto: '#FFFFFF' };
      faixa = cores.u === 2 ? { cor: noite, texto: '#FFFFFF' } : dest;
    }
    return {
      escuro: escuro,
      chapado: !!forte,
      v: {
        '--r-bg': bg, '--r-sup': sup, '--r-sup2': sup2, '--r-linha': linha,
        '--r-texto': texto, '--r-texto2': texto2,
        '--r-acao': acao.cor, '--r-acao-t': acao.texto,
        '--r-dest': dest.cor, '--r-dest-t': dest.texto,
        // selo e botão dentro do destaque: a outra cor do par
        '--r-selo': selo.cor, '--r-selo-t': selo.texto,
        '--r-faixa': faixa.cor, '--r-papel': papel,
        '--r-ok': ok, '--r-fechado': fechado,
        // cor de link/preço sobre o fundo (texto colorido)
        '--r-acao-tx': ajustarContraste(acao.cor, sup2, 4.5),
      },
    };
  }


  // ---------- conta do comprador (opcional) ----------
  /** Valor da API REST do Firestore -> JS (o contrário de campoFs). */
  function lerFs(v) {
    if (!v || typeof v !== 'object') return null;
    if ('stringValue' in v) return v.stringValue;
    if ('integerValue' in v) return Number(v.integerValue);
    if ('doubleValue' in v) return Number(v.doubleValue);
    if ('booleanValue' in v) return !!v.booleanValue;
    if ('nullValue' in v) return null;
    if ('timestampValue' in v) return v.timestampValue;
    if ('arrayValue' in v) return ((v.arrayValue && v.arrayValue.values) || []).map(lerFs);
    if ('mapValue' in v) return docFs(v.mapValue);
    return null;
  }
  /** { fields } -> objeto comum. */
  function docFs(d) {
    var o = {};
    var f = (d && d.fields) || {};
    Object.keys(f).forEach(function (k) { o[k] = lerFs(f[k]); });
    return o;
  }
  var txt = function (v, max) { return typeof v === 'string' ? v.trim().slice(0, max) : ''; };
  /** Perfil do comprador nesta loja (lojas/{loja}/compradores/{uid}): só nome, telefone, endereço e quando criou. */
  function perfilComprador(p) {
    p = p || {};
    return { nome: txt(p.nome, 80), telefone: txt(p.telefone, 30), endereco: txt(p.endereco, 300), criado: txt(p.criado, 40) || new Date().toISOString() };
  }
  function perfilNuvem(p) { return { fields: campoFs(perfilComprador(p)).mapValue.fields }; }
  /** Consulta dos pedidos de um comprador (as regras só deixam ler com where uid == o próprio uid). */
  function consultaPedidos(uid) {
    return { structuredQuery: { from: [{ collectionId: 'pedidos' }], where: { fieldFilter: { field: { fieldPath: 'uid' }, op: 'EQUAL', value: { stringValue: String(uid) } } }, limit: 300 } };
  }
  /** Resposta do runQuery -> pedidos { id, criado, itens, total, situacao }, do mais novo para o mais velho. */
  function pedidosDaConsulta(resp) {
    var out = [];
    (Array.isArray(resp) ? resp : []).forEach(function (r) {
      if (!r || !r.document) return;
      var o = docFs(r.document);
      var itens = (Array.isArray(o.itens) ? o.itens : []).filter(function (x) { return x && typeof x.n === 'string' && x.g > 0; })
        .map(function (x) { var y = { n: x.n, g: x.g, t: Math.round(Number(x.t) || 0) }; if (x.i) y.i = String(x.i); if (x.u) y.u = String(x.u); return y; });
      if (!itens.length) return;
      out.push({ id: String(r.document.name || '').split('/').pop(), criado: txt(o.criado, 40), itens: itens, total: Math.round(Number(o.total) || 0), situacao: SITUACOES[o.situacao] ? o.situacao : 'novo' });
    });
    return out.sort(function (a, b) { return a.criado < b.criado ? 1 : a.criado > b.criado ? -1 : 0; });
  }
  var SITUACOES = { novo: 'Recebido', separando: 'Em preparo', pronto: 'Pronto', entregue: 'Entregue', cancelado: 'Cancelado' };
  /** "2026-12-10T17:05:00Z" -> "10/12/2026 às 14h05" (hora do aparelho). */
  function fmtDataHora(iso) {
    var d = new Date(iso); if (isNaN(d.getTime())) return '';
    var p2 = function (n) { return String(n).padStart(2, '0'); };
    return p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + '/' + d.getFullYear() + ' às ' + d.getHours() + 'h' + p2(d.getMinutes());
  }
  /** Resumo dos itens numa linha: "X-Burguer, 2 × Coca lata e mais 3". */
  function resumoItens(itens, max) {
    max = max || 3;
    var nomes = itens.slice(0, max).map(function (x) { return x.u ? (x.g > 1 ? x.g + ' × ' : '') + x.n : x.n + ' ' + fmtGramas(x.g); });
    var resto = itens.length - max;
    return nomes.join(', ') + (resto > 0 ? ' e mais ' + resto : '');
  }
  /**
   * Cartão fidelidade do comprador (só leitura): conta os pedidos ENTREGUES dele nesta loja
   * (com total a partir do mínimo, quando a loja pede). fid = { n: compras, m: mínimo em centavos, p: prêmio }.
   * Devolve null sem cartão; senão { conta, marcados (no cartão atual), n, ganhos (cartões completos), faltam }.
   */
  function carimbos(pedidos, fid) {
    if (!fid || !(fid.n > 0)) return null;
    var n = Math.round(fid.n), m = fid.m > 0 ? fid.m : 0;
    var conta = (pedidos || []).filter(function (p) { return p && p.situacao === 'entregue' && (p.total || 0) >= m; }).length;
    var marcados = conta % n;
    return { conta: conta, n: n, marcados: marcados, ganhos: Math.floor(conta / n), faltam: n - marcados };
  }
  /**
   * "Pedir de novo": itens de um pedido antigo -> carrinho do catálogo de hoje.
   * achar(id) devolve o produto de hoje ({ chave, porUn, min }) ou null se saiu do catálogo.
   * Itens repetidos (partes de kit) somam; quem saiu do catálogo ou mudou de jeito de vender fica em faltaram.
   */
  function pedirDeNovo(itens, achar) {
    var carrinho = {}, faltaram = [];
    (itens || []).forEach(function (x) {
      var it = x && x.i ? achar(x.i) : null;
      // vendido por unidade hoje e por peso no pedido (ou o contrário): não dá para adivinhar a quantidade
      if (!it || !!it.porUn !== !!x.u) { if (x && faltaram.indexOf(x.n) < 0) faltaram.push(x.n); return; }
      if (!carrinho[it.chave] && Object.keys(carrinho).length >= LIMITE_ITENS) { faltaram.push(x.n); return; }
      var q = (carrinho[it.chave] || 0) + Math.round(x.g);
      carrinho[it.chave] = it.porUn ? Math.min(99, q) : Math.max(it.min || 0, q);
    });
    return { carrinho: carrinho, faltaram: faltaram };
  }
  /** Erro do login (código do Firebase Auth) em português simples, para o cliente da loja. '' = não mostrar nada. */
  function erroLogin(code) {
    switch (String(code || '')) {
      case 'auth/invalid-credential': case 'auth/wrong-password': case 'auth/user-not-found': case 'auth/invalid-login-credentials':
        return 'E-mail ou senha não conferem. Confira e tente de novo, ou crie uma senha nova em "Esqueci a senha".';
      case 'auth/invalid-email': return 'Esse e-mail não parece certo. Confira se tem @ e o final (ex.: .com).';
      case 'auth/email-already-in-use': return 'Esse e-mail já tem conta. Toque em "Entrar" ou crie uma senha nova em "Esqueci a senha".';
      case 'auth/weak-password': return 'A senha precisa de pelo menos 8 caracteres.';
      case 'auth/too-many-requests': return 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.';
      case 'auth/network-request-failed': case 'carregar': return 'Sem conexão com a internet. Confira e tente de novo.';
      case 'auth/user-disabled': return 'Esta conta foi desativada.';
      case 'auth/account-exists-with-different-credential': return 'Esse e-mail já entra de outro jeito. Tente com o Google ou com e-mail e senha.';
      case 'auth/popup-closed-by-user': case 'auth/cancelled-popup-request': case 'auth/user-cancelled': return '';
      default: return 'Não foi possível entrar agora. Tente de novo em instantes.';
    }
  }
  /** Conferência antes de enviar o formulário de entrar/criar/esqueci. Devolve { email, senha } com '' no que está certo. */
  function conferirLogin(email, senha, modo) {
    var e = String(email || '').trim();
    var eErro = !e ? 'Escreva o seu e-mail.' : /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) ? '' : erroLogin('auth/invalid-email');
    var sErro = modo === 'esqueci' ? '' : !senha ? 'Escreva a sua senha.' : modo === 'criar' && String(senha).length < 8 ? erroLogin('auth/weak-password') : '';
    return { email: eErro, senha: sErro };
  }
  /** Lembra neste aparelho que há conta logada nesta loja (para carregar o login só de quem usa). */
  function chaveConta(loja) { return 'cardapio-conta-' + String(loja || ''); }

  function urlWhatsapp(numero, texto) {
    // wa.me troca os emojis por "\uFFFD" no redirecionamento; o endereço completo entrega o texto inteiro
    return 'https://api.whatsapp.com/send?phone=' + String(numero).replace(/\D/g, '') + '&text=' + encodeURIComponent(texto);
  }

  var lib = {
    brl: brl,
    fmtGramas: fmtGramas,
    fmtQtd: fmtQtd,
    fmtTelefone: fmtTelefone,
    precoItem: precoItem,
    ratearKit: ratearKit,
    parseGramas: parseGramas,
    subtotal: subtotal,
    normalizarOrigem: normalizarOrigem,
    montarMensagem: montarMensagem,
    comLoja: comLoja,
    situacaoCatalogo: situacaoCatalogo,
    lerPublico: lerPublico,
    versaoPublica: versaoPublica,
    etapasDoPedido: etapasDoPedido,
    lerAndamento: lerAndamento,
    cartaoDaLoja: cartaoDaLoja,
    dentroDeApp: dentroDeApp,
    mudancasDoPedido: mudancasDoPedido,
    lerFoto: lerFoto,
    urlWhatsapp: urlWhatsapp,
    pedidoNuvem: pedidoNuvem,
    LIMITE_ITENS: LIMITE_ITENS,
    linhasNoPedido: linhasNoPedido,
    cabeNoPedido: cabeNoPedido,
    lojaDoLink: lojaDoLink,
    nuvemDaLoja: nuvemDaLoja,
    ORIGENS: ORIGENS, origemDaVisita: origemDaVisita, diaBrasilia: diaBrasilia, escritaVisita: escritaVisita,
    resumoEntrega: resumoEntrega,
    avaliarCupom: avaliarCupom,
    descontoPct: descontoPct,
    limparCodigo: limparCodigo,
    resumoCodigo: resumoCodigo,
    pixCopiaECola: pixCopiaECola,
    statusHorario: statusHorario,
    fmtHora: fmtHora,
    statusRestaurante: statusRestaurante,
    temaRestaurante: temaRestaurante,
    contraste: contraste,
    textoSobre: textoSobre,
    ajustarContraste: ajustarContraste,
    PAGAMENTOS: PAGAMENTOS,
    ROTULO_ORIGEM: ROTULO_ORIGEM,
    lerFs: lerFs,
    docFs: docFs,
    perfilComprador: perfilComprador,
    perfilNuvem: perfilNuvem,
    consultaPedidos: consultaPedidos,
    pedidosDaConsulta: pedidosDaConsulta,
    SITUACOES: SITUACOES,
    fmtDataHora: fmtDataHora,
    resumoItens: resumoItens,
    carimbos: carimbos,
    pedirDeNovo: pedirDeNovo,
    chaveConta: chaveConta,
    erroLogin: erroLogin,
    conferirLogin: conferirLogin,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = lib;
  else root.CardapioLib = lib;
})(typeof window !== 'undefined' ? window : this);
