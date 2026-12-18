import { NavLink, useLocation, useNavigate } from 'react-router';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@databricks/appkit-ui/react';
import { Ellipsis } from 'lucide-react';
import { hojeParam } from '../api';
import { useMe } from '../lib/me';
import { nav, pitchAberto } from '../lib/nav';
import { proximoPasso } from '../lib/jornada';
import { useIdioma } from '../i18n';

const tab = (ativo: boolean) => `flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${ativo ? 'text-[var(--cliente)]' : 'text-muted-foreground'}`;
const pill = (ativo: boolean) => `flex h-7 w-12 items-center justify-center rounded-full transition-colors ${ativo ? 'bg-[var(--cliente-soft)]' : ''}`;

/** Bottom tab bar on phones, where most participants will open the app; the rest goes under "Mais". */
export function BottomNav() {
  const { t } = useIdioma();
  const { me } = useMe();
  const { pathname } = useLocation();
  const irPara = useNavigate();
  const visiveis = nav(me?.jornada, pitchAberto(me)).filter((n) => (!n.soDados || Boolean(me?.chatDados)) && (!n.restrito || Boolean(me?.embaixador)));
  const barra = visiveis.filter((n) => !n.noMais);
  const mais = visiveis.filter((n) => n.noMais);
  const maisAtivo = mais.some((n) => n.to === pathname);
  const pendente = me?.participante?.registrado ? proximoPasso(me).fase === 'passo' : false;
  return (
    <nav className="print:hidden lg:hidden fixed inset-x-0 bottom-0 z-20 border-t bg-card/95 backdrop-blur pb-[env(safe-area-inset-bottom)]" aria-label={t('geral.barra.navegacao')} data-tour="nav">
      <div className="grid" style={{ gridTemplateColumns: `repeat(${barra.length + 1}, minmax(0, 1fr))` }}>
        {barra.map((n) => (
          <NavLink key={n.to} to={n.to + hojeParam()} end={n.to === '/'} className={({ isActive }) => tab(isActive || Boolean(n.tambem?.includes(pathname)))}>
            {({ isActive }) => (<><span className={`relative ${pill(isActive || Boolean(n.tambem?.includes(pathname)))}`}><n.icon className="size-[18px]" />{n.to === '/' && pendente && <span className="absolute right-2.5 top-0.5 size-2 rounded-full bg-[var(--brand)] ring-2 ring-card" aria-label={t('geral.cabecalho.passoPendente')} />}</span>{n.label}</>)}
          </NavLink>
        ))}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" className={tab(maisAtivo)}><span className={pill(maisAtivo)}><Ellipsis className="size-[18px]" /></span>{t('geral.barra.mais')}</button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="end" className="w-56 mb-1">
            {mais.map((n) => (
              <DropdownMenuItem key={n.to} onSelect={() => { void irPara(n.to + hojeParam()); }}><n.icon className="size-4" />{n.label}</DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </nav>
  );
}
