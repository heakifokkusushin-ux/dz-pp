import { get, send } from './clientCore';
import type { ApiWinterAdminData, ApiWinterAvailableScore, ApiWinterChat, ApiWinterChatMessage, ApiWinterDashboard, ApiWinterRequirements } from './types';

export const winterApi = {
  dashboard: () => get<ApiWinterDashboard>('/winter'),
  status: () => get<ApiWinterDashboard>('/winter/status'),
  availableScores: (dayId: number) => get<{ scores: ApiWinterAvailableScore[] }>(`/winter/days/${dayId}/scores/available`),
  importScore: (dayId: number, osuScoreId: number) =>
    send<{ ok: boolean; osuScoreId: number; qualified: boolean }>('POST', `/winter/days/${dayId}/scores`, { osuScoreId }),
  chat: {
    list: () => get<ApiWinterChat>('/winter/chat'),
    post: (body: string) => send<{ ok: boolean; message: ApiWinterChatMessage }>('POST', '/winter/chat', { body }),
    deleteMessage: (messageId: number) => send<{ ok: boolean }>('DELETE', `/winter/chat/${messageId}`),
  },
  updates: () => get<{ updates: ApiWinterDashboard['updates'] }>('/winter/updates'),
  rankings: () => get<{ edition: ApiWinterDashboard['edition']; standings: ApiWinterDashboard['standings'] }>('/winter/rankings'),
  admin: () => get<ApiWinterAdminData>('/winter/admin'),
  createEdition: (body: { name: string; startDate: string; publishTime: string }) =>
    send<{ ok: boolean; id: number }>('POST', '/winter/admin/editions', body),
  updateEdition: (editionId: number, body: { name: string; startDate: string; publishTime: string }) =>
    send<{ ok: boolean }>('PATCH', `/winter/admin/editions/${editionId}`, body),
  activate: (editionId: number) => send<{ ok: boolean }>('POST', `/winter/admin/editions/${editionId}/activate`),
  updateDay: (dayId: number, body: { beatmapId: number; modRequirement: string; requirements: ApiWinterRequirements; publishMode: 'automatic' | 'manual'; scheduledAt: string; scheduleOverridden: boolean }) =>
    send<{ ok: boolean }>('PATCH', `/winter/admin/days/${dayId}`, body),
  publishDay: (dayId: number) => send<{ ok: boolean; publishedAt: string | null }>('POST', `/winter/admin/days/${dayId}/publish`),
  resolveWinner: (dayId: number, userId: number) => send<{ ok: boolean }>('POST', `/winter/admin/days/${dayId}/winner`, { userId }),
  resolveStandingTie: (editionId: number, orderedUserIds: number[]) =>
    send<{ ok: boolean }>('POST', `/winter/admin/editions/${editionId}/standings/resolve`, { orderedUserIds }),
  saveDiscord: (body: { webhookUrl: string; clearWebhook?: boolean; dailyReleaseEnabled: boolean; provisionalStandingsEnabled: boolean; firstPlaceChangesEnabled: boolean }) =>
    send<{ ok: boolean; configured: boolean }>('PUT', '/winter/admin/discord', body),
  testDiscord: () => send<{ ok: boolean }>('POST', '/winter/admin/discord/test'),
  preview: (kind: 'daily' | 'standings' | 'leader', dayId?: number) =>
    get<{ content: string }>(`/winter/admin/preview?kind=${kind}${dayId ? `&dayId=${dayId}` : ''}`),
  announcement: (editionId: number, content: string) =>
    send<{ ok: boolean }>('POST', `/winter/admin/editions/${editionId}/announcement`, { content }),
};
