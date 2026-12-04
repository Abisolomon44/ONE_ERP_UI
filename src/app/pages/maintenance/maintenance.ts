import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { MaintenanceModeService } from '../../core/services/maintenance-mode.service';

@Component({
  selector: 'app-maintenance-page',
  standalone: true,
  template: `<main class="maintenance-page"><div class="panel"><div class="icon">⚙</div><h1>Maintenance Mode</h1><p>{{maintenance.window()?.message || 'The system is temporarily unavailable for scheduled maintenance.'}}</p>@if(maintenance.window()?.startsAt){<small>Started: {{maintenance.window()?.startsAt}}</small>}@if(maintenance.window()?.endsAt){<small>Expected completion: {{maintenance.window()?.endsAt}}</small>}<div class="actions"><button type="button" (click)="refresh()">Check again</button><button type="button" class="secondary" (click)="back()">Back to workspace</button></div></div></main>`,
  styles: [`.maintenance-page{min-height:100vh;display:grid;place-items:center;background:#0f172a;padding:24px}.panel{max-width:560px;text-align:center;background:#fff;border-radius:20px;padding:48px 40px;box-shadow:0 24px 80px rgba(0,0,0,.35)}.icon{font-size:42px;margin-bottom:16px}.panel h1{margin:0 0 12px;color:#0f172a}.panel p{margin:0 0 16px;color:#475569;line-height:1.6}.panel small{display:block;color:#64748b;margin-top:5px}.actions{display:flex;justify-content:center;gap:10px;margin-top:24px}button{border:0;border-radius:8px;background:#2563eb;color:#fff;padding:10px 16px;font:inherit;cursor:pointer}button.secondary{background:#e2e8f0;color:#0f172a}`]
})
export class MaintenancePage {
  protected readonly maintenance = inject(MaintenanceModeService);
  private readonly router = inject(Router);
  protected async refresh(): Promise<void> { await this.maintenance.refresh(); }
  protected async back(): Promise<void> { await this.router.navigate(['/dashboard']); }
}
