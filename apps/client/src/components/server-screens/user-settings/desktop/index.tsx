import { Group, SettingsSection, Switch } from '@sharkord/ui';
import { Download, Monitor } from 'lucide-react';
import { memo, useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';

type TDesktopSettings = {
  autoStart: boolean;
  minimizeToTray: boolean;
  startMinimized: boolean;
};

type TRevoDesktopBridge = {
  getDesktopSettings?: () => Promise<TDesktopSettings>;
  setDesktopSettings?: (
    settings: TDesktopSettings
  ) => Promise<TDesktopSettings>;
};

const getBridge = (): TRevoDesktopBridge | null => {
  const w = window as unknown as { __revoDesktop?: TRevoDesktopBridge };
  return w.__revoDesktop ?? null;
};

const DesktopAppSettings = memo(() => {
  const bridge = getBridge();
  const isDesktop = Boolean(bridge?.getDesktopSettings);

  const [settings, setSettings] = useState<TDesktopSettings>({
    autoStart: false,
    minimizeToTray: true,
    startMinimized: false
  });
  const [loading, setLoading] = useState(isDesktop);

  useEffect(() => {
    if (!bridge?.getDesktopSettings) return;
    let active = true;
    bridge
      .getDesktopSettings()
      .then((res) => {
        if (active && res) {
          setSettings({
            autoStart: Boolean(res.autoStart),
            minimizeToTray: res.minimizeToTray ?? true,
            startMinimized: Boolean(res.startMinimized)
          });
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [bridge]);

  const updateSetting = useCallback(
    async <K extends keyof TDesktopSettings>(
      key: K,
      value: TDesktopSettings[K]
    ) => {
      const next = { ...settings, [key]: value };
      setSettings(next);
      if (!bridge?.setDesktopSettings) return;
      try {
        await bridge.setDesktopSettings(next);
        toast.success('Configurações do aplicativo salvas');
      } catch {
        toast.error('Erro ao salvar configurações do aplicativo');
      }
    },
    [bridge, settings]
  );

  if (!isDesktop) {
    return (
      <SettingsSection
        title="Aplicativo Desktop"
        description="Você está usando o REVO pelo navegador. Instale o aplicativo nativo para Windows ou macOS para ter atalhos globais (PTT), bandeja do sistema e inicialização automática."
      >
        <div className="flex flex-wrap gap-3 pt-1">
          <a
            href="/downloads/REVO_0.1.9_x64-setup.exe"
            className="inline-flex items-center gap-2 rounded-md bg-violet-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-violet-500 transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            Baixar para Windows (.exe)
          </a>
          <a
            href="/downloads/REVO_0.1.8_universal.dmg"
            className="inline-flex items-center gap-2 rounded-md border border-border bg-secondary px-3.5 py-2 text-xs font-medium text-foreground hover:bg-secondary/80 transition-colors"
          >
            <Monitor className="h-3.5 w-3.5" />
            Baixar para macOS Universal (.dmg)
          </a>
        </div>
      </SettingsSection>
    );
  }

  return (
    <SettingsSection
      title="Aplicativo Desktop"
      description="Configure o comportamento do REVO no seu sistema operacional."
    >
      <Group
        label="Iniciar com o sistema"
        description="Abre o REVO automaticamente quando você ligar o computador (Windows ou macOS)."
      >
        <Switch
          disabled={loading}
          checked={settings.autoStart}
          onCheckedChange={(v) => updateSetting('autoStart', v)}
        />
      </Group>

      <Group
        label="Minimizar para a bandeja ao fechar"
        description="Ao clicar no X da janela, mantém o REVO rodando em segundo plano na bandeja do sistema."
      >
        <Switch
          disabled={loading}
          checked={settings.minimizeToTray}
          onCheckedChange={(v) => updateSetting('minimizeToTray', v)}
        />
      </Group>

      <Group
        label="Iniciar minimizado na bandeja"
        description="Inicia o REVO oculto na bandeja sem abrir a janela principal na tela."
      >
        <Switch
          disabled={loading}
          checked={settings.startMinimized}
          onCheckedChange={(v) => updateSetting('startMinimized', v)}
        />
      </Group>
    </SettingsSection>
  );
});

export { DesktopAppSettings };
