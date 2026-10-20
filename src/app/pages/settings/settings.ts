import { HttpClient } from '@angular/common/http';
import { Component, inject, signal, OnInit } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { LucideAngularModule } from 'lucide-angular';
import { ThemeService, AccentColor } from '../../core/services/theme.service';
import { AuthService } from '../../core/services/auth.service';
import { BaseButton } from '../../shared/base-button';
import { BaseInput } from '../../shared/base-controls';
import { ToastService } from '../../core/services/toast.service';

interface AccentOption {
  value: AccentColor;
  label: string;
  color: string;
}

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [LucideAngularModule, BaseButton, BaseInput],
  templateUrl: './settings.html',
  styleUrl: './settings.css',
})
export class SettingsPage implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);
  protected readonly theme = inject(ThemeService);
  protected readonly auth = inject(AuthService);

  protected readonly saving = signal(false);
  protected readonly companySettings = signal<Record<string, string>>({});
  protected readonly settingsLoading = signal(false);
  protected readonly settingsSaving = signal(false);

  protected readonly password = {
    current: signal(''),
    next: signal(''),
    confirm: signal(''),
  };

  protected readonly accents: AccentOption[] = [
    { value: 'blue', label: 'Blue', color: '#2563eb' },
    { value: 'green', label: 'Green', color: '#059669' },
    { value: 'purple', label: 'Purple', color: '#7c3aed' },
    { value: 'orange', label: 'Orange', color: '#ea580c' },
    { value: 'red', label: 'Red', color: '#dc2626' },
  ];

  ngOnInit(): void {
    void this.loadCompanySettings();
  }

  protected get initials(): string {
    const name = this.auth.user()?.fullName || this.auth.user()?.username || 'A';
    const parts = name.trim().split(/\s+/);
    return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || 'A';
  }

  protected get passwordMismatch(): string {
    if (!this.password.next() || !this.password.confirm()) return '';
    return this.password.next() !== this.password.confirm() ? 'Passwords do not match' : '';
  }

  protected async loadCompanySettings(): Promise<void> {
    this.settingsLoading.set(true);
    try {
      const rows = await firstValueFrom(this.http.get<Array<{ settingKey: string; settingValue?: string }>>('/api/settings'));
      this.companySettings.set(Object.fromEntries(rows.map((row) => [row.settingKey, row.settingValue ?? ''])));
    } finally {
      this.settingsLoading.set(false);
    }
  }

  protected updateCompanySetting(key: string, value: string): void {
    this.companySettings.update((current) => ({ ...current, [key]: value }));
  }

  protected async saveCompanySettings(): Promise<void> {
    if (this.settingsSaving()) return;
    this.settingsSaving.set(true);
    try {
      await firstValueFrom(this.http.put('/api/settings', { settings: this.companySettings() }));
      this.toast.success('Company settings saved');
    } finally {
      this.settingsSaving.set(false);
    }
  }

  protected async changePassword(): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    try {
      await firstValueFrom(
        this.http.put('/api/profile/password', {
          currentPassword: this.password.current(),
          newPassword: this.password.next(),
        }),
      );
      this.toast.success('Password changed');
      this.password.current.set('');
      this.password.next.set('');
      this.password.confirm.set('');
    } catch {
      /* handled by interceptor */
    } finally {
      this.saving.set(false);
    }
  }
}
