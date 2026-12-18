import { useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router';
import {
  Button, DropdownMenu, Input, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@databricks/appkit-ui/react';
import { CalendarClock, CalendarPlus, ChevronDown, CircleHelp, ExternalLink, LogOut, MessageCircleQuestion, MousePointerClick, PlayCircle } from 'lucide-react';
import { post } from '../api';
import { hojeParam } from '../api';
import { guiaDe } from '../lib/guides';
import { useMe } from '../lib/me';
import { nomeExibido } from '../lib/pessoa';
import { nav, pitchAberto } from '../lib/nav';
import { proximoPasso } from '../lib/jornada';
import { tourDaPagina } from '../lib/tours';
import { idiomaAtual, useIdioma } from '../i18n';
import { TrocaIdioma } from './TrocaIdioma';
import { AppBrand, ClientMark, PersonMark } from './ui';
import { GuideDialog } from './GuideDialog';

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `relative px-2.5 xl:px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
    isActive ? 'text-foreground bg-[var(--cliente-soft)] after:absolute after:inset-x-3 after:-bottom-[11px] after:h-0.5 after:rounded-full after:bg-[var(--cliente)]' : 'text-muted-foreground hover:text-foreground hover:bg-muted'
  }`;

/** Sticky top bar: customer and Databricks marks, navigation, page guide and the signed-in person. */
export function AppHeader() {
  const navigate = useNavigate();
  const { t } = useIdioma();
  const { me, abrirTour, abrirTourTela } = useMe();
  const pendente = me?.participante?.registrado ? proximoPasso(me).fase === 'passo' : false;
  const { pathname } = useLocation();
  const tourPagina = tourDaPagina(pathname, me);
  const [guia, setGuia] = useState(false);
  const simulado = new URLSearchParams(window.location.search).has('hoje');
  const nome = me ? nomeExibido(me) : '';
  const itens = nav(me?.jornada, pitchAberto(me)).filter((n) => (!n.soDados || Boolean(me?.chatDados)) && (!n.restrito || me?.embaixador) && !n.semTopo);

  return (
    <header className="print:hidden sticky top-0 z-20 border-b bg-card/90 backdrop-blur supports-[backdrop-filter]:bg-card/75">
      <div className="max-w-6xl mx-auto h-14 px-3 md:px-6 flex items-center gap-3">
        <NavLink to={'/' + hojeParam()} className="flex items-center gap-2.5 shrink-0" aria-label={t('geral.nav.inicio')}>
          {me && <ClientMark name={me.empresaCurta} logo={me.logo} logoEscuro={me.logoEscuro} size={me.jornada === 'dados' ? 25 : 30} largo={me.jornada === 'dados'} />}
          <span className="text-muted-foreground/60 text-sm leading-none" aria-hidden>×</span>
          {/* "Seus dados" journey: one line (company logo × Databricks · Desafio +IA), no company name under it. */}
          {me?.jornada === 'dados' ? <AppBrand /> : (
            <span className="min-w-0">
              <AppBrand />
              {me && <span className="block eyebrow leading-3 truncate">{me.empresaCurta}</span>}
            </span>
          )}
        </NavLink>

        <nav data-tour="nav" className="hidden lg:flex items-center gap-0.5 xl:gap-1 ml-2 xl:ml-4 shrink-0">
          {itens.map((n) => (
            <NavLink key={n.to} to={n.to + hojeParam()} end={n.to === '/'} className={({ isActive }) => linkClass({ isActive: isActive || Boolean(n.tambem?.includes(pathname)) })}>{n.label}{n.to === '/' && pendente && <span className="ml-1 inline-block size-1.5 -translate-y-1.5 rounded-full bg-[var(--brand)]" aria-label={t('geral.cabecalho.passoPendente')} />}{n.restrito && (me?.pendentesModeracao ?? 0) > 0 && <span className="ml-1.5 rounded-full bg-[var(--warn)] px-1.5 text-[10px] font-semibold text-white tnum" title={t('geral.cabecalho.aguardandoModeracao')}>{me?.pendentesModeracao}</span>}</NavLink>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1.5">
          {me?.embaixador && simulado && me.hoje && <DataSimulada hoje={me.hoje} inicio={me.programaInicio} fim={me.programaFim} />}
          <TrocaIdioma />
          <Button data-tour="ajuda" variant="ghost" size="icon" onClick={() => { if (me?.jornada === 'dados') { void navigate('/sobre' + hojeParam() + '#faq'); return; } setGuia(true); }} aria-label={t('geral.cabecalho.guiaPagina')}>
            <CircleHelp className="size-[18px]" />
          </Button>
          {me && (
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <button type="button" data-tour="menu-pessoa" className="flex items-center gap-2 rounded-full pl-1 pr-2 py-1 hover:bg-muted transition-colors" aria-label={t('geral.cabecalho.conta', { nome })}>
                  <PersonMark name={nome} size={30} />
                  <span className="hidden xl:block text-left leading-tight max-w-44">
                    <span className="block text-sm font-medium truncate">{nome}</span>
                    <span className="block text-[11px] text-muted-foreground truncate">{me.participante?.area ?? t('geral.cabecalho.naoRegistrado')}</span>
                  </span>
                  <ChevronDown className="hidden xl:block size-3.5 text-muted-foreground" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuLabel className="font-normal">
                  <div className="text-sm font-medium truncate">{nome}</div>
                  <div className="text-xs text-muted-foreground truncate">{me.email}</div>
                  {me.jornada !== 'dados' && me.participante?.registrado && <div className="mt-1 text-xs text-[var(--brand)] tnum">{t('geral.cabecalho.pontos', { pontos: me.participante.pontos })}{me.participante.posicao ? ` · ${t('geral.cabecalho.lugar', { posicao: me.participante.posicao })}` : ''}</div>}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {me.genieOneUrl && <DropdownMenuItem asChild><a href={me.genieOneUrl} target="_blank" rel="noreferrer"><ExternalLink className="size-4" />{t('geral.menu.abrirGenieOne')}</a></DropdownMenuItem>}
                {me.jornada !== 'dados' && <DropdownMenuItem asChild><Link to={'/minhas-perguntas' + hojeParam()}><MessageCircleQuestion className="size-4" />{t('geral.menu.minhasPerguntas')}</Link></DropdownMenuItem>}
                <DropdownMenuItem asChild><a href={`/api/calendario.ics?lang=${idiomaAtual()}`}><CalendarPlus className="size-4" />{t(me.jornada === 'dados' ? 'jornada.menu.calendario' : 'geral.menu.calendario')}</a></DropdownMenuItem>
                {me.jornada === 'dados'
                  ? <DropdownMenuItem asChild><Link to={'/sobre' + hojeParam()}><PlayCircle className="size-4" />{t('jornada.menu.comoFunciona')}</Link></DropdownMenuItem>
                  : <DropdownMenuItem onSelect={abrirTour}><PlayCircle className="size-4" />{t('geral.menu.comoFunciona')}</DropdownMenuItem>}
                {me.jornada !== 'dados' && tourPagina && <DropdownMenuItem onSelect={() => abrirTourTela(tourPagina)}><MousePointerClick className="size-4" />{t('geral.menu.mostrarTela')}</DropdownMenuItem>}
                {me.participante && <DropdownMenuItem className="text-[var(--bad)]" onSelect={() => {
                  if (!window.confirm(t(me.jornada === 'dados' ? 'jornada.menu.confirmarSair' : 'geral.menu.confirmarSair'))) return;
                  void post('/api/sair', { confirmo: true }).then((r) => { if (r.ok) window.location.assign('/'); else window.alert(r.error ?? t('geral.menu.naoSaiu')); });
                }}><LogOut className="size-4" />{t('geral.menu.sair')}</DropdownMenuItem>}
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
  const { t } = useIdioma();
  const { pathname } = useLocation();
  const fora = Boolean(inicio && fim) && (hoje < somaDias(inicio, -14) || hoje > somaDias(fim, 7));
  // Every page reads the simulated date when it loads its data: reload the page at the new date (same as a refresh).
  const ir = (d: string | null) => { window.location.assign(pathname + (d ? `?hoje=${d}` : '')); };
  const [escolhida, setEscolhida] = useState(hoje);
  const valida = /^\d{4}-\d{2}-\d{2}$/.test(escolhida) && escolhida.slice(0, 4) >= '2000';
  const dm = (iso: string) => iso.split('-').reverse().join('/');
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button type="button" className={`hidden sm:inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-semibold tnum ${fora ? 'border-[var(--bad)] text-[var(--bad)] bg-[var(--bad-bg)]' : 'border-[var(--warn)] text-[var(--warn)] bg-[var(--warn-bg)]'}`}
          title={fora ? t('geral.simulada.foraTitulo') : t('geral.simulada.chipTitulo')}>
          <CalendarClock className="size-3.5" /><span className="hidden 2xl:inline">{t('geral.simulada.chip')}</span>{hoje.split('-').reverse().slice(0, 2).join('/')}{fora && <span>{t('geral.simulada.foraChip')}</span>}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72 p-3 space-y-2">
        <DropdownMenuLabel className="px-0">{t('geral.simulada.titulo')}</DropdownMenuLabel>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (valida) ir(escolhida); }}>
          <Input type="date" value={escolhida} aria-label={t('geral.simulada.campo')} onChange={(e) => setEscolhida(e.target.value)} onKeyDown={(e) => e.stopPropagation()} className="tnum" />
          <Button type="submit" size="sm" disabled={!valida || escolhida === hoje}>{t('geral.simulada.ver')}</Button>
        </form>
        {fora && <p className="text-xs text-[var(--bad)] leading-snug">{t('geral.simulada.fora', { data: dm(hoje), inicio: dm(inicio), fim: dm(fim) })}</p>}
        <p className="text-xs text-muted-foreground leading-snug">{t('geral.simulada.aviso', { inicio: dm(inicio), fim: dm(fim) })}</p>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => ir(null)}>{t('geral.simulada.voltar')}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
