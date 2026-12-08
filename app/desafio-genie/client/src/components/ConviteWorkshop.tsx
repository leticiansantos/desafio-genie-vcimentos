import { useEffect, useState } from 'react';
import { z } from 'zod';
import { useNavigate } from 'react-router';
import { Button, Card, CardContent } from '@databricks/appkit-ui/react';
import { Presentation, Sparkles, X } from 'lucide-react';
import { getJson, post } from '../api';
import { localeAtual, useIdioma } from '../i18n';

const WsSchema = z.object({ ativo: z.boolean(), workshops: z.array(z.object({ id: z.string(), data: z.string(), nome: z.string() })).default([]), casos: z.array(z.unknown()).default([]) });
const CHAVE = 'desafio-genie:convite-adiado';
const adiado = () => { try { return Number(localStorage.getItem(CHAVE) ?? 0) > Date.now(); } catch { return false; } };

/**
 * Invitation to the workshop results, shown right after step 1 (the first Genie One answer): the moment the person has just seen
 * Genie work. First asks once whether the person took part in a workshop; then invites to see what the area built and to tell
 * how the case evolved. People who did not take part get a lighter card. "Not now" hides it for 7 days.
 */
export function ConviteWorkshop({ participou, respondeu, onMudou }: { participou: string | null; respondeu: boolean; onMudou: () => void }) {
  const { t } = useIdioma();
  const navigate = useNavigate();
  const [ws, setWs] = useState<{ id: string; data: string; nome: string }[] | null>(null);
  const [nCasos, setNCasos] = useState(0);
  const [oculto, setOculto] = useState(adiado);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => { getJson('/api/dados/casos', WsSchema).then((x) => { setWs(x.ativo ? x.workshops : []); setNCasos(x.casos.length); }).catch(() => setWs([])); }, []);
  if (!ws || ws.length === 0) return null;
  // After "not now", the X or a told result: a small fixed entry stays on the home page, so the showcase is never lost.
  if (oculto || respondeu) {
    const meu = ws.find((x) => x.id === participou);
    return (
      <button type="button" onClick={() => void navigate(meu && !respondeu ? `/dados?aba=casos&ws=${encodeURIComponent(meu.id)}&contar=1` : '/dados?aba=casos')}
        className="flex w-full items-center gap-3 rounded-lg border bg-card px-4 py-3 text-left text-sm hover:border-[var(--brand)]/60">
        <Presentation className="size-4 shrink-0 text-[var(--brand)]" />
        <span className="flex-1"><span className="font-medium">{t('jornada.convite.fixoTitulo')}</span> <span className="text-muted-foreground">{meu && !respondeu ? t('jornada.convite.fixoContar', { workshop: meu.nome }) : t('jornada.convite.fixoVer', { n: nCasos })}</span></span>
        <span className="text-xs font-medium text-[var(--brand)]">{t('jornada.convite.ver')} →</span>
      </button>
    );
  }
  const depois = () => { try { localStorage.setItem(CHAVE, String(Date.now() + 7 * 86_400_000)); } catch { /* private mode */ } setOculto(true); };
  const fechar = <button type="button" aria-label={t('jornada.convite.depois')} onClick={depois} className="absolute right-3 top-3 rounded p-1 text-muted-foreground hover:bg-muted"><X className="size-4" /></button>;
  const escolher = (id: string) => {
    if (enviando) return;
    setEnviando(true); setErro(null);
    void post('/api/jornada/workshop', { workshop: id }).then((r) => { if (r.ok) onMudou(); else setErro(r.error ?? ''); }).finally(() => setEnviando(false));
  };
  if (!participou) return (
    <Card className="relative py-0 gap-0 border-[var(--brand)]/50"><CardContent className="px-5 py-4 space-y-3">
      {fechar}
      <div className="flex items-center gap-2 font-medium pr-8"><Presentation className="size-4 text-[var(--brand)]" />{t('jornada.convite.pergunta')}</div>
      <div className="flex flex-wrap gap-2">
        {ws.map((w) => <Button key={w.id} size="sm" variant="outline" disabled={enviando} onClick={() => escolher(w.id)}>{w.nome} · {new Date(`${w.data}T12:00:00Z`).toLocaleDateString(localeAtual(), { day: '2-digit', month: 'short' })}</Button>)}
        <Button size="sm" variant="ghost" disabled={enviando} onClick={() => escolher('nenhum')}>{t('jornada.convite.nenhum')}</Button>
      </div>
      {erro && <p role="alert" className="text-xs text-[var(--bad)]">{erro}</p>}
    </CardContent></Card>
  );
  if (participou === 'nenhum') return (
    <Card className="relative py-0 gap-0 shadow-none border-dashed"><CardContent className="px-5 py-4 space-y-2 text-sm">
      {fechar}
      <div className="flex items-center gap-2 font-medium pr-8"><Sparkles className="size-4 text-[var(--brand)]" />{t('jornada.convite.tituloNenhum')}</div>
      <p className="text-muted-foreground">{t('jornada.convite.textoNenhum', { n: nCasos })}</p>
      <Button size="sm" variant="outline" onClick={() => void navigate('/dados?aba=casos')}>{t('jornada.convite.ver')}</Button>
    </CardContent></Card>
  );
  const w = ws.find((x) => x.id === participou);
  if (!w) return null;
  return (
    <Card className="relative overflow-hidden py-0 gap-0 border-[var(--brand)]"><CardContent className="px-5 py-5 space-y-3 bg-gradient-to-r from-[var(--brand-soft)] to-card">
      {fechar}
      <div className="flex items-center gap-2 font-display text-lg pr-8"><Presentation className="size-5 text-[var(--brand)]" />
        {t('jornada.convite.titulo', { workshop: w.nome, data: new Date(`${w.data}T12:00:00Z`).toLocaleDateString(localeAtual(), { day: '2-digit', month: 'long' }) })}</div>
      <p className="text-sm text-muted-foreground max-w-2xl">{t('jornada.convite.texto')}</p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void navigate(`/dados?aba=casos&ws=${encodeURIComponent(w.id)}&contar=1`)}>{t('jornada.convite.contar')}</Button>
        <Button variant="outline" onClick={() => void navigate(`/dados?aba=casos&ws=${encodeURIComponent(w.id)}`)}>{t('jornada.convite.ver')}</Button>
        <Button variant="ghost" onClick={depois}>{t('jornada.convite.depois')}</Button>
      </div>
    </CardContent></Card>
  );
}
