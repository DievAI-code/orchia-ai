import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from '@/i18n';
import { useAuth } from '@/contexts/AuthContext';
import { socialService, PublicProfile, PublicPlant } from '@/services/socialService';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Search, Flower2, Loader2, AlertCircle, Inbox } from 'lucide-react';

/**
 * Explore — real public orchid profiles and public plants (RLS-gated, no demo
 * data). Relies on the existing RLS policies: only public profiles/plants of
 * other users (plus the caller's own) can ever be returned.
 */
export const Explore: React.FC = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [profiles, setProfiles] = useState<PublicProfile[]>([]);
  const [plants, setPlants] = useState<PublicPlant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const [p, pl] = await Promise.all([
          socialService.exploreProfiles(),
          socialService.explorePlants(),
        ]);
        if (!active) return;
        // Compute per-profile public plant counts in one pass (no N+1).
        const counts = new Map<string, number>();
        pl.forEach((plant) => {
          counts.set(plant.owner_id, (counts.get(plant.owner_id) ?? 0) + 1);
        });
        setProfiles(
          p.map((pr) => ({ ...pr, publicPlantCount: counts.get(pr.id) ?? 0 }))
        );
        setPlants(pl);
      } catch (e) {
        console.error('[ORCHIA] Explore load error', e);
        if (active) setError(t('social.exploreError'));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [t]);

  const q = query.trim().toLowerCase();
  const filteredProfiles = useMemo(() => {
    if (!q) return profiles;
    return profiles.filter(
      (p) =>
        (p.nickname || '').toLowerCase().includes(q) ||
        (p.name || '').toLowerCase().includes(q)
    );
  }, [profiles, q]);

  const filteredPlants = useMemo(() => {
    if (!q) return plants;
    return plants.filter(
      (p) =>
        (p.species || '').toLowerCase().includes(q) ||
        (p.name || '').toLowerCase().includes(q)
    );
  }, [plants, q]);

  if (loading) {
    return (
      <div className="orch-glass rounded-3xl p-8 flex items-center gap-3 text-slate-400 text-sm">
        <Loader2 className="w-4 h-4 animate-spin text-orchia-turquoise" />
        {t('common.loading')}
      </div>
    );
  }

  if (error) {
    return (
      <div className="orch-glass rounded-3xl p-6 flex items-start gap-3 text-sm">
        <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
        <span className="text-rose-200">{error}</span>
      </div>
    );
  }

  const empty = filteredProfiles.length === 0 && filteredPlants.length === 0;

  return (
    <div className="space-y-8 animate-in fade-in-50 duration-300">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-white flex items-center gap-2">
          <Flower2 className="w-7 h-7 text-orchia-turquoise" />
          {t('social.explore.title')}
        </h1>
        <p className="text-xs sm:text-sm text-slate-400">{t('social.explore.subtitle')}</p>
      </div>

      {/* Search */}
      <div className="relative max-w-xl">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('social.searchPlaceholder')}
          className="liquid-input pl-10"
        />
      </div>

      {empty ? (
        <div className="orch-glass rounded-3xl p-10 text-center space-y-3">
          <Inbox className="w-8 h-8 mx-auto text-slate-500" />
          <p className="text-sm text-slate-300">{t('social.exploreEmpty')}</p>
        </div>
      ) : (
        <>
          {/* Public orchid profiles */}
          {filteredProfiles.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-widest text-slate-400">
                {t('social.explore.growers')}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredProfiles.map((p) => (
                  <Link
                    key={p.id}
                    to={p.nickname ? `/u/${encodeURIComponent(p.nickname)}` : '#'}
                    className={`orch-glass rounded-3xl p-5 transition-transform hover:scale-[1.02] ${p.nickname ? '' : 'pointer-events-none opacity-70'}`}
                  >
                    <div className="flex items-center gap-3">
                      <Avatar className="w-12 h-12">
                        {p.avatar_url ? <AvatarImage src={p.avatar_url} alt={p.name || ''} /> : null}
                        <AvatarFallback className="font-orchia-gradient-violet text-white font-bold text-sm">
                          {(p.name || p.nickname || '?').slice(0, 2).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white truncate">{p.name || '—'}</p>
                        {p.nickname ? (
                          <p className="text-xs text-orchia-turquoise truncate">@{p.nickname}</p>
                        ) : null}
                      </div>
                    </div>
                    {p.bio ? (
                      <p className="text-xs text-slate-400 mt-3 line-clamp-2">{p.bio}</p>
                    ) : null}
                    <p className="text-[11px] text-slate-500 mt-3">
                      {t('social.explore.numPublicPlants', { count: p.publicPlantCount })}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          )}
          {/* Public plants */}
          {filteredPlants.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-widest text-slate-400">
                {t('social.explore.plants')}
              </h2>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {filteredPlants.map((pl) => {
                  const ownerNickname = profiles.find((x) => x.id === pl.owner_id)?.nickname ?? null;
                  const ownerPath = ownerNickname ? `/u/${encodeURIComponent(ownerNickname)}` : null;
                  return (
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
                        {ownerPath ? (
                          <Link to={ownerPath} className="text-[11px] text-orchia-turquoise hover:underline">
                            {pl.owner_name || pl.owner_nickname || t('social.unknownOwner')}
                          </Link>
                        ) : (
                          <p className="text-[11px] text-slate-500 truncate">
                            {pl.owner_name || pl.owner_nickname || t('social.unknownOwner')}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
};
