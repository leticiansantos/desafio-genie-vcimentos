import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Alert, AlertDescription, Button, Card, CardContent, Label, Skeleton, Switch } from '@databricks/appkit-ui/react';
import { getJson, post } from '../api';
import { useMe } from '../lib/me';

const Opcoes = z.object({ dicasPergunta: z.boolean() });
type Opcoes = z.infer<typeof Opcoes>;

/** Personalização: whether the question tips appear while typing, for everyone. */
export function OpcoesPerguntas() {
  const { recarregar } = useMe();
  const [orig, setOrig] = useState<Opcoes | null>(null);
  const [o, setO] = useState<Opcoes | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    getJson('/api/admin/marca', Opcoes.passthrough()).then((m) => {
      const v = { dicasPergunta: m.dicasPergunta };
      setOrig(v); setO(v);
    }).catch((e: Error) => setMsg({ ok: false, t: e.message }));
  }, []);
  if (!o || !orig) return msg ? <Alert variant="destructive"><AlertDescription>{msg.t}</AlertDescription></Alert> : <Skeleton className="h-40 w-full" />;

  const mudou = o.dicasPergunta !== orig.dicasPergunta;
  const salvar = async () => {
    setBusy(true);
    const r = await post('/api/admin/marca', o);
    setBusy(false);
    if (!r.ok) { setMsg({ ok: false, t: r.error ?? 'Erro' }); return; }
    setOrig(o); setMsg({ ok: true, t: 'Salvo. Vale para todos na próxima resposta do Genie.' }); recarregar();
  };

  return (
    <Card className="shadow-none py-0"><CardContent className="p-4 sm:p-5 space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div><Label htmlFor="op-dicas" className="text-sm font-medium">Dicas enquanto a pessoa digita</Label>
          <p className="text-xs text-muted-foreground">Período, métrica, recorte e foco, abaixo do campo de pergunta.</p></div>
        <Switch id="op-dicas" checked={o.dicasPergunta} onCheckedChange={(v) => setO({ ...o, dicasPergunta: v })} />
      </div>
      {msg && <Alert variant={msg.ok ? 'default' : 'destructive'}><AlertDescription>{msg.t}</AlertDescription></Alert>}
      <div className="flex justify-end gap-2 border-t pt-4">
        <Button variant="ghost" disabled={!mudou || busy} onClick={() => { setO(orig); setMsg(null); }}>Descartar</Button>
        <Button disabled={!mudou || busy} onClick={() => void salvar()}>Salvar para todos</Button>
      </div>
    </CardContent></Card>
  );
}
