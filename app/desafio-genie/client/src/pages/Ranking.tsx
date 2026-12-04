import { useLocation, useNavigate } from 'react-router';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@databricks/appkit-ui/react';
import { Medal, Trophy } from 'lucide-react';
import { hojeParam } from '../api';
import { PageHeader } from '../components/ui';
import { PlacarPage } from './PlacarPage';
import { ConquistasPage } from './Conquistas';

/** Leaderboard and badges together: where you stand and what you earned. /placar and /conquistas open the right tab. */
export function RankingPage() {
  const { pathname } = useLocation();
  const nav = useNavigate();
  const aba = pathname.startsWith('/conquistas') ? 'conquistas' : 'placar';
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Ranking do programa" title="Ranking" description="O placar por pessoa e por área e os badges que você já ganhou." />
      <Tabs value={aba} onValueChange={(v) => { void nav((v === 'conquistas' ? '/conquistas' : '/placar') + hojeParam()); }}>
        <TabsList>
          <TabsTrigger value="placar"><Trophy className="size-4" />Placar</TabsTrigger>
          <TabsTrigger value="conquistas"><Medal className="size-4" />Minhas conquistas</TabsTrigger>
        </TabsList>
        <TabsContent value="placar" className="pt-3"><PlacarPage embutido /></TabsContent>
        <TabsContent value="conquistas" className="pt-3"><ConquistasPage embutido /></TabsContent>
      </Tabs>
    </div>
  );
}
