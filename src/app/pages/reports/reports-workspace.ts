import { Component, inject, OnDestroy, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { FullViewService, FullViewToggle } from '../../shared/full-view';
import { ThemeService } from '../../core/services/theme.service';
import { PurchaseReportsWorkspace } from './purchase-reports/purchase-reports-workspace';
import { SalesReportsWorkspace } from './sales-reports/sales-reports-workspace';
import { REPORT_CATALOGUE_GROUPS } from './report-catalogue';

type ReportModule = 'sales' | 'purchase' | string;

@Component({
  selector: 'app-reports-workspace',
  standalone: true,
  imports: [LucideAngularModule, FullViewToggle, SalesReportsWorkspace, PurchaseReportsWorkspace],
  // Reports owns an isolated full-view state; toggling it cannot affect other workspaces.
  providers: [FullViewService],
  templateUrl: './reports-workspace.html',
  styleUrl: './reports-workspace.css',
})
export class ReportsWorkspace implements OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly fullView = inject(FullViewService);
  protected readonly theme = inject(ThemeService);

  protected readonly module = signal<ReportModule>('sales');
  protected readonly reportGroups = REPORT_CATALOGUE_GROUPS;
  protected readonly selectedCatalogueReport = signal('');

  constructor() {
    // Full view is opt-in on Reports; opening the route always starts in the
    // normal workspace, even if another screen left the shared state active.
    this.fullView.exit();

    this.route.queryParamMap.subscribe((params) => {
      const m = params.get('module');
      if (m && (m === 'sales' || m === 'purchase' || REPORT_CATALOGUE_GROUPS.some((group) => group.id === m))) {
        this.module.set(m);
        const group = REPORT_CATALOGUE_GROUPS.find((item) => item.id === m);
        if (group && !group.reports.includes(this.selectedCatalogueReport())) {
          this.selectedCatalogueReport.set(group.reports[0] ?? '');
        }
      }
    });
  }

  protected setModule(m: ReportModule): void {
    this.module.set(m);
    const group = REPORT_CATALOGUE_GROUPS.find((item) => item.id === m);
    if (group) this.selectedCatalogueReport.set(group.reports[0] ?? '');
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { module: m },
      queryParamsHandling: 'merge',
    });
  }

  protected selectCatalogueReport(report: string): void {
    this.selectedCatalogueReport.set(report);
  }

  protected activeCatalogueGroup() {
    return REPORT_CATALOGUE_GROUPS.find((group) => group.id === this.module());
  }

  ngOnDestroy(): void {
    this.fullView.exit();
  }
}
