import { createContext, useContext, useState, useEffect } from 'react';
import { getTranslation } from '../i18n/translations.js';

const LanguageContext = createContext();

export function LanguageProvider({ children }) {
  const [language, setLanguage] = useState(() => localStorage.getItem('gv_lang') || 'en');

  useEffect(() => {
    localStorage.setItem('gv_lang', language);
    document.documentElement.dir = language === 'ur' ? 'rtl' : 'ltr';
    document.documentElement.lang = language;
  }, [language]);

  const t = (key) => getTranslation(language, key);
  const toggleLanguage = () => setLanguage(prev => prev === 'en' ? 'ur' : 'en');

  return (
    <LanguageContext.Provider value={{ language, setLanguage, toggleLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export const useLanguage = () => {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider');
  return ctx;
};
