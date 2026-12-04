import { useState } from 'react';
import { Checkbox, Input, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@databricks/appkit-ui/react';
import { post, type Me } from '../api';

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
  const pronto = nome.trim().length >= 2 && Boolean(area) && aceite;
  const salvar = async () => {
    const r = await post('/api/registro', { nome, area, consentimento: aceite });
    return r.ok ? null : r.error ?? 'Erro';
  };
  return { nome, area, aceite, setNome, setArea, setAceite, pronto, salvar };
}

/** Name, area and the consent to appear on the leaderboard and in the community. */
export function CadastroCampos({ me, c, compacto = false }: { me: Me; c: CadastroState; compacto?: boolean }) {
  return (
    <div className="space-y-3">
      <div className={`grid gap-3 ${compacto ? 'sm:grid-cols-2' : 'sm:grid-cols-2'}`}>
        <div className="space-y-1"><Label htmlFor="cad-nome">Nome</Label><Input id="cad-nome" value={c.nome} onChange={(e) => c.setNome(e.target.value)} placeholder="Como quer aparecer no placar" /></div>
        <div className="space-y-1"><Label>Área</Label>
          <Select value={c.area} onValueChange={c.setArea}>
            <SelectTrigger className="w-full"><SelectValue placeholder="Escolha sua área" /></SelectTrigger>
            <SelectContent>{me.areas.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </div>
      <Label htmlFor="cad-aceite" className="flex items-start gap-2.5 rounded-lg border bg-card px-3 py-2.5 font-normal leading-snug cursor-pointer">
        <Checkbox id="cad-aceite" checked={c.aceite} onCheckedChange={(v) => c.setAceite(v === true)} className="mt-0.5" />
        <span>Aceito que meu nome, minha área e meus pontos apareçam no placar e na comunidade do programa da {me.empresaCurta}. Meus dados ficam só neste app.</span>
      </Label>
      {!c.pronto && <p className="text-xs text-muted-foreground" aria-live="polite">Falta: {[c.nome.trim().length < 2 && 'seu nome', !c.area && 'sua área', !c.aceite && 'o aceite'].filter(Boolean).join(', ')}.</p>}
    </div>
  );
}
