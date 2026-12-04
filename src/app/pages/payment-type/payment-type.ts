import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { LucideAngularModule } from 'lucide-angular';
import {
  PaymentTypeService,
  PaymentTypeDto,
  CreatePaymentTypeRequest,
  UpdatePaymentTypeRequest,
} from '../../core/services/master_service';
import { ToastService } from '../../core/services/toast.service';
import { PermissionService } from '../../core/services/permission.service';
import { BaseSearch } from '../../shared/base-controls';
import { BaseButton } from '../../shared/base-button';
import { BaseDialog } from '../../shared/base-feedback';
import { BaseInput } from '../../shared/base-controls';
import { BaseEmpty, BasePill } from '../../shared/base-data';
import { BasePermission } from '../../shared/base-permission';

@Component({
  selector: 'app-payment-type',
  standalone: true,
  imports: [LucideAngularModule, BaseSearch, BaseButton, BaseDialog, BaseInput, BaseEmpty, BasePill, BasePermission],
  templateUrl: './payment-type.html',
  styleUrl: './payment-type.css',
})
export class PaymentTypePage implements OnInit {
  private readonly svc = inject(PaymentTypeService);
  private readonly toast = inject(ToastService);
  private readonly perm = inject(PermissionService);

  protected readonly canView = signal(false);
  protected readonly canManage = signal(false);
  protected readonly loading = signal(false);
  protected readonly rows = signal<PaymentTypeDto[]>([]);
  protected readonly dialogOpen = signal(false);
  protected readonly editing = signal<PaymentTypeDto | null>(null);
  protected readonly search = signal('');
  protected readonly form = {
    code: signal(''), name: signal(''), displayOrder: signal('0'), isActive: signal(true),
  };
  protected readonly filtered = computed(() => {
    const term = this.search().trim().toLowerCase();
    return this.rows().filter((row) => !term || `${row.code} ${row.name}`.toLowerCase().includes(term));
  });

  async ngOnInit(): Promise<void> {
    this.canView.set(this.perm.has('payment-types.view'));
    this.canManage.set(this.perm.has('payment-types.manage'));
    if (this.canView()) await this.load();
  }

  private async load(): Promise<void> {
    try {
      this.loading.set(true);
      this.rows.set(await this.svc.getAll(true));
    } catch (e: any) {
      this.toast.error('Failed to load payment types', e?.error?.message ?? e?.message ?? '');
    } finally {
      this.loading.set(false);
    }
  }

  protected openCreate(): void {
    this.editing.set(null);
    this.form.code.set(''); this.form.name.set(''); this.form.displayOrder.set('0'); this.form.isActive.set(true);
    this.dialogOpen.set(true);
  }

  protected openEdit(r: PaymentTypeDto): void {
    this.editing.set(r);
    this.form.code.set(r.code); this.form.name.set(r.name); this.form.displayOrder.set(String(r.displayOrder)); this.form.isActive.set(r.isActive);
    this.dialogOpen.set(true);
  }

  protected async save(): Promise<void> {
    try {
      const displayOrder = Number(this.form.displayOrder());
      const f = { code: this.form.code(), name: this.form.name(), displayOrder, isActive: this.form.isActive() };
      if (!f.code.trim() || f.code.trim().length > 30 || !f.name.trim() || f.name.trim().length > 100 ||
          !Number.isInteger(f.displayOrder) || f.displayOrder < 0) {
        this.toast.error('Enter a code (max 30), name (max 100), and a non-negative whole display order');
        return;
      }
      if (this.editing()) {
        const req: UpdatePaymentTypeRequest = {
          code: f.code.trim(),
          name: f.name.trim(),
          displayOrder: f.displayOrder,
          isActive: f.isActive,
        };
        await this.svc.update(this.editing()!.paymentTypeId, req);
      } else {
        const req: CreatePaymentTypeRequest = {
          code: f.code.trim(),
          name: f.name.trim(),
          displayOrder: f.displayOrder,
          isActive: f.isActive,
        };
        await this.svc.create(req);
      }
      this.toast.success('Payment type saved');
      this.dialogOpen.set(false);
      await this.load();
    } catch (e: any) {
      this.toast.error('Failed to save', e?.error?.message ?? e?.message ?? '');
    }
  }

  protected async remove(r: PaymentTypeDto): Promise<void> {
    if (!confirm(`Delete payment type "${r.name}"?`)) return;
    try {
      await this.svc.delete(r.paymentTypeId);
      this.toast.success('Payment type deleted');
      await this.load();
    } catch (e: any) {
      this.toast.error('Failed to delete', e?.error?.message ?? e?.message ?? '');
    }
  }
}
