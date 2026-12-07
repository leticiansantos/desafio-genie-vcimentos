import { useCallback, useEffect, useState } from 'react';
import { Alert, AlertDescription, Button, Card, CardContent, Input, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Skeleton } from '@databricks/appkit-ui/react';
import { ArrowDown, ArrowUp, Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import { AdminVideosSchema, getJson, post, type AdminVideo } from '../api';
import { miniatura } from '../lib/youtube';
import { LoadError, SectionTitle } from './ui';

const ID = /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})|^([A-Za-z0-9_-]{11})$/;
const idDe = (url: string) => { const m = ID.exec(url.trim()); return m ? (m[1] ?? m[2] ?? null) : null; };

/** Ambassadors manage the learn area: hide videos of the package and add their own YouTube videos. */
export function AdminVideos() {
  const [lista, setLista] = useState<AdminVideo[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [url, setUrl] = useState('');
  const [titulo, setTitulo] = useState('');
  const [resumo, setResumo] = useState('');
  const [nivel, setNivel] = useState<'Começar' | 'Ir além'>('Começar');
  const carregar = useCallback(() => {
    getJson('/api/admin/aprenda', AdminVideosSchema).then((x) => { setLista(x); setErro(null); }).catch((e: Error) => setErro(e.message));
  }, []);
  useEffect(carregar, [carregar]);
  if (erro) return <LoadError what={`Não foi possível carregar os vídeos: ${erro}`} onRetry={carregar} />;
  if (!lista) return <Skeleton className="h-64 w-full" />;
  const id = idDe(url);
  const agir = async (p: Promise<{ ok: boolean; error?: string }>, ok: string) => { const r = await p; setMsg(r.ok ? { ok: true, t: ok } : { ok: false, t: r.error ?? 'Erro' }); carregar(); return r.ok; };
  // Move a video one place up or down; the new order is saved right away and is the order of the Aprenda area.
  const mover = async (i: number, d: -1 | 1) => {
    const j = i + d; if (j < 0 || j >= lista.length) return;
    const nova = [...lista]; [nova[i], nova[j]] = [nova[j], nova[i]];
    setLista(nova);
    const r = await post('/api/admin/aprenda/ordem', { ids: nova.map((v) => v.id) });
    if (!r.ok) { setMsg({ ok: false, t: r.error ?? 'Não consegui salvar a ordem.' }); carregar(); }
  };
  const adicionar = async () => {
    // The form is cleared only when the video was really added.
    if (await agir(post('/api/admin/aprenda/video', { url, titulo, resumo, nivel }), 'Vídeo adicionado: já aparece na área Aprenda.')) { setUrl(''); setTitulo(''); setResumo(''); }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
      <div className="space-y-2">
        <SectionTitle>Vídeos na área Aprenda</SectionTitle>
        {msg && <Alert variant={msg.ok ? 'default' : 'destructive'}><AlertDescription>{msg.t}</AlertDescription></Alert>}
        <p className="text-xs text-muted-foreground">Use as setas para mudar a ordem: é a ordem em que os vídeos aparecem na área Aprenda.</p>
        {lista.map((v, i) => (
          <Card key={v.id} className={`shadow-none py-0 gap-0 ${v.oculto ? 'opacity-60' : ''}`}>
            <CardContent className="p-3 flex items-center gap-3">
              <div className="flex shrink-0 flex-col">
                <button type="button" disabled={i === 0} onClick={() => void mover(i, -1)} aria-label={`Subir ${v.titulo}`} className="rounded p-0.5 text-muted-foreground hover:bg-muted disabled:opacity-30"><ArrowUp className="size-4" /></button>
                <button type="button" disabled={i === lista.length - 1} onClick={() => void mover(i, 1)} aria-label={`Descer ${v.titulo}`} className="rounded p-0.5 text-muted-foreground hover:bg-muted disabled:opacity-30"><ArrowDown className="size-4" /></button>
              </div>
              <img src={miniatura(v.id)} alt="" className="h-14 w-24 shrink-0 rounded-md object-cover bg-muted" loading="lazy" />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium truncate">{v.titulo}</div>
                <div className="text-xs text-muted-foreground tnum">{v.extra ? 'acrescentado pelos embaixadores' : 'do programa'} · {v.nivel} · {v.vistos} {v.vistos === 1 ? 'pessoa assistiu' : 'pessoas assistiram'}{v.oculto ? ' · oculto' : ''}</div>
              </div>
              {v.extra
                ? <Button size="sm" variant="ghost" className="text-[var(--bad)]" onClick={() => { if (window.confirm(`Remover o vídeo "${v.titulo}" da área Aprenda?`)) void agir(post(`/api/admin/aprenda/video/${v.id}`, {}, 'DELETE'), 'Vídeo removido.'); }}><Trash2 className="size-4" />Remover</Button>
                : <Button size="sm" variant="ghost" onClick={() => void agir(post('/api/admin/aprenda/ocultar', { id: v.id, oculto: !v.oculto }), v.oculto ? 'Vídeo visível de novo.' : 'Vídeo oculto para os participantes.')}>
                    {v.oculto ? <><Eye className="size-4" />Mostrar</> : <><EyeOff className="size-4" />Ocultar</>}</Button>}
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="shadow-none py-0 gap-0 h-fit">
        <CardContent className="p-5 space-y-3">
          <SectionTitle>Adicionar vídeo do YouTube</SectionTitle>
          <div className="space-y-1"><Label htmlFor="v-url" className="text-xs text-muted-foreground">Link do vídeo</Label>
            <Input id="v-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.youtube.com/watch?v=..." /></div>
          {url && (id ? <img src={miniatura(id)} alt="Prévia" className="w-full max-w-64 rounded-md aspect-video object-cover bg-muted" />
            : <p className="text-xs text-[var(--bad)]">Link do YouTube inválido.</p>)}
          <div className="space-y-1"><Label htmlFor="v-tit" className="text-xs text-muted-foreground">Título</Label>
            <Input id="v-tit" maxLength={120} value={titulo} onChange={(e) => setTitulo(e.target.value)} /></div>
          <div className="space-y-1"><Label htmlFor="v-res" className="text-xs text-muted-foreground">Resumo em uma linha <span className="tnum">({resumo.length}/200)</span></Label>
            <Input id="v-res" maxLength={200} value={resumo} onChange={(e) => setResumo(e.target.value)} /></div>
          <div className="space-y-1"><Label className="text-xs text-muted-foreground">Nível</Label>
            <Select value={nivel} onValueChange={(v) => setNivel(v === 'Ir além' ? 'Ir além' : 'Começar')}>
              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="Começar">Começar</SelectItem><SelectItem value="Ir além">Ir além</SelectItem></SelectContent>
            </Select></div>
          <Button onClick={() => void adicionar()} disabled={!id || titulo.trim().length < 3 || resumo.trim().length < 3}><Plus className="size-4" />Adicionar</Button>
          <p className="text-xs text-muted-foreground">Prefira vídeos curtos do canal oficial da Databricks. Vídeos acrescentados podem ser removidos; os do programa, só ocultados.</p>
        </CardContent>
      </Card>
    </div>
  );
}
