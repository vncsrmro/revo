import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

type TDesktopWindow = Window & {
  __revoDesktop?: { playbackLevel?: () => Promise<number | null> };
};

export const PlaybackLevel = () => {
  const { t } = useTranslation('topbar');
  const [level, setLevel] = useState<number | null>(null);
  const read = (window as TDesktopWindow).__revoDesktop?.playbackLevel;
  useEffect(() => {
    if (!read) return;
    let active = true;
    const refresh = async () => {
      try {
        const value = await read();
        if (active) setLevel(value);
      } catch {
        if (active) setLevel(null);
      }
    };
    refresh();
    const interval = window.setInterval(refresh, 5000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [read]);
  if (level === null) return null;
  return (
    <div className="text-xs text-muted-foreground">
      {t('windowsVolume', { level })}
      {level < 50 && (
        <p role="status" className="mt-1 text-amber-500">
          {t('lowMixer')}
        </p>
      )}
    </div>
  );
};
