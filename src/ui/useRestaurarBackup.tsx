import { plural } from '../core/plural';
import { useApp } from '../state/store';
import { useFeedback } from './feedback';
import { lojaEmBranco } from '../core/lojaVazia';
import { lerBackup } from '../core/backup';

/** Pergunta e restaura um backup .txt (usado no Início e em Salvar em Excel). Devolve true se restaurou. */
export function useRestaurarBackup() {
  const { state, act } = useApp();
  const { toast, confirm } = useFeedback();
  const n = state.lista.produtos.length;
  return async function restaurarTexto(texto: string): Promise<boolean> {
    const r = lerBackup(texto, state);
    if (!r.ok) {
      toast(r.motivo, 'erro');
      return false;
    }
    const quando = r.geradoEm ? new Date(r.geradoEm).toLocaleString('pt-BR') : 'data desconhecida';
    const ok = await confirm({
      titulo: 'Restaurar este backup?',
      perigo: n > 0,
      confirmar: 'Restaurar backup',
      mensagem: (
        <>
          <p>
            Backup de <strong>{quando}</strong>: lista “{r.lista.nome}” com <strong>{r.lista.produtos.length}</strong> produto{r.lista.produtos.length === 1 ? '' : 's'}.
          </p>
          <p>
            {n > 0 ? <>Isto <strong>substitui</strong> a lista atual ({n} produto{n === 1 ? '' : 's'}), os dados da loja, custos, estoque, taxas e margens. <strong>Vendas, clientes, contas e caixas feitos depois da cópia continuam.</strong> Baixe um backup de agora antes, se quiser poder voltar.</> : 'Produtos, dados da loja, custos, taxas e margens serão carregados.'}
          </p>
          {r.ignorados > 0 && <p className="muted">{r.ignorados} {plural(r.ignorados, 'item incompleto do arquivo será ignorado', 'itens incompletos do arquivo serão ignorados')}.</p>}
        </>
      ),
    });
    if (!ok) return false;
    act.restaurarBackup(r.lista, r.loja, r.config);
    toast('Backup restaurado. Confira o estoque: ele voltou ao que era na cópia.');
    return true;
  };
}

/** Volta só o cadastro da loja (nome, logo, contatos, cores, página). Produtos, preços, custos e vendas ficam como estão. */
export function useRestaurarLoja() {
  const { state, act } = useApp();
  const { toast, confirm } = useFeedback();
  return async function restaurarLoja(texto: string): Promise<boolean> {
    const r = lerBackup(texto, state);
    if (!r.ok) {
      toast(r.motivo, 'erro');
      return false;
    }
    if (lojaEmBranco(r.loja)) {
      toast('Nesta cópia os dados da loja também estão em branco. Tente outra.', 'erro');
      return false;
    }
    const l = r.loja;
    const tem = (v: unknown) => (v ? 'sim' : 'não');
    const ok = await confirm({
      titulo: 'Voltar só os dados da loja?',
      perigo: !lojaEmBranco(state.loja),
      confirmar: 'Voltar dados da loja',
      mensagem: (
        <>
          <p>
            Cópia de <strong>{r.geradoEm ? new Date(r.geradoEm).toLocaleString('pt-BR') : 'data desconhecida'}</strong>: <strong>{l.nomeFantasia}</strong>. Logo: {tem(l.logo)}. WhatsApp: {tem(l.vitrine?.whatsapp || l.telefone)}. Instagram: {tem(l.vitrine?.instagram)}. Endereço: {tem(l.endereco)}.
          </p>
          <p>
            Troca o cadastro e o visual da página pelos da cópia. <strong>Produtos, fotos, preços, custos, estoque e vendas não mudam.</strong>
          </p>
        </>
      ),
    });
    if (!ok) return false;
    // campos que a cópia não tem saem também: fica igual ao que era
    act.loja({ ...l, vitrine: l.vitrine });
    toast('Dados da loja de volta. Confira em Minha loja e Página da loja.');
    return true;
  };
}
