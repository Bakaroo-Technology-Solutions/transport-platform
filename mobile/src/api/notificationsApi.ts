import { list, notification, page } from './responseValidation';
import { apiClient, unwrapResponse } from './client';
import type { PageResponse } from './types';
import type { NotificationSummaryResponse } from './generated/contracts';

export interface NotificationRecord extends Required<Pick<NotificationSummaryResponse, 'id' | 'title' | 'message' | 'createdAt'>> {
  notificationType: string;
  channel: string;
  readStatus: 'READ' | 'UNREAD';
  sentAt: string | null;
  relatedEntityType: string | null;
  relatedEntityId: string | null;
}

export const notificationsApi = {
  async getLatest(limit = 20, signal?: AbortSignal) {
    const r = await apiClient.get('/notifications/latest', { params: { limit } , signal});
    return unwrapResponse<NotificationRecord[]>(r.data, list(notification));
  },
  async getUnreadCount(signal?: AbortSignal) {
    const r = await apiClient.get('/notifications/unread-count', { signal });
    return unwrapResponse<number>(r.data);
  },
  async search(params?: Record<string, unknown>, signal?: AbortSignal) {
    const r = await apiClient.get('/notifications', { params , signal});
    return unwrapResponse<PageResponse<NotificationRecord>>(r.data, page(notification));
  },
  async markRead(id: number) {
    const r = await apiClient.post(`/notifications/${id}/read`);
    return unwrapResponse<void>(r.data);
  },
  async markAllRead() {
    const r = await apiClient.post('/notifications/read-all');
    return unwrapResponse<void>(r.data);
  },
};
