import { useCallback, useEffect, useState } from 'react';
import { Alert, AlertDescription, Button, Card, CardContent, Input, Skeleton } from '@databricks/appkit-ui/react';
import { Check, Star, StarOff, X } from 'lucide-react';
import { getJson, ModeracaoSchema, post, type ItemModeracao } from '../api';
import { LoadError } from './ui';

const STATUS: Record<string, { t: string; c: string }> = {
  pendente: { t: 'aguardando', c: 'bg-[var(--warn-bg)] text-[var(--warn)]' },
  aprovada: { t: 'no mural', c: 'bg-[var(--ok-bg)] text-[var(--ok)]' },
  recusada: { t: 'recusada', c: 'bg-[var(--bad-bg)] text-[var(--bad)]' },
};

/** Ambassadors' moderation queue: approve, refuse with a reason, or pick the highlight of the week (+points). */
export function Moderacao({ onMudou, eu, pts = 20 }: { onMudou?: (pendentes: number) => void; eu: string; pts?: number }) {
  const [itens, setItens] = useState<ItemModeracao[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [motivo, setMotivo] = useState<Record<string, string>>({});
  const carregar = useCallback(() => {
    getJson('/api/admin/moderacao', ModeracaoSchema).then((x) => { setItens(x); setErro(null); onMudou?.(x.filter((i) => i.status === 'pendente').length); })
      .catch((e: Error) => setErro(e.message));
  }, [onMudou]);
  useEffect(carregar, [carregar]);
  const agir = async (i: ItemModeracao, acao: 'aprovar' | 'recusar' | 'destaque' | 'tirar_destaque') => {
    if (acao === 'recusar' && (motivo[i.id] ?? '').trim().length < 3) { setMsg('Escreva o motivo da recusa: a pessoa vê o que você escrever.'); return; }
    if (acao === 'recusar' && !window.confirm(`Recusar a publicação "${i.titulo}" de ${i.nome}?`)) return;
    if (acao === 'tirar_destaque' && !window.confirm(`Tirar o destaque de "${i.titulo}"? A pessoa perde os ${pts} pontos do destaque.`)) return;
    const r = await post(`/api/admin/moderacao/${i.id}`, { acao, motivo: motivo[i.id] || undefined });
    setMsg(r.ok ? { aprovar: 'Publicação aprovada: já está no mural.', recusar: 'Publicação recusada. A pessoa vê o motivo.', destaque: `Escolhida como destaque da semana (+${pts} pontos para a pessoa).`, tirar_destaque: 'Destaque retirado.' }[acao] : r.error ?? 'Erro');
    carregar();
  };
  if (erro) return <LoadError what={`Não foi possível carregar a moderação: ${erro}`} onRetry={carregar} />;
  if (!itens) return <Skeleton className="h-48 w-full" />;
  if (itens.length === 0) return <p className="py-8 text-center text-sm text-muted-foreground">Nenhuma publicação ainda. Quando alguém compartilhar na Comunidade, ela aparece aqui para aprovação.</p>;
  return (
    <div className="space-y-3">
      {msg && <Alert><AlertDescription>{msg}</AlertDescription></Alert>}
      {itens.map((i) => {
        const s = STATUS[i.status] ?? STATUS.pendente;
        return (
          <Card key={i.id} className={`shadow-none py-0 gap-0 ${i.status === 'pendente' ? 'border-[var(--warn)]' : ''}`}>
            <CardContent className="p-4 space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className={`rounded-full px-2 py-0.5 font-medium ${s.c}`}>{s.t}</span>
                {i.destaque && <span className="inline-flex items-center gap-1 rounded-full bg-[var(--warn-bg)] px-2 py-0.5 font-medium text-[var(--warn)]"><Star className="size-3 fill-current" />destaque {i.destaque.split('-').reverse().slice(0, 2).join('/')}</span>}
                <span className="text-muted-foreground">{i.nome} · {i.area} · {i.email} · {new Date(i.criadoEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</span>
              </div>
              <div className="font-medium">{i.titulo} <span className="text-xs font-normal text-muted-foreground">({i.tipo})</span></div>
              <p className="text-sm text-muted-foreground whitespace-pre-line">{i.texto}</p>
              {i.pergunta && <p className="text-sm"><span className="text-xs text-muted-foreground">Pergunta ao Genie: </span>{i.pergunta}</p>}
              {i.motivo && <p className="text-xs text-[var(--bad)]">Motivo: {i.motivo}</p>}
              {i.status === 'aprovada' && !i.destaque && i.email === eu && <p className="text-xs text-muted-foreground">Publicação sua: o destaque da semana tem de ser dado por outro embaixador.</p>}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {i.status !== 'aprovada' && <Button size="sm" onClick={() => void agir(i, 'aprovar')}><Check className="size-4" />Aprovar</Button>}
                {i.status === 'aprovada' && !i.destaque && i.email !== eu && <Button size="sm" variant="outline" onClick={() => void agir(i, 'destaque')}><Star className="size-4" />Destaque da semana</Button>}
                {i.destaque && <Button size="sm" variant="ghost" onClick={() => void agir(i, 'tirar_destaque')}><StarOff className="size-4" />Tirar destaque</Button>}
                {i.status !== 'recusada' && (
                  <span className="flex items-center gap-2">
                    <Input value={motivo[i.id] ?? ''} onChange={(e) => setMotivo({ ...motivo, [i.id]: e.target.value })} placeholder="Motivo (a pessoa vê)" className="h-8 w-52" />
                    <Button size="sm" variant="ghost" className="text-[var(--bad)]" onClick={() => void agir(i, 'recusar')}><X className="size-4" />Recusar</Button>
                  </span>
                )}
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
