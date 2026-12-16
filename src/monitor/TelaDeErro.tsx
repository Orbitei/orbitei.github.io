import { Component, type ReactNode } from 'react';
import { reportar } from './erros';
import { ehVersaoVelha, recarregarUmaVez } from '../ui/lazyNovo';

/** Se uma tela quebrar, mostra um aviso com "Recarregar" em vez da página branca, e manda o erro para o painel. */
export class TelaDeErro extends Component<{ children: ReactNode }, { erro: boolean }> {
  state = { erro: false };
  static getDerivedStateFromError() {
    return { erro: true };
  }
  componentDidCatch(e: unknown) {
    // versão nova publicada: recarrega sozinho em vez de mostrar o erro (e não avisa como erro)
    if (ehVersaoVelha(e) && recarregarUmaVez()) return;
    reportar(e, { tela: location.hash.split('?')[0] || '#/' });
  }
  render() {
    if (!this.state.erro) return this.props.children;
    return (
      <div className="page narrow" role="alert">
        <div className="card">
          <h1>Algo deu errado nesta tela</h1>
          <p>O erro já foi avisado para a equipe Orbitei. Seus dados estão guardados. Recarregue para continuar.</p>
          <p>
            <button type="button" className="btn btn-primary" onClick={() => location.reload()}>
              Recarregar
            </button>
          </p>
        </div>
      </div>
    );
  }
}
