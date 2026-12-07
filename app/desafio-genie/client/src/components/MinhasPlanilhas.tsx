import { useCallback, useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { Alert, AlertDescription, Button, Card, CardContent, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Input, Skeleton } from '@databricks/appkit-ui/react';
import { CheckCircle2, ExternalLink, FileSpreadsheet, Folder, MessageSquareText, Plug, Trash2, Upload } from 'lucide-react';
import { getJson } from '../api';
import { BotaoConectar, GuiaConectores, useConectores } from './Conectores';
import { idiomaAtual, localeAtual, useIdioma } from '../i18n';

const LIMITE = 20 * 1024 * 1024;
const ListaSchema = z.object({ planilhas: z.array(z.object({ id: z.string(), arquivo: z.string(), parte: z.string().nullable().default(null), tabela: z.string(), linhas: z.number(), colunas: z.number(), criadoEm: z.string() })) });
type Linha = z.infer<typeof ListaSchema>['planilhas'][number];
interface Arquivo { arquivo: string; criadoEm: string; tabelas: Linha[] }
/** One card per uploaded file, its tables in sheet order. */
const porArquivo = (l: Linha[]): Arquivo[] => {
  const m = new Map<string, Arquivo>();
  for (const p of l) { const a = m.get(p.arquivo) ?? { arquivo: p.arquivo, criadoEm: p.criadoEm, tabelas: [] }; a.tabelas.push(p); m.set(p.arquivo, a); }
  return [...m.values()];
};
const curto = (fq: string) => fq.split('.').pop() ?? fq;

const RespSchema = z.object({ ok: z.boolean().optional(), tabela: z.string().optional(), linhas: z.number().optional(), colunas: z.array(z.string()).optional(), error: z.string().optional(),
  tabelas: z.array(z.object({ tabela: z.string(), linhas: z.number(), colunas: z.array(z.string()), aba: z.string().nullable() })).optional(), avisos: z.array(z.string()).optional() });

/** "Subir minha planilha": the file goes with the person's login to the area volume and becomes a table; then ask about it. */
export function MinhasPlanilhas({ onPerguntar }: { onPerguntar: (q: string) => void }) {
  const { t } = useIdioma();
  const [lista, setLista] = useState<z.infer<typeof ListaSchema>['planilhas'] | null>(null);
  const [estado, setEstado] = useState<'livre' | 'enviando'>('livre');
  const [erro, setErro] = useState<string | null>(null);
  const [avisos, setAvisos] = useState<string[]>([]);
  const [ok, setOk] = useState<{ arquivo: string; tabelas: { tabela: string; linhas: number; colunas: string[]; aba: string | null }[] } | null>(null);
  const [excluir, setExcluir] = useState<Arquivo | null>(null);
  const [excluindo, setExcluindo] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const input = useRef<HTMLInputElement | null>(null);
  const carregar = useCallback(() => { getJson('/api/dados/planilhas', ListaSchema).then((x) => setLista(x.planilhas)).catch(() => setLista([])); }, []);
  useEffect(() => { carregar(); }, [carregar]);
  const pergunta = (fq: string) => t('dados.planilha.perguntaModelo', { tabela: fq });
  const perguntaTudo = (a: Arquivo) => (a.tabelas.length === 1 ? pergunta(a.tabelas[0].tabela) : t('dados.planilha.perguntaTudo', { arquivo: a.arquivo, tabelas: a.tabelas.map((x) => x.tabela).join(', ') }));
  const confirmarExclusao = async () => {
    if (!excluir) return;
    setExcluindo(true); setMsg(null);
    try {
      const r = await fetch(`/api/dados/planilha?arquivo=${encodeURIComponent(excluir.arquivo)}`, { method: 'DELETE' });
      if (!r.ok) throw new Error(String(r.status));
      if (ok?.arquivo === excluir.arquivo) setOk(null);
      setMsg(t('dados.planilha.excluida')); setExcluir(null); carregar();
    } catch { setMsg(t('dados.planilha.erroExcluir')); }
    setExcluindo(false);
  };

  const enviar = async (f: File) => {
    setErro(null); setOk(null);
    if (f.size > LIMITE) { setErro(t('dados.planilha.grande')); return; }
    if (!/\.(csv|txt|tsv|xlsx|xls|xlsm)$/i.test(f.name)) { setErro(t('dados.planilha.formato')); return; }
    setEstado('enviando');
    try {
      const r = await fetch(`/api/dados/planilha?nome=${encodeURIComponent(f.name)}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-Idioma': idiomaAtual() }, body: await f.arrayBuffer() });
      const j = RespSchema.parse(await r.json().catch(() => ({})));
      if (!r.ok || !j.tabela) setErro(j.error ?? t('dados.planilha.erro'));
      else { setOk({ arquivo: f.name, tabelas: j.tabelas ?? [{ tabela: j.tabela, linhas: j.linhas ?? 0, colunas: j.colunas ?? [], aba: null }] }); setAvisos(j.avisos ?? []); carregar(); }
    } catch { setErro(t('dados.planilha.erro')); }
    setEstado('livre');
    if (input.current) input.current.value = '';
  };

  return (
    <div className="space-y-4">
      <Card className="py-0 gap-0 border-dashed"><CardContent className="px-5 py-6 space-y-3 text-sm">
        <div className="flex items-center gap-2 font-medium"><Upload className="size-4 text-[var(--brand)]" />{t('dados.planilha.titulo')}</div>
        <p className="text-muted-foreground leading-snug">{t('dados.planilha.texto')}</p>
        <ul className="list-disc pl-5 text-xs text-muted-foreground space-y-0.5">
          <li>{t('dados.planilha.dica1')}</li><li>{t('dados.planilha.dica2')}</li><li>{t('dados.planilha.dica3')}</li>
        </ul>
        <input ref={input} type="file" accept=".csv,.txt,.tsv,.xlsx,.xls,.xlsm" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void enviar(f); }} />
        <Button onClick={() => input.current?.click()} disabled={estado === 'enviando'} className="gap-1.5"><FileSpreadsheet className="size-4" />{estado === 'enviando' ? t('dados.planilha.enviando') : t('dados.planilha.escolher')}</Button>
        {erro && <Alert variant="destructive"><AlertDescription className="space-y-1">
          <div>{erro.split('\nDetalhe:')[0]}</div>
          {erro.includes('\nDetalhe:') && <details className="text-xs opacity-80"><summary className="cursor-pointer">{t('jornada.erros.detalhe')}</summary>{erro.split('\nDetalhe:')[1]}</details>}
        </AlertDescription></Alert>}
        {avisos.map((a) => <p key={a} className="text-xs text-muted-foreground">{a}</p>)}
        {ok && (
          <Alert className="border-[var(--ok)]/40"><AlertDescription className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <div className="flex min-w-0 flex-1 items-start gap-1.5 font-medium text-foreground [overflow-wrap:anywhere]"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[var(--ok)]" />{t('dados.planilha.criadas', { n: ok.tabelas.length, arquivo: ok.arquivo })}</div>
            <Button size="sm" className="gap-1.5" onClick={() => onPerguntar(perguntaTudo({ arquivo: ok.arquivo, criadoEm: '', tabelas: ok.tabelas.map((x) => ({ id: x.tabela, arquivo: ok.arquivo, parte: x.aba, tabela: x.tabela, linhas: x.linhas, colunas: x.colunas.length, criadoEm: '' })) }))}><MessageSquareText className="size-4" />{ok.tabelas.length > 1 ? t('dados.planilha.perguntarTudo') : t('dados.planilha.perguntar')}</Button>
            <button type="button" className="text-xs text-muted-foreground underline" onClick={() => document.getElementById('minhas-planilhas')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>{t('dados.planilha.verTabelas')}</button>
          </AlertDescription></Alert>
        )}
      </CardContent></Card>
      <div id="minhas-planilhas" className="space-y-2 scroll-mt-20">
        <div className="text-sm font-medium">{t('dados.planilha.minhas')}</div>
        {msg && <p role="status" className="text-xs text-muted-foreground">{msg}</p>}
        {!lista ? <Skeleton className="h-16 w-full" /> : lista.length === 0 ? <p className="text-sm text-muted-foreground">{t('dados.planilha.nenhuma')}</p> : (
          <div className="space-y-2">{porArquivo(lista).map((a) => (
            <Card key={a.arquivo} className={`py-0 gap-0 shadow-none ${ok?.arquivo === a.arquivo ? 'ring-2 ring-[var(--ok)]/40' : ''}`}><CardContent className="px-4 py-3 space-y-2 text-sm">
              <div className="flex flex-wrap items-center gap-3">
                <FileSpreadsheet className="size-5 shrink-0 text-[var(--brand)]" />
                <div className="min-w-0 flex-1"><div className="font-medium [overflow-wrap:anywhere]">{a.arquivo}</div>
                  <div className="text-xs text-muted-foreground">{a.tabelas.length === 1 ? t('dados.planilha.umaTabela') : t('dados.planilha.nTabelas', { n: a.tabelas.length })} · {new Date(a.criadoEm).toLocaleDateString(localeAtual())}</div></div>
                <Button size="sm" variant="outline" className="gap-1.5" onClick={() => onPerguntar(perguntaTudo(a))}><MessageSquareText className="size-4" />{a.tabelas.length > 1 ? t('dados.planilha.perguntarTudo') : t('dados.planilha.perguntar')}</Button>
                <Button size="sm" variant="ghost" className="gap-1.5 text-muted-foreground hover:text-destructive" onClick={() => setExcluir(a)} aria-label={`${t('dados.planilha.excluir')} ${a.arquivo}`}><Trash2 className="size-4" />{t('dados.planilha.excluir')}</Button>
              </div>
              {a.tabelas.length > 1 && (
                <ul className="divide-y rounded-md border">{a.tabelas.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 px-3 py-1.5">
                    <div className="min-w-0 flex-1"><div className="truncate text-[13px]" title={p.tabela}>{p.parte ?? curto(p.tabela)}</div>
                      <div className="truncate text-[11px] text-muted-foreground">{t('dados.planilha.resumo', { linhas: p.linhas.toLocaleString(localeAtual()), colunas: p.colunas })}</div></div>
                    <button type="button" className="shrink-0 text-xs text-[var(--brand)] hover:underline" onClick={() => onPerguntar(pergunta(p.tabela))}>{t('dados.planilha.perguntaCurta')}</button>
                  </li>
                ))}</ul>
              )}
            </CardContent></Card>
          ))}</div>
        )}
      <Dialog open={Boolean(excluir)} onOpenChange={(o) => { if (!o && !excluindo) setExcluir(null); }}>
        <DialogContent className="sm:max-w-md [overflow-wrap:anywhere]">
          <DialogHeader><DialogTitle>{t('dados.planilha.excluirTitulo')}</DialogTitle>
            <DialogDescription>{excluir ? t('dados.planilha.excluirTexto', { arquivo: excluir.arquivo, n: excluir.tabelas.length }) : ''}</DialogDescription></DialogHeader>
          <DialogFooter className="flex-wrap gap-2">
            <Button variant="outline" onClick={() => setExcluir(null)} disabled={excluindo}>{t('dados.planilha.cancelar')}</Button>
            <Button variant="destructive" onClick={() => void confirmarExclusao()} disabled={excluindo} className="gap-1.5"><Trash2 className="size-4" />{excluindo ? t('dados.planilha.excluindo') : t('dados.planilha.excluir')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      </div>
    </div>
  );
}

const ItemSchema = z.object({ nome: z.string(), pasta: z.boolean(), url: z.string(), local: z.string(), alterado: z.string().nullable(), driveId: z.string(), itemId: z.string(), tamanho: z.number().nullable().default(null) });
const LIMITE_LEITURA = 10 * 1024 * 1024;
const mb = (n: number) => `${(n / 1024 / 1024).toLocaleString(localeAtual(), { maximumFractionDigits: n < 10 * 1024 * 1024 ? 1 : 0 })} MB`;
const BuscaSchema = z.object({ itens: z.array(ItemSchema), conectado: z.boolean().optional() });
type ItemSp = z.infer<typeof ItemSchema>;

/**
 * "Usar um arquivo do SharePoint": search files and folders by name with the person's login, open folders, pick one file and
 * Genie One reads exactly that file in place (its permissions). Typing a name without picking still works as a fallback.
 */
export function ArquivoSharepoint({ onPerguntar }: { onPerguntar: (q: string) => void }) {
  const { t } = useIdioma();
  const { d, m365, carregar, verificar, verificando, resultado } = useConectores();
  const [q, setQ] = useState('');
  const [pasta, setPasta] = useState<ItemSp | null>(null);
  const [itens, setItens] = useState<ItemSp[] | null>(null);
  const [estado, setEstado] = useState<'livre' | 'buscando' | 'erro'>('livre');
  const [escolhido, setEscolhido] = useState<ItemSp | null>(null);
  const [tentativa, setTentativa] = useState(0);
  const conectado = Boolean(d?.disponivel && m365?.conectado);
  useEffect(() => {
    if (!conectado || escolhido) return;
    const termo = q.trim();
    let vivo = true;
    const id = setTimeout(() => {
      setEstado('buscando');
      // Empty box (or 1-2 letters): the top of the OneDrive, so the list is never blank.
      const url = pasta ? `/api/sharepoint/buscar?pasta=${encodeURIComponent(`${pasta.driveId}:${pasta.itemId}`)}`
        : termo.length >= 3 ? `/api/sharepoint/buscar?q=${encodeURIComponent(termo)}` : '/api/sharepoint/buscar?inicio=1';
      getJson(url, BuscaSchema).then((x) => { if (vivo) { setItens(x.itens); setEstado('livre'); } }).catch(() => { if (vivo) { setItens(null); setEstado('erro'); } });
    }, pasta || termo.length < 3 ? 0 : 400);
    return () => { vivo = false; clearTimeout(id); };
    // Below 3 letters only the start listing matters: the request changes when the 3rd letter arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.trim().length >= 3 ? q : '', pasta, conectado, escolhido, tentativa]);
  const inicio = !pasta && q.trim().length < 3;
  const data = (x: string | null) => (x ? new Date(x).toLocaleDateString(localeAtual()) : '');
  const analisar = () => onPerguntar(escolhido
    ? t('dados.planilha.spPerguntaArquivo', { arquivo: escolhido.nome, url: escolhido.url })
    : t('dados.planilha.spPergunta', { arquivo: q.trim() }));
  return (
    <Card id="sharepoint" className="py-0 gap-0 scroll-mt-20"><CardContent className="px-5 py-5 space-y-3 text-sm">
      <div className="flex items-center gap-2 font-medium"><Plug className="size-4 text-[var(--brand)]" />{t('dados.planilha.spTitulo')}</div>
      <p className="text-muted-foreground leading-snug">{t('dados.planilha.spTexto')}</p>
      {!d ? <Skeleton className="h-10 w-full" /> : !d.disponivel || !m365 ? (
        <GuiaConectores urlGenieOne={d.urlGerenciar || null} verificar={verificar} verificando={verificando} resultado={resultado} />
      ) : !m365.conectado ? (
        <BotaoConectar url={m365.urlLogin} id="microsoft_365" nome="Microsoft 365" carregar={carregar} rotulo={t('dados.planilha.spConectar')} />
      ) : escolhido ? (
        <div className="flex flex-wrap items-center gap-3 rounded-md border bg-muted/30 px-3 py-2.5">
          <FileSpreadsheet className="size-5 shrink-0 text-[var(--brand)]" />
          <div className="min-w-0 flex-1"><div className="font-medium [overflow-wrap:anywhere]">{escolhido.nome}</div>
            <div className="text-xs text-muted-foreground">{[escolhido.local, data(escolhido.alterado)].filter(Boolean).join(' · ')}</div></div>
          <button type="button" className="text-xs text-muted-foreground underline" onClick={() => setEscolhido(null)}>{t('dados.planilha.spTrocar')}</button>
          <Button className="gap-1.5" onClick={analisar}><MessageSquareText className="size-4" />{t('dados.planilha.spAnalisar')}</Button>
        </div>
      ) : (
        <div className="space-y-2">
          <label htmlFor="sp-busca" className="text-xs font-medium text-muted-foreground">{t('dados.planilha.spQual')}</label>
          <div className="flex flex-wrap items-center gap-2">
            <Input id="sp-busca" className="min-w-64 flex-1" value={q} maxLength={120} autoComplete="off" onChange={(e) => { setQ(e.target.value); setPasta(null); }} placeholder={t('dados.planilha.spBuscar')} />
            <Button variant="outline" disabled={q.trim().length < 3} onClick={analisar}>{t('dados.planilha.spAnalisar')}</Button>
          </div>
          {inicio && <p className="text-xs text-muted-foreground">{t('dados.planilha.spDica')}</p>}
          {inicio && itens && itens.length > 0 && <div className="eyebrow pt-1 text-muted-foreground">{t('dados.planilha.spInicio')}</div>}
          {pasta && <div className="flex items-center gap-2 text-xs"><span className="text-muted-foreground">{t('dados.planilha.spNaPasta')}</span><span className="font-medium">{pasta.nome}</span>
            <button type="button" className="text-muted-foreground underline" onClick={() => setPasta(null)}>{t('dados.planilha.spVoltar')}</button></div>}
          {estado === 'buscando' && <div className="space-y-1.5" aria-busy><Skeleton className="h-9 w-full" /><Skeleton className="h-9 w-full" /><Skeleton className="h-9 w-full" /></div>}
          {estado === 'erro' && <p role="alert" className="text-xs text-muted-foreground">{t('dados.planilha.spErro')} <button type="button" className="underline" onClick={() => setTentativa((n) => n + 1)}>{t('jornada.erros.tentar')}</button></p>}
          {estado === 'livre' && itens && itens.length === 0 && <p className="text-xs text-muted-foreground">{pasta || inicio ? t('dados.planilha.spPastaVazia') : t('dados.planilha.spNada', { q: q.trim() })}</p>}
          {estado === 'livre' && itens && itens.length > 0 && (
            <ul className="max-h-72 divide-y overflow-auto rounded-md border" aria-label={t('dados.planilha.spResultados')}>{itens.map((x) => (
              <li key={`${x.driveId}:${x.itemId}`}>
                <button type="button" disabled={!x.pasta && (x.tamanho ?? 0) > LIMITE_LEITURA} onClick={() => (x.pasta ? setPasta(x) : setEscolhido(x))} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-[var(--brand-soft)]/40 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-transparent">
                  {x.pasta ? <Folder className="size-4 shrink-0 text-muted-foreground" /> : <FileSpreadsheet className="size-4 shrink-0 text-[var(--brand)]" />}
                  <span className="min-w-0 flex-1"><span className="block truncate text-[13px]" title={x.nome}>{x.nome}</span>
                    <span className="block truncate text-[11px] text-muted-foreground">{[x.local, data(x.alterado), x.tamanho ? mb(x.tamanho) : ''].filter(Boolean).join(' · ')}</span></span>
                  {!x.pasta && (x.tamanho ?? 0) > LIMITE_LEITURA
                    ? <span className="shrink-0 rounded-full border px-2 py-0.5 text-[11px] text-muted-foreground">{t('dados.planilha.spGrande')}</span>
                    : <span className="shrink-0 text-xs text-[var(--brand)]">{x.pasta ? t('dados.planilha.spAbrir') : t('dados.planilha.spEscolher')}</span>}
                </button>
              </li>
            ))}</ul>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">{t('dados.planilha.spNota')}</p>
        {d?.urlGerenciar && <a href={d.urlGerenciar} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-[var(--brand)] hover:underline">{t('jornada.painel.abrir')}<ExternalLink className="size-3" /></a>}
      </div>
    </CardContent></Card>
  );
}
