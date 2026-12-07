import { useCallback, useEffect, useState } from 'react';
import { z } from 'zod';
import { Button, Card, CardContent, Skeleton } from '@databricks/appkit-ui/react';
import { CheckCircle2, ExternalLink, Plug, RefreshCw } from 'lucide-react';
import { getJson } from '../api';
import { useIdioma } from '../i18n';

const Schema = z.object({ disponivel: z.boolean(), motivo: z.string().optional(), urlGerenciar: z.string().default(''), conectores: z.array(z.object({ id: z.string(), titulo: z.string(), conectado: z.boolean(), urlLogin: z.string() })) });
export type Conectores = z.infer<typeof Schema>;

/**
 * The person's connectors (system MCP services) with her own login. `verificar()` reads the status again and leaves a short
 * result for the screen; it also runs when the person comes back to the tab or the sign-in window closes.
 */
export function useConectores() {
  const [d, setD] = useState<Conectores | null>(null);
  const [verificando, setVerificando] = useState(false);
  const [resultado, setResultado] = useState<string[] | null>(null);
  const carregar = useCallback((novo = false) => getJson(`/api/conectores${novo ? '?novo=1' : ''}`, Schema)
    .catch(() => ({ disponivel: false, conectores: [], urlGerenciar: '' }) as Conectores)
    .then((x) => { setD(x); return x; }), []);
  const verificar = useCallback(() => {
    setVerificando(true); setResultado(null);
    void carregar(true).then((x) => setResultado(x.conectores.filter((c) => c.conectado).map((c) => c.titulo))).finally(() => setVerificando(false));
  }, [carregar]);
  useEffect(() => {
    void carregar();
    const voltar = () => { if (document.visibilityState === 'visible') void carregar(true); };
    window.addEventListener('focus', voltar); document.addEventListener('visibilitychange', voltar);
    return () => { window.removeEventListener('focus', voltar); document.removeEventListener('visibilitychange', voltar); };
  }, [carregar]);
  const m365 = d?.conectores.find((c) => c.id === 'microsoft_365') ?? null;
  return { d, carregar, verificar, verificando, resultado, m365 };
}

/**
 * Official Databricks sign-in page in a small window. While it is open the status is read every 3 s (`conectado`); as soon as
 * the connector is connected the app closes the window (it opened it) and calls `fim(true)`. Closing it earlier gives one last
 * check; after 3 min it stops waiting.
 */
export const abrirLogin = (url: string, conectado?: () => Promise<boolean>, fim?: (ok: boolean) => void): boolean => {
  const w = window.open(url, 'mcp-sign-in', 'popup,width=600,height=720');
  // Blocked by the browser (common in Safari and corporate browsers): the caller tells the person how to allow it.
  if (!w) return false;
  if (!conectado || !fim) return true;
  const ini = Date.now(); let ocupado = false;
  const id = window.setInterval(() => {
    if (ocupado) return;
    ocupado = true;
    void conectado().then((ok) => {
      if (ok) { window.clearInterval(id); try { w.close(); } catch { /* already closed */ } fim(true); }
      else if (w.closed || Date.now() - ini > 180_000) { window.clearInterval(id); fim(false); }
    }).finally(() => { ocupado = false; });
  }, 3000);
  return true;
};

/**
 * "Connect" button for one connector, with its own status line: waiting for the sign-in window, connected, not finished, or
 * the window was blocked by the browser (with how to fix it).
 */
export function BotaoConectar({ url, id, nome, carregar, rotulo, size = 'default', variant = 'outline', icone }: {
  url: string; id: string; nome: string; carregar: (novo?: boolean) => Promise<Conectores>; rotulo: string;
  size?: 'default' | 'sm'; variant?: 'outline' | 'default'; icone?: React.ReactNode;
}) {
  const { t } = useIdioma();
  const [aviso, setAviso] = useState<'aguardando' | 'ok' | 'naoTerminou' | 'bloqueado' | null>(null);
  const conectar = () => {
    setAviso('aguardando');
    const abriu = abrirLogin(url, () => carregar(true).then((x) => x.conectores.some((y) => y.id === id && y.conectado)), (ok) => setAviso(ok ? 'ok' : 'naoTerminou'));
    if (!abriu) setAviso('bloqueado');
  };
  return (
    <div className="space-y-1.5">
      <Button size={size} variant={variant} className="gap-1.5" onClick={conectar}>{icone}{rotulo}</Button>
      {aviso && <p role="status" className={`text-xs leading-snug ${aviso === 'ok' ? 'text-[var(--ok)]' : aviso === 'bloqueado' ? 'text-[var(--bad)]' : 'text-muted-foreground'}`}>{t(`jornada.conectores.aviso_${aviso}`, { nome })}</p>}
    </div>
  );
}

/** Result line of a check: who is connected, or a hint. */
export function ResultadoVerificacao({ resultado }: { resultado: string[] | null }) {
  const { t } = useIdioma();
  if (!resultado) return null;
  return <p role="status" className={`text-xs leading-snug ${resultado.length ? 'text-[var(--ok)]' : 'text-muted-foreground'}`}>{resultado.length ? t('jornada.conectores.resultadoOk', { lista: resultado.join(', ') }) : t('jornada.conectores.resultadoNada')}</p>;
}

/** Short guide when the app cannot read the connectors: open them in Genie One, then check. */
export function GuiaConectores({ urlGenieOne, verificar, verificando, resultado }: { urlGenieOne: string | null; verificar: () => void; verificando: boolean; resultado: string[] | null }) {
  const { t } = useIdioma();
  return (
    <div className="space-y-2 text-xs">
      <ol className="list-decimal space-y-0.5 pl-4 text-muted-foreground"><li>{t('jornada.conectores.guia1')}</li><li>{t('jornada.conectores.guia2')}</li><li>{t('jornada.conectores.guia3')}</li></ol>
      <div className="flex flex-wrap gap-2">
        {urlGenieOne && <Button size="sm" variant="outline" className="gap-1.5" asChild><a href={urlGenieOne} target="_blank" rel="noreferrer"><ExternalLink className="size-3.5" />{t('jornada.conectores.abrirGenieOne')}</a></Button>}
        <Button size="sm" variant="secondary" className="gap-1.5" onClick={verificar} disabled={verificando}><RefreshCw className={`size-3.5 ${verificando ? 'animate-spin' : ''}`} />{verificando ? t('jornada.conectores.verificando') : t('jornada.conectores.jaConectei')}</Button>
      </div>
      <ResultadoVerificacao resultado={resultado} />
    </div>
  );
}

const LOGO: Record<string, string> = { microsoft_365: '🟦', google_drive: '🟩', gmail: '✉️', google_calendar: '📅', slack: '💬', atlassian: '🔷' };

export type EstadoConectores = ReturnType<typeof useConectores>;

/**
 * "Conectores" card (Genie One column), compact: one line with who is connected, a row with "Connect" for each one still
 * missing ("ver todos" shows all) and "Abrir no Databricks" to the connectors page. Without access to the API, a short guide.
 */
export function CartaoConectores({ con }: { con: EstadoConectores }) {
  const { t } = useIdioma();
  const { d, carregar, verificar, verificando, resultado } = con;
  const [todos, setTodos] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: 'aguardando' | 'ok' | 'naoTerminou' | 'bloqueado'; nome: string } | null>(null);
  const conectar = (c: Conectores['conectores'][number]) => {
    setAviso({ tipo: 'aguardando', nome: c.titulo });
    const abriu = abrirLogin(c.urlLogin, () => carregar(true).then((x) => x.conectores.some((y) => y.id === c.id && y.conectado)),
      (ok) => setAviso({ tipo: ok ? 'ok' : 'naoTerminou', nome: c.titulo }));
    if (!abriu) setAviso({ tipo: 'bloqueado', nome: c.titulo });
  };
  const urlGenieOne = d?.urlGerenciar || null;
  const ligados = d?.conectores.filter((c) => c.conectado) ?? [];
  const lista = d ? (todos ? d.conectores : d.conectores.filter((c) => !c.conectado)) : [];
  return (
    <Card className="py-0 gap-0 shadow-none"><CardContent className="px-4 py-4 space-y-2.5 text-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-medium"><Plug className="size-4 text-[var(--brand)]" />{t('jornada.conectores.titulo')}</div>
        <button type="button" onClick={verificar} disabled={verificando} aria-label={t('jornada.conectores.verificar')} title={t('jornada.conectores.verificar')} className="rounded p-1 text-muted-foreground hover:bg-muted disabled:opacity-60"><RefreshCw className={`size-3.5 ${verificando ? 'animate-spin' : ''}`} /></button>
      </div>
      {!d ? <Skeleton className="h-10 w-full" /> : !d.disponivel ? (
        <><p className="text-xs leading-snug text-muted-foreground">{t('jornada.conectores.texto')}</p>
        <GuiaConectores urlGenieOne={urlGenieOne} verificar={verificar} verificando={verificando} resultado={resultado} /></>
      ) : (
        <>
          {ligados.length > 0
            ? <p className="flex items-start gap-1.5 text-xs leading-snug text-[var(--ok)]" title={t('jornada.conectores.revogar')}><CheckCircle2 className="mt-px size-3.5 shrink-0" />{t('jornada.conectores.resumo', { n: ligados.length, lista: ligados.map((c) => c.titulo).join(', ') })}</p>
            : <p className="text-xs leading-snug text-muted-foreground">{t('jornada.conectores.texto')}</p>}
          {lista.length > 0 && <ul className="space-y-1.5">{lista.map((c) => (
            <li key={c.id} className="flex items-center gap-2 rounded-md border px-2.5 py-1.5">
              <span aria-hidden className="text-base leading-none">{LOGO[c.id] ?? '🔌'}</span>
              <span className="flex-1 truncate text-[13px]">{c.titulo}</span>
              {c.conectado
                ? <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ok)]"><CheckCircle2 className="size-3.5" />{t('jornada.conectores.conectado')}</span>
                : <Button size="sm" variant="outline" className="h-10 px-3 text-xs sm:h-7 sm:px-2" onClick={() => conectar(c)}>{t('jornada.conectores.conectar')}</Button>}
            </li>
          ))}</ul>}
          {aviso && <p role="status" className={`text-xs leading-snug ${aviso.tipo === 'ok' ? 'text-[var(--ok)]' : aviso.tipo === 'bloqueado' ? 'text-[var(--bad)]' : 'text-muted-foreground'}`}>{t(`jornada.conectores.aviso_${aviso.tipo}`, { nome: aviso.nome })}</p>}
          {!aviso && <ResultadoVerificacao resultado={resultado} />}
          {ligados.length > 0 && <details className="text-[11px] leading-snug text-muted-foreground"><summary className="cursor-pointer">{t('jornada.conectores.comoDesligar')}</summary><p className="mt-1">{t('jornada.conectores.revogar')}</p></details>}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            {urlGenieOne && <a href={urlGenieOne} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-[var(--brand)] hover:underline">{t('jornada.painel.abrir')}<ExternalLink className="size-3" /></a>}
            {ligados.length > 0 && <button type="button" className="text-xs text-muted-foreground hover:underline" aria-expanded={todos} onClick={() => setTodos((x) => !x)}>{t(todos ? 'jornada.conectores.ocultar' : 'jornada.conectores.verTodos')}</button>}
          </div>
        </>
      )}
    </CardContent></Card>
  );
}
