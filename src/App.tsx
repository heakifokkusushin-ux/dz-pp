import { useCoreAppData } from './lib/useCoreAppData';
import React, {
  useEffect,
  lazy,
  useMemo,
  Suspense,
  useState,
  useSyncExternalStore,
} from 'react';
import { NavHeader, AuthUser } from './components/platform/NavHeader';
import { usePlatformNavigation } from './components/platform/usePlatformNavigation';
import { audioPreview } from './lib/audioPreview';
import {
  isSafeReturnPath,
  pageFromPath,
  pageUsesCoreAppData,
} from './lib/appNavigation';

const DashboardPage = lazy(() => import('./components/platform/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const VotePage = lazy(() => import('./components/platform/VotePage').then((m) => ({ default: m.VotePage })));
const SearchPage = lazy(() => import('./components/platform/SearchPage').then((m) => ({ default: m.SearchPage }))); 
const AdminDashboard = lazy(() => import('./components/platform/admin/AdminDashboard').then((m) => ({ default: m.AdminDashboard })));
const PlatformSubmitPage = lazy(() => import('./components/platform/PlatformSubmitPage').then((m) => ({ default: m.PlatformSubmitPage })));
const ArchivePage = lazy(() => import('./components/platform/ArchivePage').then((m) => ({ default: m.ArchivePage }))); 
const RankingsPage = lazy(() => import('./components/platform/RankingsPage').then((m) => ({ default: m.RankingsPage })));
const OsuWinterPage = lazy(() => import('./components/platform/winter/OsuWinterPage').then((m) => ({ default: m.OsuWinterPage })));
const PlayerProfilePage = lazy(() => import('./components/platform/player/PlayerProfilePage'));
import {
  api,
  ApiFavorite,
  ApiChallengeScore,
  ApiUser,
} from './api/client';
import { favoriteToBeatmap } from './lib/submission';
import { Beatmap, Phase } from './types';

const toAuthUser = (u: ApiUser): AuthUser => ({
  id: u.id,
  osuId: u.osuId,
  username: u.username,
  rank: u.globalRank,
  country: u.country,
  avatarUrl: u.avatarUrl,
  isAdmin: u.isAdmin,
  canVote: u.canVote,
  canSubmit: u.canSubmit,
  canChallenge: u.canChallenge,
});

export default function App() {
  const {
    platformPage,
    setPlatformPage,
    profileUsername,
    submitDifficultyId,
    navigate,
    navigateToPlayer,
    handleSubmitBeatmap,
  } = usePlatformNavigation();
  const [platformUser, setPlatformUser] = useState<AuthUser | null>(null);
  const [authResolved, setAuthResolved] = useState(false);
  const { round, apiError, setApiError, maps, mySubmissions, myVote, challengeBeatmaps,
    selectedChallengeId, setSelectedChallengeId, favorites, setFavorites, settings, loaded,
    setLoaded, refresh } = useCoreAppData(platformUser?.id ?? null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [voteBusy, setVoteBusy] = useState<string | null>(null);
  const [voteError, setVoteError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const audioState = useSyncExternalStore(
    audioPreview.subscribe,
    audioPreview.getState,
    audioPreview.getState,
  );

  const phase: Phase = round?.phase ?? 'submission';

  const favoritedIds = useMemo(
    () => new Set(favorites.map((f) => f.difficultyId)),
    [favorites],
  );

  const favoriteMaps = useMemo(
    () => favorites.map(favoriteToBeatmap),
    [favorites],
  );

  const mapsWithFavorites = useMemo(
    () =>
      maps.map((m) => ({
        ...m,
        isFavorited: m.difficultyId !== undefined && favoritedIds.has(m.difficultyId),
      })),
    [maps, favoritedIds],
  );

  const handleTogglePlay = (id: string) => {
    const map = mapsWithFavorites.find((m) => m.id === id);
    if (!map?.previewUrl) return;
    void audioPreview.toggle(id, map.previewUrl);
  };

  const handleScrub = (id: string, e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const progress = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    audioPreview.seek(id, progress);
  };


  // Session restore on load — identical to original.
  useEffect(() => {
    api.auth.me().then(async (result) => {
      try {
        if (result.ok && result.data) {
          setPlatformUser(toAuthUser(result.data));

          const returnPath = sessionStorage.getItem('osudz:return-after-login');
          if (isSafeReturnPath(returnPath)) {
            sessionStorage.removeItem('osudz:return-after-login');
            window.history.replaceState({}, '', returnPath);
            setPlatformPage(pageFromPath(window.location.pathname));
          }
        }
      } catch {
        // A failed optional profile read must not prevent the platform shell from loading.
      } finally {
        setAuthResolved(true);
      }
    });

    const params = new URLSearchParams(window.location.search);
    if (params.get('auth') === 'failed') {
      setAuthError(params.get('reason') ?? 'unknown');
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  useEffect(() => {
    if (authResolved && !loaded && pageUsesCoreAppData(platformPage)) {
      void refresh();
    }
  }, [authResolved, loaded, platformPage, refresh]);

  const handleLogin = () => {
    window.location.href = api.auth.loginUrl();
  };

  const handleLogout = async () => {
    await api.auth.logout();
    setPlatformUser(null);
    const nextPage = platformPage === 'admin' ? 'dashboard' : platformPage;
    setPlatformPage(nextPage);
    if (pageUsesCoreAppData(nextPage)) void refresh(false);
    else setLoaded(false);
  };

  const handleLogoutEverywhere = async () => {
    const result = await api.auth.logoutEverywhere();
    if (!result.ok) {
      setActionError(result.error);
      return;
    }
    setActionError(null);
    if (pageUsesCoreAppData(platformPage)) void refresh();
    else setLoaded(false);
  };

  const handleVote = async (id: string) => {
    const submissionId = Number(id);
    if (!Number.isInteger(submissionId)) return;
    if (voteBusy) return;

    setVoteBusy(id);
    setVoteError(null);

    const result =
      myVote === submissionId
        ? await api.votes.retract()
        : await api.votes.cast(submissionId);

    if (result.ok) await refresh();
    else setVoteError(result.error);

    setVoteBusy(null);
  };

  const handleWithdraw = async (submissionId: number): Promise<string | null> => {
    const result = await api.submissions.withdraw(submissionId);
    if (!result.ok) return result.error;
    await refresh();
    return null;
  };

  const handleImportScore = async (
    osuScoreId: number,
    submissionId: number,
  ): Promise<string | null> => {
    const result = await api.challenge.importMine(osuScoreId, submissionId);
    if (!result.ok) return result.error;
    await refresh();
    return null;
  };

  const handleFavorite = async (map: Beatmap) => {
    const difficultyId = map.difficultyId;
    if (difficultyId === undefined) return;

    const result = favoritedIds.has(difficultyId)
      ? await api.favorites.remove(difficultyId)
      : await api.favorites.add(difficultyId);

    if (!result.ok) {
      setActionError(result.error);
      return;
    }
    setActionError(null);

    const wasFavorited = favoritedIds.has(difficultyId);

    if (!wasFavorited) {
      if (!('favorite' in result.data)) {
        setActionError('Favorite could not be added because the API returned an unexpected response.');
        return;
      }
      const addedFavorite: ApiFavorite = result.data.favorite;
      setFavorites((current) => [
        addedFavorite,
        ...current.filter((favorite) => favorite.difficultyId !== difficultyId),
      ]);
      return;
    }

    setFavorites((current) => {
      return current.filter((favorite) => favorite.difficultyId !== difficultyId);
    });
  };

  const handleImportFavorites = async (): Promise<string | null> => {
    const result = await api.favorites.import();
    if (!result.ok) return result.error;
    setFavorites(result.data.favorites);
    return null;
  };

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-full bg-[#0b1730] text-slate-100">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-contain bg-center bg-no-repeat"
        style={{ backgroundImage: "url('/bg1.jpg')" }}
      />
      <div className="relative z-10">
      <NavHeader
        page={platformPage}
        phase={phase}
        round={round}
        onNavigate={navigate}
        user={platformUser}
        onLogin={handleLogin}
        onLogout={handleLogout}
        onLogoutEverywhere={handleLogoutEverywhere}
      />

      {authError && (
        <div className="bg-rose-500/10 border-b border-rose-500/30 px-6 py-2.5 flex items-center justify-between gap-4">
          <p className="text-xs text-rose-300">
            osu! login failed (<span className="font-mono">{authError}</span>). Most often the
            callback URL registered on the osu! application does not match{' '}
            <span className="font-mono">OSU_REDIRECT_URI</span>.
          </p>
          <button
            type="button"
            onClick={() => setAuthError(null)}
            className="text-rose-400 hover:text-rose-300 text-xs font-bold px-2 flex-shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {apiError && (
        <div className="bg-rose-500/10 border-b border-rose-500/30 px-6 py-2.5 flex items-center justify-between gap-4">
          <p className="text-xs text-rose-300">{apiError}</p>
          <button
            type="button"
            onClick={() => {
              setApiError(null);
              void refresh();
            }}
            className="text-[10px] font-bold text-rose-300/70 hover:text-rose-200 transition-colors flex-shrink-0"
          >
            RETRY
          </button>
        </div>
      )}

      {actionError && (
        <div className="bg-rose-500/10 border-b border-rose-500/30 px-6 py-2.5 flex items-center justify-between gap-4">
          <p className="text-xs text-rose-300">{actionError}</p>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-[10px] font-bold text-rose-300/70 hover:text-rose-200 transition-colors flex-shrink-0"
          >
            DISMISS
          </button>
        </div>
      )}

      <main>
        <Suspense fallback={<div className="min-h-[50vh] flex items-center justify-center text-xs text-slate-500">Loading…</div>}>
        {platformPage === 'dashboard' && (
          <DashboardPage
            round={round}
            maps={mapsWithFavorites}
            favorites={favoriteMaps}
            onFavorite={handleFavorite}
            onImportFavorites={handleImportFavorites}
            onSubmitBeatmap={handleSubmitBeatmap}
            mySubmission={mySubmissions[0] ?? null}
            onWithdraw={handleWithdraw}
            myVote={myVote}
            voteBusy={voteBusy}
            voteError={voteError}
            onVote={handleVote}
            onDismissVoteError={() => setVoteError(null)}
            challengeBeatmaps={challengeBeatmaps}
            selectedChallengeId={selectedChallengeId}
            onSelectChallenge={setSelectedChallengeId}
            onImportScore={handleImportScore}
            onNavigate={navigate}
            user={platformUser}
            onLogin={handleLogin}
          />
        )}
        {platformPage === 'vote' && (
          <VotePage
            maps={mapsWithFavorites}
            round={round}
            mySubmissionId={mySubmissions[0]?.id ?? null}
            loading={!loaded}
            voteBusy={voteBusy}
            voteError={voteError}
            onDismissVoteError={() => setVoteError(null)}
            playingId={audioState.playing ? audioState.id : null}
            audioProgress={(id) => (audioState.id === id ? audioState.progress : 0)}
            onTogglePlay={handleTogglePlay}
            onScrub={handleScrub}
            onVote={handleVote}
            onFavorite={handleFavorite}
            onNavigate={navigate}
            user={platformUser}
            onLogin={handleLogin}
          />
        )}
        {platformPage === 'search' && (
          <SearchPage favoritedIds={favoritedIds} onFavorite={handleFavorite} />
        )}
        {platformPage === 'submit' && (
          <PlatformSubmitPage
            round={round}
            mySubmissions={mySubmissions}
            favorites={favoriteMaps}
            onFavorite={handleFavorite}
            preselectedDifficultyId={submitDifficultyId}
            settings={settings}
            loading={!loaded}
            onSubmitted={() => {
              void refresh();
            }}
            onWithdraw={handleWithdraw}
            onNavigate={navigate}
            user={platformUser}
            onLogin={handleLogin}
            onImportFavorites={handleImportFavorites}
          />
        )}
        {platformPage === 'admin' && (
          <AdminDashboard
            round={round}
            user={platformUser}
            onRoundChange={refresh}
            onLogin={handleLogin}
          />
        )}
        {platformPage === 'rankings' && (
          <RankingsPage
            user={platformUser}
            // ── NEW: pass navigateToPlayer so the rankings page can open profiles ──
            onNavigateToPlayer={navigateToPlayer}
          />
        )}
        {platformPage === 'winter' && <OsuWinterPage user={platformUser} onLogin={handleLogin} />}
        {platformPage === 'archive' && <ArchivePage />}

        {/* ── NEW: player profile page ─────────────────────────────────────── */}
        {platformPage === 'player' && profileUsername !== null && (
          <PlayerProfilePage
            username={profileUsername}
            onBack={() => {
              // Return to the rankings page (most common entry point), or to
              // landing if the profile was the first URL the user visited.
              if (window.history.length > 1) {
                window.history.back();
              } else {
                navigate('rankings');
              }
            }}
          />
        )}
        {/* ──────────────────────────────────────────────────────────────────── */}
        </Suspense>
      </main>
      </div>
    </div>
  );
}
