import React, { createContext, useContext, useState, useEffect } from 'react';
import { Language, I18nContextType } from './types';
import { ru } from './locales/ru';
import { en } from './locales/en';

const STORAGE_KEY = 'orchia-language';
const DEFAULT_LANGUAGE: Language = 'ru';

const dictionaries: Record<Language, Record<string, string>> = {
  ru,
  en,
};

const I18nContext = createContext<I18nContextType | null>(null);

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'en' || saved === 'ru') {
        return saved;
      }
    } catch {
      // ignore
    }
    return DEFAULT_LANGUAGE;
  });

  const setLanguage = (newLang: Language) => {
    setLanguageState(newLang);
    try {
      localStorage.setItem(STORAGE_KEY, newLang);
    } catch {
      // ignore
    }
  };

  // Update dynamic document title whenever language changes
  useEffect(() => {
    document.title = language === 'ru'
      ? 'ОрхиЛайф — Ваша страсть к орхидеям начинается здесь.'
      : 'OrchiLife — Your passion for orchids starts here.';
    document.documentElement.lang = language;
  }, [language]);

  const t = (key: string, params?: Record<string, string | number>): string => {
    const dict = dictionaries[language] || dictionaries[DEFAULT_LANGUAGE];
    let translation = dict[key];

    if (!translation) {
      // Fallback chain: Primary -> English -> Key
      translation = dictionaries.en[key] || key;
      if (import.meta.env?.DEV && (import.meta.env?.VITE_AI_DEBUG === 'true' || import.meta.env?.AI_DEBUG === 'true')) {
        console.warn(`[MISSING I18N KEY] key: "${key}" in language: "${language}"`);
      }
    }

    if (params) {
      Object.entries(params).forEach(([paramKey, paramValue]) => {
        translation = translation.replace(new RegExp(`\\{${paramKey}\\}`, 'g'), String(paramValue));
      });
    }

    return translation;
  };

  return (
    <I18nContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </I18nContext.Provider>
  );
};

export const useTranslation = (): I18nContextType => {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error('useTranslation must be used within an I18nProvider');
  }
  return context;
};
