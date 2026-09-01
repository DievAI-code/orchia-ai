import React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from '@/i18n';
import { OrchiaLogo } from '@/components/OrchiaLogo';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { Messages } from '@/components/social/Messages';
import { ArrowLeft } from 'lucide-react';

/**
 * /messages — standalone page hosting the Messaging UI with the standard
 * ORCHIA AI Liquid Glass shell. Deep-links like /messages?conversation=<id>
 * are handled inside Messages via the search param.
 */
export default function MessagesPage() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const conversationId = searchParams.get('conversation') || undefined;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <div className="orch-bg-aurora" aria-hidden="true" />
      <div className="orch-page max-w-6xl mx-auto p-4 sm:p-6 md:p-10 space-y-8 relative">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="flex items-center gap-2 text-sm text-slate-400 hover:text-slate-100 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> {t('common.back')}
          </button>
          <div className="flex items-center gap-3">
            <LanguageSwitcher />
            <OrchiaLogo size="sm" />
          </div>
        </div>
        <Messages initialConversationId={conversationId} />
      </div>
    </div>
  );
}
