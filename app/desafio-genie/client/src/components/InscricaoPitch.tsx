import { useEffect, useMemo, useState } from 'react';
import { ideiasSugeridas } from '../lib/ideiasSugeridas';
import { z } from 'zod';
import { Alert, AlertDescription, Button, Input, Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue, Textarea } from '@databricks/appkit-ui/react';
import { Lightbulb, Mic } from 'lucide-react';
import { fmtData, getJson, post } from '../api';
import { FotoCamiseta } from './PremiosJornada';
import { useIdioma } from '../i18n';
import { useMe } from '../lib/me';

const CasosSchema = z.object({
  ativo: z.boolean(),
  workshops: z.array(z.object({ id: z.string(), nome: z.string() })).default([]),
  casos: z.array(z.object({ id: z.string(), workshop: z.string(), area: z.string(), titulo: z.string() })).default([]),
  meus: z.array(z.object({ id: z.string(), titulo: z.string() })).default([]),
});
const PlanilhasSchema = z.object({ planilhas: z.array(z.object({ arquivo: z.string(), tabela: z.string() })) });

export interface Inscricao { tema: string; casoId: string | null; fonte: string; problema: string; camiseta: string; unidade: string }
const TAMANHOS = ['PP', 'P', 'M', 'G', 'GG', 'XGG'];
const NOVO = '__novo__';

/**
 * Genie Pitch sign-up (step 4 of phase 1): theme, starting case, the data the pitch will use and the T-shirt (for the
 * top 200 of the pitch ranking). Open from now until the end of the pitch window; it can be edited.
 */
export function InscricaoPitch({ atual, area, onFeito, onCancelar }: { atual: Inscricao | null; area: string | null; onFeito: () => void; onCancelar: () => void }) {
  const { t, idioma } = useIdioma();
  const { me } = useMe();
  const [casos, setCasos] = useState<z.infer<typeof CasosSchema> | null>(null);
  const [planilhas, setPlanilhas] = useState<{ arquivo: string; tabela: string }[]>([]);
  useEffect(() => {
    getJson('/api/dados/casos', CasosSchema).then(setCasos).catch(() => setCasos(null));
    getJson('/api/dados/planilhas', PlanilhasSchema).then((x) => setPlanilhas(x.planilhas)).catch(() => setPlanilhas([]));
  }, []);
  const [tema, setTema] = useState(atual?.tema ?? '');
  const [caso, setCaso] = useState(atual?.casoId ?? NOVO);
  const [fonte, setFonte] = useState(atual?.fonte ?? 'genie_one');
  const [problema, setProblema] = useState(atual?.problema ?? '');
  const [tam, setTam] = useState(atual?.camiseta ?? '');
  const [un, setUn] = useState(atual?.unidade ?? '');
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  // The cases of the person's area come first; then the other workshops.
  const grupos = useMemo(() => {
    if (!casos?.ativo) return [];
    const nome = new Map(casos.workshops.map((w) => [w.id, w.nome]));
    const daArea = casos.casos.filter((c) => area && c.area.toLowerCase().includes(area.toLowerCase().split(/[ /]/)[0]));
    const outros = casos.casos.filter((c) => !daArea.includes(c));
    const porWs = new Map<string, typeof outros>();
    for (const c of outros) porWs.set(c.workshop, [...(porWs.get(c.workshop) ?? []), c]);
    return [...(daArea.length ? [{ rotulo: area ?? '', casos: daArea }] : []), ...[...porWs].map(([w, cs]) => ({ rotulo: nome.get(w) ?? w, casos: cs }))];
  }, [casos, area]);
  const escolherCaso = (v: string) => {
    setCaso(v);
    const c = casos?.casos.find((x) => x.id === v) ?? casos?.meus.find((x) => x.id === v);
    if (c && !tema.trim()) setTema(c.titulo);
  };
  const faltam = [tema.trim().length < 3 && t('jornada.inscricao.tema'), problema.trim().length < 5 && t('jornada.inscricao.faltaProblema'), !tam && t('jornada.inscricao.camiseta'), un.trim().length < 2 && t('jornada.inscricao.unidade')].filter(Boolean) as string[];
  const pronto = faltam.length === 0;
  const enviar = async () => {
    setEnviando(true); setErro(null);
    const r = await post('/api/jornada/inscricao', { tema, casoId: caso === NOVO ? null : caso, fonte, problema, camiseta: tam, unidade: un });
    setEnviando(false);
    if (r.ok) onFeito(); else setErro(r.error ?? t('jornada.inscricao.erro'));
  };
  // Real labels tied to their fields: screen readers announce the name of each one.
  const rotulo = (txt: string, id?: string) => (id ? <label htmlFor={id} className="block text-xs font-medium text-muted-foreground">{txt}</label> : <div className="text-xs font-medium text-muted-foreground">{txt}</div>);
  return (
    <div className="mt-2 space-y-4 rounded-lg border border-[var(--brand)]/40 bg-[var(--brand-soft)]/30 p-4 text-sm">
      <div className="flex items-center gap-2 font-medium"><Mic className="size-4 text-[var(--brand)]" />{t('jornada.inscricao.titulo')}</div>
      <div className="space-y-1">{rotulo(t('jornada.inscricao.caso'))}
        <Select value={caso} onValueChange={escolherCaso}>
          <SelectTrigger className="bg-card"><SelectValue placeholder={t('jornada.inscricao.escolhaCaso')} /></SelectTrigger>
          <SelectContent>
            <SelectItem value={NOVO}>{t('jornada.inscricao.casoNovo')}</SelectItem>
            {(casos?.meus.length ?? 0) > 0 && <SelectGroup><SelectLabel>{t('jornada.inscricao.casoProprio')}</SelectLabel>{casos!.meus.map((c) => <SelectItem key={c.id} value={c.id}>{c.titulo}</SelectItem>)}</SelectGroup>}
            {grupos.map((g) => <SelectGroup key={g.rotulo}><SelectLabel>{g.rotulo}</SelectLabel>{g.casos.map((c) => <SelectItem key={c.id} value={c.id}>{c.titulo}</SelectItem>)}</SelectGroup>)}
          </SelectContent>
        </Select>
      </div>
      {!atual && (
        <div className="space-y-2 rounded-md border border-dashed border-[var(--brand)]/50 bg-card p-3">
          <div className="flex items-center gap-1.5 font-medium"><Lightbulb className="size-4 text-[var(--brand)]" />{t('jornada.inscricao.sugestaoTitulo')}</div>
          <p className="text-xs text-muted-foreground">{t('jornada.inscricao.sugestaoTexto', { data: fmtData(me?.datasJornada?.fase2Inicio ?? '') })}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {ideiasSugeridas(area, idioma).map((s, i) => (
              <button key={s.tema} type="button" onClick={() => { setTema(s.tema); setProblema(s.problema); setFonte('genie_one'); }}
                className={`rounded-md border p-2.5 text-left transition-colors hover:border-[var(--brand)] ${tema === s.tema ? 'border-[var(--brand)] bg-[var(--brand-soft)]' : 'bg-card'}`}>
                <span className="block text-[11px] uppercase tracking-wide text-muted-foreground">{t(i === 0 ? 'jornada.inscricao.sugestaoArea' : 'jornada.inscricao.sugestaoGeral')}</span>
                <span className="block font-medium">{s.tema}</span>
                <span className="block text-xs text-muted-foreground">{s.problema}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="space-y-1">{rotulo(t('jornada.inscricao.tema'), 'insc-tema')}<Input id="insc-tema" className="bg-card" value={tema} maxLength={120} onChange={(e) => setTema(e.target.value)} placeholder={t('jornada.inscricao.temaPh')} /></div>
      <div className="space-y-1">{rotulo(t('jornada.inscricao.problema'), 'insc-problema')}<Textarea id="insc-problema" className="bg-card min-h-16" value={problema} maxLength={300} onChange={(e) => setProblema(e.target.value)} /></div>
      <div className="space-y-1.5">{rotulo(t('jornada.inscricao.fonte'))}
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" variant={fonte === 'genie_one' ? 'default' : 'outline'} onClick={() => setFonte('genie_one')}>{t('jornada.inscricao.fonteGenieOne')}</Button>
          {planilhas.filter((p, i) => planilhas.findIndex((q) => q.arquivo === p.arquivo) === i).map((p) => <Button key={p.tabela} size="sm" variant={fonte === `planilha:${p.tabela}` ? 'default' : 'outline'} onClick={() => setFonte(`planilha:${p.tabela}`)}>{t('jornada.inscricao.fontePlanilha')}: {p.arquivo}</Button>)}
        </div>
        {planilhas.length === 0 && <p className="text-xs text-muted-foreground">{t('jornada.inscricao.semPlanilha')}</p>}
      </div>
      <div className="space-y-1.5">{rotulo(t('jornada.inscricao.camiseta'))}
        <div className="flex flex-wrap items-center gap-1.5"><FotoCamiseta className="size-12 mr-1" />{TAMANHOS.map((x) => <Button key={x} size="sm" variant={tam === x ? 'default' : 'outline'} className="h-8 w-12" onClick={() => setTam(x)}>{x}</Button>)}</div>
        <Input className="bg-card" aria-label={t('jornada.inscricao.unidade')} value={un} maxLength={120} onChange={(e) => setUn(e.target.value)} placeholder={t('jornada.inscricao.unidade')} />
        <p className="text-xs text-muted-foreground">{t('jornada.inscricao.regra')}</p>
      </div>
      {erro && <Alert variant="destructive"><AlertDescription>{erro}</AlertDescription></Alert>}
      <p className="text-xs leading-snug text-muted-foreground">{t('jornada.inscricao.consentimento')}</p>
      {!pronto && <p role="status" className="text-xs font-medium text-[var(--warn)]">{t('jornada.erros.falta', { itens: faltam.join(', ').toLowerCase() })}</p>}
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void enviar()} disabled={!pronto || enviando}>{atual ? t('jornada.inscricao.atualizar') : t('jornada.inscricao.enviar')}</Button>
        <Button variant="ghost" onClick={onCancelar}>{t('jornada.inscricao.cancelar')}</Button>
      </div>
    </div>
  );
}
