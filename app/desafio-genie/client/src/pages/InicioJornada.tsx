import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { z } from 'zod';
import { Alert, AlertDescription, Button, Card, CardContent, Skeleton } from '@databricks/appkit-ui/react';
import { CheckCircle2, Circle, Database, Mic, Plug, Sparkles, Upload } from 'lucide-react';
import { fmtData, getJson, hojeParam, post } from '../api';
import { useNavigate } from 'react-router';
import { CadastroCampos, useCadastro } from '../components/Cadastro';
import { useMe } from '../lib/me';
import { localeAtual, useIdioma } from '../i18n';
import { Chat } from './Dados';
import { ChatGeral } from '../components/ChatGeral';
import { InscricaoPitch } from '../components/InscricaoPitch';
import { PainelGenie } from '../components/PainelGenie';
import { ConviteWorkshop } from '../components/ConviteWorkshop';
import { HistoricoPerguntas, type ItemHistorico } from '../components/HistoricoPerguntas';
import { FotoPremio } from '../components/PremiosJornada';
import { ProgramaEmpresa } from '../components/ProgramaEmpresa';
import { BotaoConectar, CartaoConectores, useConectores } from '../components/Conectores';

const JornadaSchema = z.object({
  hoje: z.string(), fase: z.enum(['fase1', 'intervalo', 'fase2', 'encerrado']),
  datas: z.object({ fase1Fim: z.string(), fase2Inicio: z.string(), fase2Fim: z.string() }),
  area: z.object({ nome: z.string(), workshop: z.string().nullable(), temDados: z.boolean(), schemas: z.array(z.string()), schemaPlanilhas: z.string().nullable(),
    perguntas: z.array(z.string()), catalogoGeral: z.string(), perguntasGerais: z.array(z.string()) }).nullable(),
  checklist: z.object({ perguntaGenieOne: z.boolean(), perguntaAgente: z.boolean(), tenhoDados: z.boolean().nullable(), planilha: z.boolean(), perguntaPlanilha: z.boolean(), conector: z.boolean().default(false),
    dados: z.boolean(), inscricao: z.boolean(), feitos: z.number(), concluida: z.boolean() }),
  participou: z.string().nullable().default(null), perguntasCasos: z.array(z.string()).default([]), respondeuWorkshop: z.boolean().default(false),
  inscricao: z.object({ tema: z.string(), casoId: z.string().nullable(), fonte: z.string(), problema: z.string(), camiseta: z.string(), unidade: z.string() }).nullable(),
  camiseta: z.object({ tamanho: z.string(), unidade: z.string() }).nullable(),
});
type Jornada = z.infer<typeof JornadaSchema>;
/** dd/mm (Portuguese and Spanish) or mm/dd (English) of an ISO date. */
const br = (iso: string) => (iso ? fmtData(iso) : '');
const dataLonga = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(localeAtual(), { day: '2-digit', month: 'long' });

function FeitoTexto() { const { t } = useIdioma(); return <>{t('jornada.passos.feito')}</>; }

function Passo({ ok, titulo, texto, acao, riscar = true }: { ok: boolean; titulo: string; texto: string; acao?: React.ReactNode; riscar?: boolean }) {
  return (
    <div className="flex items-start gap-3">
      {ok ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-[var(--ok)]" /> : <Circle className="mt-0.5 size-5 shrink-0 text-muted-foreground" />}
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2"><span className={`font-medium ${ok && riscar ? 'text-muted-foreground' : ''}`}>{titulo}</span>
          {ok && riscar && <span className="rounded-full bg-[var(--ok)]/10 px-2 py-0.5 text-xs font-medium text-[var(--ok)]"><FeitoTexto /></span>}</div>
        {!ok && <p className="text-sm text-muted-foreground leading-snug">{texto}</p>}
        {!ok && acao}
      </div>
    </div>
  );
}

interface Acoes { onGenieOne: (q: string) => void; onAgente: (q: string) => void; onTenhoDados: (v: boolean | null) => void }

/** Step 4 / pitch cards: the sign-up button, or the form open in place, or the confirmed theme with "edit". */
function BlocoInscricao({ j, onMudou, variante = 'outline' }: { j: Jornada; onMudou: () => void; variante?: 'outline' | 'default' }) {
  const { t } = useIdioma();
  const [aberto, setAberto] = useState(false);
  const [ok, setOk] = useState(false);
  if (aberto) return <InscricaoPitch atual={j.inscricao} area={j.area?.nome ?? null} onCancelar={() => setAberto(false)} onFeito={() => { setAberto(false); setOk(true); onMudou(); }} />;
  return (
    <div className="space-y-1">
      {ok && <p className="text-xs text-[var(--ok)]">{t('jornada.inscricao.feito', { inicio: dataLonga(j.datas.fase2Inicio) })}</p>}
      {j.inscricao
        ? <p className="text-xs text-muted-foreground">{j.inscricao.problema} · {j.inscricao.camiseta} · {j.inscricao.unidade} <button type="button" className="underline" onClick={() => setAberto(true)}>{t('jornada.inscricao.editar')}</button></p>
        : <Button size="sm" variant={variante} className="gap-1.5" onClick={() => setAberto(true)}><Mic className="size-4" />{t('jornada.inscricao.abrir')}</Button>}
    </div>
  );
}

function CardFase({ j, acoes, onMudou }: { j: Jornada; acoes: Acoes; onMudou: () => void }) {
  const { t } = useIdioma();
  const navigate = useNavigate();
  const c = j.checklist;
  const [verPassos, setVerPassos] = useState(false);
  if (j.fase === 'fase1') {
    const q1 = j.area ? (j.area.temDados ? j.area.perguntas[0] : t('jornada.fase1.p1Generica', { area: j.area.nome })) : undefined; const q2 = j.area?.perguntasGerais[0];
    const chip = (q: string, f: (q: string) => void) => <Button size="sm" variant="outline" className="h-auto whitespace-normal text-left py-1" onClick={() => f(q)}>{q}</Button>;
    return (
      <Card className="py-0 gap-0 border-[var(--brand)]/40"><CardContent className="px-5 py-5 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div><div className="eyebrow text-[var(--brand)]">{t('jornada.fase1.selo', { data: dataLonga(j.datas.fase1Fim) })}</div>
            <div className="font-display text-xl">{t('jornada.fase1.titulo')}</div></div>
          <span className="text-sm text-muted-foreground tnum">{t('jornada.fase1.progresso', { n: c.feitos })}</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-[var(--brand)] transition-all" style={{ width: `${(c.feitos / 4) * 100}%` }} /></div>
        {c.concluida ? (
          <div className="rounded-lg border border-[var(--ok)]/40 bg-[var(--ok)]/5 p-4 space-y-2 text-sm">
            <div className="font-medium">{t('jornada.pronto.titulo', { inicio: dataLonga(j.datas.fase2Inicio) })}</div>
            <ol className="list-decimal pl-5 space-y-0.5 text-muted-foreground">
              <li>{t('jornada.pronto.r1')}</li><li>{t('jornada.pronto.r2')}</li><li>{t('jornada.pronto.r3')}</li><li>{t('jornada.pronto.r4')}</li>
            </ol>
            <p className="text-xs text-muted-foreground">{t('jornada.pronto.dica')}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Button className="gap-1.5" asChild><Link to={'/pitch' + hojeParam()}><Mic className="size-4" />{t('jornada.passos.treinar')}</Link></Button>
            </div>
          </div>
        ) : <p className="text-sm text-muted-foreground">{t('jornada.fase1.premio', { inicio: br(j.datas.fase2Inicio) })}</p>}
        {c.concluida && (
          <button type="button" onClick={() => setVerPassos((v) => !v)} aria-expanded={verPassos} className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
            <CheckCircle2 className="size-4 text-[var(--ok)]" />{t('jornada.passos.feitos', { n: c.feitos })} · <span className="underline">{verPassos ? t('jornada.passos.ocultar') : t('jornada.passos.verDetalhes')}</span>
          </button>
        )}
        {(!c.concluida || verPassos) && <div className="space-y-3">
          <Passo ok={c.perguntaGenieOne} titulo={t('jornada.fase1.p1')} texto={t('jornada.fase1.p1Texto')} acao={q1 && chip(q1, acoes.onGenieOne)} />
          <Passo ok={c.perguntaAgente} titulo={t('jornada.fase1.p2')} texto={t('jornada.fase1.p2Texto')}
            acao={<Button size="sm" variant="outline" className="gap-1.5" onClick={() => acoes.onAgente(q2 ?? '')}><Sparkles className="size-4" />{t('jornada.fase1.p2Botao')}</Button>} />
          <Passo ok={c.dados} titulo={t('jornada.fase1.p3')} texto={c.planilha && !c.perguntaPlanilha ? t('jornada.fase1.p3PerguntePlanilha') : t('jornada.fase1.p3Texto')}
            acao={<div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" className="gap-1.5" onClick={() => acoes.onTenhoDados(true)}><Database className="size-4" />{t('jornada.fase1.p3Sim')}</Button>
              <Button size="sm" className="gap-1.5" onClick={() => void navigate('/dados?aba=planilha')}><Upload className="size-4" />{t('jornada.fase1.p3Planilha')}</Button>
              <Button size="sm" variant="outline" className="gap-1.5" onClick={() => void navigate('/dados?aba=sharepoint')}><Plug className="size-4" />{t('jornada.fase1.p3Sharepoint')}</Button>
            </div>} />
          {c.dados && c.tenhoDados === true && (
            <p className="-mt-2 pl-8 text-xs text-muted-foreground">{t('jornada.fase1.p3Achou')} <button type="button" className="underline" onClick={() => acoes.onTenhoDados(null)}>{t('jornada.fase1.p3Rever')}</button></p>
          )}
          <Passo ok={c.inscricao} riscar={false} titulo={c.inscricao && j.inscricao ? t('jornada.fase1.p4Feito', { tema: j.inscricao.tema }) : t('jornada.fase1.p4')} texto={t('jornada.fase1.p4Texto', { inicio: br(j.datas.fase2Inicio) })}
            acao={<BlocoInscricao j={j} onMudou={onMudou} />} />
          {c.inscricao && <div className="-mt-2 pl-8"><BlocoInscricao j={j} onMudou={onMudou} /></div>}
        </div>}
      </CardContent></Card>
    );
  }
  const chave = j.fase === 'intervalo' ? 'intervalo' : j.fase === 'fase2' ? 'fase2' : 'encerrado';
  return (
    <Card className="py-0 gap-0 border-[var(--brand)]/40"><CardContent className="px-5 py-5 space-y-2">
      <div className="eyebrow text-[var(--brand)]">{t(`jornada.${chave}.selo`, { inicio: dataLonga(j.datas.fase2Inicio), fim: dataLonga(j.datas.fase2Fim) })}</div>
      <div className="font-display text-xl">{t(`jornada.${chave}.titulo`)}</div>
      <p className="text-sm text-muted-foreground">{t(`jornada.${chave}.texto`, { inicio: dataLonga(j.datas.fase2Inicio), fim: dataLonga(j.datas.fase2Fim) })}</p>
      {j.fase !== 'encerrado' && (j.inscricao ? <p className="text-sm">{t('jornada.fase1.p4Feito', { tema: j.inscricao.tema })}</p> : null)}
      {j.fase !== 'encerrado' && <BlocoInscricao j={j} onMudou={onMudou} variante={j.inscricao ? 'outline' : 'default'} />}
      {j.fase === 'fase2' && j.inscricao && <Button className="gap-1.5" asChild><Link to={'/pitch' + hojeParam()}><Mic className="size-4" />{t('jornada.fase2.botao')}</Link></Button>}
    </CardContent></Card>
  );
}

const HistG1Schema = z.object({ itens: z.array(z.object({ responseId: z.string(), pergunta: z.string(), modo: z.string(), criadoEm: z.string() })) });
const ContadoresSchema = z.object({ inscritos: z.number(), avaliados: z.number(), camisetas: z.number(), fase: z.string(), etapa: z.string().default('fase1'), dias: z.number(), alvo: z.string().nullable().default(null) });
const MeusSchema = z.object({ pitches: z.array(z.object({ modo: z.string(), status: z.string() })).default([]), melhor: z.number().nullable().default(null), posicao: z.number().nullable().default(null), totalRanking: z.number().default(0) });

/** Public counters, no names: sign-ups, evaluated pitches, the 200 T-shirts and the days to the next date. */
/**
 * Top of the home page, in the same style as the workshop showcase: greeting, a sentence that follows the phase and the public
 * counters (no names) in four equal tiles, the prizes tile linking to Sobre.
 */
function Topo({ titulo, descricao, mostrarNumeros, feitos = 0, inscrito = false }: { titulo: string; descricao: string; mostrarNumeros: boolean; feitos?: number; inscrito?: boolean }) {
  const { t } = useIdioma();
  const { me } = useMe();
  const [c, setC] = useState<z.infer<typeof ContadoresSchema> | null>(null);
  const [meus, setMeus] = useState<z.infer<typeof MeusSchema> | null>(null);
  useEffect(() => { if (mostrarNumeros) getJson('/api/jornada/contadores' + hojeParam(), ContadoresSchema).then(setC).catch(() => setC(null)); }, [mostrarNumeros]);
  // The person's own pitch numbers (best score, position, practice runs) once the phase 1 is over.
  useEffect(() => { if (mostrarNumeros && c && c.etapa !== 'fase1') getJson('/api/pitch/meus' + hojeParam(), MeusSchema).then(setMeus).catch(() => setMeus(null)); }, [mostrarNumeros, c]);
  const tile = (conteudo: React.ReactNode, rotulo: string, extra = '') => (
    <div className={`flex min-h-[92px] flex-col justify-between rounded-lg border bg-card/80 px-4 py-3 ${extra}`}>
      <div className="text-xs text-muted-foreground">{rotulo}</div><div className="mt-1">{conteudo}</div>
    </div>
  );
  const num = (v: number | null, sufixo = '') => <span className="text-3xl font-semibold leading-none tnum">{v === null ? '–' : v.toLocaleString(localeAtual())}{v !== null && sufixo ? <span className="text-base font-normal text-muted-foreground">{sufixo}</span> : null}</span>;
  const posicao = meus?.posicao ?? null;
  const premios = tile(
    <span className="flex flex-col gap-1">
      <span className="flex items-center gap-1.5">
        <span className="relative"><FotoPremio premio="camiseta" className="size-11" /><span className="absolute -right-1 -top-1.5 rounded-full bg-[var(--brand)] px-1 text-[10px] font-semibold leading-4 text-white">200</span></span>
        <span className="relative ml-1 flex gap-1 rounded-lg bg-muted/60 p-0.5">{(['mochila', 'garrafa', 'curso'] as const).map((x) => <FotoPremio key={x} premio={x} className="size-10" />)}<span className="absolute -right-1 -top-1.5 rounded-full bg-foreground px-1 text-[10px] font-semibold leading-4 text-background">10</span></span>
        <Link to={'/sobre' + hojeParam() + '#premios'} className="ml-1 text-xs font-medium text-[var(--brand)] hover:underline">{t('jornada.contadores.verPremios')}</Link>
      </span>
      {posicao !== null && posicao <= 200 && <span className="text-[11px] font-medium text-[var(--ok)]">{t(posicao <= 10 ? 'jornada.contadores.noTop10' : 'jornada.contadores.noTop200', { provisorio: c?.etapa === 'fase2' ? t('jornada.contadores.provisorio') : '' })}</span>}
    </span>, t('jornada.contadores.premios'));
  const e = c?.etapa ?? 'fase1';
  const linha = !c ? null
    : e === 'fase1' ? t('jornada.topo.fase1', { dias: c.dias, feitos })
    : e === 'intervalo' ? t('jornada.topo.intervalo', { dias: c.dias })
    : e === 'fase2' ? (inscrito ? t('jornada.topo.fase2', { dias: c.dias, nota: meus?.melhor ?? '–' }) : t('jornada.topo.fase2SemInscricao', { dias: c.dias }))
    : e === 'apuracao' ? t('jornada.topo.apuracao', { fim: br(me?.datasJornada?.fase2Fim ?? '') }) : null;
  const tiles = !c ? null
    : e === 'fase1' ? [tile(num(feitos, '/4'), t('jornada.topo.passos')), tile(num(c.inscritos), t('jornada.contadores.inscritos')), premios, tile(num(c.dias), t('jornada.topo.diasFase1'))]
    : e === 'intervalo' ? [tile(num(c.inscritos), t('jornada.contadores.inscritos')), tile(num(meus ? meus.pitches.filter((p) => p.modo === 'treino').length : null), t('jornada.topo.treinos')), premios, tile(num(c.dias), t('jornada.contadores.abre'))]
    : e === 'fase2' ? [tile(num(meus?.melhor ?? null), t('jornada.topo.nota')), tile(num(posicao, posicao ? 'º' : ''), t('jornada.topo.posicao', { total: meus?.totalRanking ?? 0 })), premios, tile(num(c.dias), t('jornada.contadores.fecha'))]
    : [tile(num(posicao, posicao ? 'º' : ''), t('jornada.topo.posicaoFinal')), tile(num(c.avaliados), t('jornada.contadores.avaliados')), premios,
        tile(<span className="text-lg font-semibold">{t(e === 'apuracao' ? 'jornada.topo.emApuracao' : 'jornada.contadores.encerrado')}</span>, e === 'apuracao' ? t('jornada.topo.premiosAte', { data: (c.alvo ?? '').split('-').reverse().slice(0, 2).join('/') }) : t('jornada.contadores.genie'))];
  return (
    <Card className="overflow-hidden py-0 gap-0 border-[var(--brand)]/30">
      <CardContent className="px-5 py-6 md:px-8 md:py-7 bg-gradient-to-br from-[var(--brand-soft)] via-card to-card">
        <div className="eyebrow text-[var(--brand)]">{t('jornada.eyebrow')}</div>
        <h1 className="mt-1 font-display text-2xl md:text-3xl leading-tight">{titulo}</h1>
        {mostrarNumeros && linha && <p className="mt-2 text-sm font-medium text-foreground">{linha}{e === 'fase2' && !inscrito && <> <Link to={'/pitch' + hojeParam()} className="text-[var(--brand)] hover:underline">{t('jornada.topo.inscrever')}</Link></>}</p>}
        <p className="mt-1.5 max-w-3xl text-sm text-muted-foreground leading-relaxed">{descricao}</p>
        {mostrarNumeros && tiles && <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">{tiles.map((x, i) => <div key={i} className={x === premios ? 'col-span-2 grid md:col-span-1' : 'grid'}>{x}</div>)}</div>}
      </CardContent>
    </Card>
  );
}

/** Home of the "Seus dados" journey: registration, the phase card, the Genie One chat with the area questions and how it works. */
export function InicioJornada() {
  const { t } = useIdioma();
  const { me, recarregar } = useMe();
  const navigate = useNavigate();
  const [j, setJ] = useState<Jornada | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  // A question sent from another page (Meus dados: a spreadsheet or a workshop case) arrives as ?pergunta=. It always opens in
  // Genie One (the person's data), written in the field and focused: the person only presses Ask.
  const [perguntaUrl] = useState(() => new URLSearchParams(window.location.search).get('pergunta') ?? '');
  const [casoUrl] = useState(() => new URLSearchParams(window.location.search).get('caso'));
  const [texto, setTexto] = useState('');
  // Questions clicked anywhere (a case, step 1, a suggestion) go straight to Genie One: no Enter needed.
  const [pedido, setPedido] = useState<{ q: string; n: number } | null>(() => (perguntaUrl ? { q: perguntaUrl, n: 1 } : null));
  useEffect(() => {
    if (!perguntaUrl) return;
    window.history.replaceState(null, '', window.location.pathname + window.location.search.replace(/([?&])pergunta=[^&]*&?/, '$1').replace(/([?&])caso=[^&]*&?/, '$1').replace(/[?&]$/, ''));
    const id = setTimeout(() => { document.getElementById('chat-dados')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 500);
    return () => clearTimeout(id);
  }, [perguntaUrl]);
  const carregar = useCallback(() => { getJson('/api/jornada' + hojeParam(), JornadaSchema).then((x) => { setJ(x); setErro(null); }).catch((e: Error) => setErro(e.message)); }, []);
  useEffect(() => { carregar(); }, [carregar]);
  // The checklist follows the chat: refresh it a little after each answer.
  useEffect(() => { const id = setInterval(carregar, 20_000); return () => clearInterval(id); }, [carregar]);
  // Two chats: Genie One over everything the person can see, and "VC em números" (public data only, never other tables).
  const [modo, setModo] = useState<'dados' | 'geral' | null>(perguntaUrl ? 'dados' : null);
  const [pergGeral, setPergGeral] = useState<string | null>(null);
  const modoAtual = modo ?? (me?.genieGeral && j?.area && !j.area.temDados ? 'geral' : 'dados');
  const [feitasG1, setFeitasG1] = useState<Set<string>>(new Set());
  const [histG1, setHistG1] = useState<ItemHistorico[]>([]);
  const carregarHistG1 = useCallback(() => { getJson('/api/dados/historico?chat=genie_one', HistG1Schema).then((x) => setHistG1(x.itens)).catch(() => setHistG1([])); }, []);
  useEffect(() => { carregarHistG1(); }, [carregarHistG1]);
  const cad = useCadastro(me!);
  const con = useConectores();
  const [erroCad, setErroCad] = useState<string | null>(null);
  if (!me) return <Skeleton className="h-96 w-full" />;
  const registrado = Boolean(me.participante?.registrado);
  const primeiro = me.participante?.nome.split(' ')[0] ?? '';
  const sugGenieOne = j?.area ? [...new Set([...(j.area.temDados ? j.area.perguntas : []), ...j.perguntasCasos, t('jornada.fase1.p1Generica', { area: j.area.nome })])].slice(0, 5) : [];
  const rolar = () => document.getElementById('chat-dados')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const irChat = (q: string) => { setModo('dados'); setPedido((p) => ({ q, n: (p?.n ?? 0) + 1 })); rolar(); };
  const irAgente = (q: string) => { setModo('geral'); if (q) setPergGeral(q); rolar(); };
  const tenhoDados = (v: boolean | null) => { void post('/api/jornada/tenho-dados', { resposta: v }).then(carregar); };
  const acoes: Acoes = { onGenieOne: irChat, onAgente: me.genieGeral ? irAgente : irChat, onTenhoDados: tenhoDados };
  // "Did you find your data?" right after the first Genie One answer, until the person answers it.
  const perguntarAchou = Boolean(j && j.checklist.tenhoDados === null && !j.checklist.dados);
  const cardAchou = perguntarAchou ? (
    <Card className="py-0 gap-0 border-[var(--brand)] bg-[var(--brand-soft)]/50"><CardContent className="px-5 py-4 space-y-3">
      <div className="flex items-center gap-2 font-medium"><Database className="size-4 text-[var(--brand)]" />{t('jornada.achou.titulo')}</div>
      <p className="text-sm text-muted-foreground">{t('jornada.achou.texto')}</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => tenhoDados(true)}>{t('jornada.achou.sim')}</Button>
        <Button size="sm" variant="outline" className="gap-1.5" onClick={() => { void post('/api/jornada/tenho-dados', { resposta: false }).then(() => { void navigate('/dados?aba=planilha'); }); }}><Upload className="size-4" />{t('jornada.achou.nao')}</Button>
      </div>
    </CardContent></Card>
  ) : null;
  return (
    <div className="space-y-6">
      <Topo titulo={registrado ? t('jornada.ola', { nome: primeiro }) : t('jornada.boasVindas')} mostrarNumeros={registrado} feitos={j?.checklist.feitos ?? 0} inscrito={Boolean(j?.inscricao)}
        descricao={!registrado || !j?.area?.nome ? t('jornada.descricao')
          : j.fase === 'intervalo' ? t('jornada.descricaoIntervalo', { inicio: dataLonga(j.datas.fase2Inicio) })
          : j.fase === 'fase2' ? t('jornada.descricaoFase2', { fim: dataLonga(j.datas.fase2Fim) })
          : j.fase === 'encerrado' ? t('jornada.descricaoEncerrado')
          : t(j.checklist.concluida ? 'jornada.descricaoConcluida' : j.checklist.dados ? 'jornada.descricaoAchou' : j.area.temDados ? 'jornada.descricaoComDados' : 'jornada.descricaoSemDados', { area: j.area.nome, inicio: dataLonga(j.datas.fase2Inicio) })} />
      {!registrado ? (
        <Card className="py-0 gap-0"><CardContent className="px-5 py-5 space-y-4">
          <div className="font-medium">{t('jornada.cadastro')}</div>
          <CadastroCampos me={me} c={cad} />
          {erroCad && <Alert variant="destructive"><AlertDescription>{erroCad}</AlertDescription></Alert>}
          <Button disabled={!cad.pronto} onClick={() => void cad.salvar().then((e) => { setErroCad(e); if (!e) { recarregar(); carregar(); } })}>{t('jornada.entrar')}</Button>
        </CardContent></Card>
      ) : (
        <>
          {erro && <Alert variant="destructive"><AlertDescription>{erro}</AlertDescription></Alert>}
          {j ? <CardFase j={j} acoes={acoes} onMudou={carregar} /> : <Skeleton className="h-48 w-full" />}
          {j && j.fase !== 'encerrado' && j.checklist.perguntaGenieOne && (j.checklist.tenhoDados !== null || j.checklist.dados) && (
            <ConviteWorkshop participou={j.participou} respondeu={j.respondeuWorkshop} onMudou={carregar} />
          )}
          {j && <ProgramaEmpresa compacto />}
          <section id="chat-dados" className="space-y-2 scroll-mt-20">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-lg">{t('jornada.chatTitulo')}</h2>
            </div>
            {me.genieGeral && (
              <div className="inline-flex rounded-lg border bg-card p-0.5 text-sm" role="tablist">
                {(['dados', 'geral'] as const).map((m) => (
                  <button key={m} type="button" role="tab" aria-selected={modoAtual === m} onClick={() => setModo(m)}
                    className={`rounded-md px-3 py-1.5 ${modoAtual === m ? 'bg-[var(--brand-soft)] font-medium text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>{(() => { const [a, ...b] = t(`jornada.geral.modo_${m}`).split(' · '); return <>{a}{b.length > 0 && <span className="hidden sm:inline"> · {b.join(' · ')}</span>}</>; })()}</button>
                ))}
              </div>
            )}
            <div className={modoAtual === 'dados' ? '' : 'hidden'}>
              <PainelGenie sugestoes={sugGenieOne} feitas={feitasG1} ocupado={false} onSugestao={irChat}
                historico={<HistoricoPerguntas itens={histG1} ocupado={false} onPerguntar={(q) => irChat(q)} />}
                extra={<CartaoConectores con={con} />}
                grupo={con.m365?.conectado ? { titulo: t('jornada.conectores.grupoSharepoint'), perguntas: [t('jornada.conectores.q1'), t('jornada.conectores.q3')] }
                  : con.m365 ? { titulo: t('jornada.conectores.grupoSharepoint'), perguntas: [], cta: (
                    <div className="space-y-2 rounded-md border border-dashed px-2.5 py-2.5 text-[13px] leading-snug">
                      <p className="text-muted-foreground">{t('jornada.conectores.ctaSp')}</p>
                      <BotaoConectar url={con.m365.urlLogin} id="microsoft_365" nome="Microsoft 365" carregar={con.carregar} size="sm" icone={<Plug className="size-3.5" />} rotulo={t('dados.planilha.spConectar')} />
                    </div>) } : null}>
              <Chat info={{ titulo: 'Genie One', descricao: t('jornada.painel.genieOne', { area: j?.area?.nome ?? '' }), curta: t('jornada.painel.curtaGenieOne'), selos: [], url: me.genieOneUrl }} texto={texto} setTexto={setTexto} caso={casoUrl} pedido={pedido} sugestoes={[]} evitar={sugGenieOne} exemplos={sugGenieOne.slice(0, 3)} onPergunta={(q) => setFeitasG1((f) => new Set(f).add(q))} onResposta={() => { carregar(); carregarHistG1(); }} aposResposta={cardAchou} semAviso={perguntarAchou || j?.checklist.tenhoDados === true}
                area={j?.area ? { schemas: j.area.schemaPlanilhas ? [...j.area.schemas, j.area.schemaPlanilhas] : j.area.schemas, temDados: j.area.temDados, perguntaGeral: j.area.perguntasGerais[0] ?? null,
                  onPerguntar: (q) => { if (me.genieGeral) irAgente(q); else irChat(q); } } : null} />
              </PainelGenie>
            </div>
            {me.genieGeral && <div className={modoAtual === 'geral' ? '' : 'hidden'}><ChatGeral sugestoes={j?.area?.perguntasGerais ?? []} pergunta={pergGeral} onRespondida={carregar} /></div>}
          </section>
        </>
      )}
      <Card className="py-0 gap-0 shadow-none border-dashed"><CardContent className="px-5 py-4 space-y-1.5 text-sm">
        <div className="font-medium">{t('jornada.como.titulo')}</div>
        <ol className="list-decimal pl-5 space-y-0.5 text-muted-foreground">
          <li>{t('jornada.como.l1', { fim1: br(j?.datas.fase1Fim ?? '') })}</li><li>{t('jornada.como.l2')}</li><li>{t('jornada.como.l3', { inicio: br(j?.datas.fase2Inicio ?? ''), fim: br(j?.datas.fase2Fim ?? '') })}</li><li>{t('jornada.como.l4')}</li>
        </ol>
        <Link to={'/sobre' + hojeParam()} className="text-sm text-[var(--brand)] hover:underline">{t('jornada.como.regras')}</Link>
      </CardContent></Card>
    </div>
  );
}
