import { memo } from 'react';
import { useTranslation } from 'react-i18next';

type TProfilePreviewProps = {
  name: string;
  bio: string;
  color: string;
  avatarUrl: string;
  bannerUrl: string;
};

export const ProfilePreview = memo(
  ({ name, bio, color, avatarUrl, bannerUrl }: TProfilePreviewProps) => {
    const { t } = useTranslation('settings');
    const initial = name.trim().slice(0, 1).toUpperCase() || 'R';

    return (
      <aside className="revo-preview" aria-label={t('profilePreview')}>
        <p className="revo-eyebrow">{t('profilePreview')}</p>
        <div className="revo-profile-card">
          <div
            className="revo-profile-banner"
            style={{ backgroundColor: color }}
          >
            {bannerUrl && <img src={bannerUrl} alt="" />}
          </div>
          <div
            className="revo-preview-avatar"
            style={{ backgroundColor: color }}
          >
            {avatarUrl ? (
              <img src={avatarUrl} alt="" />
            ) : (
              <span>{initial}</span>
            )}
          </div>
          <div className="revo-profile-body">
            <h3>{name || t('usernamePlaceholder')}</h3>
            <div className="revo-profile-divider" />
            <p className="revo-eyebrow">{t('bioLabel')}</p>
            <p className="revo-preview-bio">{bio || t('bioPlaceholder')}</p>
          </div>
        </div>
        <p className="revo-preview-hint">{t('profilePreviewHint')}</p>
      </aside>
    );
  }
);
