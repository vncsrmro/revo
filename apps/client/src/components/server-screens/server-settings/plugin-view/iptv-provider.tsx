import { providerPlaylist } from '@/helpers/iptv';
import { Button, Input } from '@sharkord/ui';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

export const IptvProvider = ({ apply }: { apply: (value: string) => void }) => {
  const { t } = useTranslation('sidebar');
  const host = useRef<HTMLInputElement>(null);
  const username = useRef<HTMLInputElement>(null);
  const password = useRef<HTMLInputElement>(null);
  const [error, setError] = useState(false);
  const [ready, setReady] = useState(false);
  return (
    <details className="max-w-md rounded-lg border p-3 text-sm">
      <summary className="cursor-pointer font-semibold">
        {t('tvProvider')}
      </summary>
      <p className="my-2 text-muted-foreground">{t('tvHint')}</p>
      <div
        className="space-y-2"
        onChange={() => {
          setReady(false);
          setError(false);
        }}
      >
        <Input
          ref={host}
          type="text"
          autoComplete="off"
          placeholder="https://tv.example:8443"
          aria-label={t('tvHost')}
        />
        <Input
          ref={username}
          autoComplete="off"
          placeholder={t('tvUser')}
          aria-label={t('tvUser')}
        />
        <Input
          ref={password}
          type="password"
          autoComplete="new-password"
          placeholder={t('tvPassword')}
          aria-label={t('tvPassword')}
        />
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            if (!host.current || !username.current || !password.current) return;
            const value = providerPlaylist(
              host.current.value,
              username.current.value,
              password.current.value
            );
            setError(!value);
            if (!value) return;
            apply(value);
            [host.current, username.current, password.current].forEach(
              (field) => {
                field.value = '';
              }
            );
            setReady(true);
          }}
        >
          {t('tvPrepare')}
        </Button>
        {error && <p role="alert">{t('tvInvalid')}</p>}
        {ready && <p role="status">{t('tvReady')}</p>}
      </div>
    </details>
  );
};
