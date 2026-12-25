import { useEffect, useState } from 'react';
import type { Vitrine } from '../types';
import { useNuvem } from '../nuvem/NuvemProvider';
import { MENSAGEM_PADRAO, MENSAGEM_PADRAO_LOJA, mensagemPronta } from '../core/divulga';
import { slug } from '../core/normalize';
import { useFeedback } from '../ui/feedback';
import { arteDivulgacao } from '../ui/foto';
import { Button, Field, downloadBlob } from '../ui/ui';

/** Mandar o link do catálogo junto com uma arte e uma mensagem, num toque. */
export function Divulgar({ v, set, loja, link, restaurante }: { v: Vitrine; set: (p: Partial<Vitrine>) => void; loja: string; link: string; restaurante: boolean }) {
  const { servico, fase } = useNuvem();
  const { toast } = useFeedback();
  const ligado = fase === 'conectado' && !!servico;
  const nome = v.divulga?.foto;
  const texto = v.divulga?.texto ?? '';
  const [ver, setVer] = useState({ nome: '', dados: '' });
  const [gravando, setGravando] = useState(false);
  useEffect(() => {
    if (!nome || !ligado || ver.nome === nome) return;
    let vivo = true;
    servico!.lerFotoGrande(nome).then((dados) => vivo && setVer({ nome, dados }), () => undefined);
    return () => {
      vivo = false;
    };
  }, [nome, ligado, servico, ver.nome]);
  const arte = nome && ver.nome === nome ? ver.dados : '';
  const pronta = mensagemPronta(texto, loja, link, restaurante);
  const mudar = (p: Partial<NonNullable<Vitrine['divulga']>>) => set({ divulga: { ...v.divulga, ...p } });

  // pronto antes do toque: o celular só deixa compartilhar na hora do clique
  const arquivo = () => {
    const b = atob(arte.split(',')[1]);
    return new File([Uint8Array.from(b, (c) => c.charCodeAt(0))], `${slug(loja) || 'loja'}.jpg`, { type: 'image/jpeg' });
  };
  async function escolher(f: File) {
    if (!ligado) return toast('Entre na sua conta para guardar a arte.', 'erro');
    setGravando(true);
    try {
      const dados = await arteDivulgacao(f);
      const novo = await servico!.salvarFotoGrande(dados);
      setVer({ nome: novo, dados });
      mudar({ foto: novo });
    } catch {
      toast('Não consegui guardar esta arte. Use uma imagem JPG ou PNG e confira a internet.', 'erro');
    } finally {
      setGravando(false);
    }
  }
  async function copiar(): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(pronta);
      return true;
    } catch {
      return false;
    }
  }
  async function compartilhar() {
    const files = arte ? [arquivo()] : [];
    // alguns aparelhos mandam só a arte e descartam o texto: a mensagem já fica copiada para colar
    const copiou = copiar();
    try {
      if (files.length ? navigator.canShare?.({ files }) : !!navigator.share) {
        await navigator.share(files.length ? { files, text: pronta } : { text: pronta });
        if (files.length && (await copiou)) toast('Se a mensagem não foi junto, é só colar: ela já está copiada.');
        return;
      }
      files.forEach((f) => downloadBlob(f, f.name, f.type));
      const ok = await copiou;
      toast(files.length ? (ok ? 'Arte baixada e mensagem copiada. Anexe a arte na conversa e cole a mensagem.' : 'Arte baixada. Copie a mensagem e cole na conversa.') : ok ? 'Mensagem copiada. Cole na conversa.' : 'Não consegui copiar. Selecione a mensagem e copie à mão.', ok || files.length ? undefined : 'erro');
    } catch (e) {
      if ((e as { name?: string })?.name !== 'AbortError') toast('Não consegui compartilhar. Use “Copiar mensagem” e “Baixar arte”.', 'erro');
    }
  }
  return (
    <section className="card">
      <h2>Divulgar com arte</h2>
      <p className="muted small">Guarde uma arte e uma mensagem uma vez. Depois é só tocar em Compartilhar: vão a arte, a mensagem e o link juntos.</p>
      <div className="dv">
        <div className="dv-arte">
          {arte ? <img src={arte} alt="Arte de divulgação" /> : <span aria-hidden="true">{nome ? 'Carregando…' : 'Sem arte'}</span>}
          <div className="row-gap wrap">
            <label className="btn btn-secondary">
              {gravando ? 'Guardando…' : nome ? 'Trocar arte' : 'Pôr arte'}
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                disabled={gravando}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) void escolher(f);
                }}
              />
            </label>
            {nome && (
              <Button variant="ghost" onClick={() => mudar({ foto: undefined })}>
                Tirar
              </Button>
            )}
          </div>
        </div>
        <div className="dv-texto">
          <Field label="Mensagem" hint="{loja} vira o nome da loja e {link} vira o link do catálogo.">
            {(id) => <textarea id={id} rows={4} maxLength={600} value={texto} placeholder={restaurante ? MENSAGEM_PADRAO : MENSAGEM_PADRAO_LOJA} onChange={(e) => mudar({ texto: e.target.value })} />}
          </Field>
          <div className="dv-pronta">
            <small className="muted">O cliente recebe:</small>
            <p>{pronta}</p>
          </div>
        </div>
      </div>
      <div className="row-gap wrap">
        <Button icon="send" onClick={() => void compartilhar()} disabled={gravando || (!!nome && !arte)}>
          Compartilhar
        </Button>
        <Button variant="secondary" icon="copy" onClick={() => void copiar().then((ok) => toast(ok ? 'Mensagem copiada.' : 'Não consegui copiar. Selecione a mensagem e copie à mão.', ok ? undefined : 'erro'))}>
          Copiar mensagem
        </Button>
        {arte && (
          <Button variant="secondary" icon="download" onClick={() => { const f = arquivo(); downloadBlob(f, f.name, f.type); }}>
            Baixar arte
          </Button>
        )}
      </div>
    </section>
  );
}
