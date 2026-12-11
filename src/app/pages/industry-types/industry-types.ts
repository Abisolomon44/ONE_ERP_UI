import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { LucideAngularModule } from 'lucide-angular';
import { BaseEmpty, BasePill } from '../../shared/base-data';
import { BaseButton } from '../../shared/base-button';
import { BaseDialog } from '../../shared/base-feedback';
import { BaseInput, BaseSearch } from '../../shared/base-controls';
import { BasePermission } from '../../shared/base-permission';
import { BusinessType, IndustryType } from '../../core/models';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-industry-types',
  standalone: true,
  imports: [LucideAngularModule, BaseEmpty, BasePill, BaseButton, BaseDialog, BaseInput, BaseSearch, BasePermission],
  templateUrl: './industry-types.html',
  styleUrl: './industry-types.css',
})
export class IndustryTypesPage {
  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);

  protected readonly rows = signal<IndustryType[]>([]);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly search = signal('');
  protected readonly dialogOpen = signal(false);
  protected readonly editing = signal<IndustryType | null>(null);
  protected readonly businessTypes = signal<BusinessType[]>([]);

  protected readonly form = {
    name: signal(''),
    description: signal(''),
    sortOrder: signal('1'),
    isActive: signal(true),
    businessTypeId: signal(''),
  };

  protected businessTypeName(id: number | null | undefined): string {
    return this.businessTypes().find(x => x.businessTypeId === id)?.name ?? '—';
  }

  protected readonly filtered = computed(() => {
    const q = this.search().toLowerCase();
    const list = this.rows();
    if (!q) return list;
    return list.filter(
      (t) => t.name.toLowerCase().includes(q) || (t.description ?? '').toLowerCase().includes(q),
    );
  });

  constructor() {
    void this.load();
  }

  protected async openCreate(): Promise<void> {
    this.editing.set(null);
    this.form.name.set('');
    this.form.description.set('');
    this.form.sortOrder.set(String(this.nextSortOrder()));
    this.form.isActive.set(true);
    this.form.businessTypeId.set('');
    this.dialogOpen.set(true);
  }

  protected async openEdit(item: IndustryType): Promise<void> {
    this.editing.set(item);
    this.form.name.set(item.name);
    this.form.description.set(item.description ?? '');
    this.form.sortOrder.set(String(item.sortOrder));
    this.form.isActive.set(item.isActive);
    this.form.businessTypeId.set(item.businessTypeId ? String(item.businessTypeId) : '');
    this.dialogOpen.set(true);
  }

  protected onActiveChange(event: Event): void {
    this.form.isActive.set((event.target as HTMLInputElement).checked);
  }

  protected async save(): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    try {
      const payload = {
        name: this.form.name().trim(),
        description: this.form.description() || null,
        sortOrder: parseInt(this.form.sortOrder(), 10) || 1,
        isActive: this.editing()?.isActive ?? true,
        businessTypeId: this.form.businessTypeId() ? Number(this.form.businessTypeId()) : null,
      };
      if (this.editing()) {
        await firstValueFrom(this.http.put(`/api/industry-types/${this.editing()!.industryTypeId}`, payload));
        this.toast.success('Industry type updated');
      } else {
        await firstValueFrom(
          this.http.post('/api/industry-types', {
            name: this.form.name().trim(),
            description: this.form.description() || null,
            sortOrder: parseInt(this.form.sortOrder(), 10) || 1,
            businessTypeId: this.form.businessTypeId() ? Number(this.form.businessTypeId()) : null,
          }),
        );
        this.toast.success('Industry type created');
      }
      this.dialogOpen.set(false);
      await this.load();
    } catch {
      /* handled by interceptor */
    } finally {
      this.saving.set(false);
    }
  }

  protected async remove(item: IndustryType): Promise<void> {
    if (!confirm(`Delete industry type "${item.name}"? This cannot be undone.`)) return;
    try {
      await firstValueFrom(this.http.delete(`/api/industry-types/${item.industryTypeId}`));
      this.toast.success('Industry type deleted');
      await this.load();
    } catch {
      /* handled by interceptor */
    }
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    try {
      const [res, businessTypes] = await Promise.all([
        firstValueFrom(this.http.get<IndustryType[]>('/api/industry-types?includeInactive=true')),
        firstValueFrom(this.http.get<BusinessType[]>('/api/business-types')),
      ]);
      this.rows.set(res);
      this.businessTypes.set(businessTypes);
    } catch {
      this.toast.error('Failed to load industry types');
    } finally {
      this.loading.set(false);
    }
  }

  private nextSortOrder(): number {
    return this.rows().length === 0 ? 1 : Math.max(...this.rows().map((t) => t.sortOrder)) + 1;
  }
}
