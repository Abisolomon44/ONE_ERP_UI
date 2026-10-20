import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';
import {
  SalesService,
  SalesInvoiceDto,
  PaymentAllocationDto,
  StockTransactionDto,
} from '../../core/services/sales.service';
import { ToastService } from '../../core/services/toast.service';
import { PermissionService } from '../../core/services/permission.service';
import { ThemeService } from '../../core/services/theme.service';
import { DocumentPrintService } from '../../core/services/document-print.service';
import { NavigationStoreService } from '../../core/services/navigation-store.service';

/**
 * Sales View — read-only invoice details.
 * Route: /sales-view/:id (also aliased from /sales-edit/:id until a dedicated
 * edit page replaces the alias; the entry-screen hand-off uses SalesEntry itself).
 */
@Component({
  selector: 'app-sales-view',
  standalone: true,
  imports: [FormsModule, CurrencyPipe, DatePipe, DecimalPipe, LucideAngularModule, RouterLink],
  templateUrl: './sales-view.html',
  styleUrl: './sales-view.css',
})
export class SalesViewPage implements OnInit {
  private readonly svc = inject(SalesService);
  private readonly toast = inject(ToastService);
  private readonly perm = inject(PermissionService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly docPrint = inject(DocumentPrintService);
  private readonly navStore = inject(NavigationStoreService);
  protected readonly theme = inject(ThemeService);

  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly invoice = signal<SalesInvoiceDto | null>(null);
  protected readonly payments = signal<PaymentAllocationDto[]>([]);
  protected readonly stock = signal<StockTransactionDto[]>([]);

  protected invoiceId = 0;
  protected cancelReason = '';
  protected showCancelDialog = false;
  protected cancelling = false;
  protected deleting = false;

  protected readonly canManage = computed(() => this.perm.has('sales.manage'));
  protected readonly invoiceStatus = computed(() => (this.invoice()?.invoiceStatus || '').toUpperCase());
  protected readonly isCancelled = computed(() => this.invoiceStatus() === 'CANCELLED');
  protected readonly isPosted = computed(() => this.invoiceStatus() === 'POSTED');

  protected totalTax(): number {
    const i = this.invoice();
    if (!i) return 0;
    return i.totalCGSTAmount + i.totalSGSTAmount + i.totalIGSTAmount + i.totalCESSAmount;
  }

  async ngOnInit(): Promise<void> {
    this.invoiceId = Number(this.route.snapshot.paramMap.get('id'));
    if (!Number.isInteger(this.invoiceId) || this.invoiceId <= 0) {
      this.loadError.set('A valid invoice ID is required.');
      this.loading.set(false);
      return;
    }
    await this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set('');
    try {
      const [inv, pays, stoks] = await Promise.all([
        this.svc.getById(this.invoiceId),
        this.svc.getPayments(this.invoiceId).catch(() => [] as PaymentAllocationDto[]),
        this.svc.getStock(this.invoiceId).catch(() => [] as StockTransactionDto[]),
      ]);
      this.invoice.set(inv);
      this.payments.set(pays ?? []);
      this.stock.set(stoks ?? []);
    } catch (e: unknown) {
      this.loadError.set('Failed to load this invoice.');
    } finally {
      this.loading.set(false);
    }
  }

  protected backToSalesWorkspace(): void {
    void this.navigateToSalesWorkspace();
  }

  private async navigateToSalesWorkspace(): Promise<void> {
    try {
      const nav = await this.navStore.ensureLoaded();
      const workspace = (nav.workspaces ?? []).find((w) =>
        (w.domains ?? []).some((d) =>
          (d.modules ?? []).some((m) =>
            (m.subModules ?? []).some((sm) =>
              (sm.screens ?? []).some((s) => s.routeUrl?.split('?')[0].replace(/\/$/, '') === '/sales'),
            ),
          ),
        ),
      );
      if (workspace) {
        await this.router.navigate(['/workspace', workspace.id]);
        return;
      }
    } catch {
      // Fall back to the dashboard if the authorized navigation tree is unavailable.
    }
    await this.router.navigate(['/dashboard']);
  }

  protected edit(): void {
    if (!this.invoice() || this.isCancelled()) return;
    void this.router.navigate(['/sales-entry'], { queryParams: { id: this.invoiceId } });
  }

  protected async print(): Promise<void> {
    const inv = this.invoice();
    if (!inv) return;
    await this.docPrint.openPreview(inv.salesInvoiceId, inv.companyId, true);
  }

  protected openCancel(): void {
    if (!this.isPosted()) return; // server allows only POSTED → CANCELLED
    this.cancelReason = '';
    this.showCancelDialog = true;
  }

  protected closeCancel(): void {
    this.showCancelDialog = false;
  }

  protected async confirmCancel(): Promise<void> {
    if (this.cancelling || !this.cancelReason.trim()) return;
    this.cancelling = true;
    try {
      await this.svc.cancel(this.invoiceId, this.cancelReason.trim());
      this.toast.success('Invoice cancelled');
      this.showCancelDialog = false;
      await this.load();
    } catch {
      // interceptor toasts the server error
    } finally {
      this.cancelling = false;
    }
  }

  protected async remove(): Promise<void> {
    const inv = this.invoice();
    if (!inv || this.deleting) return;
    if (
      !confirm(
        `Permanently delete invoice ${inv.salesInvoiceNo}? ` +
          'Posted invoices cannot be deleted — cancel them instead. This cannot be undone.',
      )
    ) {
      return;
    }
    this.deleting = true;
    try {
      await this.svc.delete(this.invoiceId);
      this.toast.success(`Invoice ${inv.salesInvoiceNo} deleted`);
      void this.navigateToSalesWorkspace();
    } catch {
      // interceptor toasts the server error (e.g. posted invoices cannot be deleted)
    } finally {
      this.deleting = false;
    }
  }

  protected paymentState(): 'PAID' | 'PARTIAL' | 'UNPAID' {
    const i = this.invoice();
    if (!i) return 'UNPAID';
    if (i.paidAmount >= i.grandTotal) return 'PAID';
    if (i.paidAmount > 0) return 'PARTIAL';
    return 'UNPAID';
  }

  protected stockProductLabel(productId: number): string {
    const item = this.invoice()?.items?.find((line) => line.productId === productId);
    return item?.productNameSnapshot || `Product ${productId}`;
  }
}
