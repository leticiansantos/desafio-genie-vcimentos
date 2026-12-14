import { useCallback, useEffect, useState } from 'react';
import { z } from 'zod';
import { Alert, AlertDescription, Button, Card, CardContent, Input, Skeleton } from '@databricks/appkit-ui/react';
import { CalendarClock, RotateCcw, Save, Zap } from 'lucide-react';
import { getJson, post } from '../api';
import { useMe } from '../lib/me';
import { LoadError } from './ui';

const Datas = z.object({ fase1Fim: z.string(), fase2Inicio: z.string(), fase2Fim: z.string() });
const Schema = z.object({ datas: Datas, padrao: Datas, modoTeste: z.boolean().default(false), alterado: z.record(z.string(), z.object({ por: z.string(), em: z.string() })) });
type D = z.infer<typeof Datas>;
const ROTULO: Record<keyof D, string> = { fase1Fim: 'Fim da Tarefa 1', fase2Inicio: 'Abertura do Genie Ideia', fase2Fim: 'Fim do Genie Ideia' };
const br = (x: string) => x.split('-').reverse().join('/');
/** Real today in São Paulo (not the simulated date): the server uses the real date for what counts. */
const hojeReal = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

/**
 * Ambassadors, Calendário tab of the "Seus dados" journey: the phase dates in force for everyone, changeable without a new
 * deploy (tests, or opening the pitch earlier). Each instance reads the change within a minute.
 */
export function AdminCalendarioJornada() {
  const { recarregar } = useMe();
  const [d, setD] = useState<z.infer<typeof Schema> | null>(null);
  const [form, setForm] = useState<D | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [teste, setTeste] = useState<boolean | null>(null);
  const carregar = useCallback(() => {
    getJson('/api/jornada/calendario', Schema).then((x) => { setD(x); setForm(x.datas); setErro(null); }).catch((e: Error) => setErro(e.message));
  }, []);
  useEffect(carregar, [carregar]);
  if (erro) return <LoadError what={`Não foi possível carregar o calendário: ${erro}`} onRetry={carregar} />;
  if (!d || !form) return <Skeleton className="h-48 w-full" />;

  const hoje = hojeReal();
  const etapa = hoje <= d.datas.fase1Fim ? 'Tarefa 1' : hoje < d.datas.fase2Inicio ? 'Intervalo (treino livre)' : hoje <= d.datas.fase2Fim ? 'Genie Ideia aberto' : 'Genie Ideia encerrado';
  const modoTeste = teste ?? d.modoTeste;
  const mudou = (Object.keys(ROTULO) as (keyof D)[]).some((k) => form[k] !== d.datas[k]) || modoTeste !== d.modoTeste;
  const alterado = Object.values(d.alterado)[0];
  const enviar = async (url: string, corpo: object, ok: string) => {
    setSalvando(true); setMsg(null);
    const r = await post(url, corpo);
    setSalvando(false);
    setMsg(r.ok ? { ok: true, t: ok } : { ok: false, t: r.error ?? 'Erro' });
    if (r.ok) { setTeste(null); carregar(); recarregar(); }
  };
  const abrirHoje = () => {
    const ontem = new Date(Date.parse(`${hoje}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
    setForm({ fase1Fim: ontem, fase2Inicio: hoje, fase2Fim: form.fase2Fim >= hoje ? form.fase2Fim : hoje });
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <Card className="shadow-none py-0"><CardContent className="p-5 space-y-4 text-sm">
        <div className="flex items-center gap-2 font-display text-lg"><CalendarClock className="size-5 text-[var(--brand)]" />Datas da jornada</div>
        <p className="text-muted-foreground">Hoje (data real) é {br(hoje)}: <span className="font-medium text-foreground">{etapa}</span>.</p>
        <div className="grid gap-3 sm:grid-cols-3">{(Object.keys(ROTULO) as (keyof D)[]).map((k) => (
          <label key={k} className="space-y-1">
            <span className="text-xs font-medium text-muted-foreground">{ROTULO[k]}</span>
            <Input type="date" value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
            <span className="block text-[11px] text-muted-foreground">da instalação: {br(d.padrao[k])}</span>
          </label>
        ))}</div>
        <label className="flex items-start gap-2 rounded-md border bg-muted/30 p-3">
          <input type="checkbox" className="mt-0.5 size-4" checked={modoTeste} onChange={(e) => setTeste(e.target.checked)} />
          <span><span className="font-medium">Modo teste</span><span className="block text-xs text-muted-foreground">Apresentações oficiais gravadas com o modo teste ligado recebem nota e resumo, mas ficam fora do ranking e dos contadores. Use para testar e desligue antes de abrir o Genie Ideia para todos.</span></span>
        </label>
        {d.modoTeste && <p className="text-xs font-medium text-[var(--warn)]">O modo teste está ligado: nenhuma apresentação oficial está contando no ranking.</p>}
        {msg && <Alert variant={msg.ok ? 'default' : 'destructive'}><AlertDescription>{msg.t}</AlertDescription></Alert>}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="gap-1.5" onClick={abrirHoje}><Zap className="size-4" />Preencher para abrir o Genie Ideia hoje</Button>
          <Button className="gap-1.5" disabled={!mudou || salvando} onClick={() => {
            if (!window.confirm(`Salvar para todo mundo? Em até 1 minuto: Tarefa 1 até ${br(form.fase1Fim)}, Genie Ideia de ${br(form.fase2Inicio)} a ${br(form.fase2Fim)}${modoTeste ? ', com o modo teste ligado (apresentações oficiais não contam no ranking)' : ''}.`)) return;
            void enviar('/api/jornada/calendario', { ...form, modoTeste }, 'Datas salvas. Valem para todo mundo em até 1 minuto.');
          }}><Save className="size-4" />Salvar</Button>
          <Button variant="ghost" className="gap-1.5" disabled={salvando || Object.keys(d.alterado).length === 0} onClick={() => void enviar('/api/jornada/calendario/padrao', {}, 'De volta às datas da instalação.')}><RotateCcw className="size-4" />Voltar às datas da instalação</Button>
        </div>
        {alterado && <p className="text-xs text-[var(--warn)]">Datas alteradas por {alterado.por} em {new Date(alterado.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}.</p>}
      </CardContent></Card>
      <Card className="shadow-none py-0"><CardContent className="p-4 space-y-2 text-xs text-muted-foreground">
        <div className="font-medium text-foreground text-sm">Antes de mudar</div>
        <ul className="list-disc pl-4 space-y-1">
          <li>Vale para todo mundo, na hora (até 1 minuto), sem publicar o app de novo.</li>
          <li>Para testar a apresentação oficial antes da abertura: ligue o modo teste, use Preencher para abrir o Genie Ideia hoje e salve. No fim, Voltar às datas da instalação (o modo teste desliga junto).</li>
          <li>Os textos do regulamento, do FAQ e do Como funciona continuam com as datas oficiais.</li>
          <li>O alerta diário do Teams segue as datas oficiais, gravadas quando ele foi criado.</li>
        </ul>
      </CardContent></Card>
    </div>
  );
}
