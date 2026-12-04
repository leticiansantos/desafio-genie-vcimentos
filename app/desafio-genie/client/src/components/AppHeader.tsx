import { useState } from 'react';
import { NavLink, useLocation } from 'react-router';
import {
  Button, DropdownMenu, Input, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@databricks/appkit-ui/react';
import { CalendarClock, CalendarPlus, ChevronDown, CircleHelp, ExternalLink, LogOut, MousePointerClick, PlayCircle } from 'lucide-react';
import { post } from '../api';
import { hojeParam } from '../api';
import { guiaDe } from '../lib/guides';
import { useMe } from '../lib/me';
import { nomeExibido } from '../lib/pessoa';
import { NAV } from '../lib/nav';
import { proximoPasso } from '../lib/jornada';
import { tourDaPagina } from '../lib/tours';
import { AppBrand, ClientMark, PersonMark } from './ui';
import { GuideDialog } from './GuideDialog';

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `relative px-2.5 xl:px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
    isActive ? 'text-foreground bg-[var(--cliente-soft)] after:absolute after:inset-x-3 after:-bottom-[11px] after:h-0.5 after:rounded-full after:bg-[var(--cliente)]' : 'text-muted-foreground hover:text-foreground hover:bg-muted'
  }`;

/** Sticky top bar: customer and Databricks marks, navigation, page guide and the signed-in person. */
export function AppHeader() {
  const { me, abrirTour, abrirTourTela } = useMe();
  const pendente = me?.participante?.registrado ? proximoPasso(me).fase === 'passo' : false;
  const { pathname } = useLocation();
  const tourPagina = tourDaPagina(pathname, me);
  const [guia, setGuia] = useState(false);
  const simulado = new URLSearchParams(window.location.search).has('hoje');
  const nome = me ? nomeExibido(me) : '';
  const itens = NAV.filter((n) => (!n.restrito || me?.embaixador) && !n.semTopo);

  return (
    <header className="sticky top-0 z-20 border-b bg-card/90 backdrop-blur supports-[backdrop-filter]:bg-card/75">
      <div className="max-w-6xl mx-auto h-14 px-3 md:px-6 flex items-center gap-3">
        <NavLink to={'/' + hojeParam()} className="flex items-center gap-2.5 shrink-0" aria-label="Início">
          {me && <ClientMark name={me.empresaCurta} logo={me.logo} size={30} />}
          <span className="text-muted-foreground/60 text-sm" aria-hidden>×</span>
          <span className="min-w-0">
            <AppBrand />
            {me && <span className="block eyebrow leading-3 truncate">{me.empresaCurta}</span>}
          </span>
        </NavLink>

        <nav data-tour="nav" className="hidden lg:flex items-center gap-0.5 xl:gap-1 ml-2 xl:ml-4 shrink-0">
          {itens.map((n) => (
            <NavLink key={n.to} to={n.to + hojeParam()} end={n.to === '/'} className={({ isActive }) => linkClass({ isActive: isActive || Boolean(n.tambem?.includes(pathname)) })}>{n.label}{n.to === '/' && pendente && <span className="ml-1 inline-block size-1.5 -translate-y-1.5 rounded-full bg-[var(--brand)]" aria-label="passo pendente" />}{n.restrito && (me?.pendentesModeracao ?? 0) > 0 && <span className="ml-1.5 rounded-full bg-[var(--warn)] px-1.5 text-[10px] font-semibold text-white tnum" title="Publicações aguardando aprovação">{me?.pendentesModeracao}</span>}</NavLink>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1.5">
          {me?.embaixador && simulado && me.hoje && <DataSimulada hoje={me.hoje} inicio={me.programaInicio} fim={me.programaFim} />}
          <Button data-tour="ajuda" variant="ghost" size="icon" onClick={() => setGuia(true)} aria-label="Guia desta página">
            <CircleHelp className="size-[18px]" />
          </Button>
          {me && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" data-tour="menu-pessoa" className="flex items-center gap-2 rounded-full pl-1 pr-2 py-1 hover:bg-muted transition-colors" aria-label={`Conta de ${nome}`}>
                  <PersonMark name={nome} size={30} />
                  <span className="hidden xl:block text-left leading-tight max-w-44">
                    <span className="block text-sm font-medium truncate">{nome}</span>
                    <span className="block text-[11px] text-muted-foreground truncate">{me.participante?.area ?? 'Ainda não registrado'}</span>
                  </span>
                  <ChevronDown className="hidden xl:block size-3.5 text-muted-foreground" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuLabel className="font-normal">
                  <div className="text-sm font-medium truncate">{nome}</div>
                  <div className="text-xs text-muted-foreground truncate">{me.email}</div>
                  {me.participante?.registrado && <div className="mt-1 text-xs text-[var(--brand)] tnum">{me.participante.pontos} pontos{me.participante.posicao ? ` · ${me.participante.posicao}º lugar` : ''}</div>}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {me.genieOneUrl && <DropdownMenuItem asChild><a href={me.genieOneUrl} target="_blank" rel="noreferrer"><ExternalLink className="size-4" />Abrir o Genie One</a></DropdownMenuItem>}
                <DropdownMenuItem asChild><a href="/api/calendario.ics"><CalendarPlus className="size-4" />Missões no meu calendário</a></DropdownMenuItem>
                <DropdownMenuItem onSelect={abrirTour}><PlayCircle className="size-4" />Como funciona o programa</DropdownMenuItem>
                {tourPagina && <DropdownMenuItem onSelect={() => abrirTourTela(tourPagina)}><MousePointerClick className="size-4" />Mostrar esta página na tela</DropdownMenuItem>}
                {me.participante && <DropdownMenuItem className="text-[var(--bad)]" onSelect={() => {
                  if (!window.confirm('Sair do programa? Seu cadastro, pontos, perguntas, pitches e publicações no app serão apagados. Não dá para desfazer.')) return;
                  void post('/api/sair', { confirmo: true }).then((r) => { if (r.ok) window.location.assign('/'); else window.alert(r.error ?? 'Não foi possível sair agora.'); });
                }}><LogOut className="size-4" />Sair do programa e apagar meus dados</DropdownMenuItem>}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>
      <GuideDialog guide={guiaDe(pathname)} open={guia} onOpenChange={setGuia} onTour={tourPagina ? () => { setGuia(false); abrirTourTela(tourPagina); } : undefined} />
    </header>
  );
}

const somaDias = (iso: string, n: number) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 86_400_000).toISOString().slice(0, 10);

/** Ambassadors' simulated date: a date picker in the chip, red with a warning when the date falls outside the program. */
function DataSimulada({ hoje, inicio, fim }: { hoje: string; inicio: string; fim: string }) {
  const { pathname } = useLocation();
  const fora = Boolean(inicio && fim) && (hoje < somaDias(inicio, -14) || hoje > somaDias(fim, 7));
  // Every page reads the simulated date when it loads its data: reload the page at the new date (same as a refresh).
  const ir = (d: string | null) => { window.location.assign(pathname + (d ? `?hoje=${d}` : '')); };
  const [escolhida, setEscolhida] = useState(hoje);
  const valida = /^\d{4}-\d{2}-\d{2}$/.test(escolhida) && escolhida.slice(0, 4) >= '2000';
  const dm = (iso: string) => iso.split('-').reverse().join('/');
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className={`hidden sm:inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-semibold tnum ${fora ? 'border-[var(--bad)] text-[var(--bad)] bg-[var(--bad-bg)]' : 'border-[var(--warn)] text-[var(--warn)] bg-[var(--warn-bg)]'}`}
          title={fora ? 'Data simulada fora do programa' : 'Data simulada (só embaixadores)'}>
          <CalendarClock className="size-3.5" /><span className="hidden 2xl:inline">Data simulada</span>{hoje.split('-').reverse().slice(0, 2).join('/')}{fora && <span>· fora do programa</span>}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72 p-3 space-y-2">
        <DropdownMenuLabel className="px-0">Ver o app numa data</DropdownMenuLabel>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (valida) ir(escolhida); }}>
          <Input type="date" value={escolhida} aria-label="Data simulada" onChange={(e) => setEscolhida(e.target.value)} onKeyDown={(e) => e.stopPropagation()} className="tnum" />
          <Button type="submit" size="sm" disabled={!valida || escolhida === hoje}>Ver</Button>
        </form>
        {fora && <p className="text-xs text-[var(--bad)] leading-snug">{dm(hoje)} está fora do programa ({dm(inicio)} a {dm(fim)}): todas as missões aparecem bloqueadas ou encerradas. Confira o ano.</p>}
        <p className="text-xs text-muted-foreground leading-snug">Só muda o que você vê{' '}(os pontos seguem a data real). Programa: {dm(inicio)} a {dm(fim)}.</p>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => ir(null)}>Voltar para hoje (data real)</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
