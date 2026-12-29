// Translation system. Every visible text lives in en.json / de.json and is looked up by key,
// e.g. t('nav.fleet') → "Fleet" or "Flotte".
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { getSettings, subscribeSettings } from '../settings/settings';

type Language = ReturnType<typeof getSettings>['language'];

/** Only the language in use is downloaded (each is over half a megabyte, 2026-12-29); the other one when you switch. */
const TEXTS: Record<Language, () => Promise<{ default: object }>> = {
  en: () => import('./en.json'),
  de: () => import('./de.json'),
};

async function texts(language: Language): Promise<void> {
  if (!i18n.hasResourceBundle(language, 'translation')) i18n.addResourceBundle(language, 'translation', (await TEXTS[language]()).default);
}

/** Resolves once the texts are there (main.tsx draws the game then). */
export const textsReady: Promise<void> = (async () => {
  const { language } = getSettings();
  const first = (await TEXTS[language]()).default;
  await i18n.use(initReactI18next).init({
    resources: { [language]: { translation: first } },
    lng: language,
    // Both languages have the same keys (a test checks it), so no other one is needed to fall back on.
    fallbackLng: false,
    interpolation: { escapeValue: false }, // React already escapes text
  });
})();

document.documentElement.lang = getSettings().language;

subscribeSettings(() => {
  const { language } = getSettings();
  void textsReady.then(async () => {
    if (i18n.language === language) return;
    await texts(language);
    // Switched back meanwhile: the later change wins.
    if (getSettings().language !== language) return;
    await i18n.changeLanguage(language);
    document.documentElement.lang = language;
  });
});

export default i18n;
