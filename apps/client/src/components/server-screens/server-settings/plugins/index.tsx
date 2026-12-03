import type { TPluginInfo } from '@sharkord/shared';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { InstalledPlugins } from './installed';
import { useMarketplaceData } from './marketplace/hooks';

type TPluginsProps = {
  plugins: TPluginInfo[];
  loading: boolean;
  refetch: () => Promise<void>;
};

const Plugins = memo(({ plugins, loading, refetch }: TPluginsProps) => {
  const { t } = useTranslation('settings');
  const marketplace = useMarketplaceData(t);

  return (
    <div className="w-full">
      <InstalledPlugins
        plugins={plugins}
        loading={loading}
        refetch={refetch}
        marketplace={marketplace}
      />
    </div>
  );
});

export { Plugins };
