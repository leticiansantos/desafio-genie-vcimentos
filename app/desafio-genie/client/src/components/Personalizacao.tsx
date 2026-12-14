import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { Alert, AlertDescription, Button, Card, CardContent, Input, Label, Skeleton, Textarea } from '@databricks/appkit-ui/react';
import { ImageUp, RotateCcw, Trash2 } from 'lucide-react';
import { getJson, post } from '../api';
import { useMe } from '../lib/me';
import { AppBrand, ClientMark, LoadError } from './ui';

const MarcaSchema = z.object({ logo: z.string().nullable(), cor: z.string().nullable(), boasVindas: z.string(), canalTeams: z.string(), canalPadrao: z.string() });
type Marca = z.infer<typeof MarcaSchema>;
const LOGO_MAX = 300 * 1024;
const TIPOS = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];

/** WCAG contrast of a #RRGGBB colour against white (same rule the server applies). */
function contraste(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 1.05 / (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] + 0.05);
}

/** Customer branding set by the ambassadors: logo, accent colour, welcome note and Teams channel, with a live preview. */
export function Personalizacao() {
  const { me, recarregar } = useMe();
  const [orig, setOrig] = useState<Marca | null>(null);
  const [logo, setLogo] = useState<string | null>(null);
  const [cor, setCor] = useState<string>('');
  const [boasVindas, setBoasVindas] = useState('');
  const [canal, setCanal] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);

  useEffect(() => {
    getJson('/api/admin/marca', MarcaSchema).then((m) => { setOrig(m); setLogo(m.logo); setCor(m.cor ?? ''); setBoasVindas(m.boasVindas); setCanal(m.canalTeams); })
      .catch((e: Error) => setErro(e.message));
  }, []);
  if (erro) return <LoadError what={`Não foi possível carregar a personalização: ${erro}`} />;
  if (!orig || !me) return <Skeleton className="h-72 w-full" />;

  const corValida = /^#[0-9a-fA-F]{6}$/.test(cor);
  const ratio = corValida ? contraste(cor) : null;
  // The accent also colours small text: WCAG asks 4.5:1 for normal-size text.
  const corOk = !cor || (ratio !== null && ratio >= 4.5);
  const mudou = logo !== orig.logo || (cor || null) !== orig.cor || boasVindas !== orig.boasVindas || canal !== orig.canalTeams;
  const previewCor = corValida && corOk ? cor : 'var(--lava)';

  const escolher = (f: File | undefined) => {
    setMsg(null);
    if (!f) return;
    if (!TIPOS.includes(f.type)) { setMsg({ ok: false, t: 'Use PNG, JPG, WebP ou SVG.' }); return; }
    if (f.size > LOGO_MAX) { setMsg({ ok: false, t: `O logo tem ${Math.round(f.size / 1024)} KB; o máximo é 300 KB.` }); return; }
    const r = new FileReader();
    r.onload = () => setLogo(typeof r.result === 'string' ? r.result : null);
    r.readAsDataURL(f);
  };
  const salvar = async () => {
    setBusy(true);
    const r = await post('/api/admin/marca', { logo: logo ?? null, cor: cor || null, boasVindas, canalTeams: canal });
    setBusy(false);
    if (!r.ok) { setMsg({ ok: false, t: r.error ?? 'Erro' }); return; }
    setOrig({ ...orig, logo, cor: cor ? cor.toUpperCase() : null, boasVindas, canalTeams: canal });
    setMsg({ ok: true, t: 'Personalização salva. Todos os participantes já veem a nova versão.' });
    recarregar();
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_0.9fr]">
      <Card className="shadow-none py-0 gap-0">
        <CardContent className="p-5 space-y-5">
          <div>
            <Label className="text-sm font-medium">{me.jornada === 'dados' ? 'Logo da empresa' : `Logo da ${me.empresaCurta}`}</Label>
            <p className="text-xs text-muted-foreground mt-0.5">PNG, JPG, WebP ou SVG até 300 KB. Quadrado ou horizontal, com fundo transparente ou branco.</p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <ClientMark name={me.empresaCurta} logo={logo} size={56} />
              <input ref={arquivo} type="file" accept={TIPOS.join(',')} className="hidden" onChange={(e) => { escolher(e.target.files?.[0]); e.target.value = ''; }} />
              <Button size="sm" variant="outline" onClick={() => arquivo.current?.click()}><ImageUp className="size-4" />{logo ? 'Trocar logo' : 'Enviar logo'}</Button>
              {logo && <Button size="sm" variant="ghost" onClick={() => setLogo(null)}><Trash2 className="size-4" />Remover</Button>}
            </div>
          </div>

          <div>
            <Label htmlFor="cor" className="text-sm font-medium">Cor de destaque</Label>
            <p className="text-xs text-muted-foreground mt-0.5">{me.jornada === 'dados' ? 'Usada no menu ativo, nos destaques e no ranking.' : 'Usada na missão da vez, no menu ativo e no pódio.'} Os botões continuam azuis. Vazio = vermelho Databricks.</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <input type="color" aria-label="Escolher cor" value={corValida ? cor : '#FF3621'} onChange={(e) => setCor(e.target.value.toUpperCase())} className="h-9 w-12 cursor-pointer rounded-md border bg-card p-1" />
              <Input id="cor" value={cor} onChange={(e) => setCor(e.target.value.trim())} placeholder="#E30613" className="w-32 tnum" />
              {cor && <Button size="sm" variant="ghost" onClick={() => setCor('')}><RotateCcw className="size-4" />Padrão</Button>}
              {ratio !== null && <span className={`text-xs tnum ${corOk ? 'text-[var(--ok)]' : 'text-[var(--bad)]'}`}>contraste {ratio.toFixed(1)}:1 {corOk ? 'ok' : '(mínimo 4,5:1)'}</span>}
              {cor && !corValida && <span className="text-xs text-[var(--bad)]">Use o formato #RRGGBB</span>}
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="boas" className="text-sm font-medium">Recado dos embaixadores <span className="font-normal text-xs text-muted-foreground tnum">({boasVindas.length}/400)</span></Label>
            <p className="text-xs text-muted-foreground">Aparece no topo da tela inicial de todos. Deixe vazio para não mostrar.</p>
            <Textarea id="boas" rows={3} maxLength={400} value={boasVindas} onChange={(e) => setBoasVindas(e.target.value)} placeholder={me.jornada === 'dados' ? 'Ex.: Faltam 5 dias para a Tarefa 1 fechar: faça os 4 passos e inscreva-se no Genie Ideia.' : 'Ex.: Bem-vindos! Esta semana vale a M1: faça sua primeira pergunta ao Genie até sexta.'} />
          </div>

          <div className="space-y-1">
            <Label htmlFor="canal" className="text-sm font-medium">Canal do programa no Teams</Label>
            <Input id="canal" maxLength={120} value={canal} onChange={(e) => setCanal(e.target.value)} placeholder={orig.canalPadrao} />
          </div>

          {msg && <Alert variant={msg.ok ? 'default' : 'destructive'}><AlertDescription>{msg.t}</AlertDescription></Alert>}
          <div className="flex justify-end gap-2 border-t pt-4">
            <Button variant="ghost" disabled={!mudou || busy} onClick={() => { setLogo(orig.logo); setCor(orig.cor ?? ''); setBoasVindas(orig.boasVindas); setCanal(orig.canalTeams); setMsg(null); }}>Descartar</Button>
            <Button disabled={!mudou || busy || !corOk || (Boolean(cor) && !corValida)} onClick={() => void salvar()}>Salvar para todos</Button>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-2">
        <div className="eyebrow">Pré-visualização</div>
        <div className="overflow-hidden rounded-xl border bg-background" style={{ ['--cliente' as string]: previewCor, ['--cliente-soft' as string]: `color-mix(in oklch, ${previewCor} 14%, var(--card))` }}>
          <div className="flex items-center gap-2.5 border-b bg-card px-3 py-2.5">
            <ClientMark name={me.empresaCurta} logo={logo} size={me.jornada === 'dados' ? 23 : 28} largo={me.jornada === 'dados'} />
            <span className="text-muted-foreground/60 text-sm">×</span>
            {me.jornada === 'dados' ? <AppBrand /> : <span><AppBrand /><span className="block eyebrow leading-3">{me.empresaCurta}</span></span>}
            <span className="ml-auto rounded-md bg-[var(--cliente-soft)] px-2.5 py-1 text-xs font-medium relative after:absolute after:inset-x-2 after:-bottom-[9px] after:h-0.5 after:rounded-full after:bg-[var(--cliente)]">Início</span>
          </div>
          <div className="p-3 space-y-3">
            {boasVindas.trim() && (
              <div className="rounded-lg border border-[var(--cliente)] bg-[var(--cliente-soft)] px-3 py-2 text-xs"><span className="font-semibold">Recado dos embaixadores: </span>{boasVindas}</div>
            )}
            {me.jornada === 'dados' ? (
              <div className="space-y-2 rounded-lg border bg-gradient-to-br from-[var(--cliente-soft)] to-card p-3">
                <div className="eyebrow text-muted-foreground">Desafio +IA</div>
                <div className="font-display text-base">Olá, Ana</div>
                <div className="grid grid-cols-4 gap-1.5">{['Passos 2/4', 'Inscritos 48', 'Prêmios', 'Dias 12'].map((x) => (
                  <div key={x} className="rounded-md border bg-card px-1.5 py-1.5 text-[10px] text-muted-foreground">{x}</div>
                ))}</div>
                <div className="rounded-md border border-[var(--cliente)] bg-card px-2 py-1.5 text-[11px]"><span className="font-semibold" style={{ color: 'var(--cliente)' }}>Ranking:</span> você está em 18º · top 200 ganha a camiseta</div>
              </div>
            ) : (<>
            <div className="overflow-hidden rounded-lg border border-[var(--cliente)] bg-card">
              <div className="h-1 bg-[var(--cliente)]" />
              <div className="p-3">
                <div className="eyebrow" style={{ color: 'var(--cliente)' }}>Missão da vez · M1</div>
                <div className="font-display text-base">Registro e primeira pergunta</div>
                <span className="mt-2 inline-block rounded-full bg-[var(--cliente-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--cliente)]">vale +{(me.missoes[0]?.pontosMissao ?? 0) + (me.missoes[0]?.pontosQuiz ?? 0)} pts</span>
              </div>
            </div>
            <div className="flex items-end justify-center gap-1.5 pt-1">
              {[{ h: 'h-8', n: 2 }, { h: 'h-12', n: 1 }, { h: 'h-6', n: 3 }].map((p) => (
                <div key={p.n} className={`w-12 rounded-t-md ${p.h} ${p.n === 1 ? 'bg-[var(--cliente)] text-white' : 'bg-muted text-muted-foreground'} flex items-start justify-center pt-1 text-xs font-semibold`}>{p.n}</div>
              ))}
            </div>
            </>)}
          </div>
        </div>
        <p className="text-xs text-muted-foreground">{me.jornada === 'dados' ? 'É assim que o cabeçalho, o quadro do Início e o ranking ficam para os participantes.' : 'É assim que o cabeçalho, a missão da vez e o pódio ficam para os participantes.'}</p>
      </div>
    </div>
  );
}
