import { RankingJornada } from './JornadaPaginas';
import { useMe } from '../lib/me';
import { useLocation, useNavigate } from 'react-router';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@databricks/appkit-ui/react';
import { Medal, Trophy } from 'lucide-react';
import { hojeParam } from '../api';
import { PageHeader } from '../components/ui';
import { useIdioma } from '../i18n';
import { PlacarPage } from './PlacarPage';
import { ConquistasPage } from './Conquistas';

/** Leaderboard and badges together: where you stand and what you earned. /placar and /conquistas open the right tab. */
export function RankingPage() {
  const { me } = useMe();
  if (me?.jornada === 'dados') return <RankingJornada />;
  return <RankingMissoes />;
}

function RankingMissoes() {
  const { t } = useIdioma();
  const { pathname } = useLocation();
  const nav = useNavigate();
  const aba = pathname.startsWith('/conquistas') ? 'conquistas' : 'placar';
  return (
    <div className="space-y-5">
      <PageHeader eyebrow={t('ranking.eyebrow')} title={t('ranking.titulo')} description={t('ranking.descricao')} />
      <Tabs value={aba} onValueChange={(v) => { void nav((v === 'conquistas' ? '/conquistas' : '/placar') + hojeParam()); }}>
        <TabsList>
          <TabsTrigger value="placar"><Trophy className="size-4" />{t('ranking.abaPlacar')}</TabsTrigger>
          <TabsTrigger value="conquistas"><Medal className="size-4" />{t('ranking.abaConquistas')}</TabsTrigger>
        </TabsList>
        <TabsContent value="placar" className="pt-3"><PlacarPage embutido /></TabsContent>
        <TabsContent value="conquistas" className="pt-3"><ConquistasPage embutido /></TabsContent>
      </Tabs>
    </div>
  );
}
