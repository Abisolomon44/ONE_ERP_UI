import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { BaseButton } from '../../shared/base-button';
import { BaseDropdown, BaseSearch, DropdownOption } from '../../shared/base-controls';
import { BaseEmpty, BasePagination } from '../../shared/base-data';
import {
  NotificationItem,
  NotificationQuery,
  NotificationService,
  NotificationSummary,
  NotificationTypeInfo,
} from '../../core/services/notification.service';
import { PermissionService } from '../../core/services/permission.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-notifications',
  standalone: true,
  imports: [
    DatePipe,
    FormsModule,
    LucideAngularModule,
    BaseButton,
    BaseDropdown,
    BaseSearch,
    BaseEmpty,
    BasePagination,
  ],
  templateUrl: './notifications.html',
  styleUrl: './notifications.css',
})
export class NotificationsPage implements OnInit {
  private readonly service = inject(NotificationService);
  private readonly perms = inject(PermissionService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  protected readonly rows = signal<NotificationItem[]>([]);
  /** Total of the CURRENT filter, used for pagination. */
  protected readonly total = signal(0);
  protected readonly summary = signal<NotificationSummary>({ totalCount: 0, unreadCount: 0 });
  protected readonly types = signal<NotificationTypeInfo[]>([]);

  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);

  protected readonly page = signal(1);
  protected readonly size = signal(20);
  protected readonly unreadOnly = signal(false);

  protected readonly filters = {
    search: signal(''),
    notificationType: signal<string | number>(''),
    severity: signal<string | number>(''),
    sourceModule: signal<string | number>(''),
    fromUtc: signal<string | null>(null),
    toUtc: signal<string | null>(null),
    includeArchived: signal(false),
  };

  private applied: NotificationQuery = {};

  protected readonly canManage = computed(() => this.perms.has('notifications.manage'));
  protected readonly hasFilters = computed(
    () =>
      !!this.applied.notificationType ||
      !!this.applied.severity ||
      !!this.applied.sourceModule ||
      !!this.applied.search ||
      !!this.applied.fromUtc ||
      !!this.applied.toUtc ||
      this.applied.includeArchived === true,
  );

  protected readonly severityOptions: DropdownOption[] = [
    { value: 'Info', label: 'Info' },
    { value: 'Success', label: 'Success' },
    { value: 'Warning', label: 'Warning' },
    { value: 'Critical', label: 'Critical' },
  ];

  protected readonly moduleOptions: DropdownOption[] = [
    { value: 'SALES', label: 'Sales' },
    { value: 'PURCHASE', label: 'Purchase' },
    { value: 'INVENTORY', label: 'Inventory' },
    { value: 'SECURITY', label: 'Security' },
    { value: 'SYSTEM', label: 'System' },
  ];

  /** Type dropdown is server-driven so codes are never duplicated in the UI. */
  protected readonly typeOptions = computed<DropdownOption[]>(() =>
    this.types().map((t) => ({ value: t.notificationType, label: t.label })),
  );

  async ngOnInit(): Promise<void> {
    await Promise.all([this.loadTypes(), this.load()]);
  }

  private async loadTypes(): Promise<void> {
    try {
      this.types.set(await this.service.types());
    } catch {
      this.types.set([]);
    }
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);

    const query: NotificationQuery = {
      ...this.applied,
      page: this.page(),
      pageSize: this.size(),
      unreadOnly: this.unreadOnly(),
    };

    try {
      const [page, summary] = await Promise.all([
        this.service.list(query),
        this.service.summary(),
      ]);

      this.rows.set(page.items);
      this.total.set(page.totalCount);
      this.summary.set(summary);
      this.service.unreadCount.set(summary.unreadCount);
    } catch (e) {
      this.rows.set([]);
      this.total.set(0);
      this.error.set(this.errorMessage(e));
    } finally {
      this.loading.set(false);
    }
  }

  protected applyFilters(): void {
    const f = this.filters;

    if (f.fromUtc() && f.toUtc() && f.toUtc()! < f.fromUtc()!) {
      this.toast.error('Invalid range', '"To" date must not precede "From" date.');
      return;
    }

    this.applied = {
      search: f.search() || null,
      notificationType: f.notificationType() === '' ? null : String(f.notificationType()),
      severity: f.severity() === '' ? null : String(f.severity()),
      sourceModule: f.sourceModule() === '' ? null : String(f.sourceModule()),
      fromUtc: f.fromUtc() || null,
      toUtc: f.toUtc() || null,
      includeArchived: f.includeArchived(),
    };

    this.page.set(1);
    void this.load();
  }

  protected clearFilters(): void {
    const f = this.filters;
    f.search.set('');
    f.notificationType.set('');
    f.severity.set('');
    f.sourceModule.set('');
    f.fromUtc.set(null);
    f.toUtc.set(null);
    f.includeArchived.set(false);

    this.applied = {};
    this.page.set(1);
    void this.load();
  }

  protected showUnread(only: boolean): void {
    this.unreadOnly.set(only);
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

  protected goToPreferences(): void {
    void this.router.navigate(['/settings/notifications']);
  }

  protected async markRead(row: NotificationItem, event?: Event): Promise<void> {
    event?.stopPropagation();
    if (!this.canManage() || row.isRead) return;

    this.busy.set(true);
    try {
      await this.service.markRead(row.id);
      this.rows.update((list) =>
        list.map((item) => (item.id === row.id ? { ...item, isRead: true } : item)),
      );
      this.summary.update((s) => ({
        totalCount: s.totalCount,
        unreadCount: Math.max(0, s.unreadCount - 1),
      }));
      this.service.unreadCount.set(this.summary().unreadCount);
    } catch (e) {
      this.toast.error('Could not mark as read', this.errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  protected async markAllRead(): Promise<void> {
    if (!this.canManage()) return;

    this.busy.set(true);
    try {
      const updated = await this.service.markAllRead();
      this.toast.success('Inbox cleared', `${updated} notification(s) marked as read.`);
      await this.load();
    } catch (e) {
      this.toast.error('Could not mark all as read', this.errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  protected async archive(row: NotificationItem, event: Event): Promise<void> {
    event.stopPropagation();
    if (!this.canManage()) return;

    this.busy.set(true);
    try {
      await this.service.archive(row.id);
      this.rows.update((list) => list.filter((item) => item.id !== row.id));
      this.summary.update((s) => ({
        totalCount: Math.max(0, s.totalCount - 1),
        unreadCount: row.isRead ? s.unreadCount : Math.max(0, s.unreadCount - 1),
      }));
      this.service.unreadCount.set(this.summary().unreadCount);
      this.toast.success('Notification archived');
    } catch (e) {
      this.toast.error('Could not archive', this.errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  /** Opening a row marks it read (when allowed) and follows the deep link. */
  protected async openRow(row: NotificationItem): Promise<void> {
    await this.markRead(row);

    const link = this.linkFor(row);
    if (link) await this.router.navigate(link);
  }

  protected linkFor(row: NotificationItem): string[] | null {
    const id = row.entityId ?? '';

    switch (row.entityType) {
      case 'SalesInvoice':
        return id && this.perms.has('sales.view') ? ['/sales-view', id] : null;
      case 'Purchase':
        return id && this.perms.has('purchases.view') ? ['/purchase-view', id] : null;
      case 'PurchaseReturn':
        return id && this.perms.has('purchases.return.view') ? ['/purchase-returns', id] : null;
      case 'PurchaseOrder':
        return this.perms.has('purchases.view') ? ['/purchase-orders'] : null;
      case 'GoodsReceipt':
        return this.perms.has('purchases.view') ? ['/goods-receipts'] : null;
      case 'SalesReturn':
        return this.perms.has('sales.return.view') ? ['/sales-return'] : null;
      case 'Product':
        return this.perms.has('stock.view') ? ['/stock'] : null;
      case 'StockAdjustment':
      case 'StockTransfer':
      case 'StockCount':
      case 'StockOpening':
        return this.perms.has('stock.view') ? ['/inventory'] : null;
      case 'User':
        return ['/my-profile'];
      default:
        return null;
    }
  }

  protected severityTone(severity: string): string {
    switch ((severity || '').toLowerCase()) {
      case 'critical':
        return 'failed';
      case 'warning':
        return 'cancelled';
      case 'success':
        return 'success';
      default:
        return 'pending';
    }
  }

  protected typeLabel(type: string): string {
    return this.types().find((t) => t.notificationType === type)?.label ?? type;
  }

  private errorMessage(e: unknown): string {
    const body = (e as { error?: { message?: string } })?.error;
    return body?.message || (e as { message?: string })?.message || 'The request failed.';
  }
}
