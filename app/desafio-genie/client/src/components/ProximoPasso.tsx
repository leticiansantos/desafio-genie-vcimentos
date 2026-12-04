import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@databricks/appkit-ui/react';
import { ArrowRight, CalendarCheck, CircleCheck, ExternalLink, Flag, Mic, PartyPopper, Sparkles, UserPlus } from 'lucide-react';
import type { Me } from '../api';
import { guardarRetrato, irPara, novidades, proximoPasso, type Acao, type Fase } from '../lib/jornada';
import { useIdioma } from '../i18n';

const ICONE: Record<Fase, typeof Flag> = {
  cadastro: UserPlus, primeira: Sparkles, passo: Flag, completa: CircleCheck, aguardando: CalendarCheck, entre: CalendarCheck, fim: PartyPopper,
};

function BotaoAcao({ a, primario }: { a: Acao; primario: boolean }) {
  const variant = primario ? 'default' : 'outline';
  const conteudo = <>{a.externo && <ExternalLink className="size-4" />}{a.rotulo}{primario && !a.externo && <ArrowRight className="size-4" />}</>;
  if (a.para) return <Button size="sm" variant={variant} asChild><Link to={a.para}>{conteudo}</Link></Button>;
  if (a.href) return <Button size="sm" variant={variant} asChild><a href={a.href} {...(a.externo ? { target: '_blank', rel: 'noreferrer' } : {})}>{conteudo}</a></Button>;
  return <Button size="sm" variant={variant} onClick={() => { if (a.alvo) irPara(a.alvo); }}>{conteudo}</Button>;
}

/**
 * "Your next step": one sentence on what to do now, one main button, and what changed since the last visit.
 * Everything comes from /api/me (lib/jornada.ts), so it never disagrees with the mission guide.
 */
export function ProximoPasso({ me }: { me: Me }) {
  const { t } = useIdioma();
  const pp = proximoPasso(me);
  // What changed is read once, when the page opens; the new snapshot is saved for the next visit.
  const [novo] = useState(() => novidades(me));
  useEffect(() => { guardarRetrato(me); }, [me]);
  const Icone = pp.passo && (pp.passo.id === 'pitch' || pp.passo.id === 'treino') ? Mic : ICONE[pp.fase];
  const forte = pp.fase === 'passo' || pp.fase === 'primeira' || pp.fase === 'cadastro';
  const progresso = pp.total ? Math.round(((pp.feitos ?? 0) / pp.total) * 100) : null;

  return (
    <section data-tour="proximo-passo" aria-label={t('inicio.proximoPasso')}
      className={`rounded-2xl border p-4 sm:p-5 ${forte ? 'border-[var(--brand)] bg-[var(--brand-soft)]' : 'bg-card'}`}>
      <div className="flex items-start sm:items-center gap-3 sm:gap-4">
        <span className={`inline-flex size-9 sm:size-11 shrink-0 items-center justify-center rounded-xl ${forte ? 'bg-[var(--brand)] text-white' : 'bg-[var(--ok-bg)] text-[var(--ok)]'}`}><Icone className="size-4 sm:size-5" /></span>
        <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
        <div className="flex-1 min-w-0">
          <div className="eyebrow eyebrow-brand">{t('inicio.proximoPasso')} · {pp.eyebrow}</div>
          <div className="font-display text-lg sm:text-xl leading-snug mt-0.5">{pp.titulo}</div>
          <p className="text-sm text-muted-foreground mt-0.5">{pp.texto}</p>
          {progresso !== null && (
            <div className="mt-2 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-card" aria-label={t('inicio.passosDe', { feitos: pp.feitos ?? 0, total: pp.total ?? 0 })}>
              <div className="h-full rounded-full bg-[var(--ok)] transition-[width]" style={{ width: `${progresso}%` }} />
            </div>
          )}
        </div>
        {(pp.acao || pp.secundaria) && (
          <div className="flex flex-wrap gap-2 sm:justify-end shrink-0">
            {pp.secundaria && <BotaoAcao a={pp.secundaria} primario={false} />}
            {pp.acao && <BotaoAcao a={pp.acao} primario />}
          </div>
        )}
        </div>
      </div>
      {novo.length > 0 && (
        <div className="mt-3 border-t pt-3">
          <div className="eyebrow mb-1.5">{t('inicio.desdeUltimaVisita')}</div>
          <ul className="flex flex-wrap gap-2">
            {novo.map((n) => <li key={n.chave} className="rounded-full border bg-card px-3 py-1 text-xs font-medium">{t(n.chave, n.vars)}</li>)}
          </ul>
        </div>
      )}
    </section>
  );
}
