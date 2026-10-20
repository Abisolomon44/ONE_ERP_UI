import { DatePipe } from '@angular/common';
import { Component, HostListener, OnDestroy, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { NotificationItem, NotificationService } from '../core/services/notification.service';
import { PermissionService } from '../core/services/permission.service';
import { ToastService } from '../core/services/toast.service';

/** Recent-notification dropdown shown in the authenticated application header. */
@Component({
  selector: 'app-notification-bell',
  standalone: true,
  imports: [DatePipe, RouterLink, LucideAngularModule],
  templateUrl: './notification-bell.html',
  styleUrl: './notification-bell.css',
})
export class NotificationBell implements OnDestroy {
  private readonly service = inject(NotificationService);
  private readonly perms = inject(PermissionService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  private readonly pollHandle = setInterval(() => {
    if (this.perms.has('notifications.view')) void this.service.refreshUnread();
  }, 60_000);

  protected readonly open = signal(false);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly items = signal<NotificationItem[]>([]);
  protected readonly unread = this.service.unreadCount;

  /** The badge is meaningless without the permission to open the inbox. */
  protected readonly visible = computed(() => this.perms.has('notifications.view'));
  protected readonly canManage = computed(() => this.perms.has('notifications.manage'));
  protected readonly badgeLabel = computed(() => (this.unread() > 99 ? '99+' : String(this.unread())));

  constructor() {
    if (this.perms.has('notifications.view')) void this.service.refreshUnread();
  }

  ngOnDestroy(): void {
    clearInterval(this.pollHandle);
  }

  @HostListener('document:click')
  protected closeOnOutsideClick(): void {
    if (this.open()) this.open.set(false);
  }

  protected async toggle(event: MouseEvent): Promise<void> {
    event.stopPropagation();
    const next = !this.open();
    this.open.set(next);

    if (next) await this.load();
    else await this.service.refreshUnread();
  }

  protected stop(event: Event): void {
    event.stopPropagation();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);

    try {
      const page = await this.service.list({ page: 1, pageSize: 6 });
      this.items.set(page.items);
      // The badge is always the server-side count, never the visible page.
      await this.service.refreshUnread();
    } catch (e) {
      this.items.set([]);
      this.error.set(this.errorMessage(e));
    } finally {
      this.loading.set(false);
    }
  }

  protected async markAllRead(event: Event): Promise<void> {
    event.stopPropagation();
    if (!this.canManage()) return;

    try {
      const updated = await this.service.markAllRead();
      this.items.update((list) => list.map((item) => ({ ...item, isRead: true })));
      this.service.unreadCount.set(0);
      this.toast.success('Inbox cleared', `${updated} notification(s) marked as read.`);
    } catch (e) {
      this.toast.error('Could not mark as read', this.errorMessage(e));
    }
  }

  protected async openItem(item: NotificationItem, event: MouseEvent): Promise<void> {
    event.stopPropagation();

    if (this.canManage() && !item.isRead) {
      try {
        await this.service.markRead(item.id);
        this.items.update((list) =>
          list.map((n) => (n.id === item.id ? { ...n, isRead: true } : n)),
        );
        this.service.unreadCount.set(Math.max(0, this.unread() - 1));
      } catch {
        // Navigation still proceeds; the row simply stays unread.
      }
    }

    const link = this.linkFor(item);
    if (!link) return;

    this.open.set(false);
    await this.router.navigate(link);
  }

  /**
   * Deep link to the related record, only when the user may view that module
   * and a route actually exists for the record type.
   */
  protected linkFor(item: NotificationItem): string[] | null {
    const id = item.entityId ?? '';

    switch (item.entityType) {
      case 'SalesInvoice':
        return id && this.perms.has('sales.view') ? ['/sales-view', id] : null;
      case 'Purchase':
        return id && this.perms.has('purchases.view') ? ['/purchase-view', id] : null;
      case 'PurchaseReturn':
        return id && this.perms.has('purchases.return.view')
          ? ['/purchase-returns', id]
          : null;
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

  private errorMessage(e: unknown): string {
    const body = (e as { error?: { message?: string } })?.error;
    return body?.message || (e as { message?: string })?.message || 'The request failed.';
  }
}
