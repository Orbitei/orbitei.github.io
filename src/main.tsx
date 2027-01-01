import { AvisoVersao } from './components/AvisoVersao';
import { recarregarUmaVez } from './ui/lazyNovo';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import '@fontsource-variable/fraunces';
import '@fontsource-variable/dm-sans';
import '@fontsource/poppins/300.css';
import '@fontsource/poppins/400.css';
import '@fontsource/poppins/500.css';
import '@fontsource/poppins/600.css';
import '@fontsource/poppins/700.css';
import '@fontsource/kanit/700.css';
import './components/temasPainel.css';
import './styles.css';
import App from './App';
import AcaoConta from './nuvem/AcaoConta';
import { vigiarErros } from './monitor/erros';
import { TelaDeErro } from './monitor/TelaDeErro';

vigiarErros();

// o sistema dentro da página de outra pessoa (para enganar o clique): não abre
if (window.top !== window.self) {
  let nossa = false;
  try {
    nossa = window.top!.location.origin === location.origin;
  } catch {
    /* outra origem */
  }
  if (!nossa) {
    document.body.textContent = 'Abra o Orbitei direto no endereço dele.';
    throw new Error('dentro de outra página');
  }
}
import { AppProvider } from './state/store';
import { FeedbackProvider } from './ui/feedback';
import { NuvemProvider } from './nuvem/NuvemProvider';
import { PedidosProvider } from './nuvem/PedidosProvider';

// links dos e-mails de conta (senha nova, confirmar e-mail) abrem uma tela própria, antes do sistema
const q = new URLSearchParams(location.search);
const acao = q.get('mode') && q.get('oobCode') ? { modo: q.get('mode')!, codigo: q.get('oobCode')! } : null;

// site atualizado com a tela aberta: o Vite avisa que um pedaço sumiu; recarrega uma vez em vez de mostrar erro
window.addEventListener('vite:preloadError', (ev) => {
  if (recarregarUmaVez()) ev.preventDefault();
});

createRoot(document.getElementById('root')!).render(
  acao ? (
    <StrictMode>
      <AcaoConta modo={acao.modo} codigo={acao.codigo} />
    </StrictMode>
  ) : (
  <StrictMode>
    <HashRouter>
      <AppProvider>
        <FeedbackProvider>
          <NuvemProvider>
            <PedidosProvider>
              <TelaDeErro>
                <App />
                <AvisoVersao />
              </TelaDeErro>
            </PedidosProvider>
          </NuvemProvider>
        </FeedbackProvider>
      </AppProvider>
    </HashRouter>
  </StrictMode>
  ),
);

// vira aplicativo instalável e abre sem internet (só no site publicado)
if (import.meta.env.PROD && 'serviceWorker' in navigator && !import.meta.env.VITE_NUVEM_FALSA) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => undefined);
  });
}
