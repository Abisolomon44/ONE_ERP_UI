import { Component, inject, input, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { LucideAngularModule } from 'lucide-angular';

interface DashboardSubscription {
  tenantCode?: string;
  tenantName?: string;
  totalUsers?: number;
  maxUsers?: number;
  totalCompanies?: number;
  maxCompanies?: number;
  subscriptionEnd?: string | null;
}

@Component({
  selector: 'app-subscription-billing',
  standalone: true,
  imports: [LucideAngularModule],
  templateUrl: './subscription-billing.html',
  styleUrl: './subscription-billing.css',
})
export class SubscriptionBillingPage {
  readonly embedded = input(false);
  private readonly http = inject(HttpClient);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly data = signal<DashboardSubscription | null>(null);
  protected readonly activeTab = signal('overview');

  constructor() { void this.load(); }

  protected async load(): Promise<void> {
    this.loading.set(true); this.error.set('');
    try {
      const response = await firstValueFrom(this.http.get<DashboardSubscription>('/api/dashboard'));
      this.data.set(response);
    } catch { this.error.set('Subscription details are currently unavailable.'); }
    finally { this.loading.set(false); }
  }

  protected selectTab(tab: string): void { this.activeTab.set(tab); }
  protected expiry(): string { const value = this.data()?.subscriptionEnd; return value ? new Date(value).toLocaleDateString() : 'Not available'; }
}
