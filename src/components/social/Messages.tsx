import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from '@/i18n';
import { useAuth } from '@/contexts/AuthContext';
import { messagingService, ConversationSummary, MessageRow } from '@/services/messagingService';
import { getPublicProfilePath } from '@/services/socialService';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Loader2, AlertCircle, Send, MessageSquare, ArrowLeft } from 'lucide-react';

/**
 * Messages — real 1:1 conversations for the current user.
 * Data is scoped server-side to auth.uid() via the messaging RPCs; sending a
 * message goes through existing RLS (sender_id = auth.uid()).
 */
export const Messages: React.FC<{ initialConversationId?: string }> = ({
  initialConversationId,
}) => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  // Mobile layout: mobileOpen controls the active chat view.
  const [mobileOpen, setMobileOpen] = useState(false);

  const activeConversation = conversations.find((c) => c.conversation_id === activeId) ?? null;

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const rows = await messagingService.listConversations();
        if (!active) return;
        setConversations(rows);
        if (initialConversationId) {
          const found = rows.some((c) => c.conversation_id === initialConversationId);
          if (found) {
            setActiveId(initialConversationId);
            setMobileOpen(true);
            try {
              const msgs = await messagingService.getMessages(initialConversationId);
              if (active) setMessages(msgs);
            } catch (e) {
              console.error('[ORCHIA] deep-link messages error', e);
              if (active) setChatError(t('social.chatLoadError'));
            }
          } else if (active) {
            setChatError(t('social.chatLoadError'));
          }
        }
      } catch (e) {
        console.error('[ORCHIA] list conversations error', e);
        if (active) setError(t('social.messagesLoadError'));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [initialConversationId, t]);

  const openConversation = async (id: string) => {
    setActiveId(id);
    setMobileOpen(true);
    setChatError(null);
    setChatLoading(true);
    try {
      const rows = await messagingService.getMessages(id);
      setMessages(rows);
    } catch (e) {
      console.error('[ORCHIA] load messages error', e);
      setChatError(t('social.chatLoadError'));
    } finally {
      setChatLoading(false);
    }
  };

  useEffect(() => {
    if (bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, chatLoading]);

  const handleSend = async () => {
    const body = draft.trim();
    if (!body || !activeId || !user) return;
    setSending(true);
    try {
      // sender_id is passed for the insert, but RLS enforces
      // sender_id = auth.uid() server-side — never trusted client-side.
      await messagingService.sendMessage(activeId, body, user.id);
      setDraft('');
      const rows = await messagingService.getMessages(activeId);
      setMessages(rows);
      setConversations((prev) =>
        prev.map((c) =>
          c.conversation_id === activeId ? { ...c, last_message: body, last_message_at: new Date().toISOString() } : c
        )
      );
    } catch (e) {
      console.error('[ORCHIA] send message error', e);
      setChatError(t('social.chatSendError'));
    } finally {
      setSending(false);
    }
  };

  const otherDisplay = (c: ConversationSummary) =>
    c.other_name || c.other_nickname || t('social.unknownOwner');
  const otherSub = (c: ConversationSummary) => (c.other_nickname ? `@${c.other_nickname}` : '');

  const formatTime = (iso: string | null) => {
    if (!iso) return '';
    const d = new Date(iso);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  if (loading) {
    return (
      <div className="herb-specimen-panel rounded-sm p-8 flex items-center gap-3 text-[var(--orchia-moss)] text-sm">
        <Loader2 className="w-4 h-4 animate-spin text-[var(--orchia-copper)]" />
        {t('common.loading')}
      </div>
    );
  }

  if (error) {
    return (
      <div className="herb-specimen-panel rounded-sm p-6 flex items-start gap-3 text-sm">
        <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
        <span className="text-rose-200">{error}</span>
      </div>
    );
  }

  // Mobile: chat view is shown when mobileOpen; list otherwise.
  if (mobileOpen && activeConversation) {
    return (
      <div className="space-y-8 animate-in fade-in-50 duration-300">
        <div className="herb-specimen-panel rounded-sm flex flex-col" style={{ height: 'calc(100vh - 200px)' }}>
          {/* Chat header */}
          <div className="flex items-center gap-3 px-4 py-3 border-b border-white/10">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="md:hidden p-1.5 rounded-full text-slate-400 hover:bg-white/10"
              aria-label={t('common.back')}
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <Link to={getPublicProfilePath({ id: activeConversation.other_user_id, nickname: activeConversation.other_nickname })} className="flex min-w-0 items-center gap-3 rounded-xl hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orchia-turquoise/60">
              <Avatar className="w-9 h-9">
                {activeConversation.other_avatar_url ? (
                  <AvatarImage src={activeConversation.other_avatar_url} alt={otherDisplay(activeConversation)} />
                ) : null}
                <AvatarFallback className="font-orchia-gradient-violet text-white font-bold text-xs">
                  {otherDisplay(activeConversation).slice(0, 2).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="text-sm font-bold text-white truncate">{otherDisplay(activeConversation)}</p>
                {otherSub(activeConversation) ? (
                  <p className="text-xs text-slate-400 truncate">{otherSub(activeConversation)}</p>
                ) : null}
              </div>
            </Link>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {chatLoading ? (
              <div className="flex items-center gap-2 text-slate-400 text-sm">
                <Loader2 className="w-4 h-4 animate-spin text-orchia-turquoise" />
                {t('common.loading')}
              </div>
            ) : chatError ? (
              <div className="flex items-start gap-2 text-sm">
                <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
                <span className="text-rose-200">{chatError}</span>
              </div>
            ) : messages.length === 0 ? (
              <p className="text-sm text-slate-400 text-center py-8">{t('social.chatEmpty')}</p>
            ) : (
              messages.map((m) => {
                const mine = m.sender_id === user?.id;
                return (
                  <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm ${
                        mine
                          ? 'bg-orchia-purple/30 border border-orchia-purple/40 text-white'
                          : 'bg-white/5 border border-white/10 text-slate-100'
                      }`}
                    >
                      <p className="break-words whitespace-pre-wrap">{m.body}</p>
                      <p className="text-[10px] text-slate-400 mt-1 text-right">
                        {mine ? t('social.you') + ' · ' : ''}
                        {formatTime(m.created_at)}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={bottomRef} />
          </div>

          {/* Input */}
          <div className="flex items-center gap-2 p-3 border-t border-white/10">
            <Input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder={t('social.chatPlaceholder')}
              className="liquid-input"
            />
            <Button
              onClick={handleSend}
              disabled={sending || !draft.trim()}
              className="orchia-gradient-btn rounded-xl shrink-0"
              aria-label={t('social.send')}
            >
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in-50 duration-300">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-white flex items-center gap-2">
              <MessageSquare className="w-7 h-7 text-[var(--orchia-copper)]" />
          {t('social.messages.title')}
        </h1>
        <p className="text-xs sm:text-sm text-slate-400">{t('social.messages.subtitle')}</p>
      </div>

      {conversations.length === 0 ? (
        <div className="herb-specimen-panel rounded-sm p-10 text-center space-y-3">
          <MessageSquare className="w-8 h-8 mx-auto text-slate-500" />
          <p className="text-sm text-slate-300">{t('social.messagesEmpty')}</p>
        </div>
      ) : (
        <>
          {/* Conversation list */}
          <div className="space-y-2">
            {conversations.map((c) => (
              <button
                key={c.conversation_id}
                type="button"
                onClick={() => openConversation(c.conversation_id)}
                className={`w-full flex items-center gap-3 rounded-2xl border p-3 text-left transition-colors ${
                  c.conversation_id === activeId
                    ? 'border-orchia-purple/50 bg-orchia-purple/10'
                    : 'border-white/10 bg-white/5 hover:bg-white/10'
                } ${mobileOpen && c.conversation_id === activeId ? 'hidden lg:flex' : 'flex'}`}
              >
                <Avatar className="w-10 h-10">
                  {c.other_avatar_url ? <AvatarImage src={c.other_avatar_url} alt={otherDisplay(c)} /> : null}
                  <AvatarFallback className="font-orchia-gradient-violet text-white font-bold text-xs">
                    {otherDisplay(c).slice(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold text-white truncate">{otherDisplay(c)}</p>
                    {formatTime(c.last_message_at) ? (
                      <span className="text-[10px] text-slate-500 shrink-0">{formatTime(c.last_message_at)}</span>
                    ) : null}
                  </div>
                  <p className="text-xs text-slate-400 truncate">
                    {c.last_message || t('social.noMessagesYet')}
                  </p>
                </div>
              </button>
            ))}
          </div>

          {/* Active conversation (desktop) */}
          <div className="herb-specimen-panel rounded-sm flex flex-col hidden lg:flex" style={{ height: 'calc(100vh - 240px)' }}>
            {activeConversation ? (
              <>
                <div className="flex items-center gap-3 px-4 py-3 border-b border-white/10">
                  <Link to={getPublicProfilePath({ id: activeConversation.other_user_id, nickname: activeConversation.other_nickname })} className="flex min-w-0 items-center gap-3 rounded-xl hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orchia-turquoise/60">
                    <Avatar className="w-9 h-9">
                      {activeConversation.other_avatar_url ? (
                        <AvatarImage src={activeConversation.other_avatar_url} alt={otherDisplay(activeConversation)} />
                      ) : null}
                      <AvatarFallback className="font-orchia-gradient-violet text-white font-bold text-xs">
                        {otherDisplay(activeConversation).slice(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">{otherDisplay(activeConversation)}</p>
                      {otherSub(activeConversation) ? (
                        <p className="text-xs text-slate-400 truncate">{otherSub(activeConversation)}</p>
                      ) : null}
                    </div>
                  </Link>
                </div>
                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {chatLoading ? (
                    <div className="flex items-center gap-2 text-slate-400 text-sm">
                      <Loader2 className="w-4 h-4 animate-spin text-orchia-turquoise" />
                      {t('common.loading')}
                    </div>
                  ) : chatError ? (
                    <div className="flex items-start gap-2 text-sm">
                      <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
                      <span className="text-rose-200">{chatError}</span>
                    </div>
                  ) : messages.length === 0 ? (
                    <p className="text-sm text-slate-400 text-center py-8">{t('social.chatEmpty')}</p>
                  ) : (
                    messages.map((m) => {
                      const mine = m.sender_id === user?.id;
                      return (
                        <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                          <div
                            className={`max-w-[75%] rounded-2xl px-3.5 py-2 text-sm ${
                              mine
                                ? 'bg-[rgba(177,132,98,.18)] border-[rgba(177,132,98,.55)] text-[var(--orchia-bone)]'
                                : 'bg-[rgba(100,117,104,.12)] border-[rgba(238,233,223,.12)] text-[var(--orchia-bone)]'
                            }`}
                          >
                            <p className="break-words whitespace-pre-wrap">{m.body}</p>
                            <p className="text-[10px] text-slate-400 mt-1 text-right">
                              {mine ? t('social.you') + ' · ' : ''}
                              {formatTime(m.created_at)}
                            </p>
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={bottomRef} />
                </div>
                <div className="flex items-center gap-2 p-3 border-t border-white/10">
                  <Input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSend();
                      }
                    }}
                    placeholder={t('social.chatPlaceholder')}
                    className="liquid-input"
                  />
                  <Button
                    onClick={handleSend}
                    disabled={sending || !draft.trim()}
                    className="orchia-gradient-btn rounded-xl shrink-0"
                    aria-label={t('social.send')}
                  >
                    {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  </Button>
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-slate-400 text-sm p-6 text-center">
                {t('social.selectConversation')}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};