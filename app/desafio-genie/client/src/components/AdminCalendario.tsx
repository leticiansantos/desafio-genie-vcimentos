import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { z } from 'zod';
import {
  Alert, AlertDescription, Button, Card, CardContent, Input, Select, SelectContent, SelectItem,
  SelectTrigger, SelectValue, Skeleton, Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@databricks/appkit-ui/react';
import { CalendarCheck, Copy, Download, Eye, Play, RotateCcw, Square } from 'lucide-react';
import { fmtData, getJson, hojeParam, postJson } from '../api';
import { useMe } from '../lib/me';
import { LoadError } from './ui';

const MissaoAg = z.object({
  codigo: z.string(), titulo: z.string(), janela: z.string(), abre: z.string(), fecha: z.string(), pacote: z.object({ abre: z.string(), fecha: z.string() }),
  modo: z.enum(['auto', 'manual']), estado: z.enum(['bloqueada', 'aberta', 'encerrada']), aguardando: z.boolean(),
  abertaEm: z.string().nullable(), abertaPor: z.string().nullable(), atualizadoPor: z.string().nullable(), atualizadoEm: z.string().nullable(),
});
const AgendaSchema = z.object({ hoje: z.string(), limites: z.object({ dezembro: z.string(), janeiro: z.string() }), appUrl: z.string(), missoes: z.array(MissaoAg) });
const SalvoSchema = AgendaSchema.extend({ uc: z.string().default('ok'), mudou: z.array(z.string()).default([]), mensagem: z.string().optional() });
type Agenda = z.infer<typeof AgendaSchema>;
type Linha = { abre: string; fecha: string; modo: 'auto' | 'manual' };

const rotulo = (m: z.infer<typeof MissaoAg>) =>
  m.aguardando ? { t: 'aguardando abertura', c: 'text-[var(--warn)] bg-[var(--warn-bg)]' }
    : m.estado === 'aberta' ? { t: 'aberta', c: 'text-white bg-[var(--cliente)]' }
      : m.estado === 'encerrada' ? { t: 'encerrada', c: 'text-muted-foreground bg-muted' }
        : { t: m.modo === 'manual' ? `manual a partir de ${fmtData(m.abre)}` : `abre em ${fmtData(m.abre)}`, c: 'text-[var(--brand)] bg-[var(--brand-soft)]' };
const ucTexto = (uc: string) => (uc === 'ok' ? '' : uc === 'nao_configurado'
  ? ' O Genie do programa e o lembrete das 9h continuam com as datas da instalação: peça ao SA para rodar o install.sh de novo.'
  : ` Atenção: o calendário do Genie do programa não foi atualizado (${uc}).`);

/** Ambassadors: dates and opening mode of each mission, open or close one now, and the ready-made reminder. */
export function AdminCalendario() {
  const { recarregar } = useMe();
  const [d, setD] = useState<Agenda | null>(null);
  const [edit, setEdit] = useState<Record<string, Linha>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [aviso, setAviso] = useState<{ codigo: string; texto: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const aplicar = useCallback((x: Agenda) => {
    setD(x);
    setEdit(Object.fromEntries(x.missoes.map((m) => [m.codigo, { abre: m.abre, fecha: m.fecha, modo: m.modo }])));
  }, []);
  const carregar = useCallback(() => {
    getJson('/api/admin/agenda' + hojeParam(), AgendaSchema).then((x) => { aplicar(x); setErro(null); }).catch((e: Error) => setErro(e.message));
  }, [aplicar]);
  useEffect(carregar, [carregar]);

  const mudadas = useMemo(() => (d ? d.missoes.filter((m) => {
    const e = edit[m.codigo]; return e && (e.abre !== m.abre || e.fecha !== m.fecha || e.modo !== m.modo);
  }) : []), [d, edit]);

  // Warnings that do not block saving: dates outside the month that counts, overlaps.
  const avisos = useMemo(() => {
    if (!d) return [] as string[];
    const out: string[] = [];
    for (const m of d.missoes) {
      const e = edit[m.codigo]; if (!e) continue;
      if (e.abre > e.fecha) out.push(`${m.codigo}: a abertura está depois do fechamento.`);
      if (m.janela.toLowerCase() === 'dezembro' && e.fecha > d.limites.dezembro) out.push(`${m.codigo} fecha depois de ${fmtData(d.limites.dezembro)}: o que for feito depois disso não conta para dezembro.`);
      if (m.janela.toLowerCase() === 'janeiro' && e.fecha > d.limites.janeiro) out.push(`${m.codigo} fecha depois de ${fmtData(d.limites.janeiro)}: o que for feito depois disso não conta para janeiro.`);
      if (m.janela.toLowerCase() === 'janeiro' && e.abre <= d.limites.dezembro) out.push(`${m.codigo} é de janeiro e abre ainda em dezembro.`);
    }
    return out;
  }, [d, edit]);

  if (erro) return <LoadError what={`Não foi possível carregar o calendário: ${erro}`} onRetry={carregar} />;
  if (!d) return <Skeleton className="h-72 w-full" />;

  const set = (c: string, k: keyof Linha, v: string) => setEdit((x) => ({ ...x, [c]: { ...x[c], [k]: v } }));
  const resultado = (r: Awaited<ReturnType<typeof postJson<z.infer<typeof SalvoSchema>>>>, ok: string) => {
    if (!r.ok) { setMsg({ ok: false, t: r.error }); return null; }
    aplicar(r.data); recarregar();
    setMsg({ ok: r.data.uc === 'ok' || r.data.uc === 'nao_configurado', t: ok + ucTexto(r.data.uc) });
    return r.data;
  };
  const salvar = async () => {
    const lista = mudadas.map((m) => `${m.codigo}: ${fmtData(edit[m.codigo].abre)} a ${fmtData(edit[m.codigo].fecha)}${edit[m.codigo].modo === 'manual' ? ' (manual)' : ''}`).join('\n');
    if (!window.confirm(`Salvar para todos os participantes?\n\n${lista}${avisos.length ? `\n\nAtenção:\n${avisos.join('\n')}` : ''}`)) return;
    setBusy(true);
    const r = await postJson('/api/admin/agenda', { missoes: mudadas.map((m) => ({ codigo: m.codigo, ...edit[m.codigo] })) }, SalvoSchema);
    setBusy(false);
    resultado(r, `Calendário salvo (${mudadas.map((m) => m.codigo).join(', ')}). O app, o calendário (.ics) e o Genie do programa já usam as novas datas.`);
  };
  const abrir = async (c: string) => {
    if (!window.confirm(`Abrir a ${c} agora para todos os participantes?`)) return;
    setBusy(true);
    const r = await postJson(`/api/admin/agenda/${c}/abrir`, {}, SalvoSchema);
    setBusy(false);
    const x = resultado(r, `${c} aberta. Mande o aviso no Teams com o texto abaixo.`);
    if (x?.mensagem) setAviso({ codigo: c, texto: x.mensagem });
  };
  const encerrar = async (c: string) => {
    if (!window.confirm(`Encerrar a ${c} agora? A partir de hoje ninguém mais pontua nela.`)) return;
    setBusy(true);
    const r = await postJson(`/api/admin/agenda/${c}/encerrar`, {}, SalvoSchema);
    setBusy(false);
    resultado(r, `${c} encerrada.`);
  };
  const restaurar = async () => {
    if (!window.confirm('Voltar as missões que ainda não encerraram para as datas da instalação, no modo automático?')) return;
    setBusy(true);
    const r = await postJson('/api/admin/agenda/restaurar', {}, SalvoSchema);
    setBusy(false);
    resultado(r, 'Datas da instalação restauradas.');
  };

  return (
    <div className="space-y-3">
      <Card className="shadow-none py-0 gap-0"><CardContent className="p-4 text-sm text-muted-foreground leading-relaxed flex gap-3">
        <CalendarCheck className="size-5 shrink-0 text-[var(--brand)] mt-0.5" />
        <p><b className="text-foreground">Automática:</b> a missão abre e fecha sozinha nas datas. <b className="text-foreground">Manual:</b> no dia da abertura ela espera um embaixador clicar em &ldquo;Abrir agora&rdquo;; o app então mostra o aviso pronto para o Teams.
          Toda mudança vale para todos e atualiza o calendário (.ics) e o Genie do programa. Missões encerradas não mudam, e os pontos já ganhos ficam.</p>
      </CardContent></Card>
      {msg && <Alert variant={msg.ok ? 'default' : 'destructive'}><AlertDescription>{msg.t}</AlertDescription></Alert>}
      {aviso && (
        <Card className="shadow-none py-0 gap-0 border-[var(--brand)]"><CardContent className="p-4 space-y-2">
          <div className="eyebrow eyebrow-brand">Aviso da {aviso.codigo} para o Teams</div>
          <p className="rounded-lg bg-muted p-3 text-sm leading-relaxed">{aviso.texto}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => { void navigator.clipboard.writeText(aviso.texto); setMsg({ ok: true, t: 'Texto copiado.' }); }}><Copy className="size-4" />Copiar o texto</Button>
            <Button size="sm" variant="outline" asChild><a href={`/api/admin/pendentes.csv?missao=${aviso.codigo}`}><Download className="size-4" />Quem ainda não fez (CSV)</a></Button>
            <Button size="sm" variant="ghost" onClick={() => setAviso(null)}>Fechar</Button>
          </div>
        </CardContent></Card>
      )}
      <Card className="shadow-none py-0"><CardContent className="p-0 overflow-x-auto">
        <Table>
          <TableHeader><TableRow>
            <TableHead className="pl-4">Missão</TableHead><TableHead>Abre</TableHead><TableHead>Fecha</TableHead><TableHead>Abertura</TableHead><TableHead>Situação</TableHead><TableHead className="pr-4 text-right">Ações</TableHead>
          </TableRow></TableHeader>
          <TableBody>{d.missoes.map((m) => {
            const e = edit[m.codigo]; const fechada = m.estado === 'encerrada'; const r = rotulo(m);
            const alterada = e && (e.abre !== m.abre || e.fecha !== m.fecha || e.modo !== m.modo);
            const doPacote = m.abre === m.pacote.abre && m.fecha === m.pacote.fecha;
            return (
              <TableRow key={m.codigo} className={alterada ? 'bg-[var(--brand-soft)]/40' : ''}>
                <TableCell className="pl-4"><div className="font-medium">{m.codigo} · {m.titulo}</div>
                  <div className="text-xs text-muted-foreground">{m.janela}{doPacote ? '' : ` · instalação: ${fmtData(m.pacote.abre)} a ${fmtData(m.pacote.fecha)}`}{m.atualizadoPor ? ` · mudou: ${m.atualizadoPor.split('@')[0]}` : ''}</div></TableCell>
                <TableCell><Input type="date" aria-label={`Abertura da ${m.codigo}`} value={e?.abre ?? ''} disabled={fechada || busy || m.estado === 'aberta'} onChange={(ev) => set(m.codigo, 'abre', ev.target.value)} className="w-40 tnum" /></TableCell>
                <TableCell><Input type="date" aria-label={`Fechamento da ${m.codigo}`} value={e?.fecha ?? ''} min={d.hoje} disabled={fechada || busy} onChange={(ev) => set(m.codigo, 'fecha', ev.target.value)} className="w-40 tnum" /></TableCell>
                <TableCell>
                  <Select value={e?.modo ?? 'auto'} onValueChange={(v) => set(m.codigo, 'modo', v)} disabled={fechada || busy}>
                    <SelectTrigger className="w-36" aria-label={`Modo de abertura da ${m.codigo}`}><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="auto">Automática</SelectItem><SelectItem value="manual">Manual</SelectItem></SelectContent>
                  </Select>
                </TableCell>
                <TableCell><span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${r.c}`}>{r.t}</span>
                  {m.abertaEm && m.abertaPor && <div className="text-[11px] text-muted-foreground mt-1">aberta por {m.abertaPor.split('@')[0]}</div>}</TableCell>
                <TableCell className="pr-4 text-right whitespace-nowrap">
                  {m.estado === 'bloqueada' && <Button size="sm" variant={m.aguardando ? 'default' : 'outline'} disabled={busy || Boolean(alterada)} onClick={() => void abrir(m.codigo)}><Play className="size-4" />Abrir agora</Button>}
                  {m.estado === 'aberta' && <Button size="sm" variant="outline" className="text-[var(--bad)]" disabled={busy || Boolean(alterada)} onClick={() => void encerrar(m.codigo)}><Square className="size-4" />Encerrar</Button>}
                  <Button size="sm" variant="ghost" asChild><Link to={`/missoes?hoje=${e?.abre ?? m.abre}`} title="Ver o app como os participantes verão no dia da abertura"><Eye className="size-4" />Ver no dia</Link></Button>
                </TableCell>
              </TableRow>
            );
          })}</TableBody>
        </Table>
      </CardContent></Card>
      {avisos.length > 0 && <Alert><AlertDescription><ul className="list-disc pl-4 space-y-0.5">{avisos.map((a) => <li key={a}>{a}</li>)}</ul></AlertDescription></Alert>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" size="sm" disabled={busy} onClick={() => void restaurar()}><RotateCcw className="size-4" />Voltar às datas da instalação</Button>
        <div className="flex gap-2">
          <Button variant="ghost" disabled={busy || mudadas.length === 0} onClick={() => aplicar(d)}>Descartar</Button>
          <Button disabled={busy || mudadas.length === 0} onClick={() => void salvar()}>Salvar {mudadas.length > 0 ? `(${mudadas.length})` : ''}</Button>
        </div>
      </div>
    </div>
  );
}
