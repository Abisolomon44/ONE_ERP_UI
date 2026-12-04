import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { LucideAngularModule } from 'lucide-angular';
import { BaseEmpty, BasePill } from '../../shared/base-data';
import { BaseButton } from '../../shared/base-button';
import { BaseDialog } from '../../shared/base-feedback';
import { BaseInput, BaseSearch } from '../../shared/base-controls';
import { BasePermission } from '../../shared/base-permission';
import { BusinessCategory } from '../../core/models';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-business-categories', standalone: true,
  imports: [LucideAngularModule, BaseEmpty, BasePill, BaseButton, BaseDialog, BaseInput, BaseSearch, BasePermission],
  templateUrl: './business-categories.html', styleUrl: './business-categories.css',
})
export class BusinessCategoriesPage {
  private readonly http = inject(HttpClient); private readonly toast = inject(ToastService);
  protected readonly rows = signal<BusinessCategory[]>([]); protected readonly loading = signal(false); protected readonly saving = signal(false);
  protected readonly search = signal(''); protected readonly dialogOpen = signal(false); protected readonly editing = signal<BusinessCategory | null>(null);
  protected readonly form = { name: signal(''), description: signal(''), sortOrder: signal('1'), isActive: signal(true) };
  protected readonly filtered = computed(() => { const q = this.search().trim().toLowerCase(); return !q ? this.rows() : this.rows().filter(x => x.name.toLowerCase().includes(q) || (x.description ?? '').toLowerCase().includes(q)); });
  constructor() { void this.load(); }
  protected openCreate(): void { this.editing.set(null); this.form.name.set(''); this.form.description.set(''); this.form.sortOrder.set(String(this.rows().length + 1)); this.form.isActive.set(true); this.dialogOpen.set(true); }
  protected openEdit(item: BusinessCategory): void { this.editing.set(item); this.form.name.set(item.name); this.form.description.set(item.description ?? ''); this.form.sortOrder.set(String(item.sortOrder)); this.form.isActive.set(item.isActive); this.dialogOpen.set(true); }
  protected activeChanged(event: Event): void { this.form.isActive.set((event.target as HTMLInputElement).checked); }
  protected async save(): Promise<void> {
    if (this.saving() || !this.form.name().trim()) return; this.saving.set(true);
    try {
      const item = this.editing(); const payload = { name: this.form.name().trim(), description: this.form.description().trim() || null, sortOrder: Number(this.form.sortOrder()) || 1, isActive: this.form.isActive() };
      if (item) { await firstValueFrom(this.http.put(`/api/business-categories/${item.businessCategoryId}`, payload)); this.toast.success('Business category updated'); }
      else { await firstValueFrom(this.http.post('/api/business-categories', { name: payload.name, description: payload.description, sortOrder: payload.sortOrder })); this.toast.success('Business category created'); }
      this.dialogOpen.set(false); await this.load();
    } catch { } finally { this.saving.set(false); }
  }
  protected async toggle(item: BusinessCategory): Promise<void> { try { await firstValueFrom(this.http.patch(`/api/business-categories/${item.businessCategoryId}/status`, { isActive: !item.isActive })); this.toast.success(item.isActive ? 'Business category deactivated' : 'Business category activated'); await this.load(); } catch { } }
  protected async remove(item: BusinessCategory): Promise<void> { if (!confirm(`Delete business category "${item.name}"?`)) return; try { await firstValueFrom(this.http.delete(`/api/business-categories/${item.businessCategoryId}`)); this.toast.success('Business category deleted'); await this.load(); } catch { } }
  private async load(): Promise<void> { this.loading.set(true); try { const res: any = await firstValueFrom(this.http.get('/api/business-categories?includeInactive=true')); this.rows.set(Array.isArray(res) ? res : (res?.items ?? res?.data ?? [])); } catch { this.toast.error('Failed to load business categories'); } finally { this.loading.set(false); } }
}
