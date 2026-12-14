import { useCallback, useEffect, useMemo, useState } from 'react';
import { z } from 'zod';
import {
  Alert, AlertDescription, Button, Card, CardContent, Dialog, DialogContent, DialogHeader, DialogTitle, Input, Skeleton,
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@databricks/appkit-ui/react';
import { Ban, Download, Eye } from 'lucide-react';
import { getJson, PitchSchema, post } from '../api';
import { useMe } from '../lib/me';
import { celCsv } from '../../../shared/csv';
import { fmtAlcancou } from '../lib/tempo';
import { LoadError, PersonMark } from './ui';

const ResumoSchema = z.object({ caso: z.string().default(''), area: z.string().default(''), problema: z.string().default(''), resultado: z.string().default(''),
  dados: z.array(z.string()).default([]), ferramentas: z.array(z.string()).default([]), valor: z.string().default(''), maturidade: z.string().default('ideia'),
  oportunidade: z.object({ tipo: z.string().default('treinamento'), tema: z.string().default('') }).default({ tipo: 'treinamento', tema: '' }), proximo_passo: z.string().default('') });
const ListaSchema = z.array(PitchSchema.extend({ email: z.string(), nome: z.string(), area: z.string(), resumo: ResumoSchema.nullable().catch(null).default(null), alcancadoEm: z.string().nullish() }));
const MATURIDADE: Record<string, string> = { ideia: 'Ideia', prototipo: 'Protótipo com dados', em_uso: 'Em uso' };
const OPORTUNIDADE: Record<string, string> = { treinamento: 'Treinamento', projeto: 'Projeto', divulgar: 'Caso para divulgar' };
const OPORTUNIDADE_TITULO: Record<string, string> = { treinamento: 'Treinamentos pedidos nas ideias', projeto: 'Projetos pedidos nas ideias', divulgar: 'Casos para divulgar' };
type Item = z.infer<typeof ListaSchema>[number];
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

  // Best evaluated pitch per person; ties go to whoever got there first (same rule as the server): alcancadoEm = when the
  // best score was reached (server, ISO UTC); old servers do not send it, so fall back to the pitch start. Last tie-break: e-mail.
  const quando = (p: Item) => p.alcancadoEm ?? p.iniciadoEm;
  const ranking = useMemo(() => {
    const melhor = new Map<string, Item>();
    for (const p of lista ?? []) {
      if (p.modo !== 'avaliacao' || p.status !== 'avaliado' || p.nota === null) continue;
      const atual = melhor.get(p.email);
      if (!atual || (p.nota > (atual.nota ?? 0)) || (p.nota === atual.nota && quando(p) < quando(atual))) melhor.set(p.email, p);
    }
    return [...melhor.values()].sort((a, b) => (b.nota ?? 0) - (a.nota ?? 0) || quando(a).localeCompare(quando(b)) || a.email.localeCompare(b.email));
  }, [lista]);

  if (erro) return <LoadError what={`Não foi possível carregar as ideias: ${erro}`} onRetry={carregar} />;
  if (!lista || !me) return <Skeleton className="h-64 w-full" />;
  const fecha = me.datasJornada?.fase2Fim ?? me.missoes.find((m) => m.codigo === 'M7')?.fecha ?? '';
  const abre = me.datasJornada?.fase2Inicio ?? '';
  const provisorio = !fecha || me.hoje <= fecha;
  const br = (d: string) => d.split('-').reverse().join('/');
  // Opportunities from the summaries: training themes and projects, counted, for next year's plans.
  const comResumo = ranking.filter((p) => p.resumo);
  const contar = (tipo: string) => [...comResumo.filter((p) => p.resumo!.oportunidade.tipo === tipo).reduce((m, p) => { const k = p.resumo!.oportunidade.tema || p.resumo!.caso; m.set(k, (m.get(k) ?? 0) + 1); return m; }, new Map<string, number>())].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const faltamResumo = ranking.length - comResumo.length;
  const gerarResumos = async () => {
    setMsg(null);
    const r = await post('/api/admin/pitch/resumos', {});
    setMsg(r.ok ? { ok: true, t: 'Resumos gerados para as ideias que faltavam.' } : { ok: false, t: r.error ?? 'Erro' });
    carregar();
  };
  const treinos = lista.filter((p) => p.modo === 'treino').length;
  const tentativas = lista.filter((p) => p.modo === 'avaliacao').length;
  const testes = lista.filter((p) => p.modo === 'teste').length;

  const anular = async () => {
    if (!aberto) return;
    if (!window.confirm(`Anular a ideia de ${aberto.nome} (nota ${aberto.nota})? Ela sai do ranking e vale a próxima maior nota da pessoa.`)) return;
    const r = await post(`/api/admin/pitch/${aberto.id}/anular`, { motivo });
    setMsg(r.ok ? { ok: true, t: `Ideia de ${aberto.nome} anulada. Vale a próxima maior nota da pessoa.` } : { ok: false, t: r.error ?? 'Erro' });
    if (r.ok) { setAberto(null); setMotivo(''); carregar(); }
  };
  const baixar = () => {
    const linhas = [['posicao', 'nome', 'email', 'area', 'nota', 'caso', 'data', 'alcancou_em'], ...ranking.map((p, i) => [i + 1, p.nome, p.email, p.area, p.nota ?? '', p.caso, p.iniciadoEm.slice(0, 10), fmtAlcancou(quando(p))])];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + linhas.map((l) => l.map(celCsv).join(';')).join('\n')], { type: 'text/csv' }));
    a.download = 'ranking-ideia.csv'; a.click();
  };

  return (
    <div className="space-y-3">
      {msg && <Alert variant={msg.ok ? 'default' : 'destructive'}><AlertDescription>{msg.t}</AlertDescription></Alert>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {ranking.length} {ranking.length === 1 ? 'pessoa avaliada' : 'pessoas avaliadas'} · {tentativas} {tentativas === 1 ? 'avaliação' : 'avaliações'} · {treinos} {treinos === 1 ? 'treino' : 'treinos'}{testes ? ` · ${testes} ${testes === 1 ? 'ideia de teste' : 'ideias de teste'} (fora do ranking)` : ''}.
          {provisorio ? ` Ranking provisório até ${br(fecha)}, quando o top 10 fecha.` : ' Ranking final: o top 10 está fechado.'}
        </p>
        <div className="flex flex-wrap gap-2">
          {faltamResumo > 0 && <Button size="sm" variant="outline" onClick={() => void gerarResumos()}>Gerar resumos que faltam ({faltamResumo})</Button>}
          <Button size="sm" variant="outline" asChild><a href="/api/admin/pitch/resumos.csv"><Download className="size-4" />Resumo das ideias (CSV)</a></Button>
          <Button size="sm" variant="outline" onClick={baixar} disabled={ranking.length === 0}><Download className="size-4" />Ranking (CSV)</Button>
        </div>
      </div>
      {comResumo.length > 0 && (
        <div className="grid gap-3 md:grid-cols-3">
          {(['treinamento', 'projeto', 'divulgar'] as const).map((tipo) => (
            <Card key={tipo} className="shadow-none py-0"><CardContent className="px-4 py-3 text-sm space-y-1.5">
              <div className="eyebrow text-muted-foreground">{OPORTUNIDADE_TITULO[tipo]}</div>
              {contar(tipo).length === 0 ? <p className="text-xs text-muted-foreground">Nenhum ainda.</p>
                : <ul className="space-y-1">{contar(tipo).map(([k, n]) => <li key={k} className="flex justify-between gap-2"><span className="truncate" title={k}>{k}</span><span className="tnum text-muted-foreground">{n}</span></li>)}</ul>}
            </CardContent></Card>
          ))}
        </div>
      )}
      <Card className="shadow-none py-0"><CardContent className="p-0 overflow-x-auto">
        <Table>
          <TableHeader><TableRow><TableHead className="pl-4 w-12">#</TableHead><TableHead>Pessoa</TableHead><TableHead>Caso</TableHead><TableHead>Oportunidade</TableHead><TableHead className="text-right">Maior nota</TableHead><TableHead>Alcançou em</TableHead><TableHead className="pr-4 text-right">Ações</TableHead></TableRow></TableHeader>
          <TableBody>{ranking.map((p, i) => (
            <TableRow key={p.id} className={`${i < 10 ? '' : 'opacity-75'} ${i === 9 && ranking.length > 10 ? 'border-b-2 border-[var(--lava)]' : ''}`}>
              <TableCell className={`pl-4 font-semibold tnum ${i < 10 ? 'text-[var(--lava)]' : 'text-muted-foreground'}`}>{i + 1}º</TableCell>
              <TableCell><div className="flex items-center gap-2.5 min-w-0"><PersonMark name={p.nome} size={28} /><div className="min-w-0"><div className="font-medium truncate">{p.nome}</div><div className="text-xs text-muted-foreground truncate">{p.area}</div></div></div></TableCell>
              <TableCell className="max-w-80 truncate text-sm">{p.resumo?.caso || p.caso}</TableCell>
              <TableCell className="text-xs text-muted-foreground">{p.resumo ? `${OPORTUNIDADE[p.resumo.oportunidade.tipo] ?? p.resumo.oportunidade.tipo} · ${MATURIDADE[p.resumo.maturidade] ?? p.resumo.maturidade}` : 'resumo pendente'}</TableCell>
              <TableCell className={`text-right font-display text-lg tnum ${faixa(p.nota ?? 0)}`}>{p.nota}</TableCell>
              <TableCell className="text-xs text-muted-foreground tnum whitespace-nowrap">{fmtAlcancou(quando(p)) || '–'}</TableCell>
              <TableCell className="pr-4 text-right"><Button size="sm" variant="ghost" onClick={() => setAberto(p)}><Eye className="size-4" />Ver</Button></TableCell>
            </TableRow>
          ))}</TableBody>
        </Table>
        <p className="px-4 py-2 text-xs text-muted-foreground">Empate: fica na frente quem chegou primeiro à nota (data e horário de Brasília).</p>
        {ranking.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">{abre ? `Nenhuma ideia avaliada ainda. O Genie Ideia abre em ${br(abre)} e fecha em ${br(fecha)}.` : 'Nenhuma ideia avaliada ainda.'}</p>}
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
                {aberto.resumo && (
                  <div className="rounded-lg border bg-muted/30 p-3 space-y-1.5">
                    <div className="eyebrow">Resumo para os próximos passos</div>
                    <p><span className="font-medium">Problema:</span> {aberto.resumo.problema}</p>
                    <p><span className="font-medium">Resultado:</span> {aberto.resumo.resultado}</p>
                    {aberto.resumo.valor && <p><span className="font-medium">Valor:</span> {aberto.resumo.valor}</p>}
                    <p className="text-muted-foreground">Dados: {aberto.resumo.dados.join(', ') || 'não citados'} · Ferramentas: {aberto.resumo.ferramentas.join(', ') || 'não citadas'}</p>
                    <p><span className="font-medium">{OPORTUNIDADE[aberto.resumo.oportunidade.tipo] ?? 'Oportunidade'}:</span> {aberto.resumo.oportunidade.tema} · {MATURIDADE[aberto.resumo.maturidade] ?? aberto.resumo.maturidade}</p>
                    <p><span className="font-medium">Próximo passo:</span> {aberto.resumo.proximo_passo} · contato: {aberto.email}</p>
                  </div>
                )}
                {aberto.avaliacao && (
                  <ul className="grid gap-2 sm:grid-cols-2">{aberto.avaliacao.criterios.map((c) => (
                    <li key={c.id} className="rounded-lg border p-2.5"><div className="flex justify-between"><span className="font-medium">{nomeCriterio[c.id] ?? c.id}</span><span className={`font-semibold tnum ${faixa(c.nota)}`}>{Math.round(c.nota)}</span></div><p className="text-xs text-muted-foreground mt-1">{c.comentario}</p></li>
                  ))}</ul>
                )}
                <div><div className="eyebrow mb-1">Transcrição</div><p className="rounded-lg bg-muted p-3 leading-relaxed whitespace-pre-line">{aberto.transcricao}</p></div>
                {aberto.telas.length > 0 && <div><div className="eyebrow mb-1">Telas descritas</div><ol className="list-decimal pl-5 space-y-1 text-muted-foreground">{aberto.telas.map((t) => <li key={t}>{t}</li>)}</ol></div>}
                <div className="flex flex-wrap items-center gap-2 border-t pt-3">
                  <Input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Motivo da anulação (a pessoa vê)" className="flex-1 min-w-56" />
                  <Button variant="outline" className="text-[var(--bad)]" disabled={motivo.trim().length < 3} onClick={() => void anular()}><Ban className="size-4" />Anular ideia</Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
