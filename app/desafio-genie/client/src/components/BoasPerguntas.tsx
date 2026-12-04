import { useState } from 'react';
import { Button, Card, CardContent, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@databricks/appkit-ui/react';
import { ArrowRight, Lightbulb } from 'lucide-react';
import { avaliarPergunta } from '../../../shared/qualidadePergunta';
import { praticas, type ParPergunta } from '../lib/boasPerguntas';
import { useMe } from '../lib/me';
import { useIdioma } from '../i18n';

/** Four dots for the 0 to 4 score. */
export function NotaPontos({ nota }: { nota: number }) {
  const { t } = useIdioma();
  return (
    <span className="inline-flex gap-0.5 align-middle" role="img" aria-label={t('chat.notaDe', { nota })}>
      {[0, 1, 2, 3].map((i) => <span key={i} className={`size-1.5 rounded-full ${i < nota ? 'bg-[var(--brand)]' : 'bg-muted-foreground/30'}`} />)}
    </span>
  );
}

/** Tips under the question field while the person types (no AI, no cost). Nothing for very short texts. */
export function DicasPergunta({ texto }: { texto: string }) {
  const { t, idioma } = useIdioma();
  const { me } = useMe();
  if (me && !me.perguntas.dicas) return null;
  if (texto.trim().split(/\s+/).filter(Boolean).length < 3) return null;
  const a = avaliarPergunta(texto, idioma);
  if (!a.aplicavel) return null;
  if (a.nota === 4) return <p className="px-3 pt-1.5 text-[11px] text-muted-foreground"><NotaPontos nota={4} /> {t('chat.perguntaCompleta')}</p>;
  return (
    <div className="flex flex-wrap items-center gap-1.5 px-3 pt-1.5 text-[11px] text-muted-foreground" aria-live="polite">
      <NotaPontos nota={a.nota} />
      {a.dicas.slice(0, 2).map((d) => <span key={d.criterio} className="rounded-full bg-muted px-2 py-0.5">{d.texto}</span>)}
    </div>
  );
}

/** Before and after pairs of the industry. */
export function ParesPerguntas({ pares, onUsar }: { pares: ParPergunta[]; onUsar?: (t: string) => void }) {
  const { t } = useIdioma();
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {pares.map((p) => (
        <Card key={p.ruim} className="gap-0 py-0"><CardContent className="space-y-2 p-4 text-sm">
          <p className="text-muted-foreground"><span className="mr-1 text-xs font-medium uppercase tracking-wide">{t('chat.antes')}</span> <span className="line-through decoration-muted-foreground/40">{p.ruim}</span></p>
          <p className="flex gap-1.5"><ArrowRight className="mt-0.5 size-4 shrink-0 text-[var(--brand)]" aria-hidden /><span className="font-medium">{p.bom}</span></p>
          <p className="text-xs text-muted-foreground">{p.porque}</p>
          {onUsar && <Button size="sm" variant="outline" className="h-7" onClick={() => onUsar(p.bom)}>{t('chat.perguntarGenie')}</Button>}
        </CardContent></Card>
      ))}
    </div>
  );
}

/** "Boas práticas" button and dialog in the chat header. */
export function BoasPraticas({ onUsar }: { onUsar: (t: string) => void }) {
  const { t } = useIdioma();
  const [aberto, setAberto] = useState(false);
  const { me } = useMe();
  const pares = (me?.operacao.boasPerguntas ?? []).slice(0, 2);
  return (
    <>
      <Button variant="ghost" size="sm" title={t('chat.boasPraticas')} aria-label={t('chat.boasPraticas')} onClick={() => setAberto(true)}><Lightbulb className="size-4" aria-hidden /><span className="hidden xl:inline">{t('chat.boasPraticas')}</span></Button>
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t('chat.comoPerguntar')}</DialogTitle>
            <DialogDescription>{t('chat.comoPerguntarDesc')}</DialogDescription>
          </DialogHeader>
          <ol className="grid gap-2 sm:grid-cols-2 text-sm">
            {praticas().map((p, i) => (
              <li key={p.titulo} className="rounded-md border p-3"><p className="font-medium">{i + 1}. {p.titulo}</p><p className="text-muted-foreground">{p.texto}</p></li>
            ))}
          </ol>
          {pares.length > 0 && <ParesPerguntas pares={pares} onUsar={(t) => { setAberto(false); onUsar(t); }} />}
        </DialogContent>
      </Dialog>
    </>
  );
}
