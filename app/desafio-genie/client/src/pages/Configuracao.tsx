import { useCallback, useEffect, useState } from 'react';
import { z } from 'zod';
import { Alert, AlertDescription, Button, Card, CardContent, Input, Label, Skeleton, Spinner } from '@databricks/appkit-ui/react';
import { ArrowLeft, ArrowRight, Check, CircleAlert, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { getJson, postJson } from '../api';
import { LoadError, PageHeader } from '../components/ui';
import { Personalizacao } from '../components/Personalizacao';
import { AdminEmbaixadores } from '../components/AdminEmbaixadores';
import { useMe } from '../lib/me';
import { useIdioma } from '../i18n';

const Area = z.object({ area: z.string(), meta: z.number() });
const Setor = z.object({
  id: z.string(), nome: z.string(), descricao: z.string(), rotulo: z.string(), areas: z.array(Area), tabelas: z.array(z.string()),
  pergunta_exemplo: z.string(), quiz_exemplo: z.object({ pergunta: z.string(), opcoes: z.array(z.string()) }).nullable(),
});
const Progresso = z.object({ etapa: z.string(), feitos: z.number(), total: z.number(), erro: z.string().nullable(), concluido: z.boolean() }).nullable();
const SetupSchema = z.object({
  modo: z.enum(['wizard', 'pronto']), concluido: z.boolean(), setores: z.array(Setor), progresso: Progresso, uc: z.string(), appUrl: z.string(), grupo: z.string(),
  dados: z.object({ empresa: z.string(), empresaCurta: z.string(), setor: z.string(), canal: z.string(), areas: z.array(Area) }).nullable(),
  embaixadores: z.array(z.object({ email: z.string(), nome: z.string(), fixo: z.boolean() })),
  modelos: z.object({ avaliacao: z.boolean(), telas: z.boolean(), transcricao: z.boolean(), transcricaoTipo: z.string(), voz: z.boolean() }),
});
const VerificarSchema = z.object({ itens: z.array(z.object({ id: z.string(), ok: z.boolean(), detalhe: z.string() })) });
const ProgressoResp = z.object({ progresso: Progresso, concluido: z.boolean() });
type Setup = z.infer<typeof SetupSchema>;

const PASSOS = ['Empresa', 'Setor', 'Áreas', 'Embaixadores', 'Modelos e acessos', 'Concluir'];
const ACESSO: Record<string, string> = { schema: 'Dados do programa no Unity Catalog', sistema: 'Uso do Genie (tabelas de sistema)', custo: 'Custo por perfil (histórico de consultas e preços)', genie: 'Genie do programa' };

/**
 * First-run setup of a template install (SETUP_MODO=wizard), for the ambassadors: company, industry, areas, ambassadors,
 * models and access. "Concluir" creates the industry tables and updates the program Genie, then the app opens for everyone.
 */
export function ConfiguracaoPage() {
  const { recarregar } = useMe();
  const [s, setS] = useState<Setup | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [passo, setPasso] = useState(0);
  const [empresa, setEmpresa] = useState(''); const [curta, setCurta] = useState(''); 
  const [setor, setSetor] = useState(''); const [areas, setAreas] = useState<{ area: string; meta: number }[]>([]);
  const [verif, setVerif] = useState<z.infer<typeof VerificarSchema>['itens'] | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [prog, setProg] = useState<z.infer<typeof Progresso>>(null);
  const [falha, setFalha] = useState<string | null>(null);

  const carregar = useCallback(() => {
    getJson('/api/admin/setup', SetupSchema).then((x) => {
      setS(x); setErro(null); setProg(x.progresso);
      if (x.dados) { setEmpresa(x.dados.empresa); setCurta(x.dados.empresaCurta); setSetor(x.dados.setor); setAreas(x.dados.areas); }
    }).catch((e: Error) => setErro(e.message));
  }, []);
  useEffect(carregar, [carregar]);
  // While the setup runs on the server, follow the progress every 2 s.
  useEffect(() => {
    if (!prog || prog.concluido || prog.erro) return;
    const t = window.setInterval(() => {
      getJson('/api/admin/setup/progresso', ProgressoResp).then((r) => { setProg(r.progresso); if (r.concluido) recarregar(); }).catch(() => undefined);
    }, 2000);
    return () => window.clearInterval(t);
  }, [prog, recarregar]);

  if (erro) return <LoadError what={`Não foi possível abrir a configuração: ${erro}`} onRetry={carregar} />;
  if (!s) return <div className="space-y-3"><Skeleton className="h-10 w-72" /><Skeleton className="h-96 w-full" /></div>;

  const escolhido = s.setores.find((x) => x.id === setor) ?? null;
  const escolherSetor = (id: string) => {
    setSetor(id);
    const novo = s.setores.find((x) => x.id === id);
    // The suggested areas come with the industry; areas already edited are kept.
    if (novo && (areas.length === 0 || !s.dados)) setAreas(novo.areas.filter((a) => a.area !== 'Outra'));
  };
  const valido = [
    empresa.trim().length >= 2 && curta.trim().length >= 2,
    Boolean(setor),
    areas.length > 0 && areas.every((a) => a.area.trim().length >= 2),
    true, true, true,
  ];
  const concluir = async () => {
    setEnviando(true); setFalha(null);
    const r = await postJson('/api/admin/setup', { empresa: empresa.trim(), empresaCurta: curta.trim(), setor, canal: '', areas: areas.map((a) => ({ area: a.area.trim(), meta: Math.round(a.meta) })) }, z.object({ ok: z.boolean(), progresso: Progresso }));
    setEnviando(false);
    if (!r.ok) { setFalha(r.error ?? 'Não foi possível concluir'); return; }
    setProg(r.data.progresso);
  };
  const verificar = async () => {
    setVerif(null);
    const r = await postJson('/api/admin/setup/verificar', {}, VerificarSchema);
    if (r.ok) setVerif(r.data.itens); else setFalha(r.error);
  };

  if (prog && (prog.concluido || !prog.erro)) {
    const pct = prog.total ? Math.round((prog.feitos / prog.total) * 100) : 0;
    return (
      <div className="mx-auto max-w-xl space-y-4 py-10 text-center">
        <div className="font-display text-2xl">{prog.concluido ? `Pronto: o Desafio +IA da ${curta} está no ar` : 'Configurando o programa'}</div>
        <p className="text-sm text-muted-foreground">{prog.concluido ? 'As tabelas do setor foram criadas e o Genie do programa foi atualizado. Agora divulgue o link do app.' : `${prog.etapa}. Leva de 1 a 3 minutos; pode deixar esta página aberta.`}</p>
        <div className="h-2 w-full overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-[var(--ok)] transition-[width]" style={{ width: `${prog.concluido ? 100 : pct}%` }} /></div>
        {prog.concluido ? <Button asChild><a href="/">Abrir o app</a></Button> : <Spinner />}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Configuração · só embaixadores" title="Configure o Desafio +IA da sua empresa"
        description="Seis passos, cerca de 10 minutos. Até concluir, os participantes veem uma página de preparação." />
      <ol className="grid gap-2 sm:grid-cols-6">
        {PASSOS.map((p, i) => (
          <li key={p}><button type="button" onClick={() => i <= passo || valido.slice(0, i).every(Boolean) ? setPasso(i) : undefined}
            className={`w-full rounded-lg border px-3 py-2 text-left text-sm ${i === passo ? 'border-[var(--brand)] bg-[var(--brand-soft)] font-medium' : i < passo ? 'bg-card text-muted-foreground' : 'bg-card'}`}>
            <span className="tnum text-xs text-muted-foreground">{i + 1}</span> {p}{i < passo && valido[i] && <Check className="ml-1 inline size-3.5 text-[var(--ok)]" />}
          </button></li>
        ))}
      </ol>
      {prog?.erro && <Alert variant="destructive"><AlertDescription>A configuração parou em “{prog.etapa}”: {prog.erro}. Confira os acessos no passo 5 e conclua de novo.</AlertDescription></Alert>}
      {falha && <Alert variant="destructive"><AlertDescription>{falha}</AlertDescription></Alert>}

      <Card className="shadow-none"><CardContent className="p-5 sm:p-6 space-y-4">
        {passo === 0 && <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1"><Label htmlFor="emp">Nome completo da empresa</Label><Input id="emp" value={empresa} onChange={(e) => setEmpresa(e.target.value)} placeholder="Ex.: Empresa Exemplo S.A." /></div>
            <div className="space-y-1"><Label htmlFor="curta">Nome curto (aparece no app)</Label><Input id="curta" value={curta} onChange={(e) => setCurta(e.target.value)} placeholder="Ex.: Empresa Exemplo" /></div>
          </div>
          <div className="border-t pt-4"><div className="eyebrow mb-2">Logo, cor e recado</div><Personalizacao /></div>
        </>}

        {passo === 1 && <div className="grid gap-3 md:grid-cols-2">
          {s.setores.map((x) => (
            <button key={x.id} type="button" onClick={() => escolherSetor(x.id)}
              className={`rounded-xl border p-4 text-left transition-colors ${setor === x.id ? 'border-[var(--brand)] bg-[var(--brand-soft)]' : 'bg-card hover:bg-muted/50'}`}>
              <div className="flex items-center justify-between"><span className="font-display text-lg">{x.nome}</span>{setor === x.id && <Check className="size-4 text-[var(--brand)]" />}</div>
              <p className="text-sm text-muted-foreground">{x.descricao}</p>
              <p className="mt-2 text-xs text-muted-foreground">Dados sintéticos de uma {x.rotulo}: {x.tabelas.join(', ')}. Exemplo: “{x.pergunta_exemplo}”</p>
            </button>
          ))}
          {escolhido?.quiz_exemplo && <p className="md:col-span-2 text-sm text-muted-foreground">Quiz da M2 neste setor: <b>{escolhido.quiz_exemplo.pergunta}</b> ({escolhido.quiz_exemplo.opcoes.join(', ')}). As respostas vêm dos próprios dados.</p>}
        </div>}

        {passo === 2 && <div className="space-y-2">
          <p className="text-sm text-muted-foreground">As áreas aparecem no cadastro e no placar por área. A meta é quantas pessoas de cada área você espera no programa.</p>
          {areas.map((a, i) => (
            <div key={i} className="flex items-center gap-2">
              <Input aria-label="Área" value={a.area} onChange={(e) => setAreas(areas.map((x, j) => (j === i ? { ...x, area: e.target.value } : x)))} />
              <Input aria-label="Meta" className="w-28 tnum" inputMode="numeric" value={String(a.meta)} onChange={(e) => setAreas(areas.map((x, j) => (j === i ? { ...x, meta: Number(e.target.value.replace(/\D/g, '') || 0) } : x)))} />
              <Button variant="ghost" size="icon" aria-label="Remover área" onClick={() => setAreas(areas.filter((_, j) => j !== i))}><Trash2 className="size-4" /></Button>
            </div>
          ))}
          <Button variant="outline" size="sm" onClick={() => setAreas([...areas, { area: '', meta: 10 }])}><Plus className="size-4" />Incluir área</Button>
          <p className="text-xs text-muted-foreground">A opção “Outra” entra sozinha. Total esperado: {areas.reduce((t, a) => t + a.meta, 0)} pessoas.</p>
        </div>}

        {passo === 3 && <div className="space-y-3">
          <p className="text-sm text-muted-foreground">Inclua as outras pessoas que vão conduzir o programa. Elas veem a área dos embaixadores. {s.embaixadores.some((e) => e.fixo) && 'Quem instalou já é embaixador.'}</p>
          <AdminEmbaixadores />
          <Alert><AlertDescription className="text-sm">Cada embaixador precisa entrar no app pelo menos uma vez e estar no grupo de participantes{s.grupo ? ` (${s.grupo})` : ''}. Sem o grupo, o admin do workspace precisa dar acesso ao app, ao Genie do programa e ao warehouse para cada pessoa.</AlertDescription></Alert>
        </div>}

        {passo === 4 && <div className="space-y-4">
          <div>
            <div className="eyebrow mb-2">Modelos do Genie Ideia</div>
            <ul className="grid gap-2 sm:grid-cols-2 text-sm">
              {[
                { ok: s.modelos.avaliacao, t: 'Banca que avalia a apresentação', d: 'Endpoint Claude Sonnet.' },
                { ok: s.modelos.transcricao, t: `Transcrição da fala${s.modelos.transcricaoTipo ? ` (${s.modelos.transcricaoTipo === 'whisper' ? 'Whisper no workspace' : 'Gemini'})` : ''}`, d: 'Sem ela, a apresentação fica bloqueada. No Azure, o Gemini pede a ativação ADI; a alternativa é o Whisper (scripts/registrar_whisper.py).' },
                { ok: s.modelos.telas, t: 'Leitura das telas compartilhadas', d: 'Sem ela, a banca avalia só a fala.' },
                { ok: s.modelos.voz, t: 'Voz da banca', d: 'Sem ela, o navegador fala.' },
              ].map((m) => (
                <li key={m.t} className="flex items-start gap-2 rounded-lg border p-3">
                  {m.ok ? <Check className="size-4 shrink-0 text-[var(--ok)] mt-0.5" /> : <CircleAlert className="size-4 shrink-0 text-[var(--warn)] mt-0.5" />}
                  <span><span className="font-medium">{m.t}</span>{!m.ok && <span className="block text-xs text-muted-foreground">{m.d}</span>}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <div className="flex items-center justify-between"><div className="eyebrow">Acessos</div><Button size="sm" variant="outline" onClick={() => void verificar()}><ShieldCheck className="size-4" />Verificar agora</Button></div>
            {verif && <ul className="mt-2 space-y-1.5 text-sm">{verif.map((v) => (
              <li key={v.id} className="flex items-start gap-2">{v.ok ? <Check className="size-4 shrink-0 text-[var(--ok)] mt-0.5" /> : <CircleAlert className="size-4 shrink-0 text-[var(--warn)] mt-0.5" />}
                <span><b>{ACESSO[v.id] ?? v.id}:</b> {v.ok ? v.detalhe : 'ainda sem acesso.'}</span></li>
            ))}</ul>}
            <div className="mt-3 rounded-lg bg-muted/60 p-3 text-xs leading-relaxed space-y-1">
              <p><b>Com o admin do workspace:</b> o grupo de participantes precisa de CAN USE no app, CAN RUN no Genie do programa e CAN USE no warehouse. O install.sh faz isso quando recebe o grupo.</p>
              <p><b>Com o admin do metastore:</b> leitura de system.billing.usage, system.billing.list_prices, system.access.audit e system.query.history para o service principal do app (abas Uso do Genie e Perfis e custo).</p>
              <p><b>Genie One das áreas:</b> cada área precisa do seu Genie space com dados reais, compartilhado com as pessoas da área. É lá que o uso conta para a meta.</p>
            </div>
          </div>
        </div>}

        {passo === 5 && <div className="space-y-3 text-sm">
          <p><b>{empresa}</b> ({curta}) · setor <b>{escolhido?.nome}</b> · {areas.length} áreas · {s.embaixadores.length} {s.embaixadores.length === 1 ? 'embaixador' : 'embaixadores'}</p>
          <p className="text-muted-foreground">Ao concluir, o app cria as tabelas do setor em <code>{s.uc}</code>, atualiza o Genie do programa e libera o cadastro para todos. Dá para mudar logo, cor, recado, datas e equipe depois, nas abas dos embaixadores.</p>
          <Button onClick={() => void concluir()} disabled={enviando || !valido.slice(0, 3).every(Boolean)}>{enviando && <Spinner />}Concluir e abrir o programa</Button>
        </div>}
      </CardContent></Card>

      <div className="flex justify-between">
        <Button variant="ghost" disabled={passo === 0} onClick={() => setPasso(passo - 1)}><ArrowLeft className="size-4" />Voltar</Button>
        {passo < PASSOS.length - 1 && <Button disabled={!valido[passo]} onClick={() => setPasso(passo + 1)}>Próximo <ArrowRight className="size-4" /></Button>}
      </div>
    </div>
  );
}

/** What a participant sees while the ambassadors finish the setup. */
export function EmPreparacao() {
  const { t } = useIdioma();
  return (
    <div className="mx-auto max-w-lg py-20 text-center space-y-3">
      <div className="font-display text-2xl">{t('geral.emPreparacao.titulo')}</div>
      <p className="text-sm text-muted-foreground">{t('geral.emPreparacao.texto')}</p>
    </div>
  );
}
