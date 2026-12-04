import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';

@Injectable({ providedIn: 'root' })
export class MaintenanceModeService {
  private readonly http = inject(HttpClient);
  readonly active = signal(false);
  readonly window = signal<{ title?: string; message?: string; startsAt?: string; endsAt?: string } | null>(null);

  async refresh(): Promise<void> {
    try {
      const result = await this.http.get<any>('/api/maintenance/status').toPromise();
      this.active.set(!!result?.active);
      this.window.set(result?.window ?? null);
    } catch { this.active.set(false); this.window.set(null); }
  }
}
