import { useEffect, useState, type ReactNode } from 'react';
import { Tabs, TabsList, TabsPanel, TabsTab } from '@ui-sdk/react/tabs';
import { CloudSun, Headphones, Monitor, SlidersHorizontal } from 'lucide-react';
import { useUi } from '@/i18n/LanguageProvider';
import type { Locale } from '@/i18n/language';
import './settings.css';

export const settingsTitle: Record<Locale, string> = {
  en: 'Settings',
  'zh-CN': '设置',
  'zh-TW': '設定',
  ja: '設定',
  ko: '설정',
  fr: 'Réglages',
  de: 'Einstellungen',
  es: 'Ajustes',
  'pt-BR': 'Ajustes',
  it: 'Impostazioni',
  nl: 'Instellingen',
  pl: 'Ustawienia',
  ru: 'Настройки',
};

const categories = [
  ['flight', SlidersHorizontal],
  ['conditions', CloudSun],
  ['audio', Headphones],
  ['graphics', Monitor],
] as const;
export type Setting = (typeof categories)[number][0];
export function isSetting(value: string): value is Setting {
  return categories.some(([id]) => value === id);
}

interface Props {
  value: Setting;
  onChange: (next: Setting) => void;
  children: ReactNode;
}

export function Settings({ value, onChange, children }: Props) {
  const { t, locale } = useUi();
  const [media] = useState(() => window.matchMedia?.('(min-width: 1160px)'));
  const [rail, setRail] = useState(media?.matches);
  useEffect(() => {
    if (!media) return;
    const resize = () => setRail(media.matches);
    media.addEventListener('change', resize);
    return () => media.removeEventListener('change', resize);
  }, [media]);
  return (
    <Tabs
      className="tf-settings"
      value={value}
      orientation={rail ? 'vertical' : 'horizontal'}
      onValueChange={(next) => {
        if (next && isSetting(next)) onChange(next);
      }}
    >
      <TabsList className="tf-categories" aria-label={settingsTitle[locale]}>
        {categories.map(([id, Icon]) => (
          <TabsTab key={id} value={id} data-destination-tab={id} aria-label={t(`tabs.${id}`)}>
            <Icon size={18} aria-hidden="true" />
            <span>{t(`tabs.${id}`)}</span>
            <span className="tf-short-category">{t(`compact.${id}`)}</span>
          </TabsTab>
        ))}
      </TabsList>
      {categories.map(([id]) => (
        <TabsPanel key={id} className="tf-settings-sheet" value={id} tabIndex={-1}>
          {id === value && children}
        </TabsPanel>
      ))}
    </Tabs>
  );
}
