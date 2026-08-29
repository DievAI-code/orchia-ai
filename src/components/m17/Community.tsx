import React, { useState } from 'react';
import { Users, Stethoscope, ImagePlus, Send, MessageCircle } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';

type CommunityTab = 'forYou' | 'following' | 'questions' | 'showcase';

interface CommunityProps {
  /** Navigates to the AI Doctor with optional context. */
  onAskDoctor?: (context?: string) => void;
}

/**
 * M17 — Community UX shell.
 * Backend is NOT wired yet: we render a premium UI with a meaningful empty
 * state and a staged "Create post" flow, WITHOUT mocking users or posts.
 */
export const Community: React.FC<CommunityProps> = ({ onAskDoctor }) => {
  const { t } = useTranslation();
  const [tab, setTab] = useState<CommunityTab>('forYou');
  const [composerOpen, setComposerOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [publishing, setPublishing] = useState(false);

  const tabs: { id: CommunityTab; label: string }[] = [
    { id: 'forYou', label: t('community.tabForYou') },
    { id: 'following', label: t('community.tabFollowing') },
    { id: 'questions', label: t('community.tabQuestions') },
    { id: 'showcase', label: t('community.tabShowcase') },
  ];

  const emptyCopy: Record<CommunityTab, { title: string; desc: string }> = {
    forYou: { title: t('community.emptyPending'), desc: t('community.emptyDesc') },
    following: { title: t('community.emptyPending'), desc: t('community.emptyFollowing') },
    questions: { title: t('community.emptyPending'), desc: t('community.emptyQuestions') },
    showcase: { title: t('community.emptyPending'), desc: t('community.emptyShowcase') },
  };

  const handlePublish = () => {
    if (!draft.trim()) return;
    setPublishing(true);
    window.setTimeout(() => {
      setPublishing(false);
      setDraft('');
      setComposerOpen(false);
    }, 600);
  };

  return (
    <div className="space-y-6 animate-in fade-in-50 duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white flex items-center gap-2">
            <Users className="w-7 h-7 text-orchia-turquoise" />
            {t('community.title')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-400">{t('community.subtitle')}</p>
        </div>
        <Button
          onClick={() => setComposerOpen((v) => !v)}
          className="orchia-gradient-btn rounded-2xl text-xs font-bold h-10 px-4 shadow-orchia"
        >
          {t('community.createPost')}
        </Button>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label={t('community.title')}>
        {tabs.map((tb) => (
          <button
            key={tb.id}
            role="tab"
            aria-selected={tab === tb.id}
            onClick={() => setTab(tb.id)}
            className={`px-4 py-2 rounded-full text-xs font-semibold transition-all ${
              tab === tb.id
                ? 'orch-nav-active text-white'
                : 'bg-white/5 text-slate-400 hover:text-slate-100 hover:bg-white/10'
            }`}
          >
            {tb.label}
          </button>
        ))}
      </div>

      {composerOpen && (
        <div className="orch-glass rounded-3xl p-5 space-y-3">
          <p className="text-sm font-bold text-white">{t('community.postTitle')}</p>
          <Textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={t('community.postPlaceholder')}
            rows={4}
            aria-label={t('community.postText')}
            className="orch-input rounded-2xl text-sm"
          />
          <div className="flex items-center justify-between gap-3">
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="border-white/15 text-slate-300 hover:bg-white/10 rounded-2xl h-9 text-xs"
                aria-label={t('community.postPhoto')}
              >
                <ImagePlus className="w-4 h-4 mr-1.5" /> {t('community.postPhoto')}
              </Button>
              {onAskDoctor && (
                <Button
                  variant="outline"
                  onClick={() => onAskDoctor(draft)}
                  className="border-orchia-purple/25 text-orchia-purple hover:bg-orchia-purple/10 rounded-2xl h-9 text-xs"
                >
                  <Stethoscope className="w-4 h-4 mr-1.5" /> {t('community.askDoctor')}
                </Button>
              )}
            </div>
            <Button
              onClick={handlePublish}
              disabled={!draft.trim() || publishing}
              className="orchia-gradient-btn rounded-2xl h-9 text-xs font-bold px-5"
            >
              {publishing ? t('community.posting') : t('community.postSubmit')} {!publishing && <Send className="w-3.5 h-3.5 ml-1.5" />}
            </Button>
          </div>
        </div>
      )}

      {/* Feed / Empty state — never mock users */}
      <div className="orch-glass rounded-3xl p-10 text-center space-y-4">
        <div className="p-5 bg-white/5 text-orchia-turquoise rounded-3xl w-20 h-20 mx-auto flex items-center justify-center">
          <MessageCircle className="w-9 h-9" />
        </div>
        <div className="max-w-md mx-auto space-y-2">
          <h3 className="text-lg font-bold text-white">{emptyCopy[tab].title}</h3>
          <p className="text-xs text-slate-400 leading-relaxed">{emptyCopy[tab].desc}</p>
        </div>

        <Badge className="bg-orchia-soft text-orchia-purple border-orchia-lilac/30 text-[10px] px-3 py-1">
          {t('community.badge')}
        </Badge>
      </div>
    </div>
  );
};
