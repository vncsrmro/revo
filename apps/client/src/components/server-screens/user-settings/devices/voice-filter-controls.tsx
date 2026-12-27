import type { TVoiceFilterConfig } from '@/types';
import { Group, Slider, Switch } from '@sharkord/ui';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

type TVoiceFilterControlsProps = {
  value: TVoiceFilterConfig;
  onChange: (value: TVoiceFilterConfig) => void;
};

const VoiceFilterControls = memo(
  ({ value, onChange }: TVoiceFilterControlsProps) => {
    const { t } = useTranslation('settings');

    const renderSlider = (
      key: 'strength' | 'reach',
      label: string,
      description: string
    ) => (
      <Group label={label} description={description}>
        <Slider
          className="max-w-92"
          aria-label={label}
          value={[value[key]]}
          step={5}
          onValueChange={([next]) =>
            onChange({ ...value, [key]: next ?? value[key] })
          }
          rightSlot={
            <span className="text-xs text-muted-foreground tabular-nums">
              {value[key]}%
            </span>
          }
        />
      </Group>
    );

    const renderSwitch = (
      key: 'leveling' | 'keepLaughter' | 'isolation',
      label: string,
      description?: string
    ) => (
      <Group label={label} description={description}>
        <Switch
          aria-label={label}
          checked={value[key]}
          onCheckedChange={(checked) => onChange({ ...value, [key]: checked })}
        />
      </Group>
    );

    return (
      <div className="my-4 flex max-w-xl flex-col gap-4">
        {renderSlider(
          'strength',
          t('voiceFilterStrength'),
          t('voiceFilterStrengthDesc')
        )}
        {renderSlider(
          'reach',
          t('voiceFilterReach'),
          t('voiceFilterReachDesc')
        )}
        <div className="flex flex-wrap gap-6">
          {renderSwitch('leveling', t('voiceFilterLeveling'))}
          {renderSwitch('keepLaughter', t('voiceFilterKeepLaughter'))}
        </div>
        {renderSwitch(
          'isolation',
          t('voiceFilterIsolation'),
          t('voiceFilterIsolationDesc')
        )}
      </div>
    );
  }
);

VoiceFilterControls.displayName = 'VoiceFilterControls';

export { VoiceFilterControls };
