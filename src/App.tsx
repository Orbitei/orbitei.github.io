import { lazyNovo } from './ui/lazyNovo';
import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './pages/Layout';
import Home from './pages/Home';
const Loja = lazyNovo(() => import('./pages/Loja'));
const Produtos = lazyNovo(() => import('./pages/Produtos'));
const Categorias = lazyNovo(() => import('./pages/Categorias'));
const Precificacao = lazyNovo(() => import('./pages/Precificacao'));
const Importar = lazyNovo(() => import('./pages/Importar'));
const TrazerCardapio = lazyNovo(() => import('./pages/TrazerCardapio'));
const Campanhas = lazyNovo(() => import('./pages/Campanhas'));
const Exportar = lazyNovo(() => import('./pages/Exportar'));
const Orcamento = lazyNovo(() => import('./pages/Orcamento'));
const Vitrine = lazyNovo(() => import('./pages/Vitrine'));
const Kits = lazyNovo(() => import('./pages/Kits'));
const Lotes = lazyNovo(() => import('./pages/Lotes'));
const Pdv = lazyNovo(() => import('./pages/Pdv'));
const Compras = lazyNovo(() => import('./pages/Compras'));
const Balanca = lazyNovo(() => import('./pages/Balanca'));
const Etiquetas = lazyNovo(() => import('./pages/Etiquetas'));
const Relatorios = lazyNovo(() => import('./pages/Relatorios'));
const Clientes = lazyNovo(() => import('./pages/Clientes'));
const Pedidos = lazyNovo(() => import('./pages/Pedidos'));
const Planos = lazyNovo(() => import('./pages/Planos'));
const Cozinha = lazyNovo(() => import('./pages/Cozinha'));
const Contas = lazyNovo(() => import('./pages/Contas'));
const PostaAi = lazyNovo(() => import('./pages/PostaAi'));
const Equipe = lazyNovo(() => import('./pages/Equipe'));
const Funcoes = lazyNovo(() => import('./pages/Funcoes'));
const Ominis = lazyNovo(() => import('./pages/Ominis'));
const FichaTecnica = lazyNovo(() => import('./pages/FichaTecnica'));
const Adicionais = lazyNovo(() => import('./pages/Adicionais'));
const Integracoes = lazyNovo(() => import('./pages/Integracoes'));

export default function App() {
  return (
    <Routes>
      <Route path="admin/*" element={<Ominis />} />
      <Route path="ominis/*" element={<Navigate to="/admin" replace />} />
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="loja" element={<Loja />} />
        <Route path="equipe" element={<Equipe />} />
        <Route path="planos" element={<Planos />} />
        <Route path="funcoes" element={<Funcoes />} />
        <Route path="pagina" element={<Vitrine />} />
        <Route path="kits" element={<Kits />} />
        <Route path="produtos" element={<Produtos />} />
        <Route path="lotes" element={<Lotes />} />
        <Route path="vendas" element={<Pdv />} />
        <Route path="compras" element={<Compras />} />
        <Route path="balanca" element={<Balanca />} />
        <Route path="etiquetas" element={<Etiquetas />} />
        <Route path="relatorios" element={<Relatorios />} />
        <Route path="clientes" element={<Clientes />} />
        <Route path="pedidos" element={<Pedidos />} />
        <Route path="cozinha" element={<Cozinha />} />
        <Route path="contas" element={<Contas />} />
        <Route path="posta-ai" element={<PostaAi />} />
        <Route path="categorias" element={<Categorias />} />
        <Route path="precificacao" element={<Precificacao />} />
        <Route path="ficha" element={<FichaTecnica />} />
        <Route path="adicionais" element={<Adicionais />} />
        <Route path="automacao" element={<Integracoes />} />
        <Route path="orcamento" element={<Orcamento />} />
        <Route path="importar" element={<Importar />} />
        <Route path="trazer-cardapio" element={<TrazerCardapio />} />
        <Route path="campanhas" element={<Campanhas />} />
        <Route path="plataformas" element={<Navigate to="/vendas?aba=apps" replace />} />
        <Route path="ifood" element={<Navigate to="/vendas?aba=apps" replace />} />
        <Route path="pdf" element={<Exportar aba="pdf" />} />
        <Route path="excel" element={<Exportar aba="excel" />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
