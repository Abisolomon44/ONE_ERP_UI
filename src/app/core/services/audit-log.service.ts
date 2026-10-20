import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Paginated } from '../models';

export interface AuditLogListItem {
  id: number;
  occurredAtUtc: string;
  actorUserId: number | null;
  actorDisplayName: string | null;
  eventType: string | null;
  moduleCode: string | null;
  actionCode: string;
  entityType: string;
  entityId: string | null;
  outcome: string;
  companyId: number | null;
  branchId: number | null;
  requestId: string | null;
  correlationId: string | null;
  source: string;
}

export interface AuditLogChange {
  property: string;
  previousValue: string | null;
  newValue: string | null;
  changeType: 'Added' | 'Modified' | 'Removed' | string;
}

export interface AuditLogDetail extends AuditLogListItem {
  tenantId: number | null;
  reason: string | null;
  beforeData: string | null;
  afterData: string | null;
  errorCode: string | null;
  ipAddress: string | null;
  metadata: string | null;
  changes: AuditLogChange[];
}

export interface AuditLogSummary {
  totalEvents: number;
  successfulEvents: number;
  failedEvents: number;
  securityEvents: number;
  dataChangeEvents: number;
}

export interface AuditActor {
  id: number;
  name: string | null;
  eventCount: number;
}

/** Filter shape mirrors AuditLogQueryRequest on the API. */
export interface AuditLogQuery {
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortDirection?: 'asc' | 'desc';
  fromUtc?: string | null;
  toUtc?: string | null;
  search?: string | null;
  actorUserId?: number | null;
  moduleCode?: string | null;
  actionCode?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  outcome?: string | null;
  companyId?: number | null;
  branchId?: number | null;
  source?: string | null;
  requestId?: string | null;
}

@Injectable({ providedIn: 'root' })
export class AuditLogService {
  private readonly http = inject(HttpClient);

  async list(query: AuditLogQuery): Promise<Paginated<AuditLogListItem>> {
    return firstValueFrom(
      this.http.get<Paginated<AuditLogListItem>>('/api/audit-logs', { params: toParams(query) }),
    );
  }

  async summary(query: AuditLogQuery): Promise<AuditLogSummary> {
    return firstValueFrom(
      this.http.get<AuditLogSummary>('/api/audit-logs/summary', { params: toParams(query) }),
    );
  }

  async detail(id: number): Promise<AuditLogDetail> {
    return firstValueFrom(this.http.get<AuditLogDetail>(`/api/audit-logs/${id}`));
  }

  async actors(): Promise<AuditActor[]> {
    return firstValueFrom(this.http.get<AuditActor[]>('/api/audit-logs/actors'));
  }

  async entityHistory(
    entityType: string,
    entityId: string,
    page = 1,
    pageSize = 25,
  ): Promise<Paginated<AuditLogListItem>> {
    return firstValueFrom(
      this.http.get<Paginated<AuditLogListItem>>(
        `/api/audit-logs/entities/${encodeURIComponent(entityType)}/${encodeURIComponent(entityId)}`,
        { params: new HttpParams().set('page', page).set('pageSize', pageSize) },
      ),
    );
  }

  /** Raw CSV download; the caller owns the object URL lifecycle. */
  async exportCsv(query: AuditLogQuery): Promise<Blob> {
    return firstValueFrom(
      this.http.get('/api/audit-logs/export', {
        params: toParams(query),
        responseType: 'blob',
      }),
    );
  }
}

function toParams(query: AuditLogQuery): HttpParams {
  let params = new HttpParams();

  for (const [key, value] of Object.entries(query)) {
    if (value === null || value === undefined || value === '') continue;
    params = params.set(key, String(value));
  }

  return params;
}
