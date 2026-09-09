import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from '@/i18n';
import { useAuth } from '@/contexts/AuthContext';
import { socialService, PublicProfile, PublicPlant } from '@/services/socialService';
import { messagingService } from '@/services/messagingService';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Loader2, AlertCircle, Flower2, ArrowLeft, MessageCircle, UserX } from 'lucide-react';

/**
 * Public profile page (/u/:nickname). RLS drives what can be shown: a private
 * profile (or a profile the viewer cannot access) simply resolves to a
 * "not found/unavailable" state — we never try to bypass RLS.
 */
export default function UserPublicProfilePage() {
  const { t } = useTranslation();
  const { nickname = '' } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [plants, setPlants] = useState<PublicPlant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [messaging, setMessaging] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      setError(null);
      setMissing(false);
      setProfile(null);
      setPlants([]);
      try {
        const p = await socialService.getPublicProfileByNickname(nickname);
        if (!active) return;
        if (!p) {
          setMissing(true);
          return;
        }
        setProfile(p);
        const pl = await socialService.getPublicPlantsForUser(p.id);
        if (active) setPlants(pl);
      } catch (e) {
        console.error('[ORCHIA] public profile load error', e);
        if (active) setError(t('social.publicProfileError'));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [nickname, t]);

  const handleMessage = async () => {
    if (!profile || !user) return;
    if (profile.id === user.id) return;
    setMessaging(true);
    try {
      const conversationId = await messagingService.startConversation(profile.id);
      navigate(`/messages?conversation=${encodeURIComponent(conversationId)}`);
    } catch (e) {
      console.error('[ORCHIA] start conversation error', e);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="flex items-center gap-3 text-slate-400 text-sm">
          <Loader2 className="w-4 h-4 animate-spin text-orchia-turquoise" />
          {t('common.loading')}
        </div>
      </div>
    );
  }

  if (missing) {
    return (
      <PublicState
        icon={<UserX className="w-8 h-8 text-slate-500" />}
        title={t('social.profileNotFound')}
        body={t('social.profileUnavailable')}
      />
    );
  }

  if (error || !profile) {
    return (
      <PublicState
        icon={<AlertCircle className="w-8 h-8 text-rose-300" />}
        title={t('social.publicProfileError')}
        body={error ?? ''}
      />
    );
  }

  const isSelf = profile.id === user?.id;

  return (
      <div className="min-h-screen orchia-botanical-space text-slate-100">
      <div className="orch-bg-aurora" aria-hidden="true" />
      <div className="orch-page max-w-3xl mx-auto p-4 sm:p-6 space-y-6 relative">
        {/* Top bar */}
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="flex items-center gap-2 text-sm text-slate-400 hover:text-slate-100 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> {t('common.back')}
          </button>
          <Link to="/" className="text-[11px] text-orchia-turquoise hover:underline">
            ORCHIA AI
          </Link>
        </div>

        {/* Profile card */}
        <div className="orch-glass rounded-3xl p-6 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            <Avatar className="w-20 h-20">
              {profile.avatar_url ? <AvatarImage src={profile.avatar_url} alt={profile.name || ''} /> : null}
              <AvatarFallback className="font-orchia-gradient-violet text-white font-bold text-xl">
                {(profile.name || profile.nickname || '?').slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <h1 className="text-2xl font-extrabold text-white flex items-center gap-2 truncate">
                {profile.name || '—'}
              </h1>
              {profile.nickname ? (
                <p className="text-sm text-orchia-turquoise">@{profile.nickname}</p>
              ) : null}
              {profile.bio ? (
                <p className="text-sm text-slate-400 mt-2 leading-relaxed">{profile.bio}</p>
              ) : null}
            </div>
          </div>

          {!isSelf && user ? (
            <div className="mt-6">
              <Button
                onClick={handleMessage}
                disabled={messaging}
                className="orchia-gradient-btn rounded-2xl"
              >
                {messaging ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <MessageCircle className="w-4 h-4 mr-2" />
                )}
                {t('social.message')}
              </Button>
            </div>
          ) : null}

          {isSelf ? (
            <p className="text-xs text-slate-400 mt-6">{t('social.thisIsYou')}</p>
          ) : null}
        </div>

        {/* Public plants */}
        <section className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-widest text-slate-400">
            {t('social.explore.plants')}
          </h2>
          {plants.length === 0 ? (
            <div className="orch-glass rounded-3xl p-6 text-center text-sm text-slate-400">
              {t('social.noPublicPlants')}
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {plants.map((pl) => (
                <div key={pl.id} className="orch-glass rounded-3xl overflow-hidden">
                  <div className="aspect-square bg-slate-800/40">
                    {pl.cover_image_url ? (
                      <img src={pl.cover_image_url} alt={pl.name} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Flower2 className="w-8 h-8 text-orchia-purple/50" />
                      </div>
                    )}
                  </div>
                  <div className="p-3 space-y-1">
                    <p className="text-sm font-bold text-white truncate">{pl.name}</p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {[pl.genus, pl.species, pl.variety].filter(Boolean).join(' · ') || '—'}
                    </p>
                    <p className="text-[11px] text-orchia-pink capitalize">
                      {t('social.explore.bloom', { state: pl.bloom_status || '—' })}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function PublicState({
  icon,
  title,
  body,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
}) {
  const { t } = useTranslation();
  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center px-6">
      <div className="orch-glass rounded-3xl p-10 max-w-md w-full text-center space-y-3">
        <div className="flex justify-center">{icon}</div>
        <h1 className="text-xl font-bold text-white">{title}</h1>
        <p className="text-sm text-slate-400">{body}</p>
        <Link
          to="/"
          className="inline-flex items-center gap-2 mt-4 text-sm text-orchia-turquoise hover:underline"
        >
          <ArrowLeft className="w-4 h-4" /> {t('common.back')}
        </Link>
      </div>
    </div>
  );
}
