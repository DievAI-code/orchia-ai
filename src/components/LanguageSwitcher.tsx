import React from 'react';
import { useTranslation } from '@/i18n';
import { Language } from '@/i18n/types';
import { Globe } from 'lucide-react';
import { showSuccess } from '@/utils/toast';

interface LanguageSwitcherProps {
  variant?: 'pill' | 'select' | 'compact';
  className?: string;
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({
  variant = 'compact',
  className = '',
}) => {
  const { language, setLanguage, t } = useTranslation();

  const handleLanguageChange = (newLang: Language) => {
    if (newLang === language) return;
    setLanguage(newLang);
    showSuccess(t('profile.languageChanged'));
  };

  if (variant === 'select') {
    return (
      <div className={`flex items-center gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-2xl ${className}`}>
        <button
          type="button"
          onClick={() => handleLanguageChange('ru')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
            language === 'ru'
              ? 'bg-white dark:bg-slate-900 text-orchia-violet dark:text-white shadow-xs border border-orchia-turquoise/30'
              : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <span>🇷🇺</span>
          <span>Русский</span>
        </button>
        <button
          type="button"
          onClick={() => handleLanguageChange('en')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
            language === 'en'
              ? 'bg-white dark:bg-slate-900 text-orchia-violet dark:text-white shadow-xs border border-orchia-turquoise/30'
              : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <span>🇬🇧</span>
          <span>English</span>
        </button>
      </div>
    );
  }

  return (
    <div className={`inline-flex items-center gap-1 p-1 bg-slate-100/80 dark:bg-slate-800/80 rounded-full border border-slate-200/60 dark:border-slate-700 text-xs ${className}`}>
      <Globe className="w-3 h-3 ml-1.5 text-slate-400" />
      <button
        type="button"
        onClick={() => handleLanguageChange('ru')}
        className={`px-2 py-0.5 rounded-full font-bold text-[10px] transition-all ${
          language === 'ru'
            ? 'bg-orchia-gradient text-white shadow-xs'
            : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
        }`}
      >
        RU
      </button>
      <button
        type="button"
        onClick={() => handleLanguageChange('en')}
        className={`px-2 py-0.5 rounded-full font-bold text-[10px] transition-all ${
          language === 'en'
            ? 'bg-orchia-gradient text-white shadow-xs'
            : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
        }`}
      >
        EN
      </button>
    </div>
  );
};