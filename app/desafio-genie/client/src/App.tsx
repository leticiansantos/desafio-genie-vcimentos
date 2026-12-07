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
import { SemConexao } from './components/SemConexao';
import { TourGuiado } from './components/TourGuiado';
import { ConfiguracaoPage, EmPreparacao } from './pages/Configuracao';
import { MinhasPerguntasPage } from './pages/MinhasPerguntas';
import { DadosPage } from './pages/Dados';
import { Navigate, useLocation } from 'react-router';
import { useIdioma } from './i18n';

function Layout() {
  const { me, tour, tourTela, fecharTourTela } = useMe();
  const { t } = useIdioma();
  const { pathname } = useLocation();
  // Template install not configured yet: ambassadors go to the setup, everyone else waits.
  const pendente = Boolean(me?.setupPendente);
  const conteudo = !pendente ? <Outlet /> : me?.embaixador ? (pathname === '/configuracao' ? <Outlet /> : <Navigate to="/configuracao" replace />) : <EmPreparacao />;
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <AppHeader />
      {me?.jornada === 'dados' && <SemConexao />}
      <main className="flex-1 w-full max-w-6xl mx-auto px-3 md:px-6 py-5 md:py-8 min-w-0 overflow-x-hidden pb-bottom-nav">{conteudo}</main>
      <footer className="hidden lg:block border-t px-4 py-4 text-xs text-muted-foreground text-center">
        {t(me?.jornada === 'dados' ? 'geral.rodapeJornada' : 'geral.rodape')}
      </footer>
      <BottomNav />
      {tour && me && me.jornada !== 'dados' && !pendente && pathname !== '/configuracao' && <Onboarding me={me} />}
      {tourTela && me && !tour && <TourGuiado key={tourTela} chave={tourTela} me={me} onClose={fecharTourTela} />}
    </div>
  );
}

/** Unknown address or a page that broke: say so and offer the way back. */
function NaoEncontrada({ erro = false }: { erro?: boolean }) {
  const { t } = useIdioma();
  return (
    <div className="mx-auto max-w-md py-20 text-center space-y-3">
      <div className="font-display text-2xl">{erro ? t('geral.naoEncontrada.erroTitulo') : t('geral.naoEncontrada.titulo')}</div>
      <p className="text-sm text-muted-foreground">{erro ? t('geral.naoEncontrada.erroTexto') : t('geral.naoEncontrada.texto')}</p>
      <a href="/" className="inline-block rounded-md border bg-card px-4 py-2 text-sm font-medium hover:bg-muted">{t('geral.naoEncontrada.voltar')}</a>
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
    { path: '/faq', element: <FaqOuSobre /> },
    { path: '/embaixadores', element: <Embaixadores /> },
    { path: '/configuracao', element: <ConfiguracaoPage /> },
    { path: '/minhas-perguntas', element: <MinhasPerguntasPage /> },
    { path: '/dados', element: <DadosPage /> },
    { path: '*', element: <NaoEncontrada /> },
  ] },
]);

/** "Seus dados" journey: the FAQ lives in Sobre (the /faq page is the one of the missions program). */
function FaqOuSobre() {
  const { me } = useMe();
  if (me?.jornada === 'dados') return <Navigate to={'/sobre' + window.location.search + '#faq'} replace />;
  return <FaqPage />;
}

export default function App() {
  return (
    <MeProvider>
      <RouterProvider router={router} />
    </MeProvider>
  );
}
