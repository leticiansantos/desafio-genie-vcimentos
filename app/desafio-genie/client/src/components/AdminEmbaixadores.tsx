import { useCallback, useEffect, useState } from 'react';
import { z } from 'zod';
import { Alert, AlertDescription, Button, Card, CardContent, Input, Label, Skeleton } from '@databricks/appkit-ui/react';
import { Lock, Trash2, UserPlus } from 'lucide-react';
import { getJson, post } from '../api';
import { useMe } from '../lib/me';
import { LoadError, PersonMark, SectionTitle } from './ui';

const EquipeSchema = z.object({
  fixos: z.array(z.string()),
  doApp: z.array(z.object({ email: z.string(), nome: z.string(), adicionadoPor: z.string(), criadoEm: z.string(), participa: z.boolean() })),
  eu: z.string(),
});
type Equipe = z.infer<typeof EquipeSchema>;

/** The ambassadors team: the fixed ones of the installation (read only) and the ones added here, who can be removed. */
export function AdminEmbaixadores() {
  const { recarregar } = useMe();
  const [d, setD] = useState<Equipe | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [email, setEmail] = useState('');
  const [nome, setNome] = useState('');
  const carregar = useCallback(() => {
    getJson('/api/admin/embaixadores', EquipeSchema).then((x) => { setD(x); setErro(null); }).catch((e: Error) => setErro(e.message));
  }, []);
  useEffect(carregar, [carregar]);
  if (erro) return <LoadError what={`Não foi possível carregar a equipe: ${erro}`} onRetry={carregar} />;
  if (!d) return <Skeleton className="h-56 w-full" />;
  const valido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && nome.trim().length >= 2;
  const adicionar = async () => {
    const r = await post('/api/admin/embaixadores', { email, nome });
    setMsg(r.ok ? { ok: true, t: `${nome} agora é embaixador: na próxima vez que abrir o app, verá esta área.` } : { ok: false, t: r.error ?? 'Erro' });
    if (r.ok) { setEmail(''); setNome(''); recarregar(); }
    carregar();
  };
  const remover = async (alvo: string, n: string) => {
    if (!window.confirm(`Remover ${n} da equipe de embaixadores? A pessoa continua participando do programa.`)) return;
    const r = await post(`/api/admin/embaixadores/${encodeURIComponent(alvo)}`, {}, 'DELETE');
    setMsg(r.ok ? { ok: true, t: `${n} deixou de ser embaixador. Continua participando do programa normalmente.` } : { ok: false, t: r.error ?? 'Erro' });
    carregar(); recarregar();
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
      <div className="space-y-2">
        <SectionTitle>Embaixadores do programa</SectionTitle>
        {msg && <Alert variant={msg.ok ? 'default' : 'destructive'}><AlertDescription>{msg.t}</AlertDescription></Alert>}
        {d.fixos.map((e) => (
          <Card key={e} className="shadow-none py-0 gap-0"><CardContent className="p-3 flex items-center gap-3">
            <PersonMark name={e} size={32} />
            <div className="min-w-0 flex-1"><div className="text-sm font-medium truncate">{e}{e === d.eu ? ' (você)' : ''}</div>
              <div className="text-xs text-muted-foreground">fixo da instalação</div></div>
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground" title="Só muda no arquivo de instalação"><Lock className="size-3.5" />fixo</span>
          </CardContent></Card>
        ))}
        {d.doApp.map((e) => (
          <Card key={e.email} className="shadow-none py-0 gap-0"><CardContent className="p-3 flex items-center gap-3">
            <PersonMark name={e.nome} size={32} />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium truncate">{e.nome}{e.email === d.eu ? ' (você)' : ''}</div>
              <div className="text-xs text-muted-foreground truncate">{e.email} · incluído por {e.adicionadoPor}{e.participa ? '' : ' · ainda não abriu o app'}</div>
            </div>
            {e.email !== d.eu && <Button size="sm" variant="ghost" className="text-[var(--bad)]" onClick={() => void remover(e.email, e.nome)}><Trash2 className="size-4" />Remover</Button>}
          </CardContent></Card>
        ))}
        {d.fixos.length === 0 && d.doApp.length === 0 && <p className="text-sm text-muted-foreground">Nenhum embaixador cadastrado.</p>}
      </div>

      <Card className="shadow-none py-0 gap-0 h-fit">
        <CardContent className="p-5 space-y-3">
          <SectionTitle>Incluir embaixador</SectionTitle>
          <div className="space-y-1"><Label htmlFor="emb-nome" className="text-xs text-muted-foreground">Nome (aparece no Sobre)</Label>
            <Input id="emb-nome" maxLength={120} value={nome} onChange={(e) => setNome(e.target.value)} /></div>
          <div className="space-y-1"><Label htmlFor="emb-email" className="text-xs text-muted-foreground">E-mail da empresa (o mesmo do login)</Label>
            <Input id="emb-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nome@empresa.com" /></div>
          <Button onClick={() => void adicionar()} disabled={!valido}><UserPlus className="size-4" />Incluir</Button>
          {!valido && <p className="text-xs text-muted-foreground">Falta: {[nome.trim().length < 2 && 'nome', !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && 'e-mail válido'].filter(Boolean).join(' e ')}.</p>}
          <p className="text-xs text-muted-foreground leading-relaxed">
            Embaixadores veem esta área, aprovam publicações e personalizam o app. A pessoa precisa ter acesso ao app pelo grupo do programa no Entra ID.
            Os fixos da instalação não podem ser removidos aqui, e ninguém remove a si mesmo.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
