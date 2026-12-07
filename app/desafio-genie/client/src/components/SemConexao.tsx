import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { useIdioma } from '../i18n';

/** Fixed banner while the browser is offline: nothing was lost, questions work again when the connection is back. */
export function SemConexao() {
  const { t } = useIdioma();
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  useEffect(() => {
    const on = () => setOnline(true); const off = () => setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  if (online) return null;
  return (
    <div role="status" aria-live="polite" className="sticky top-14 z-30 flex items-center justify-center gap-2 bg-[var(--warn-bg)] px-4 py-2 text-sm text-[var(--warn)]">
      <WifiOff className="size-4 shrink-0" />{t('jornada.erros.offline')}
    </div>
  );
}
