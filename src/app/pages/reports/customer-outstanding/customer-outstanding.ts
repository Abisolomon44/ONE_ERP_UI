import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DecimalPipe, SlicePipe } from '@angular/common';
import { SalesReportService, SalesReportResultDto } from '../../../core/services/sales-report.service';
import { PermissionService } from '../../../core/services/permission.service';
import { ToastService } from '../../../core/services/toast.service';

@Component({
  selector: 'app-customer-outstanding-report',
  standalone: true,
  imports: [FormsModule, DecimalPipe, SlicePipe],
  templateUrl: './customer-outstanding.html',
  styleUrls: ['./customer-outstanding.css', '../report-shared.css'],
})
export class CustomerOutstandingReport implements OnInit {
  private readonly reports = inject(SalesReportService);
  private readonly permissions = inject(PermissionService);
  private readonly toast = inject(ToastService);
  protected readonly canView = signal(false);
  protected readonly loading = signal(false);
  protected readonly result = signal<SalesReportResultDto | null>(null);
  protected customer = '';
  protected outstandingOnly = true;

  async ngOnInit(): Promise<void> {
    this.canView.set(this.permissions.has('sales.view'));
    if (this.canView()) await this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    try {
      this.result.set(await this.reports.run({ report: 'outstanding', size: 500, search: this.customer || null }));
    } catch (e: any) {
      this.toast.error('Failed to load customer outstanding', e?.error?.message ?? e?.message ?? '');
    } finally {
      this.loading.set(false);
    }
  }

  protected readonly rows = computed(() => (this.result()?.rows ?? []).filter((row) => {
    const balance = Number(row['balance'] ?? row['outstanding'] ?? 0);
    return !this.outstandingOnly || balance > 0.004;
  }));

  protected value(row: Record<string, unknown>, key: string): number { return Number(row[key] ?? 0); }
  protected dateValue(row: Record<string, unknown>, key: string): string {
    const value = row[key];
    return typeof value === 'string' ? value.slice(0, 10) : '';
  }
  protected sum(key: string): number { return this.rows().reduce((total, row) => total + Number(row[key] ?? 0), 0); }
}
