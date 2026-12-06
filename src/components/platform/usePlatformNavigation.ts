import { useCallback, useEffect, useState } from 'react';
import type { Beatmap, PlatformPage } from '../../types';
import {
  pageFromPath,
  pathForPage,
  profileUsernameFromPath,
} from '../../lib/appNavigation';
import { profileUrl } from '../../lib/profileUrl';

export function usePlatformNavigation() {
  const [platformPage, setPlatformPage] = useState<PlatformPage>(() =>
    pageFromPath(window.location.pathname),
  );
  const [profileUsername, setProfileUsername] = useState<string | null>(() =>
    profileUsernameFromPath(window.location.pathname),
  );
  const [submitDifficultyId, setSubmitDifficultyId] = useState<number | null>(null);

  useEffect(() => {
    const handlePopState = () => {
      setPlatformPage(pageFromPath(window.location.pathname));
      setProfileUsername(profileUsernameFromPath(window.location.pathname));
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = useCallback((page: PlatformPage) => {
    if (page === 'player') return;

    const path = pathForPage(page);
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }

    setPlatformPage(page);
    if (page !== 'submit') {
      setSubmitDifficultyId(null);
    }
  }, []);

  const navigateToPlayer = useCallback((username: string) => {
    const path = profileUrl(username);
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }

    setProfileUsername(username);
    setPlatformPage('player');
  }, []);

  const handleSubmitBeatmap = useCallback(
    (map: Beatmap) => {
      setSubmitDifficultyId(map.difficultyId ?? null);
      navigate('submit');
    },
    [navigate],
  );

  return {
    platformPage,
    setPlatformPage,
    profileUsername,
    submitDifficultyId,
    navigate,
    navigateToPlayer,
    handleSubmitBeatmap,
  };
}
