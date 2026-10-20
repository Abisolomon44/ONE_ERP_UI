import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { DecimalPipe, SlicePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { timer, Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { SalesService, SalesInvoiceDto } from '../../core/services/sales.service';
import { ToastService } from '../../core/services/toast.service';
import { PermissionService } from '../../core/services/permission.service';
import { ThemeService } from '../../core/services/theme.service';
import { DocumentPrintService } from '../../core/services/document-print.service';

const PAGE_SIZE = 20;

/**
 * Sales Register — list, filter and act on sales invoices.
 * Server supports page/size/search (SalesRepository.GetPagedAsync searches
 * SalesInvoiceNo / CustomerNameSnapshot / Remarks). Date-range and status
 * filters are applied to the currently loaded server page client-side
 * until the backend exposes them; the UI keeps them first-class so the
 * server upgrade needs no screen change.
 */
@Component({
  selector: 'app-sales-register',
  standalone: true,
  imports: [FormsModule, DecimalPipe, SlicePipe, LucideAngularModule],
  templateUrl: './sales-register.html',
  styleUrl: './sales-register.css',
})
export class SalesRegisterPage implements OnInit, OnDestroy {
  private readonly svc = inject(SalesService);
  private readonly toast = inject(ToastService);
  private readonly perm = inject(PermissionService);
  private readonly router = inject(Router);
  private readonly docPrint = inject(DocumentPrintService);
  protected readonly theme = inject(ThemeService);

  // ---- state -------------------------------------------------------------
  protected readonly loading = signal(false);
  protected readonly loadError = signal('');
  protected readonly rows = signal<SalesInvoiceDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly pageNumber = signal(1);
  protected readonly pageSize = PAGE_SIZE;

  // ---- filters -----------------------------------------------------------
  protected search = '';
  protected dateFrom = '';
  protected dateTo = '';
  protected invoiceStatus = ''; // '' = all
  protected paymentStatus = ''; // '' | PAID | PARTIAL | UNPAID

  private readonly searchChanged = new Subject<void>();
  private readonly destroyed = new Subject<void>();

  // ---- row filter cache (applied to the loaded page) ----------------------
  protected readonly visibleRows = computed(() => {
    const from = this.dateFrom;
    const to = this.dateTo;
    const inv = this.invoiceStatus.toUpperCase();
    const pay = this.paymentStatus.toUpperCase();
    return this.rows().filter((r) => {
      if (from && r.invoiceDate.slice(0, 10) < from) return false;
      if (to && r.invoiceDate.slice(0, 10) > to) return false;
      if (inv && (r.invoiceStatus || '').toUpperCase() !== inv) return false;
      if (pay) {
        const st = this.paymentState(r);
        if (st !== pay) return false;
      }
      return true;
    });
  });

  // ---- permissions -------------------------------------------------------
  protected readonly canManage = computed(() => this.perm.has('sales.manage'));
  protected readonly canView = computed(() => this.perm.has('sales.view'));

  protected totalPages(): number {
    return Math.max(1, Math.ceil(this.totalCount() / this.pageSize));
  }

  protected firstEntry(): number {
    return (this.pageNumber() - 1) * this.pageSize + 1;
  }

  protected lastEntry(): number {
    return Math.min(this.firstEntry() - 1 + this.rows().length, this.totalCount());
  }

  async ngOnInit(): Promise<void> {
    // Debounced search (250 ms) — avoids an API call per keystroke.
    timer(0, 250)
      .pipe(takeUntil(this.destroyed))
      .subscribe(() => {
        if (this.pendingSearch) {
          this.pendingSearch = false;
          void this.load(1);
        }
      });
    await this.load(1);
  }

  ngOnDestroy(): void {
    this.destroyed.next();
    this.destroyed.complete();
  }

  private pendingSearch = false;
  protected onSearchInput(): void {
    this.pendingSearch = true;
  }

  protected clearFilters(): void {
    this.search = '';
    this.dateFrom = '';
    this.dateTo = '';
    this.invoiceStatus = '';
    this.paymentStatus = '';
    void this.load(1);
  }

  protected async load(page: number): Promise<void> {
    if (this.loading()) return;
    this.loading.set(true);
    this.loadError.set('');
    try {
      const p = await this.svc.getPaged(page, this.pageSize, this.search.trim());
      this.rows.set(p.items ?? []);
      this.totalCount.set(p.totalCount ?? 0);
      this.pageNumber.set(page);
      console.info('[Sales Register] invoices loaded', {
        page,
        pageSize: this.pageSize,
        totalCount: p.totalCount ?? 0,
        returnedCount: p.items?.length ?? 0,
      });
    } catch (e) {
      console.error('[Sales Register] failed to load invoices', {
        page,
        pageSize: this.pageSize,
        searchLength: this.search.trim().length,
        error: e,
      });
      this.loadError.set('Failed to load sales invoices.');
      this.rows.set([]);
      this.totalCount.set(0);
    } finally {
      this.loading.set(false);
    }
  }

  protected refresh(): void {
    void this.load(this.pageNumber());
  }

  protected goPage(page: number): void {
    if (page >= 1 && page <= this.totalPages() && page !== this.pageNumber()) {
      void this.load(page);
    }
  }

  // ---- navigation actions -------------------------------------------------

  protected newSale(): void {
    void this.router.navigate(['/sales-entry']);
  }

  protected view(id: number): void {
    if (!Number.isSafeInteger(id) || id <= 0) {
      this.toast.error('Cannot open invoice', 'The sales record has an invalid invoice ID. Refresh the register and try again.');
      return;
    }
    void this.router.navigate(['/sales-view', id]);
  }

  protected edit(id: number): void {
    if (!Number.isSafeInteger(id) || id <= 0) {
      this.toast.error('Cannot edit invoice', 'The sales record has an invalid invoice ID. Refresh the register and try again.');
      return;
    }
    void this.router.navigate(['/sales-entry'], { queryParams: { id } });
  }

  protected print(r: SalesInvoiceDto): void {
    void this.docPrint.openPreview(r.salesInvoiceId, r.companyId, true);
  }

  protected async cancel(r: SalesInvoiceDto): Promise<void> {
    if (!this.canManage()) return;
    const reason = window.prompt(`Cancel invoice ${r.salesInvoiceNo}? Cancellation reason:`);
    if (!reason?.trim()) return;
    try {
      await this.svc.cancel(r.salesInvoiceId, reason.trim());
      this.toast.success(`Invoice ${r.salesInvoiceNo} cancelled`);
      await this.load(this.pageNumber());
    } catch (e: unknown) {
      // interceptor toasts the server message
    }
  }

  protected async remove(r: SalesInvoiceDto): Promise<void> {
    if (!this.canManage()) return;
    if (
      !confirm(
        `Permanently delete invoice ${r.salesInvoiceNo} for ${r.customerNameSnapshot || r.customerId}? ` +
          'This cannot be undone.',
      )
    ) {
      return;
    }
    try {
      await this.svc.delete(r.salesInvoiceId);
      this.toast.success(`Invoice ${r.salesInvoiceNo} deleted`);
      await this.load(this.pageNumber());
    } catch (e: unknown) {
      // interceptor toasts the server message
    }
  }

  // ---- row eligibility (mirrors server rules) ------------------------------

  protected paymentState(r: SalesInvoiceDto): 'PAID' | 'PARTIAL' | 'UNPAID' {
    if (r.paidAmount >= r.grandTotal) return 'PAID';
    if (r.paidAmount > 0) return 'PARTIAL';
    return 'UNPAID';
  }

  protected canEditRow(r: SalesInvoiceDto): boolean {
    return !!this.canManage() && (r.invoiceStatus || '').toUpperCase() !== 'CANCELLED';
  }

  protected canCancelRow(r: SalesInvoiceDto): boolean {
    return (
      !!this.canManage() &&
      (r.invoiceStatus || '').toUpperCase() === 'POSTED' // repo: only posted invoices can cancel
    );
  }

  protected canDeleteRow(r: SalesInvoiceDto): boolean {
    return (
      !!this.canManage() &&
      (r.invoiceStatus || '').toUpperCase() !== 'POSTED' // repo: posted invoices cannot delete
    );
  }
}
