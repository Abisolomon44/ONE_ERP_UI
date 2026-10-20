import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Paginated } from '../models';

export interface NotificationItem {
  id: number;
  notificationType: string;
  title: string;
  message: string;
  severity: string;
  sourceModule: string;
  entityType: string | null;
  entityId: string | null;
  branchId: number | null;
  createdAtUtc: string;
  expiresAtUtc: string | null;
  isRead: boolean;
  readAtUtc: string | null;
  isArchived: boolean;
}

/** Detail is the same shape today; kept as an alias for future growth. */
export type NotificationDetail = NotificationItem;

export interface NotificationSummary {
  totalCount: number;
  unreadCount: number;
}

export interface NotificationTypeInfo {
  notificationType: string;
  label: string;
  sourceModule: string;
  defaultSeverity: string;
}

export interface NotificationPreference {
  notificationType: string;
  label: string;
  sourceModule: string;
  inAppEnabled: boolean;
  emailEnabled: boolean;
  smsEnabled: boolean;
  updatedAtUtc: string | null;
}

export interface NotificationChannels {
  inApp: boolean;
  email: boolean;
  sms: boolean;
}

export interface NotificationPreferenceUpdate {
  notificationType: string;
  inAppEnabled: boolean;
  emailEnabled: boolean;
  smsEnabled: boolean;
}

/** Mirrors NotificationQueryRequest on the API. */
export interface NotificationQuery {
  page?: number;
  pageSize?: number;
  unreadOnly?: boolean;
  includeArchived?: boolean;
  notificationType?: string | null;
  severity?: string | null;
  sourceModule?: string | null;
  search?: string | null;
  fromUtc?: string | null;
  toUtc?: string | null;
}

@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly http = inject(HttpClient);

  /**
   * Single source of truth for the header badge. The bell widget keeps it
   * fresh; the Notification Center updates it after read/archive actions.
   */
  readonly unreadCount = signal(0);

  async list(query: NotificationQuery = {}): Promise<Paginated<NotificationItem>> {
    return firstValueFrom(
      this.http.get<Paginated<NotificationItem>>('/api/notifications', { params: toParams(query) }),
    );
  }

  async summary(): Promise<NotificationSummary> {
    return firstValueFrom(this.http.get<NotificationSummary>('/api/notifications/summary'));
  }

  async unread(): Promise<number> {
    const result = await firstValueFrom(
      this.http.get<{ unreadCount: number }>('/api/notifications/unread-count'),
    );
    return result?.unreadCount ?? 0;
  }

  /** Refreshes the shared badge signal; never throws so the shell stays calm. */
  async refreshUnread(): Promise<number> {
    try {
      const count = await this.unread();
      this.unreadCount.set(count);
      return count;
    } catch {
      return this.unreadCount();
    }
  }

  async detail(id: number): Promise<NotificationDetail> {
    return firstValueFrom(this.http.get<NotificationDetail>(`/api/notifications/${id}`));
  }

  async types(): Promise<NotificationTypeInfo[]> {
    return firstValueFrom(this.http.get<NotificationTypeInfo[]>('/api/notifications/types'));
  }

  async markRead(id: number): Promise<void> {
    await firstValueFrom(this.http.put(`/api/notifications/${id}/read`, {}));
  }

  async markAllRead(): Promise<number> {
    const updated = await firstValueFrom(
      this.http.put<number>('/api/notifications/read-all', {}),
    );
    return updated ?? 0;
  }

  async archive(id: number): Promise<void> {
    await firstValueFrom(this.http.put(`/api/notifications/${id}/archive`, {}));
  }

  async preferences(): Promise<NotificationPreference[]> {
    return firstValueFrom(this.http.get<NotificationPreference[]>('/api/notification-preferences'));
  }

  async channels(): Promise<NotificationChannels> {
    return firstValueFrom(
      this.http.get<NotificationChannels>('/api/notification-preferences/channels'),
    );
  }

  async savePreferences(preferences: NotificationPreferenceUpdate[]): Promise<void> {
    await firstValueFrom(
      this.http.put('/api/notification-preferences', { preferences }),
    );
  }
}

function toParams(query: NotificationQuery): HttpParams {
  let params = new HttpParams();

  for (const [key, value] of Object.entries(query)) {
    if (value === null || value === undefined || value === '') continue;
    params = params.set(key, String(value));
  }

  return params;
}
