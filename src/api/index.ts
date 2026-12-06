import { authApi } from './auth';
import { roundsApi } from './rounds';
import { submissionsApi } from './submissions';
import { rankingsApi } from './rankings';
import { adminApi } from './admin';
import { playersApi } from './players';
import { platformApi, statsApi, votesApi, challengeApi, searchApi, favoritesApi, chatApi, commentsApi, settingsApi, healthApi } from './platform';
import { winterApi } from './winter';

export * from './types';

export const api = {
  auth: authApi,
  rounds: roundsApi,
  stats: statsApi,
  submissions: submissionsApi,
  votes: votesApi,
  challenge: challengeApi,
  rankings: rankingsApi,
  search: searchApi,
  favorites: favoritesApi,
  chat: chatApi,
  comments: commentsApi,
  settings: settingsApi,
  admin: adminApi,
  players: playersApi,
  platform: platformApi,
  health: healthApi,
  winter: winterApi,
};
