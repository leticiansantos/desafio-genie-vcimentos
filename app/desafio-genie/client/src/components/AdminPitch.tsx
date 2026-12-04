import { useCallback, useEffect, useMemo, useState } from 'react';
import { z } from 'zod';
import {
  Alert, AlertDescription, Button, Card, CardContent, Dialog, DialogContent, DialogHeader, DialogTitle, Input, Skeleton,
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@databricks/appkit-ui/react';
import { Ban, Download, Eye } from 'lucide-react';
import { getJson, PitchSchema, post } from '../api';
import { useMe } from '../lib/me';
import { LoadError, PersonMark } from './ui';

const ListaSchema = z.array(PitchSchema.extend({ email: z.string(), nome: z.string(), area: z.string() }));
type Item = z.infer<typeof ListaSchema>[number];
const csvCel = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
const nomeCriterio: Record<string, string> = { dor: 'Dor do negócio', caso: 'Caso de uso com o Genie', resultado: 'Resultados alcançados', exemplo: 'Demonstração no Genie One', clareza: 'Clareza e próximo passo' };
const faixa = (n: number) => (n >= 80 ? 'text-[var(--ok)]' : n >= 60 ? 'text-[var(--warn)]' : 'text-[var(--bad)]');

/** Ambassadors: ranking of the best evaluated pitch per person, the transcript and evaluation of any pitch, and annulment. */
export function AdminPitch() {
  const { me } = useMe();
  const [lista, setLista] = useState<Item[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [aberto, setAberto] = useState<Item | null>(null);
  const [motivo, setMotivo] = useState('');
  const carregar = useCallback(() => {
    getJson('/api/admin/pitch', ListaSchema).then((x) => { setLista(x); setErro(null); }).catch((e: Error) => setErro(e.message));
  }, []);
  useEffect(carregar, [carregar]);

  // Best evaluated pitch per person; ties go to whoever got there first (same rule as the server).
  const ranking = useMemo(() => {
    const melhor = new Map<string, Item>();
    for (const p of lista ?? []) {
      if (p.modo !== 'avaliacao' || p.status !== 'avaliado' || p.nota === null) continue;
      const atual = melhor.get(p.email);
      if (!atual || (p.nota > (atual.nota ?? 0)) || (p.nota === atual.nota && p.iniciadoEm < atual.iniciadoEm)) melhor.set(p.email, p);
    }
    return [...melhor.values()].sort((a, b) => (b.nota ?? 0) - (a.nota ?? 0) || a.iniciadoEm.localeCompare(b.iniciadoEm));
  }, [lista]);

  if (erro) return <LoadError what={`Não foi possível carregar os pitches: ${erro}`} onRetry={carregar} />;
  if (!lista || !me) return <Skeleton className="h-64 w-full" />;
  const m7 = me.missoes.find((m) => m.codigo === 'M7');
  const provisorio = !m7 || me.hoje <= m7.fecha;
  const treinos = lista.filter((p) => p.modo === 'treino').length;
  const tentativas = lista.filter((p) => p.modo === 'avaliacao').length;

  const anular = async () => {
    if (!aberto) return;
    if (!window.confirm(`Anular o pitch de ${aberto.nome} (nota ${aberto.nota})? Ele sai do ranking e vale a próxima maior nota da pessoa.`)) return;
    const r = await post(`/api/admin/pitch/${aberto.id}/anular`, { motivo });
    setMsg(r.ok ? { ok: true, t: `Pitch de ${aberto.nome} anulado. Vale a próxima maior nota da pessoa.` } : { ok: false, t: r.error ?? 'Erro' });
    if (r.ok) { setAberto(null); setMotivo(''); carregar(); }
  };
  const baixar = () => {
    const linhas = [['posicao', 'nome', 'email', 'area', 'nota', 'caso', 'data'], ...ranking.map((p, i) => [i + 1, p.nome, p.email, p.area, p.nota ?? '', p.caso, p.iniciadoEm.slice(0, 10)])];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + linhas.map((l) => l.map(csvCel).join(';')).join('\n')], { type: 'text/csv' }));
    a.download = 'ranking-pitch.csv'; a.click();
  };

  return (
    <div className="space-y-3">
      {msg && <Alert variant={msg.ok ? 'default' : 'destructive'}><AlertDescription>{msg.t}</AlertDescription></Alert>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {ranking.length} {ranking.length === 1 ? 'pessoa avaliada' : 'pessoas avaliadas'} · {tentativas} {tentativas === 1 ? 'avaliação' : 'avaliações'} · {treinos} {treinos === 1 ? 'treino' : 'treinos'}.
          {provisorio ? ` Ranking provisório até ${(m7?.fecha ?? '').split('-').reverse().join('/')}, quando o top 10 fecha.` : ' Ranking final: o top 10 está fechado.'}
        </p>
        <Button size="sm" variant="outline" onClick={baixar} disabled={ranking.length === 0}><Download className="size-4" />Ranking (CSV)</Button>
      </div>
      <Card className="shadow-none py-0"><CardContent className="p-0 overflow-x-auto">
        <Table>
          <TableHeader><TableRow><TableHead className="pl-4 w-12">#</TableHead><TableHead>Pessoa</TableHead><TableHead>Caso</TableHead><TableHead className="text-right">Maior nota</TableHead><TableHead className="pr-4 text-right">Ações</TableHead></TableRow></TableHeader>
          <TableBody>{ranking.map((p, i) => (
            <TableRow key={p.id} className={`${i < 10 ? '' : 'opacity-75'} ${i === 9 && ranking.length > 10 ? 'border-b-2 border-[var(--lava)]' : ''}`}>
              <TableCell className={`pl-4 font-semibold tnum ${i < 10 ? 'text-[var(--lava)]' : 'text-muted-foreground'}`}>{i + 1}º</TableCell>
              <TableCell><div className="flex items-center gap-2.5 min-w-0"><PersonMark name={p.nome} size={28} /><div className="min-w-0"><div className="font-medium truncate">{p.nome}</div><div className="text-xs text-muted-foreground truncate">{p.area}</div></div></div></TableCell>
              <TableCell className="max-w-80 truncate text-sm">{p.caso}</TableCell>
              <TableCell className={`text-right font-display text-lg tnum ${faixa(p.nota ?? 0)}`}>{p.nota}</TableCell>
              <TableCell className="pr-4 text-right"><Button size="sm" variant="ghost" onClick={() => setAberto(p)}><Eye className="size-4" />Ver</Button></TableCell>
            </TableRow>
          ))}</TableBody>
        </Table>
        {ranking.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">Nenhum pitch avaliado ainda. O pitch abre na janela da M6 e da M7.</p>}
      </CardContent></Card>

      {lista.some((p) => p.status === 'anulado') && (
        <p className="text-xs text-muted-foreground">Anulados: {lista.filter((p) => p.status === 'anulado').map((p) => `${p.nome} (${p.motivo ?? ''})`).join(' · ')}</p>
      )}

      <Dialog open={Boolean(aberto)} onOpenChange={(o) => { if (!o) { setAberto(null); setMotivo(''); } }}>
        <DialogContent className="sm:max-w-3xl max-h-[88vh] overflow-y-auto">
          {aberto && (
            <>
              <DialogHeader><DialogTitle className="font-display">{aberto.nome} · nota {aberto.nota}</DialogTitle></DialogHeader>
              <div className="space-y-3 text-sm">
                <div className="text-muted-foreground">{aberto.caso} · {aberto.area} · {Math.floor(aberto.duracao / 60)}:{String(aberto.duracao % 60).padStart(2, '0')} · {aberto.telas.length} {aberto.telas.length === 1 ? 'tela' : 'telas'}</div>
                {aberto.avaliacao && (
                  <ul className="grid gap-2 sm:grid-cols-2">{aberto.avaliacao.criterios.map((c) => (
                    <li key={c.id} className="rounded-lg border p-2.5"><div className="flex justify-between"><span className="font-medium">{nomeCriterio[c.id] ?? c.id}</span><span className={`font-semibold tnum ${faixa(c.nota)}`}>{Math.round(c.nota)}</span></div><p className="text-xs text-muted-foreground mt-1">{c.comentario}</p></li>
                  ))}</ul>
                )}
                <div><div className="eyebrow mb-1">Transcrição</div><p className="rounded-lg bg-muted p-3 leading-relaxed whitespace-pre-line">{aberto.transcricao}</p></div>
                {aberto.telas.length > 0 && <div><div className="eyebrow mb-1">Telas descritas</div><ol className="list-decimal pl-5 space-y-1 text-muted-foreground">{aberto.telas.map((t) => <li key={t}>{t}</li>)}</ol></div>}
                <div className="flex flex-wrap items-center gap-2 border-t pt-3">
                  <Input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Motivo da anulação (a pessoa vê)" className="flex-1 min-w-56" />
                  <Button variant="outline" className="text-[var(--bad)]" disabled={motivo.trim().length < 3} onClick={() => void anular()}><Ban className="size-4" />Anular pitch</Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
