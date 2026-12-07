import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@databricks/appkit-ui/react';
import { Languages } from 'lucide-react';
import { ehIdioma, IDIOMAS, useIdioma } from '../i18n';
import { useMe } from '../lib/me';

/** Globe in the header: Português, English, Español. The choice is saved in the person's account. */
export function TrocaIdioma() {
  const { t } = useIdioma();
  const { idioma, trocarIdioma } = useMe();
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button data-tour="idioma" variant="ghost" size="sm" className="gap-1 px-2" aria-label={t('idioma.trocar')} title={t('idioma.trocar')}>
          <Languages className="size-[18px]" aria-hidden />
          <span className="text-xs font-semibold uppercase">{idioma}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuLabel>{t('idioma.rotulo')}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup value={idioma} onValueChange={(v) => { if (ehIdioma(v)) trocarIdioma(v); }}>
          {IDIOMAS.map((l) => <DropdownMenuRadioItem key={l} value={l} lang={l}>{t(`idioma.${l}`)}</DropdownMenuRadioItem>)}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
