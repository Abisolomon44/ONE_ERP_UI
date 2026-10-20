import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';
import { BaseButton } from '../../shared/base-button';
import { BaseDropdown, BaseInput, BaseSearch, DropdownOption } from '../../shared/base-controls';
import { BaseEmpty, BasePagination, BasePill } from '../../shared/base-data';
import { BaseDialog } from '../../shared/base-feedback';
import {
  AuditActor,
  AuditLogDetail,
  AuditLogListItem,
  AuditLogQuery,
  AuditLogService,
  AuditLogSummary,
} from '../../core/services/audit-log.service';
import { PermissionService } from '../../core/services/permission.service';
import { ToastService } from '../../core/services/toast.service';

type SortKey =
  | 'occurredAtUtc'
  | 'actorDisplayName'
  | 'moduleCode'
  | 'actionCode'
  | 'entityType'
  | 'outcome';

@Component({
  selector: 'app-audit-logs',
  standalone: true,
  imports: [
    DatePipe,
    FormsModule,
    LucideAngularModule,
    BaseButton,
    BaseDropdown,
    BaseInput,
    BaseSearch,
    BaseEmpty,
    BasePagination,
    BasePill,
    BaseDialog,
  ],
  templateUrl: './audit-logs.html',
  styleUrl: './audit-logs.css',
})
export class AuditLogsPage {
  private readonly service = inject(AuditLogService);
  private readonly toast = inject(ToastService);
  protected readonly perms = inject(PermissionService);

  protected readonly rows = signal<AuditLogListItem[]>([]);
  protected readonly total = signal(0);
  protected readonly summary = signal<AuditLogSummary | null>(null);
  protected readonly actors = signal<AuditActor[]>([]);

  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly exporting = signal(false);

  protected readonly page = signal(1);
  protected readonly size = signal(25);
  protected readonly sortBy = signal<SortKey>('occurredAtUtc');
  protected readonly sortDirection = signal<'asc' | 'desc'>('desc');

  protected readonly detailOpen = signal(false);
  protected readonly detailLoading = signal(false);
  protected readonly detail = signal<AuditLogDetail | null>(null);
  protected readonly detailError = signal<string | null>(null);

  /** Draft filters: applied only when the user presses Apply. */
  protected readonly filters = {
    fromUtc: signal<string | null>(null),
    toUtc: signal<string | null>(null),
    search: signal(''),
    actorUserId: signal(''),
    moduleCode: signal<string | number>(''),
    actionCode: signal<string | number>(''),
    entityType: signal(''),
    entityId: signal(''),
    outcome: signal<string | number>(''),
    source: signal<string | number>(''),
    requestId: signal(''),
    companyId: signal(''),
    branchId: signal(''),
  };

  /** Filters as last applied, used for every query including export. */
  private applied: AuditLogQuery = {};

  protected readonly canExport = computed(() => this.perms.has('audit.export'));

  protected readonly moduleOptions: DropdownOption[] = [
    { value: 'SECURITY', label: 'Security' },
    { value: 'ADMIN', label: 'Administration' },
    { value: 'CATALOG', label: 'Product & Billing' },
    { value: 'SALES', label: 'Sales' },
    { value: 'PURCHASE', label: 'Purchase' },
    { value: 'INVENTORY', label: 'Inventory' },
    { value: 'PAYMENTS', label: 'Payments' },
  ];

  protected readonly actionOptions: DropdownOption[] = [
    'Login',
    'LoginFailed',
    'Logout',
    'Create',
    'Update',
    'Delete',
    'Post',
    'Cancel',
    'Export',
    'ResetPassword',
    'UpdatePermissions',
  ].map((a) => ({ value: a, label: a }));

  protected readonly outcomeOptions: DropdownOption[] = [
    { value: 'Success', label: 'Success' },
    { value: 'Failure', label: 'Failure' },
  ];

  protected readonly sourceOptions: DropdownOption[] = [
    { value: 'UI', label: 'UI' },
    { value: 'API', label: 'API' },
    { value: 'Job', label: 'Job' },
    { value: 'Integration', label: 'Integration' },
  ];

  protected readonly actorOptions = computed<DropdownOption[]>(() =>
    this.actors().map((a) => ({
      value: a.id,
      label: a.name ? `${a.name} (${a.eventCount})` : `User ${a.id} (${a.eventCount})`,
    })),
  );

  constructor() {
    void this.bootstrap();
  }

  // ---------------------------------------------------------------- loading

  private async bootstrap(): Promise<void> {
    await Promise.all([this.loadActors(), this.load()]);
  }

  private async loadActors(): Promise<void> {
    try {
      this.actors.set(await this.service.actors());
    } catch {
      // Actor filter simply stays empty; the list still works.
      this.actors.set([]);
    }
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);

    const query: AuditLogQuery = {
      ...this.applied,
      page: this.page(),
      pageSize: this.size(),
      sortBy: this.sortBy(),
      sortDirection: this.sortDirection(),
    };

    try {
      const [page, summary] = await Promise.all([
        this.service.list(query),
        this.service.summary(query),
      ]);
      this.rows.set(page.items);
      this.total.set(page.totalCount);
      this.summary.set(summary);
    } catch (e) {
      this.rows.set([]);
      this.total.set(0);
      this.summary.set(null);
      this.error.set(this.errorMessage(e));
    } finally {
      this.loading.set(false);
    }
  }

  // ---------------------------------------------------------------- filters

  protected applyFilters(): void {
    const f = this.filters;

    if (f.fromUtc() && f.toUtc() && f.toUtc()! < f.fromUtc()!) {
      this.toast.error('Invalid range', '"To" date must not precede "From" date.');
      return;
    }

    this.applied = {
      fromUtc: f.fromUtc() || null,
      toUtc: f.toUtc() || null,
      search: f.search() || null,
      actorUserId: f.actorUserId() === '' ? null : Number(f.actorUserId()),
      moduleCode: f.moduleCode() === '' ? null : String(f.moduleCode()),
      actionCode: f.actionCode() === '' ? null : String(f.actionCode()),
      entityType: f.entityType() || null,
      entityId: f.entityId() || null,
      outcome: f.outcome() === '' ? null : String(f.outcome()),
      source: f.source() === '' ? null : String(f.source()),
      requestId: f.requestId() || null,
      companyId: f.companyId() === '' ? null : Number(f.companyId()),
      branchId: f.branchId() === '' ? null : Number(f.branchId()),
    };

    this.page.set(1);
    void this.load();
  }

  protected clearFilters(): void {
    const f = this.filters;
    f.fromUtc.set(null);
    f.toUtc.set(null);
    f.search.set('');
    f.actorUserId.set('');
    f.moduleCode.set('');
    f.actionCode.set('');
    f.entityType.set('');
    f.entityId.set('');
    f.outcome.set('');
    f.source.set('');
    f.requestId.set('');
    f.companyId.set('');
    f.branchId.set('');

    this.applied = {};
    this.page.set(1);
    void this.load();
  }

  protected changePage(page: number): void {
    this.page.set(page);
    void this.load();
  }

  protected changeSize(size: number): void {
    this.size.set(Number(size));
    this.page.set(1);
    void this.load();
  }

  protected sort(key: SortKey): void {
    if (this.sortBy() === key) {
      this.sortDirection.set(this.sortDirection() === 'asc' ? 'desc' : 'asc');
    } else {
      this.sortBy.set(key);
      this.sortDirection.set(key === 'occurredAtUtc' ? 'desc' : 'asc');
    }
    this.page.set(1);
    void this.load();
  }

  protected sortIcon(key: SortKey): string {
    if (this.sortBy() !== key) return 'chevrons-up-down';
    return this.sortDirection() === 'asc' ? 'chevron-up' : 'chevron-down';
  }

  // ---------------------------------------------------------------- details

  protected async openDetails(row: AuditLogListItem): Promise<void> {
    this.detailOpen.set(true);
    this.detail.set(null);
    this.detailError.set(null);
    this.detailLoading.set(true);

    try {
      this.detail.set(await this.service.detail(row.id));
    } catch (e) {
      this.detailError.set(this.errorMessage(e));
    } finally {
      this.detailLoading.set(false);
    }
  }

  protected closeDetails(): void {
    this.detailOpen.set(false);
  }

  protected async copyId(id: number): Promise<void> {
    try {
      await navigator.clipboard.writeText(String(id));
      this.toast.success('Copied', `Event ${id} copied to clipboard.`);
    } catch {
      this.toast.error('Copy failed', 'Clipboard access was denied.');
    }
  }

  // ---------------------------------------------------------------- export

  protected async exportCsv(): Promise<void> {
    if (this.exporting()) return;
    this.exporting.set(true);

    try {
      const blob = await this.service.exportCsv({
        ...this.applied,
        sortBy: this.sortBy(),
        sortDirection: this.sortDirection(),
      });

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `audit-log-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '')}.csv`;
      link.click();
      URL.revokeObjectURL(url);

      this.toast.success('Export ready', 'The filtered audit events were downloaded.');
    } catch (e) {
      this.toast.error('Export failed', this.errorMessage(e));
    } finally {
      this.exporting.set(false);
    }
  }

  // ---------------------------------------------------------------- helpers

  /// <summary>BasePill maps "failed" to the danger tone.</summary>
  protected outcomeTone(outcome: string): string {
    return outcome?.toLowerCase() === 'failure' ? 'failed' : 'success';
  }

  protected displayActor(row: AuditLogListItem): string {
    return row.actorDisplayName || (row.actorUserId ? `User ${row.actorUserId}` : 'System');
  }

  private errorMessage(e: unknown): string {
    const body = (e as { error?: { message?: string } })?.error;
    return body?.message || (e as { message?: string })?.message || 'The request failed.';
  }
}
