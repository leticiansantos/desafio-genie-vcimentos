import { createBrowserRouter, RouterProvider, Outlet } from 'react-router';
import { Inicio } from './pages/Inicio';
import { RankingPage } from './pages/Ranking';
import { Embaixadores } from './pages/Embaixadores';
import { MissoesPage } from './pages/Missoes';
import { Onboarding } from './pages/Onboarding';
import { SobrePage } from './pages/Sobre';
import { FaqPage } from './pages/Faq';
import { ComunidadePage } from './pages/Comunidade';
import { AprendaPage } from './pages/Aprenda';
import { PitchPage } from './pages/Pitch';
import { AppHeader } from './components/AppHeader';
import { BottomNav } from './components/BottomNav';
import { MeProvider, useMe } from './lib/me';
import { TourGuiado } from './components/TourGuiado';
import { ConfiguracaoPage, EmPreparacao } from './pages/Configuracao';
import { Navigate, useLocation } from 'react-router';

function Layout() {
  const { me, tour, tourTela, fecharTourTela } = useMe();
  const { pathname } = useLocation();
  // Template install not configured yet: ambassadors go to the setup, everyone else waits.
  const pendente = Boolean(me?.setupPendente);
  const conteudo = !pendente ? <Outlet /> : me?.embaixador ? (pathname === '/configuracao' ? <Outlet /> : <Navigate to="/configuracao" replace />) : <EmPreparacao />;
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <AppHeader />
      <main className="flex-1 w-full max-w-6xl mx-auto px-3 md:px-6 py-5 md:py-8 min-w-0 overflow-x-hidden pb-bottom-nav">{conteudo}</main>
      <footer className="hidden lg:block border-t px-4 py-4 text-xs text-muted-foreground text-center">
        Programa Embaixador Genie · iniciativa local Databricks Brasil · os dados do Genie do programa são sintéticos
      </footer>
      <BottomNav />
      {tour && me && !pendente && pathname !== '/configuracao' && <Onboarding me={me} />}
      {tourTela && me && !tour && <TourGuiado key={tourTela} chave={tourTela} me={me} onClose={fecharTourTela} />}
    </div>
  );
}

/** Unknown address or a page that broke: say so and offer the way back. */
function NaoEncontrada({ erro = false }: { erro?: boolean }) {
  return (
    <div className="mx-auto max-w-md py-20 text-center space-y-3">
      <div className="font-display text-2xl">{erro ? 'Algo deu errado nesta página' : 'Página não encontrada'}</div>
      <p className="text-sm text-muted-foreground">{erro ? 'Recarregue a página. Se continuar, avise os embaixadores.' : 'O endereço não existe no app Desafio Genie.'}</p>
      <a href="/" className="inline-block rounded-md border bg-card px-4 py-2 text-sm font-medium hover:bg-muted">Voltar ao início</a>
    </div>
  );
}

const router = createBrowserRouter([
  { element: <Layout />, errorElement: <NaoEncontrada erro />, children: [
    { path: '/', element: <Inicio /> },
    { path: '/missoes', element: <MissoesPage /> },
    { path: '/comunidade', element: <ComunidadePage /> },
    { path: '/placar', element: <RankingPage /> },
    { path: '/conquistas', element: <RankingPage /> },
    { path: '/aprenda', element: <AprendaPage /> },
    { path: '/pitch', element: <PitchPage /> },
    { path: '/sobre', element: <SobrePage /> },
    { path: '/faq', element: <FaqPage /> },
    { path: '/embaixadores', element: <Embaixadores /> },
    { path: '/configuracao', element: <ConfiguracaoPage /> },
    { path: '*', element: <NaoEncontrada /> },
  ] },
]);

export default function App() {
  return (
    <MeProvider>
      <RouterProvider router={router} />
    </MeProvider>
  );
}
