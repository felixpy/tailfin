import { useUi } from '@/i18n/LanguageProvider';
import { Options } from '../Controls';

export function MobileRenderScale({
  value,
  onValue,
}: {
  value: '1' | '2';
  onValue: (value: '1' | '2') => void;
}) {
  const { t } = useUi();
  return (
    <div className="tf-field">
      <span>{t('graphics.renderScale')}</span>
      <Options
        label={t('graphics.renderScale')}
        value={value}
        options={[
          { id: '1', label: t('graphics.renderScaleStandard') },
          { id: '2', label: t('graphics.renderScaleHigh') },
        ]}
        onChange={onValue}
      />
    </div>
  );
}
