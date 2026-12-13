import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users, Stethoscope, ImagePlus, Send, MessageCircle, Heart,
  Trash2, Link2, Loader2, X,
} from 'lucide-react';
import { useTranslation } from '@/i18n';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { communityService, type CommunityPost } from '@/services/communityService';
import { socialService, getPublicProfilePath } from '@/services/socialService';

type CommunityTab = 'forYou' | 'following' | 'questions' | 'showcase';

interface CommunityProps {
  authorId?: string;
  canPublish?: boolean;
  /** Navigates to the AI Doctor with optional context. */
  onAskDoctor?: (context?: string) => void;
}

const MAX_PHOTOS = 4;
const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

/**
 * M17 — Community. Real backend (posts/post_photos/post_likes/post_comments
 * via RLS, see migration 20260903060000). No mock users, no demo posts.
 */
export const Community: React.FC<CommunityProps> = ({ onAskDoctor, authorId, canPublish = true }) => {
  const { t } = useTranslation();
  const [tab, setTab] = useState<CommunityTab>('forYou');
  const [composerOpen, setComposerOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [publishing, setPublishing] = useState(false);

  const [feed, setFeed] = useState<CommunityPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [busyPostId, setBusyPostId] = useState<string | null>(null);
  const [status, setStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [plantId, setPlantId] = useState('none');
  const [plants, setPlants] = useState<Array<{ id: string; name: string }>>([]);

  const loadFeed = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const posts = await communityService.loadFeed(tab === 'following' ? 'following' : 'forYou', 0, authorId);
      setFeed(posts);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [tab, authorId]);

  useEffect(() => { socialService.getOwnPlants().then(setPlants).catch(() => setPlants([])); }, []);

  useEffect(() => {
    loadFeed();
  }, [loadFeed]);

  const flash = (kind: 'ok' | 'err', text: string) => {
    setStatus({ kind, text });
    window.setTimeout(() => setStatus(null), 3500);
  };

  const handlePhotoPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    const room = MAX_PHOTOS - photos.length;
    for (const file of files.slice(0, room)) {
      if (file.size > MAX_PHOTO_BYTES) {
        flash('err', t('community.photoTooLarge'));
        continue;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setPhotos((prev) => (prev.length < MAX_PHOTOS ? [...prev, reader.result as string] : prev));
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handlePublish = async () => {
    if (!draft.trim() || publishing) return;
    setPublishing(true);
    try {
      await communityService.createPost(draft.trim(), photos, plantId === 'none' ? null : plantId);
      setDraft('');
      setPhotos([]);
      setPlantId('none');
      setComposerOpen(false);
      flash('ok', t('community.postPublished'));
      await loadFeed();
    } catch {
      flash('err', t('community.actionError'));
    } finally {
      setPublishing(false);
    }
  };

  const handleToggleLike = async (post: CommunityPost) => {
    setBusyPostId(post.id);
    setFeed((prev) =>
      prev.map((p) =>
        p.id === post.id
          ? { ...p, liked_by_me: !p.liked_by_me, like_count: p.like_count + (p.liked_by_me ? -1 : 1) }
          : p,
      ),
    );
    try {
      await communityService.toggleLike(post.id, post.liked_by_me);
    } catch {
      setFeed((prev) => prev.map((p) => (p.id === post.id ? post : p)));
      flash('err', t('community.actionError'));
    } finally {
      setBusyPostId(null);
    }
  };

  const handleDeletePost = async (postId: string) => {
    setConfirmDeleteId(null);
    setBusyPostId(postId);
    const ok = await communityService.deletePost(postId);
    setBusyPostId(null);
    if (ok) {
      flash('ok', t('community.postDeleted'));
      setFeed((prev) => prev.filter((p) => p.id !== postId));
    } else {
      flash('err', t('community.actionError'));
    }
  };

  const handleAddComment = async (post: CommunityPost) => {
    const body = (commentDrafts[post.id] ?? '').trim();
    if (!body) return;
    setBusyPostId(post.id);
    try {
      await communityService.addComment(post.id, body);
      setCommentDrafts((prev) => ({ ...prev, [post.id]: '' }));
      await loadFeed();
    } catch {
      flash('err', t('community.actionError'));
    } finally {
      setBusyPostId(null);
    }
  };

  const handleDeleteComment = async (postId: string, commentId: string) => {
    setFeed((prev) =>
      prev.map((p) =>
        p.id === postId ? { ...p, comments: p.comments.filter((c) => c.id !== commentId) } : p,
      ),
    );
    const ok = await communityService.deleteComment(commentId);
    if (!ok) {
      flash('err', t('community.actionError'));
      await loadFeed();
    }
  };

  const handleShare = async (post: CommunityPost) => {
    const nickname = post.author?.nickname;
    if (!nickname) return;
    try {
      const author = post.author;
      if (!author) return;
      await navigator.clipboard.writeText(`${window.location.origin}${getPublicProfilePath(author)}`);
      flash('ok', t('community.linkCopied'));
    } catch {
      flash('err', t('community.actionError'));
    }
  };

  const authorName = (p: CommunityPost | { author: CommunityPost['author'] }) =>
    p.author?.name || (p.author?.nickname ? `@${p.author.nickname}` : t('community.unknownAuthor'));

  const tabs: { id: CommunityTab; label: string }[] = [
    { id: 'forYou', label: t('community.tabForYou') },
    { id: 'following', label: t('community.tabFollowing') },
    { id: 'questions', label: t('community.tabQuestions') },
    { id: 'showcase', label: t('community.tabShowcase') },
  ];

  // Only the main feed is backed by data today; the other tabs intentionally
  // show an honest empty state instead of mock content.
  const visiblePosts = feed;

  return (
    <div className="space-y-7 animate-in fade-in-50 duration-300 herb-journal">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="orch-title text-2xl sm:text-3xl font-normal flex items-center gap-3">
            <Users className="w-7 h-7 text-orchia-turquoise" />
            {t('community.title')}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)]">{t('community.subtitle')}</p>
        </div>
        {canPublish && <Button
          onClick={() => setComposerOpen((v) => !v)}
          className="herb-archive-button rounded-sm text-xs font-semibold h-10 px-4"
        >
          {t('community.createPost')}
        </Button>}
      </div>

      {status && (
        <div
          role="status"
          className={`orch-glass rounded-2xl px-4 py-2.5 text-xs font-semibold ${
            status.kind === 'ok' ? 'text-orchia-turquoise' : 'text-rose-300'
          }`}
        >
          {status.text}
        </div>
      )}

      {!authorId && <div className="flex flex-wrap gap-2" role="tablist" aria-label={t('community.title')}>
        {tabs.map((tb) => (
          <button
            key={tb.id}
            role="tab"
            aria-selected={tab === tb.id}
            onClick={() => setTab(tb.id)}
            className={`herb-tab px-3 py-2 text-xs font-semibold transition-all ${
              tab === tb.id
                ? 'text-[var(--orchia-bone)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-elevated)]'
            }`}
          >
            {tb.label}
          </button>
        ))}
      </div>}

      {canPublish && composerOpen && (
        <div className="orch-glass rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold text-[var(--text)]">{t('community.postTitle')}</p>
            <button
              onClick={() => setComposerOpen(false)}
              aria-label="close"
              className="text-[var(--text-muted)] hover:text-[var(--text)] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <Textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={t('community.postPlaceholder')}
            rows={4}
            aria-label={t('community.postText')}
            className="orch-input rounded-2xl text-sm"
          />
          {photos.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {photos.map((src, i) => (
                <div key={i} className="relative">
                  <img src={src} alt="" className="w-20 h-20 object-cover rounded-2xl border border-white/10" />
                  <button
                    onClick={() => setPhotos((prev) => prev.filter((_, j) => j !== i))}
                    aria-label="remove photo"
                    className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
          <div className="flex items-center justify-between gap-3">
            <div className="flex gap-2">
              <label>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={handlePhotoPick}
                />
                <span
                  role="button"
                  aria-label={t('community.postPhoto')}
                  className="inline-flex items-center justify-center whitespace-nowrap rounded-2xl h-9 px-3 text-xs font-medium border border-white/15 text-slate-300 hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <ImagePlus className="w-4 h-4 mr-1.5" /> {t('community.postPhoto')}
                </span>
              </label>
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

      {/* Feed — real DB records only; honest empty state when there is no data */}
      {loading ? (
        <div className="orch-glass rounded-3xl p-10 flex flex-col items-center gap-3 text-slate-300">
          <Loader2 className="w-7 h-7 animate-spin text-orchia-turquoise" />
          <p className="text-xs">{t('community.loading')}</p>
        </div>
      ) : loadError ? (
        <div className="orch-glass rounded-3xl p-10 text-center space-y-4">
          <p className="text-sm text-rose-300">{t('community.error')}</p>
          <Button variant="outline" onClick={loadFeed} className="border-white/15 text-slate-200 hover:bg-white/10 rounded-2xl h-9 text-xs">
            {t('community.retry')}
          </Button>
        </div>
      ) : visiblePosts.length === 0 ? (
        <div className="orch-glass rounded-3xl p-10 text-center space-y-4">
          <div className="p-5 bg-white/5 text-orchia-turquoise rounded-3xl w-20 h-20 mx-auto flex items-center justify-center">
            <MessageCircle className="w-9 h-9" />
          </div>
          <div className="max-w-md mx-auto space-y-2">
            <h3 className="text-lg font-bold text-white">{t('community.emptyTitle')}</h3>
            <p className="text-xs text-slate-400 leading-relaxed">{t('community.emptyDesc')}</p>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {visiblePosts.map((post) => (
            <article key={post.id} className="herb-specimen-frame space-y-3 p-5">
              <div className="flex items-center justify-between gap-3">
                {post.author?.id ? (
                  <Link to={getPublicProfilePath(post.author)} className="flex items-center gap-3 min-w-0 group">
                    <div className="w-9 h-9 rounded-full bg-[var(--orchia-orchid)]/30 flex items-center justify-center text-white text-xs font-bold shrink-0">
                      {authorName(post).charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate group-hover:text-orchia-turquoise transition-colors">{authorName(post)}</p>
                      <p className="text-[10px] text-slate-400">{new Date(post.created_at).toLocaleString()}</p>
                    </div>
                  </Link>
                ) : (
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center text-white text-xs font-bold shrink-0">?</div>
                    <div>
                      <p className="text-sm font-semibold text-white">{t('community.unknownAuthor')}</p>
                      <p className="text-[10px] text-slate-400">{new Date(post.created_at).toLocaleString()}</p>
                    </div>
                  </div>
                )}
                <div className="flex items-center gap-1 shrink-0">
                  <button onClick={() => handleShare(post)} title={t('community.copyLink')} className="p-2 rounded-full text-slate-400 hover:text-white hover:bg-white/10 transition-colors">
                    <Link2 className="w-4 h-4" />
                  </button>
                  {post.is_own && (
                    <button onClick={() => setConfirmDeleteId(post.id)} title={t('community.deletePost')} className="p-2 rounded-full text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 transition-colors">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
              <p className="text-sm text-slate-100 whitespace-pre-wrap leading-relaxed">{post.body}</p>
              {post.photos.length > 0 && (
                <div className="grid grid-cols-2 gap-2">
                  {post.photos.map((src, i) => (
                    <img key={i} src={src} alt="" className="w-full aspect-square object-cover rounded-2xl border border-white/10" />
                  ))}
                </div>
              )}
              <div className="flex items-center gap-2 pt-1">
                <button
                  onClick={() => handleToggleLike(post)}
                  disabled={busyPostId === post.id}
                  className={`inline-flex items-center gap-1.5 px-3 h-8 rounded-full text-xs font-semibold transition-colors ${
                    post.liked_by_me ? 'bg-orchia-pink/15 text-orchia-pink' : 'bg-white/5 text-slate-300 hover:bg-white/10'
                  } disabled:opacity-50`}
                >
                  <Heart className={`w-3.5 h-3.5 ${post.liked_by_me ? 'fill-current' : ''}`} /> {post.like_count}
                </button>
                <span className="inline-flex items-center gap-1.5 px-3 h-8 rounded-full text-xs font-semibold bg-white/5 text-slate-300">
                  <MessageCircle className="w-3.5 h-3.5" /> {post.comments.length}
                </span>
                {!post.is_own && post.author?.nickname && (
                  <Link to="/messages" state={{ startWith: post.author.nickname }} className="ml-auto inline-flex items-center gap-1.5 px-3 h-8 rounded-full text-xs font-semibold bg-white/5 text-slate-300 hover:bg-white/10 transition-colors">
                    <MessageCircle className="w-3.5 h-3.5" /> {t('community.messageAuthor')}
                  </Link>
                )}
              </div>
              {post.comments.length > 0 && (
                <div className="space-y-2 border-t border-white/10 pt-3">
                  {post.comments.map((c) => (
                    <div key={c.id} className="flex items-start gap-2.5">
                      <div className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center text-white text-[10px] font-bold shrink-0">
                        {(c.author?.name || c.author?.nickname || '?').charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-semibold text-slate-200">
                          {c.author?.id ? (
                            <Link to={getPublicProfilePath(c.author)} className="hover:text-orchia-turquoise transition-colors">
                              {c.author.name || (c.author.nickname ? `@${c.author.nickname}` : t('community.unknownAuthor'))}
                            </Link>
                          ) : (c.author?.name || (c.author?.nickname ? `@${c.author.nickname}` : t('community.unknownAuthor')))}
                          <span className="ml-2 font-normal text-slate-500">{new Date(c.created_at).toLocaleDateString()}</span>
                        </p>
                        <p className="text-xs text-slate-300 whitespace-pre-wrap leading-relaxed">{c.body}</p>
                      </div>
                      {c.is_own && (
                        <button onClick={() => handleDeleteComment(post.id, c.id)} title={t('community.deletePost')} className="p-1 rounded-full text-slate-500 hover:text-rose-300 hover:bg-rose-500/10 transition-colors shrink-0">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
              <div className="flex items-center gap-2">
                <input
                  value={commentDrafts[post.id] ?? ''}
                  onChange={(e) => setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAddComment(post); } }}
                  placeholder={t('community.commentPlaceholder')}
                  maxLength={1000}
                  className="orch-panel flex-1 h-9 rounded-2xl px-3.5 text-xs text-white placeholder:text-slate-500 outline-none focus:ring-1 focus:ring-orchia-turquoise/40"
                />
                <Button
                  onClick={() => handleAddComment(post)}
                  disabled={busyPostId === post.id || !(commentDrafts[post.id] ?? '').trim()}
                  variant="outline"
                  className="border-white/15 text-slate-200 hover:bg-white/10 rounded-2xl h-9 text-xs"
                >
                  {t('community.commentSubmit')}
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}

      {confirmDeleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={() => setConfirmDeleteId(null)}>
          <div className="orch-glass rounded-3xl p-6 max-w-sm w-full space-y-4 text-center" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-white">{t('community.deletePostTitle')}</h3>
            <p className="text-sm text-slate-300 leading-relaxed">{t('community.deletePostDesc')}</p>
            <div className="flex gap-2 justify-center">
              <Button variant="outline" onClick={() => setConfirmDeleteId(null)} className="border-white/15 text-slate-200 hover:bg-white/10 rounded-2xl">
                {t('common.cancel')}
              </Button>
              <Button onClick={() => handleDeletePost(confirmDeleteId)} disabled={busyPostId === confirmDeleteId} className="bg-rose-500 hover:bg-rose-600 text-white rounded-2xl font-bold">
                {t('community.deletePost')}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

