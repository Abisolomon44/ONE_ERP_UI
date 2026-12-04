import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { Router } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import {
  PaymentMethodService,
  PaymentMethodDto,
  CreatePaymentMethodRequest,
  UpdatePaymentMethodRequest,
} from '../../core/services/master_service';
import { ToastService } from '../../core/services/toast.service';
import { PermissionService } from '../../core/services/permission.service';
import { BaseSearch, BaseInput } from '../../shared/base-controls';
import { BaseButton } from '../../shared/base-button';
import { BaseDialog } from '../../shared/base-feedback';
import { BaseEmpty, BasePill } from '../../shared/base-data';
import { BasePermission } from '../../shared/base-permission';

@Component({
  selector: 'app-payment-method',
  standalone: true,
  imports: [LucideAngularModule, BaseSearch, BaseInput, BaseButton, BaseDialog, BaseEmpty, BasePill, BasePermission],
  templateUrl: './payment-method.html',
  styleUrl: './payment-method.css',
})
export class PaymentMethodPage implements OnInit {
  private readonly svc = inject(PaymentMethodService);
  private readonly toast = inject(ToastService);
  private readonly perm = inject(PermissionService);
  private readonly router = inject(Router);

  protected readonly canView = signal(false);
  protected readonly canViewDetails = signal(false);
  protected readonly canManage = signal(false);
  protected readonly loading = signal(false);
  protected readonly rows = signal<PaymentMethodDto[]>([]);
  protected readonly dialogOpen = signal(false);
  protected readonly editing = signal<PaymentMethodDto | null>(null);
  protected readonly search = signal('');
  protected readonly form = {
    code: signal(''), name: signal(''), paymentCategory: signal('CASH'),
    isCash: signal(false), isCredit: signal(false), requiresReferenceNo: signal(false),
    displayOrder: signal('0'), isActive: signal(true),
  };
  protected readonly filtered = computed(() => {
    const term = this.search().trim().toLowerCase();
    return this.rows().filter((row) => !term || `${row.code} ${row.name} ${row.paymentCategory}`.toLowerCase().includes(term));
  });

  async ngOnInit(): Promise<void> {
    this.canView.set(this.perm.has('payment-methods.view'));
    this.canViewDetails.set(this.perm.has('payment-method-details.view'));
    this.canManage.set(this.perm.has('payment-methods.manage'));
    if (this.canView()) await this.load();
  }

  private async load(): Promise<void> {
    try {
      this.loading.set(true);
      this.rows.set(await this.svc.getAll(true));
    } catch (e: any) {
      this.toast.error('Failed to load payment methods', e?.error?.message ?? e?.message ?? '');
    } finally {
      this.loading.set(false);
    }
  }

  protected openCreate(): void {
    this.editing.set(null);
    this.form.code.set(''); this.form.name.set(''); this.form.paymentCategory.set('CASH');
    this.form.isCash.set(false); this.form.isCredit.set(false); this.form.requiresReferenceNo.set(false);
    this.form.displayOrder.set('0'); this.form.isActive.set(true);
    this.dialogOpen.set(true);
  }

  protected openDetails(r: PaymentMethodDto): void {
    this.router.navigate(['/payment-method-detail', r.paymentMethodId]);
  }

  protected openEdit(r: PaymentMethodDto): void {
    this.editing.set(r);
    this.form.code.set(r.code); this.form.name.set(r.name); this.form.paymentCategory.set(r.paymentCategory);
    this.form.isCash.set(r.isCash); this.form.isCredit.set(r.isCredit); this.form.requiresReferenceNo.set(r.requiresReferenceNo);
    this.form.displayOrder.set(String(r.displayOrder)); this.form.isActive.set(r.isActive);
    this.dialogOpen.set(true);
  }

  protected async save(): Promise<void> {
    try {
      const f = {
        code: this.form.code(), name: this.form.name(), paymentCategory: this.form.paymentCategory(),
        isCash: this.form.isCash(), isCredit: this.form.isCredit(), requiresReferenceNo: this.form.requiresReferenceNo(),
        displayOrder: Number(this.form.displayOrder()), isActive: this.form.isActive(),
      };
      if (!f.code.trim() || f.code.trim().length > 30 || !f.name.trim() || f.name.trim().length > 100 ||
          !f.paymentCategory.trim() || f.paymentCategory.trim().length > 50 ||
          !Number.isInteger(f.displayOrder) || f.displayOrder < 0) {
        this.toast.error('Enter a code (max 30), name (max 100), category (max 50), and a non-negative whole display order');
        return;
      }
      if (this.editing()) {
        const req: UpdatePaymentMethodRequest = {
          code: f.code.trim(),
          name: f.name.trim(),
          paymentCategory: f.paymentCategory,
          isCash: f.isCash,
          isCredit: f.isCredit,
          requiresReferenceNo: f.requiresReferenceNo,
          displayOrder: f.displayOrder,
          isActive: f.isActive,
        };
        await this.svc.update(this.editing()!.paymentMethodId, req);
      } else {
        const req: CreatePaymentMethodRequest = {
          code: f.code.trim(),
          name: f.name.trim(),
          paymentCategory: f.paymentCategory,
          isCash: f.isCash,
          isCredit: f.isCredit,
          requiresReferenceNo: f.requiresReferenceNo,
          displayOrder: f.displayOrder,
          isActive: f.isActive,
        };
        await this.svc.create(req);
      }
      this.toast.success('Payment method saved');
      this.dialogOpen.set(false);
      await this.load();
    } catch (e: any) {
      this.toast.error('Failed to save', e?.error?.message ?? e?.message ?? '');
    }
  }

  protected async remove(r: PaymentMethodDto): Promise<void> {
    if (!confirm(`Delete payment method "${r.name}"?`)) return;
    try {
      await this.svc.delete(r.paymentMethodId);
      this.toast.success('Payment method deleted');
      await this.load();
    } catch (e: any) {
      this.toast.error('Failed to delete', e?.error?.message ?? e?.message ?? '');
    }
  }
}
