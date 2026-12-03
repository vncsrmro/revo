import { ImagePicker } from '@/components/image-picker';
import { useSettingsForm } from '@/components/server-screens/settings-shell/use-settings-form';
import { useOwnPublicUser } from '@/features/server/users/hooks';
import { AVATAR_CROP, BANNER_CROP } from '@/helpers/crop-image';
import { getFileUrl } from '@/helpers/get-file-url';
import type { TPickedImage } from '@/hooks/use-pick-image';
import { getTRPCClient } from '@/lib/trpc';
import { DEFAULT_PROFILE_COLOR, UploadPurpose } from '@sharkord/shared';
import {
  ColorPicker,
  Group,
  ImageSwatchPicker,
  Input,
  SettingsSection,
  Textarea
} from '@sharkord/ui';
import { memo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { ProfilePreview } from './profile-preview';

type TProfileValues = {
  name: string;
  profileColor: string;
  bio: string;
  // undefined means untouched, null means remove
  avatar?: TPickedImage | null;
  banner?: TPickedImage | null;
};

const Profile = memo(() => {
  const { t } = useTranslation('settings');
  const ownPublicUser = useOwnPublicUser();

  const onSave = useCallback(
    async (values: TProfileValues, baseline: TProfileValues) => {
      const trpc = getTRPCClient();

      await trpc.users.update.mutate({
        name: values.name,
        profileColor: values.profileColor,
        bio: values.bio
      });

      if (values.avatar !== baseline.avatar) {
        await trpc.users.changeAvatar.mutate({ fileId: values.avatar?.fileId });
      }

      if (values.banner !== baseline.banner) {
        await trpc.users.changeBanner.mutate({ fileId: values.banner?.fileId });
      }
    },
    []
  );

  const { r, values, onChange } = useSettingsForm<TProfileValues>({
    initialValues: {
      name: ownPublicUser?.name ?? '',
      profileColor: ownPublicUser?.profileColor ?? DEFAULT_PROFILE_COLOR,
      bio: ownPublicUser?.bio ?? ''
    },
    onSave,
    successMessage: t('profileUpdated'),
    errorMessage: t('failedUpdateProfile')
  });

  const handleColorChange = useCallback(
    (color: string) => onChange('profileColor', color),
    [onChange]
  );

  const handleAvatarChange = useCallback(
    (picked: TPickedImage | null) => onChange('avatar', picked),
    [onChange]
  );

  const handleBannerChange = useCallback(
    (picked: TPickedImage | null) => onChange('banner', picked),
    [onChange]
  );

  if (!ownPublicUser) return null;

  const userAvatarUrl =
    values.avatar === undefined
      ? getFileUrl(ownPublicUser.avatar)
      : (values.avatar?.previewUrl ?? '');
  const userBannerUrl =
    values.banner === undefined
      ? getFileUrl(ownPublicUser.banner)
      : (values.banner?.previewUrl ?? '');
  const initial = values.name.trim().slice(0, 1).toUpperCase() || 'R';

  return (
    <SettingsSection
      className="revo-profile-section"
      title={t('profileTitle')}
      description={t('profileDesc')}
    >
      <div className="revo-profile-grid">
        <div className="revo-profile-fields">
          <div className="flex flex-wrap items-start gap-4">
            <ImagePicker
              label={t('avatarLabel')}
              className="h-32 w-32 rounded-full"
              currentUrl={getFileUrl(ownPublicUser.avatar)}
              draft={values.avatar}
              onChange={handleAvatarChange}
              purpose={UploadPurpose.PROFILE_IMAGE}
              crop={AVATAR_CROP}
              fallback={
                <div
                  className="flex h-32 w-32 items-center justify-center rounded-full text-4xl font-bold text-white"
                  style={{ backgroundColor: values.profileColor }}
                >
                  {initial}
                </div>
              }
            />

            <ImagePicker
              label={t('bannerLabel')}
              className="h-32 w-64 max-w-full"
              currentUrl={getFileUrl(ownPublicUser.banner)}
              draft={values.banner}
              onChange={handleBannerChange}
              purpose={UploadPurpose.PROFILE_IMAGE}
              crop={BANNER_CROP}
            />

            <Group label={t('profileColorLabel')}>
              <ColorPicker
                value={values.profileColor}
                onChange={handleColorChange}
                defaultValue={DEFAULT_PROFILE_COLOR}
              />
              <ImageSwatchPicker
                src={userAvatarUrl}
                onChange={handleColorChange}
              />
              <ImageSwatchPicker
                src={userBannerUrl}
                onChange={handleColorChange}
              />
            </Group>
          </div>

          <Group label={t('usernameLabel')}>
            <Input placeholder={t('usernamePlaceholder')} {...r('name')} />
          </Group>

          <Group label={t('bioLabel')}>
            <Textarea placeholder={t('bioPlaceholder')} {...r('bio')} />
          </Group>
        </div>
        <ProfilePreview
          name={values.name}
          bio={values.bio}
          color={values.profileColor}
          avatarUrl={userAvatarUrl}
          bannerUrl={userBannerUrl}
        />
      </div>
    </SettingsSection>
  );
});

export { Profile };
