import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger, Button, Card, CardContent, Input, Skeleton } from '@databricks/appkit-ui/react';
import { MessageCircleQuestion, Search } from 'lucide-react';
import { getJson, hojeParam, SobreSchema, type Sobre } from '../api';
import { LoadError, PageHeader } from '../components/ui';

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Frequently asked questions with search; the program Genie knows the same answers. */
export function FaqPage() {
  const [d, setD] = useState<Sobre | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  useEffect(() => { getJson('/api/sobre', SobreSchema).then(setD).catch((e: Error) => setErro(e.message)); }, []);
  const itens = useMemo(() => {
    const q = semAcento(busca.trim());
    return (d?.faq ?? []).filter((f) => !q || semAcento(`${f.pergunta} ${f.resposta}`).includes(q));
  }, [d, busca]);
  if (erro) return <LoadError what={`Não foi possível carregar as perguntas frequentes: ${erro}`} onRetry={() => window.location.reload()} />;
  if (!d) return <div className="space-y-3"><Skeleton className="h-10 w-64" /><Skeleton className="h-10 w-full" />{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>;
  return (
    <div className="space-y-5 max-w-3xl">
      <PageHeader eyebrow="Ajuda" title="Perguntas frequentes" description={`Dúvidas sobre o programa e o app. Não achou? Pergunte ao Genie do programa ou fale com ${d.embaixadores.join(' ou ')}.`} />
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
        <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar: quiz, celular, pontos, pitch…" className="pl-9 bg-card" aria-label="Buscar nas perguntas frequentes" />
      </div>
      <Card className="shadow-none py-0">
        <CardContent className="px-4 sm:px-5 py-1">
          {itens.length === 0 ? (
            <p className="py-6 text-sm text-muted-foreground text-center">Nenhuma pergunta com “{busca}”. Tente outra palavra ou pergunte ao Genie.</p>
          ) : (
            <Accordion type="single" collapsible>
              {itens.map((f) => (
                <AccordionItem key={f.pergunta} value={f.pergunta}>
                  <AccordionTrigger className="text-left">{f.pergunta}</AccordionTrigger>
                  <AccordionContent className="text-muted-foreground leading-relaxed">{f.resposta}</AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          )}
        </CardContent>
      </Card>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-[var(--brand-soft)] text-[var(--brand)]"><MessageCircleQuestion className="size-4" /></span>
          <p className="text-sm">O Genie do programa conhece estas respostas e as regras. Pergunte do seu jeito.</p>
        </div>
        <Button asChild size="sm"><Link to={'/' + hojeParam() + '#chat-programa'}>Perguntar ao Genie</Link></Button>
      </div>
    </div>
  );
}
