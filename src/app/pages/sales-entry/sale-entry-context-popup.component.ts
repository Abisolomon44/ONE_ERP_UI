import { Component, OnInit, inject, signal, Output, EventEmitter, Input, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';
import { SaleEntryContextService, SaleEntryContextResponse, SaleEntryContextValidateRequest, SaleEntryContextValidateResponse } from '../../core/services/sale-entry-context.service';
import { ToastService } from '../../core/services/toast.service';
import { PosService, CounterOperatorAssignmentDto } from '../../core/services/pos_service';

@Component({
  selector: 'app-sale-entry-context-popup',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  templateUrl: './sale-entry-context-popup.component.html',
  styleUrl: './sale-entry-context-popup.component.scss',
})
export class SaleEntryContextPopupComponent implements OnInit {
  private readonly contextSvc = inject(SaleEntryContextService);
  private readonly toast = inject(ToastService);
  private readonly pos = inject(PosService);

  @Output() close = new EventEmitter<void>();
  @Output() continue = new EventEmitter<{ contextToken: string; context: SaleEntryContextResponse }>();
  @Input() requiredContext = false;
  @Input() requireWarehouse = false;
  @Input() contextTitle = 'Sale Entry';
  @Input() contextSubtitle = 'Confirm your billing context before creating the invoice';

  protected readonly loading = signal(false);
  protected readonly validating = signal(false);
  protected readonly context = signal<SaleEntryContextResponse | null>(null);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly assignments = signal<CounterOperatorAssignmentDto[]>([]);
  protected readonly selectedAssignmentId = signal<number | null>(null);
  protected selectedWarehouseId: number | null = null;
  protected readonly selectionRequired = signal(false);
  private loadGeneration = 0;

  protected selectedCompanyId: number | null = null;
  protected selectedBranchId: number | null = null;
  protected selectedStoreId: number | null = null;

  ngOnInit(): void {
    this.loadContext();
  }

  private async loadContext(): Promise<void> {
    const generation = ++this.loadGeneration;
    this.loading.set(true);
    this.errorMessage.set(null);
    try {
      const [ctx, assignments] = await Promise.all([this.contextSvc.getContext(), this.pos.myCounterAssignments()]);
      if (generation !== this.loadGeneration) return;
      const validAssignments = (assignments ?? []).filter((a) => a.isActive && !a.isDeleted && a.assignmentId > 0 && a.counterId > 0 && a.operatorId > 0);
      this.assignments.set(validAssignments);
      this.context.set(ctx);
      if (!validAssignments.length) {
        this.selectedAssignmentId.set(null);
        this.selectionRequired.set(true);
        this.errorMessage.set('No active counter assignment is configured for your operator. Contact an administrator to assign a counter.');
      } else if (validAssignments.length === 1) {
        await this.selectAssignment(validAssignments[0].assignmentId);
      } else {
        this.selectedCompanyId = null;
        this.selectedBranchId = null;
        this.selectedStoreId = null;
        this.selectionRequired.set(true);
      }
    } catch (err: any) {
      const msg = err?.error?.message ?? err?.message ?? 'Failed to load sale entry context';
      this.errorMessage.set(msg);
      this.toast.error(msg);
    } finally {
      this.loading.set(false);
    }
  }

  protected async selectAssignment(assignmentId: number | null): Promise<void> {
    this.selectedAssignmentId.set(assignmentId);
    this.selectionRequired.set(false);
    this.context.set(null);
    if (!assignmentId) { this.selectionRequired.set(true); return; }
    const assignment = this.assignments().find((item) => item.assignmentId === assignmentId);
    if (!assignment) { this.selectionRequired.set(true); this.errorMessage.set('Select one of your active counter assignments.'); return; }
    const generation = ++this.loadGeneration;
    this.loading.set(true);
    this.errorMessage.set(null);
    try {
      const ctx = await this.contextSvc.getContext(assignment.companyId, assignment.branchId ?? undefined, assignment.storeId, assignment.counterId);
      if (generation !== this.loadGeneration) return;
      this.context.set(ctx);
      this.selectedCompanyId = ctx.company?.id ?? assignment.companyId;
      this.selectedBranchId = ctx.branch?.id ?? assignment.branchId ?? null;
      this.selectedStoreId = ctx.store?.id ?? assignment.storeId;
      this.selectedWarehouseId = ctx.warehouses?.find((warehouse) => warehouse.companyId === assignment.companyId &&
        (warehouse.branchId == null || warehouse.branchId === ctx.branch?.id) && warehouse.isDefault)?.id ??
        ctx.warehouses?.find((warehouse) => warehouse.companyId === assignment.companyId &&
          (warehouse.branchId == null || warehouse.branchId === ctx.branch?.id))?.id ?? null;
      if (!ctx.counter || ctx.counter.assignmentId !== assignment.assignmentId) {
        this.errorMessage.set('The selected assignment is no longer valid for this operator. Refresh and choose an active assignment.');
      }
    } catch (err: any) {
      if (generation !== this.loadGeneration) return;
      this.errorMessage.set(err?.error?.message ?? err?.message ?? 'Failed to load the selected counter context');
    } finally {
      if (generation === this.loadGeneration) this.loading.set(false);
    }
  }

  protected retryLoad(): void {
    void this.loadContext();
  }

  protected assignmentLabel(assignment: CounterOperatorAssignmentDto): string {
    const branch = assignment.branchId ? ` · Branch ${assignment.branchId}` : '';
    return `${assignment.counterName || assignment.counterCode || `Counter ${assignment.counterId}`} · ${assignment.storeName || `Store ${assignment.storeId}`}${branch} · ${assignment.isPrimary ? 'Primary' : 'Assigned'}`;
  }

  protected availableAssignments(): CounterOperatorAssignmentDto[] {
    return this.assignments().filter((assignment) =>
      (!this.selectedCompanyId || assignment.companyId === this.selectedCompanyId) &&
      (!this.selectedBranchId || !assignment.branchId || assignment.branchId === this.selectedBranchId) &&
      (!this.selectedStoreId || assignment.storeId === this.selectedStoreId));
  }

  protected get contextReady(): boolean {
    const ctx = this.context();
    return !!ctx?.isValid && !!ctx.company && !!ctx.branch && !!ctx.store && !!ctx.counter &&
      ctx.counter.assignmentId === this.selectedAssignmentId() && !!ctx.operator &&
      !!ctx.posSession && (ctx.posSession.status === 'OPEN' || ctx.posSession.status === 1) &&
      (!this.requireWarehouse || !!ctx.warehouses?.some((warehouse) => warehouse.id === this.selectedWarehouseId));
  }

  @HostListener('document:keydown.escape', ['$event'])
  protected onEscape(event: Event): void {
    if (this.requiredContext) { event.preventDefault(); event.stopPropagation(); return; }
    this.onCancel();
  }

  protected async onCompanyChange(): Promise<void> {
    this.selectedBranchId = null;
    this.selectedStoreId = null;
    this.selectedWarehouseId = null;
    this.selectedAssignmentId.set(null);
    this.context.set(null);
    await this.refreshContext();
  }

  protected async onBranchChange(): Promise<void> {
    if (!this.selectedBranchId) {
      this.selectedStoreId = null;
      return;
    }
    this.selectedStoreId = null;
    this.selectedWarehouseId = null;
    this.selectedAssignmentId.set(null);
    this.context.set(null);
    await this.refreshContext();
  }

  protected async onStoreChange(): Promise<void> {
    this.selectedAssignmentId.set(null);
    await this.refreshContext();
  }

  protected async refreshContext(): Promise<void> {
    const generation = ++this.loadGeneration;
    if (!this.selectedCompanyId) { this.context.set(null); return; }
    this.loading.set(true);
    this.errorMessage.set(null);
    try {
      const ctx = await this.contextSvc.getContext(
        this.selectedCompanyId ?? undefined,
        this.selectedBranchId ?? undefined,
        this.selectedStoreId ?? undefined
      );
      if (generation !== this.loadGeneration) return;
      this.context.set(ctx);
    } catch (err: any) {
      if (generation !== this.loadGeneration) return;
      const msg = err?.error?.message ?? err?.message ?? 'Failed to refresh context';
      this.errorMessage.set(msg);
      this.toast.error(msg);
    } finally {
      if (generation === this.loadGeneration) this.loading.set(false);
    }
  }

  protected async onContinue(): Promise<void> {
    const ctx = this.context();
    if (!ctx || this.validating()) return;

    if (!this.selectedCompanyId || !this.selectedBranchId || !this.selectedStoreId || !this.selectedAssignmentId()) {
      this.toast.error('Please select Company, Branch, and Store');
      return;
    }
    if (this.requireWarehouse && !this.selectedWarehouseId) {
      this.toast.error('Select an active warehouse for this branch');
      return;
    }
    if (!ctx.counter || ctx.counter.assignmentId !== this.selectedAssignmentId()) {
      this.toast.error('No default counter assigned. Please contact administrator.');
      return;
    }
    if (!ctx.operator) {
      this.toast.error('Operator not found. Please contact administrator.');
      return;
    }
    if (!ctx.posSession || (ctx.posSession.status !== 'OPEN' && ctx.posSession.status !== 1)) {
      this.toast.error('No active POS session. Please open a POS session first.');
      return;
    }

    this.validating.set(true);
    try {
      const request: SaleEntryContextValidateRequest = {
        companyId: this.selectedCompanyId!,
        branchId: this.selectedBranchId!,
        storeId: this.selectedStoreId!,
        counterId: ctx.counter.id,
        operatorId: ctx.operator.id,
        posSessionId: ctx.posSession.id,
        assignmentId: ctx.counter.assignmentId,
      warehouseId: this.selectedWarehouseId,
      };

      const response = await this.contextSvc.validateContext(request);

      if (response.isValid && response.contextToken?.trim()) {
        const validatedContext = { ...ctx, selectedWarehouseId: this.selectedWarehouseId };
        this.contextSvc.cacheValidatedContext(request, validatedContext, response.contextToken);
        this.continue.emit({ contextToken: response.contextToken!, context: validatedContext });
      } else {
        const message = response.message || 'The server did not return a valid context token.';
        this.errorMessage.set(message);
        this.toast.error(message);
      }
    } catch (err: any) {
      const msg = err?.error?.message ?? err?.message ?? 'Validation failed';
      this.errorMessage.set(msg);
      this.toast.error(msg);
    } finally {
      this.validating.set(false);
    }
  }

  protected onCancel(): void {
    if (this.validating()) return;
    this.close.emit();
  }

  protected getStatusBadgeClass(status: string | number): string {
    switch (String(status ?? '').toUpperCase()) {
      case 'OPEN': case '1':
        return 'badge-open';
      case 'CLOSED': case '2':
        return 'badge-closed';
      case 'SUSPENDED': case '3':
        return 'badge-suspended';
      default:
        return 'badge-unknown';
    }
  }

  protected getStatusText(status: string | number): string {
    switch (String(status ?? '').toUpperCase()) {
      case 'OPEN': case '1':
        return 'OPEN';
      case 'CLOSED': case '2':
        return 'CLOSED';
      case 'SUSPENDED': case '3':
        return 'SUSPENDED';
      default:
        return String(status || 'UNKNOWN');
    }
  }

  protected formatDateTime(dateStr: string | undefined): string {
    if (!dateStr) return '-';
    const date = new Date(dateStr);
    return date.toLocaleString('en-GB', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).replace(',', '');
  }

  protected formatCurrency(amount: number): string {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 2,
    }).format(amount);
  }
}
