import { Button, Dialog, DialogContent, DialogTitle } from '@sharkord/ui';
import { Check, Hash, RotateCcw, Upload, Volume2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  defaultRoomIcon,
  examples,
  loadRoomImage,
  useRoomIcon
} from './room-icons';
import { RoomBadge } from './voice-room-icon';

type TRoomIconDialogProps = {
  channelId: number;
  name: string;
  voice: boolean;
  close: () => void;
};

export const RoomIconDialog = ({
  channelId,
  name,
  voice,
  close
}: TRoomIconDialogProps) => {
  const { t } = useTranslation('sidebar');
  const { key, value, save } = useRoomIcon(channelId);
  const [initialKey] = useState(key);
  const [draft, setDraft] = useState(value);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const preview = draft ?? defaultRoomIcon(name);
  const Fallback = voice ? Volume2 : Hash;
  const choose = (next: string | null) => {
    setDraft(next);
    setError('');
  };
  const selectImage = async (image: File) => {
    setBusy(true);
    try {
      choose(await loadRoomImage(image));
    } catch {
      setError(t('roomIconInvalid'));
    } finally {
      setBusy(false);
    }
  };
  const commit = () => {
    try {
      save(draft);
      close();
    } catch {
      setError(t('roomIconStorage'));
    }
  };
  if (initialKey !== key) return null;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent
        close={close}
        aria-describedby={undefined}
        className="max-h-[90vh] overflow-y-auto sm:max-w-md"
      >
        <DialogTitle>{t('roomIconChange')}</DialogTitle>
        <div className="flex min-w-0 items-center gap-4 rounded-xl border bg-muted/40 p-4">
          {preview ? (
            <RoomBadge value={preview} size={64} />
          ) : (
            <Fallback className="size-10 shrink-0" />
          )}
          <div className="min-w-0">
            <p className="truncate font-semibold">{name}</p>
            <p className="text-xs text-muted-foreground">
              {t('roomIconPersonal')}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-5 gap-2">
          {examples.map(([id, label]) => {
            const title =
              label === 'CS2' || label === 'GTA' || label === 'ROBRUN'
                ? label
                : t(label);
            return (
              <button
                type="button"
                className="relative grid aspect-square place-items-center rounded-xl border bg-muted/30 hover:bg-muted aria-pressed:border-indigo-400 aria-pressed:bg-indigo-500/15"
                key={id}
                disabled={busy}
                aria-pressed={id === preview}
                aria-label={title}
                title={title}
                onClick={() => choose(id)}
              >
                <RoomBadge value={id} size={36} />
                {id === preview && (
                  <Check className="absolute -top-1 -right-1 size-4 rounded-full bg-indigo-500 p-0.5 text-white" />
                )}
              </button>
            );
          })}
        </div>
        <input
          type="file"
          hidden
          ref={file}
          accept="image/png,image/jpeg,image/webp,.ico"
          onChange={(event) => {
            const image = event.target.files?.[0];
            event.target.value = '';
            if (image) selectImage(image);
          }}
        />
        <div className="grid gap-1.5 text-center">
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => file.current?.click()}
          >
            <Upload className="size-4" />
            {t('roomIconUpload')}
          </Button>
          <span className="text-xs text-muted-foreground">
            {t('roomIconFormat')}
          </span>
        </div>
        {error && (
          <p role="alert" className="text-sm text-red-400">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button
            variant="ghost"
            size="sm"
            className="mr-auto"
            disabled={busy || draft === null}
            onClick={() => choose(null)}
          >
            <RotateCcw className="size-4" />
            {t('roomIconReset')}
          </Button>
          <Button variant="ghost" size="sm" onClick={close}>
            {t('cancel', { ns: 'common' })}
          </Button>
          <Button size="sm" disabled={busy || draft === value} onClick={commit}>
            {t('roomIconSave')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
