import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { BaseButton } from '../../shared/base-button';
import { BaseEmpty } from '../../shared/base-data';
import {
  NotificationChannels,
  NotificationPreference,
  NotificationService,
} from '../../core/services/notification.service';
import { PermissionService } from '../../core/services/permission.service';
import { ToastService } from '../../core/services/toast.service';

interface PreferenceRow extends NotificationPreference {
  dirty: boolean;
}

/**
 * Per-user delivery preferences. Email/SMS are kept visible but disabled while
 * no provider is configured, so the screen never promises a delivery path that
 * does not exist.
 */
@Component({
  selector: 'app-notification-preferences',
  standalone: true,
  imports: [FormsModule, LucideAngularModule, BaseButton, BaseEmpty],
  templateUrl: './notification-preferences.html',
  styleUrl: './notification-preferences.css',
})
export class NotificationPreferencesPage implements OnInit {
  private readonly service = inject(NotificationService);
  private readonly perms = inject(PermissionService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  protected readonly rows = signal<PreferenceRow[]>([]);
  protected readonly channels = signal<NotificationChannels>({
    inApp: true,
    email: false,
    sms: false,
  });

  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly canManage = computed(() =>
    this.perms.has('notification-preferences.manage'),
  );
  protected readonly hasChanges = computed(() => this.rows().some((r) => r.dirty));

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);

    try {
      const [preferences, channels] = await Promise.all([
        this.service.preferences(),
        this.service.channels(),
      ]);

      this.channels.set(channels);
      this.rows.set(preferences.map((p) => ({ ...p, dirty: false })));
    } catch (e) {
      this.rows.set([]);
      this.error.set(this.errorMessage(e));
    } finally {
      this.loading.set(false);
    }
  }

  protected toggle(row: PreferenceRow, field: 'inAppEnabled' | 'emailEnabled' | 'smsEnabled'): void {
    if (!this.canManage()) return;

    const next = !row[field];
    this.rows.update((list) =>
      list.map((r) => (r.notificationType === row.notificationType ? { ...r, [field]: next, dirty: true } : r)),
    );
  }

  protected async save(): Promise<void> {
    if (!this.canManage() || this.saving()) return;

    this.saving.set(true);
    try {
      await this.service.savePreferences(
        this.rows().map((r) => ({
          notificationType: r.notificationType,
          inAppEnabled: r.inAppEnabled,
          emailEnabled: r.emailEnabled,
          smsEnabled: r.smsEnabled,
        })),
      );

      this.rows.update((list) => list.map((r) => ({ ...r, dirty: false })));
      this.toast.success('Preferences saved', 'Your notification preferences were updated.');
    } catch (e) {
      this.toast.error('Could not save preferences', this.errorMessage(e));
    } finally {
      this.saving.set(false);
    }
  }

  protected async reset(): Promise<void> {
    if (this.hasChanges()) {
      this.toast.info('Changes discarded', 'Preferences were reloaded from the server.');
    }
    await this.load();
  }

  protected back(): void {
    void this.router.navigate(['/notifications']);
  }

  protected moduleLabel(module: string): string {
    switch ((module || '').toUpperCase()) {
      case 'SALES':
        return 'Sales';
      case 'PURCHASE':
        return 'Purchase';
      case 'INVENTORY':
        return 'Inventory';
      case 'SECURITY':
        return 'Security';
      case 'SYSTEM':
        return 'System';
      default:
        return module;
    }
  }

  private errorMessage(e: unknown): string {
    const body = (e as { error?: { message?: string } })?.error;
    return body?.message || (e as { message?: string })?.message || 'The request failed.';
  }
}
