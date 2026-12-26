import { useEffect, useState } from 'react';
import { Button } from '../ui/ui';

const arquivo = (html: string) => html.match(/assets\/index-[\w-]+\.js/)?.[0] ?? '';

/** Avisa quando o site tem versão nova e esta aba ainda está na antiga. Nunca recarrega sozinho (pode haver venda aberta). */
export function AvisoVersao() {
  const [nova, setNova] = useState(false);
  useEffect(() => {
    if (!import.meta.env.PROD) return;
    const minha = [...document.scripts].map((s) => arquivo(s.src)).find(Boolean);
    if (!minha) return;
    let ultima = 0;
    const ver = () => {
      if (document.visibilityState !== 'visible' || Date.now() - ultima < 60_000) return;
      ultima = Date.now();
      fetch('./index.html', { cache: 'no-store' })
        .then((r) => (r.ok ? r.text() : ''))
        .then((t) => {
          const la = arquivo(t);
          if (la && la !== minha) setNova(true);
        })
        .catch(() => undefined);
    };
    ver();
    const t = window.setInterval(ver, 10 * 60_000);
    document.addEventListener('visibilitychange', ver);
    return () => {
      window.clearInterval(t);
      document.removeEventListener('visibilitychange', ver);
    };
  }, []);
  if (!nova) return null;
  return (
    <div className="aviso-versao" role="status">
      <span>Tem versão nova do sistema.</span>
      <Button onClick={() => window.location.reload()}>Atualizar</Button>
      <button type="button" className="link-btn" onClick={() => setNova(false)}>
        Depois
      </button>
    </div>
  );
}
