import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useTranslation } from '@/i18n';
import { useAuth } from '@/contexts/AuthContext';
import { socialService, PublicProfile, FriendState } from '@/services/socialService';
import { messagingService } from '@/services/messagingService';
import { showError, showSuccess } from '@/utils/toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Loader2, Search, MessageCircle, UserX, ArrowLeft, Leaf, Heart } from 'lucide-react';

interface SearchProfile extends Omit<PublicProfile, 'publicPlantCount'> {
  publicPlantCount: number;
  displayText: string;
  nickText: string;
}

export function PeopleList() {
  const { t, language } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const ru = language === 'ru';

  const [profiles, setProfiles] = useState<SearchProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [messagingId, setMessagingId] = useState<string | null>(null);
  const [followStates, setFollowStates] = useState<Record<string, { isFollowing: boolean }>>({});
  const [friendStates, setFriendStates] = useState<Record<string, FriendState>>({});
  const [friendBusyId, setFriendBusyId] = useState<string | null>(null);
  const [viewFilter, setViewFilter] = useState<'all' | 'friends' | 'requests'>('all');

  const loadProfiles = useMemo(() => async () => {
    setLoading(true);
    try {
      const [exploreProfiles, friendProfiles] = await Promise.all([
        socialService.exploreProfiles(),
        socialService.getFriends(),
      ]);
      // Friends are fetched independently of the Explore page limit, then merged without duplicates.
      const profileMap = new Map([...exploreProfiles, ...friendProfiles].map((profile) => [profile.id, profile]));
      const raw = [...profileMap.values()];
      
      // Enrich with plant counts + safe display text (never reveal email)
      const enrichedPromises = raw.map(async (p) => {
        const plantCount = await socialService.countPublicPlants(p.id).catch(() => 0);
        // Safe display: name > @nickname
        const displayText = p.name ?? (p.nickname ? `@${p.nickname}` : '@user');
        return {
          ...p,
          publicPlantCount: plantCount,
          displayText,
          nickText: p.nickname ? `@${p.nickname}` : '',
        };
      });
      
      const enriched = await Promise.all(enrichedPromises);
      // Only show profiles with a nickname or at least a name
      setProfiles(enriched.filter(function(p) { return p.nickname || p.name; }));
      
      // Load follow and friend states concurrently to avoid serial profile delays.
      const stateEntries = await Promise.all(enriched
        .filter((p) => p.id !== user?.id)
        .map(async (p) => {
          try {
            const [follow, friend] = await Promise.all([
              socialService.getFollowState(p.id),
              socialService.getFriendState(p.id),
            ]);
            return { id: p.id, follow: { isFollowing: !!follow.isFollowing }, friend };
          } catch {
            return { id: p.id, follow: { isFollowing: false }, friend: 'none' as FriendState };
          }
        }));
      const states: Record<string, { isFollowing: boolean }> = {};
      const friends: Record<string, FriendState> = {};
      stateEntries.forEach(({ id, follow, friend }) => {
        states[id] = follow;
        friends[id] = friend;
      });
      setFollowStates(states);
      setFriendStates(friends);
    } catch (e) {
      console.error('[ORCHIA] people load error', e);
    } finally {
      setLoading(false);
    }
  }, [user, t]);

  useEffect(() => {
    loadProfiles();
  }, [loadProfiles]);

  const filtered = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return profiles.filter((p) => {
      const display = (p.name || '').toLowerCase();
      const nick = (p.nickname || '').toLowerCase();
      const bio = (p.bio || '').toLowerCase();
      const matchesSearch = !q || display.includes(q) || nick.includes(q) || bio.includes(q);
      const state = friendStates[p.id] ?? 'none';
      const matchesFilter = viewFilter === 'all'
        || (viewFilter === 'friends' && state === 'friends')
        || (viewFilter === 'requests' && (state === 'received' || state === 'sent'));
      return matchesSearch && matchesFilter;
    });
  }, [profiles, searchQuery, friendStates, viewFilter]);

  const friendCount = useMemo(
    () => Object.values(friendStates).filter((state) => state === 'friends').length,
    [friendStates]
  );
  const requestCount = useMemo(
    () => Object.values(friendStates).filter((state) => state === 'received' || state === 'sent').length,
    [friendStates]
  );

  const handleMessage = async (profileId: string) => {
    if (!user) return;
    if (profileId === user.id) return;
    setMessagingId(profileId);
    try {
      const conversationId = await messagingService.startConversation(profileId);
      navigate(`/messages?conversation=${encodeURIComponent(conversationId)}`);
    } catch (e) {
      console.error('[ORCHIA] start conversation error', e);
      showError(t('social.messageStartError'));
    } finally {
      setMessagingId(null);
    }
  };

  const toggleFollow = async (profileId: string) => {
    const current = followStates[profileId];
    try {
      if (current?.isFollowing) {
        await socialService.unfollowUser(profileId);
      } else {
        await socialService.followUser(profileId);
      }
      const newState = await socialService.getFollowState(profileId);
      setFollowStates((prev) => ({
        ...prev,
        [profileId]: { isFollowing: !!newState.isFollowing },
      }));
    } catch (e) {
      console.error('[ORCHIA] follow error', e);
    }
  };

  const handleFriendAction = async (profileId: string) => {
    const current = friendStates[profileId] ?? 'none';
    setFriendBusyId(profileId);
    try {
      if (current === 'received') {
        await socialService.respondToFriendRequest(profileId, true);
      } else if (current === 'sent') {
        await socialService.cancelFriendRequest(profileId);
      } else if (current === 'none') {
        await socialService.sendFriendRequest(profileId);
      }
      const next = await socialService.getFriendState(profileId);
      setFriendStates((prev) => ({ ...prev, [profileId]: next }));
      if (current === 'received') showSuccess(ru ? 'Теперь вы друзья' : 'You are now friends');
    } catch (e) {
      console.error('[ORCHILIFE] friend request error', e);
      showError(ru ? 'Не удалось выполнить действие' : 'Could not complete the action');
    } finally {
      setFriendBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="flex items-center gap-3 text-slate-400 text-sm">
          <Loader2 className="w-4 h-4 animate-spin text-orchia-turquoise" />
          {t('common.loading')}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Search */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
        <Input
          placeholder={t('social.searchPlaceholder')}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-10 rounded-2xl bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-sm h-11"
        />
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label={ru ? 'Фильтр пользователей' : 'People filter'}>
        {(['all', 'friends', 'requests'] as const).map((filter) => (
          <Button key={filter} size="sm" variant={viewFilter === filter ? 'default' : 'outline'} onClick={() => setViewFilter(filter)} className="rounded-full text-xs">
            {filter === 'all' ? (ru ? 'Все люди' : 'Everyone') : filter === 'friends' ? `${ru ? 'Мои друзья' : 'My friends'} · ${friendCount}` : `${ru ? 'Запросы' : 'Requests'} · ${requestCount}`}
          </Button>
        ))}
      </div>

      {/* Results count */}
      <p className="text-xs text-slate-400">
        {filtered.length} {ru ? 'пользователей найдено' : 'users found'}
      </p>

      {/* Grid */}
      {filtered.length === 0 ? (
        <div className="orch-glass rounded-3xl p-10 text-center space-y-3 border border-white/10">
          <UserX className="w-8 h-8 mx-auto text-slate-500" />
          <p className="text-sm text-slate-400">
            {ru ? 'Пользователи не найдены' : 'No users found'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((profile) => {
            const isSelf = profile.id === user?.id;
            const followInfo = followStates[profile.id];
            const friendState = friendStates[profile.id] ?? 'none';
            
            return (
              <div
                key={profile.id}
                className="orch-glass rounded-2xl p-5 space-y-3 border border-white/10 hover:border-white/20 transition-colors"
              >
                <div className="flex items-start gap-3">
                  {profile.nickname ? (
                    <Link to={`/u/${profile.nickname}`}>
                      <Avatar className="w-12 h-12 shrink-0">
                        {profile.avatar_url ? (
                          <AvatarImage src={profile.avatar_url} alt={profile.name || ''} />
                        ) : null}
                        <AvatarFallback className="font-bold text-white text-sm">
                          {(profile.name || profile.nickname || '?').slice(0, 2).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                    </Link>
                  ) : (
                    <Avatar className="w-12 h-12 shrink-0">
                      {profile.avatar_url ? (
                        <AvatarImage src={profile.avatar_url} alt={profile.name || ''} />
                      ) : null}
                      <AvatarFallback className="font-bold text-white text-sm">
                        {(profile.name || profile.nickname || '?').slice(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                  )}
                  <div className="min-w-0 flex-1">
                    {profile.nickname ? (
                      <Link
                        to={`/u/${profile.nickname}`}
                        className="text-base font-bold text-white truncate block hover:text-orchia-turquoise transition-colors"
                      >
                        {profile.displayText}
                      </Link>
                    ) : (
                      <span className="text-base font-bold text-white truncate block">{profile.displayText}</span>
                    )}
                    {profile.nickText && (
                      <p className="text-xs text-orchia-turquoise truncate">@{profile.nickname}</p>
                    )}
                    {!profile.nickText && profile.name && (
                      <p className="text-[10px] text-slate-500 truncate">{profile.name}</p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-3 text-xs text-slate-400">
                  <span className="flex items-center gap-1">
                    <Leaf className="w-3 h-3" />
                    {profile.publicPlantCount}
                  </span>
                  {followInfo !== undefined && (
                    <>
                      <span className="flex items-center gap-1">
                        <Heart className="w-3 h-3" />
                        {followInfo.isFollowing ? (ru ? 'вы подписаны' : 'following') : ''}
                      </span>
                    </>
                  )}
                </div>

                {profile.bio && (
                  <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">{profile.bio}</p>
                )}

                <div className="flex gap-2 pt-1">
                  {!isSelf && user ? (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        className="rounded-xl text-xs h-8 px-3"
                        onClick={() => toggleFollow(profile.id)}
                        disabled={!followInfo}
                      >
                        {followInfo?.isFollowing ? (ru ? 'Отписаться' : 'Unfollow') : (ru ? 'Подписаться' : 'Follow')}
                      </Button>
                      <Button
                        size="sm"
                        variant={friendState === 'friends' ? 'secondary' : 'outline'}
                        className="rounded-xl text-xs h-8 px-3 border-amber-300/25"
                        onClick={() => handleFriendAction(profile.id)}
                        disabled={friendBusyId === profile.id || friendState === 'friends'}
                      >
                        {friendBusyId === profile.id ? (
                          <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                        ) : null}
                        {friendState === 'friends'
                          ? (ru ? 'Друзья' : 'Friends')
                          : friendState === 'sent'
                            ? (ru ? 'Отменить запрос' : 'Cancel request')
                            : friendState === 'received'
                              ? (ru ? 'Принять в друзья' : 'Accept request')
                              : (ru ? 'В друзья' : 'Add friend')}
                      </Button>
                      {friendState === 'received' && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="rounded-xl text-xs h-8 px-3 text-slate-400"
                          onClick={async () => {
                            setFriendBusyId(profile.id);
                            try {
                              await socialService.respondToFriendRequest(profile.id, false);
                              setFriendStates((prev) => ({ ...prev, [profile.id]: 'none' }));
                            } catch {
                              showError(ru ? 'Не удалось отклонить запрос' : 'Could not decline request');
                            } finally {
                              setFriendBusyId(null);
                            }
                          }}
                          disabled={friendBusyId === profile.id}
                        >
                          {ru ? 'Отклонить' : 'Decline'}
                        </Button>
                      )}
                      <Button
                        size="sm"
                        className="orchia-gradient-btn rounded-xl text-xs h-8 px-3"
                        onClick={() => handleMessage(profile.id)}
                        disabled={messagingId === profile.id}
                      >
                        {messagingId === profile.id ? (
                          <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                        ) : (
                          <MessageCircle className="w-3 h-3 mr-1" />
                        )}
                        {t('social.message')}
                      </Button>
                    </>
                  ) : isSelf ? (
                    <Badge variant="secondary" className="text-[10px]">
                      {ru ? 'Вы' : 'You'}
                    </Badge>
                  ) : null}
                  {profile.nickname && (
                    <Link to={`/u/${profile.nickname}`} className="ml-auto">
                      <Button size="sm" variant="ghost" className="text-xs h-8 px-2 text-slate-400">
                        {ru ? 'Профиль' : 'Profile'} &rarr;
                      </Button>
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
