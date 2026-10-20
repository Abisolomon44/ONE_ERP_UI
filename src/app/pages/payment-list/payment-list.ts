import { Component, OnInit, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { DecimalPipe, SlicePipe } from '@angular/common';
import { LucideAngularModule } from 'lucide-angular';
import { PaymentService, PaymentDto, PaymentLookupsDto } from '../../core/services/master_service';
import { ToastService } from '../../core/services/toast.service';
import { PermissionService } from '../../core/services/permission.service';

@Component({
  selector: 'app-payment-list',
  standalone: true,
  imports: [FormsModule, DecimalPipe, SlicePipe, LucideAngularModule],
  templateUrl: './payment-list.html',
  styleUrl: './payment-list.css',
})
export class PaymentListPage implements OnInit {
  private readonly svc = inject(PaymentService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly perm = inject(PermissionService);

  protected readonly canManage = signal(false);
  protected readonly loading = signal(false);
  protected readonly rows = signal<PaymentDto[]>([]);
  protected readonly lookups = signal<PaymentLookupsDto | null>(null);
  protected readonly search = signal('');
  protected readonly page = signal(1);
  protected readonly pageSize = 25;
  protected readonly total = signal(0);
  protected dateFrom = '';
  protected dateTo = '';
  protected statusCode = '';

  async ngOnInit(): Promise<void> {
    this.canManage.set(this.perm.has('payments.manage'));
    if (this.canManage() || this.perm.has('payments.view')) {
      try { this.lookups.set(await this.svc.getLookups()); } catch { /* list still loads */ }
      await this.load();
    }
  }

  private async load(): Promise<void> {
    try {
      this.loading.set(true);
      const p = await this.svc.getPaged(this.page(), this.pageSize, this.search(), this.dateFrom, this.dateTo, this.statusCode);
      this.rows.set(p.items ?? []);
      this.total.set(p.totalCount ?? 0);
    } catch (e: any) {
      this.toast.error('Failed to load payments', e?.error?.message ?? e?.message ?? '');
    } finally {
      this.loading.set(false);
    }
  }

  protected applySearch(): void { this.page.set(1); void this.load(); }
  protected previousPage(): void { if (this.page() > 1) { this.page.update((p) => p - 1); void this.load(); } }
  protected nextPage(): void { if (this.page() * this.pageSize < this.total()) { this.page.update((p) => p + 1); void this.load(); } }
  protected typeName(id: number): string { return this.lookups()?.paymentTypes.find((x) => x.id === id)?.name ?? `Type #${id}`; }
  protected methodName(id: number): string { return this.lookups()?.paymentMethods.find((x) => x.id === id)?.name ?? `Method #${id}`; }
  protected statusLabel(p: PaymentDto): string { return p.statusName || p.statusCode || `Status #${p.statusID}`; }
  protected canEdit(p: PaymentDto): boolean { return this.canManage() && p.statusCode === 'DRAFT'; }

  protected edit(p: PaymentDto): void {
    this.router.navigate(['/payment-entry'], { queryParams: { id: p.paymentId } });
  }

  protected async remove(p: PaymentDto): Promise<void> {
    if (!confirm(`Delete payment ${p.paymentNo}?`)) return;
    try {
      await this.svc.delete(p.paymentId);
      this.toast.success('Payment deleted');
      await this.load();
    } catch (e: any) {
      this.toast.error('Failed to delete', e?.error?.message ?? e?.message ?? '');
    }
  }
}
