/* Avisa erros do catálogo e da página da loja ao painel de erros do Orbitei (Sentry, plano grátis).
   Sem biblioteca: manda um envelope pequeno direto. Sem dados pessoais (e-mail, telefone, CPF/CNPJ e códigos saem trocados).
   No máximo 5 erros por página aberta. Não roda em localhost. */
(function () {
  var DSN = { chave: '119cd8db2847985bc9ba7a9f916c097e', host: 'o4512605170630656.ingest.us.sentry.io', projeto: '4512606581751808' };
  if (/^(localhost|127\.|\[::1\])/.test(location.hostname)) return;
  var enviados = 0;
  var TROCAS = [
    [/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]'],
    [/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, '[cpf]'],
    [/\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g, '[cnpj]'],
    [/(\+?55\s?)?\(?\d{2}\)?\s?9?\d{4}[-\s]?\d{4}\b/g, '[telefone]'],
    [/([?&](oobCode|apiKey|key|token|c)=)[^&#\s]+/gi, '$1[x]']
  ];
  function limpar(t) { t = String(t || ''); TROCAS.forEach(function (x) { t = t.replace(x[0], x[1]); }); return t.slice(0, 4000); }
  function id() { var s = ''; for (var i = 0; i < 32; i++) s += Math.floor(Math.random() * 16).toString(16); return s; }
  function mandar(tipo, msg, pilha) {
    if (enviados++ >= 5) return;
    try {
      var ev = id();
      var loja = (/[?&]loja=([a-z0-9-]{3,30})/.exec(location.search) || [])[1] || '';
      var corpo = {
        event_id: ev, timestamp: Date.now() / 1000, platform: 'javascript', level: 'error', environment: 'site',
        tags: { parte: /\/loja\//.test(location.pathname) ? 'pagina-da-loja' : 'catalogo', loja: loja },
        exception: { values: [{ type: limpar(tipo || 'Error'), value: limpar(msg) }] },
        extra: { pilha: limpar(pilha) },
        request: { url: limpar(location.origin + location.pathname + location.search) },
        contexts: { browser: { name: limpar(navigator.userAgent).slice(0, 200) } }
      };
      var env = JSON.stringify({ event_id: ev, sent_at: new Date().toISOString() }) + '\n' + JSON.stringify({ type: 'event' }) + '\n' + JSON.stringify(corpo);
      fetch('https://' + DSN.host + '/api/' + DSN.projeto + '/envelope/?sentry_key=' + DSN.chave + '&sentry_version=7', { method: 'POST', body: env, keepalive: true, mode: 'no-cors' }).catch(function () {});
    } catch (e) { /* nunca quebra a página por causa do aviso */ }
  }
  window.addEventListener('error', function (e) {
    if (!e.error && /Script error/i.test(e.message || '')) return;
    var er = e.error || {};
    mandar(er.name, er.message || e.message, er.stack || (e.filename + ':' + e.lineno));
  });
  window.addEventListener('unhandledrejection', function (e) {
    var r = e.reason || {};
    if (r.name === 'AbortError' || /Failed to fetch|NetworkError|Load failed/i.test(r.message || '')) return;
    mandar(r.name || 'Promessa', r.message || String(r), r.stack || '');
  });
  window.OrbiteiErro = function (er) { er = er || {}; mandar(er.name, er.message || String(er), er.stack || ''); };
})();
