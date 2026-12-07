import { useState } from 'react';

const OUTRA = '__outra__';
import { Checkbox, Input, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@databricks/appkit-ui/react';
import { post, type Me } from '../api';
import { t, useIdioma } from '../i18n';

export interface CadastroState {
  nome: string;
  area: string;
  aceite: boolean;
  setNome: (v: string) => void;
  setArea: (v: string) => void;
  setAceite: (v: boolean) => void;
  pronto: boolean;
  salvar: () => Promise<string | null>;
}

/** State of the sign-up fields, shared by the welcome tour and the registration card. Returns the error, if any. */
// eslint-disable-next-line react-refresh/only-export-components
export function useCadastro(me: Me): CadastroState {
  const [nome, setNome] = useState(me.participante?.nome ?? '');
  const [area, setArea] = useState(me.participante?.area ?? '');
  const [aceite, setAceite] = useState(false);
  const pronto = nome.trim().length >= 2 && area.trim().length >= 2 && aceite;
  const salvar = async () => {
    const r = await post('/api/registro', { nome, area: area.trim(), consentimento: aceite });
    return r.ok ? null : r.error ?? t('onboarding.cadastro.erro');
  };
  return { nome, area, aceite, setNome, setArea, setAceite, pronto, salvar };
}

/** Name, area and the consent to appear on the leaderboard and in the community. */
export function CadastroCampos({ me, c, compacto = false }: { me: Me; c: CadastroState; compacto?: boolean }) {
  const { t: tr } = useIdioma();
  return (
    <div className="space-y-3">
      <div className={`grid gap-3 ${compacto ? 'sm:grid-cols-2' : 'sm:grid-cols-2'}`}>
        <div className="space-y-1"><Label htmlFor="cad-nome">{tr('onboarding.cadastro.nome')}</Label><Input id="cad-nome" value={c.nome} onChange={(e) => c.setNome(e.target.value)} placeholder={tr('onboarding.cadastro.nomeDica')} /></div>
        <div className="space-y-1"><Label>{tr('onboarding.cadastro.area')}</Label>
          {/* "Seus dados" journey: a closed list of company areas plus "Other area", written by the person. */}
          <Select value={me.jornada === 'dados' && c.area && !me.areas.includes(c.area) ? OUTRA : c.area} onValueChange={(v) => c.setArea(v === OUTRA ? ' ' : v)}>
            <SelectTrigger className="w-full"><SelectValue placeholder={tr('onboarding.cadastro.escolhaArea')} /></SelectTrigger>
            <SelectContent>
              {me.areas.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}
              {me.jornada === 'dados' && <SelectItem value={OUTRA}>{tr('onboarding.cadastro.outraArea')}</SelectItem>}
            </SelectContent>
          </Select>
          {me.jornada === 'dados' && c.area && !me.areas.includes(c.area) && (
            <Input value={c.area.trimStart()} onChange={(e) => c.setArea(e.target.value || ' ')} placeholder={tr('onboarding.cadastro.outraAreaDica')} />
          )}
        </div>
      </div>
      <Label htmlFor="cad-aceite" className="flex items-start gap-2.5 rounded-lg border bg-card px-3 py-2.5 font-normal leading-snug cursor-pointer">
        <Checkbox id="cad-aceite" checked={c.aceite} onCheckedChange={(v) => c.setAceite(v === true)} className="mt-0.5" />
        <span>{tr('onboarding.cadastro.aceite', { empresa: me.empresaCurta })}</span>
      </Label>
      {!c.pronto && <p className="text-xs text-muted-foreground" aria-live="polite">{tr('onboarding.cadastro.falta', { itens: [c.nome.trim().length < 2 && tr('onboarding.cadastro.faltaNome'), c.area.trim().length < 2 && tr('onboarding.cadastro.faltaArea'), !c.aceite && tr('onboarding.cadastro.faltaAceite')].filter(Boolean).join(', ') })}</p>}
    </div>
  );
}
