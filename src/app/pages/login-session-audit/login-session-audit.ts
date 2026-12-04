import { DatePipe } from '@angular/common';
import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { LucideAngularModule } from 'lucide-angular';

interface LoginHistoryRow {
  id: number;
  username: string;
  displayName?: string | null;
  occurredAtUtc: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  outcome: 'Success' | 'Failed';
  reason?: string | null;
}

interface LoginHistoryResult {
  items: LoginHistoryRow[];
  totalCount: number;
  successfulCount: number;
  failedCount: number;
  page: number;
  pageSize: number;
}

@Component({
  selector: 'app-login-session-audit',
  standalone: true,
  imports: [DatePipe, FormsModule, LucideAngularModule],
  templateUrl: './login-session-audit.html',
  styleUrl: './login-session-audit.css',
})
export class LoginSessionAuditPage implements OnDestroy {
  private readonly http = inject(HttpClient);
  private searchTimer: ReturnType<typeof setTimeout> | null = null;
  private requestVersion = 0;

  protected readonly data = signal<LoginHistoryResult | null>(null);
  protected readonly days = signal<1 | 7 | 30>(1);
  protected readonly status = signal<'All' | 'Success' | 'Failed'>('All');
  protected readonly search = signal('');
  protected readonly page = signal(1);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly totalPages = computed(() => Math.max(1, Math.ceil((this.data()?.totalCount ?? 0) / 25)));

  constructor() { void this.load(); }

  ngOnDestroy(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.requestVersion++;
  }

  protected changeDays(value: string): void {
    this.days.set(Number(value) as 1 | 7 | 30);
    this.page.set(1);
    void this.load();
  }

  protected changeStatus(value: string): void {
    this.status.set(value as 'All' | 'Success' | 'Failed');
    this.page.set(1);
    void this.load();
  }

  protected changeSearch(value: string): void {
    this.search.set(value);
    this.page.set(1);
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => void this.load(), 300);
  }

  protected async load(): Promise<void> {
    const version = ++this.requestVersion;
    this.loading.set(true);
    this.error.set('');
    const params = new HttpParams()
      .set('days', this.days())
      .set('status', this.status())
      .set('search', this.search().trim())
      .set('page', this.page())
      .set('pageSize', 25);
    try {
      const response = await firstValueFrom(
        this.http.get<LoginHistoryResult>('/api/login-session-audit', { params }),
      );
      if (version !== this.requestVersion) return;
      const result = response;
      this.data.set(result);
    } catch (e) {
      if (version !== this.requestVersion) return;
      this.data.set(null);
      this.error.set((e as { error?: { message?: string } })?.error?.message ?? 'Could not load login history.');
    } finally {
      if (version === this.requestVersion) this.loading.set(false);
    }
  }

  protected changePage(next: number): void {
    if (next < 1 || next > Math.ceil((this.data()?.totalCount ?? 0) / 25)) return;
    this.page.set(next);
    void this.load();
  }

  protected initials(row: LoginHistoryRow): string {
    return (row.displayName || row.username || '?').trim().split(/\s+/).slice(0, 2)
      .map((part) => part[0] ?? '').join('').toUpperCase();
  }

  protected browserLabel(row: LoginHistoryRow): string {
    const agent = row.userAgent;
    if (!agent) return '—';
    return /Edg(?:A|iOS)?\//i.test(agent) ? 'Edge'
      : /OPR\//i.test(agent) ? 'Opera'
      : /CriOS|Chrome\//i.test(agent) ? 'Chrome'
      : /FxiOS|Firefox\//i.test(agent) ? 'Firefox'
      : /Safari\//i.test(agent) ? 'Safari' : 'Browser';
  }

  protected deviceLabel(row: LoginHistoryRow): string {
    const agent = row.userAgent;
    if (!agent) return '—';
    const os = /Android/i.test(agent) ? 'Android'
      : /iPhone|iPad|iPod/i.test(agent) ? 'iOS'
      : /Windows/i.test(agent) ? 'Windows'
      : /Mac OS X|Macintosh/i.test(agent) ? 'macOS'
      : /CrOS/i.test(agent) ? 'ChromeOS'
      : /Linux/i.test(agent) ? 'Linux' : 'unknown OS';
    const type = /iPad|Tablet/i.test(agent) || (/Android/i.test(agent) && !/Mobile/i.test(agent))
      ? 'Tablet' : /iPhone|iPod|Mobile/i.test(agent) ? 'Phone' : 'Desktop';
    return `${type} · ${os}`;
  }

  protected exportCsv(): void {
    const rows = this.data()?.items ?? [];
    const safeCell = (value: string): string => {
      const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
      return `"${text.replaceAll('"', '""')}"`;
    };
    const csv = [
      ['Username', 'Name', 'Login time (UTC)', 'IP address', 'Browser', 'Device', 'Result', 'Reason'],
      ...rows.map((row) => [row.username, row.displayName ?? '', row.occurredAtUtc,
        row.ipAddress ?? '', this.browserLabel(row), this.deviceLabel(row), row.outcome, row.reason ?? '']),
    ].map((cells) => cells.map((value) => safeCell(String(value))).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'tenant-login-history.csv';
    link.click();
    URL.revokeObjectURL(url);
  }
}
