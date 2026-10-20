import { Component, inject, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { LucideAngularModule } from 'lucide-angular';
import { BaseButton } from '../../shared/base-button';
import { BaseInput } from '../../shared/base-controls';
import { ToastService } from '../../core/services/toast.service';
import { PermissionService } from '../../core/services/permission.service';

interface Integration { integrationId: number; integrationName: string; integrationCode: string; integrationType: string; providerName: string; isEnabled: boolean; }
interface Page<T> { items: T[]; totalCount: number; pageNumber: number; pageSize: number; }
interface Credential { credentialId: number; integrationId: number; credentialName: string; credentialType: string; keyPrefix?: string; expiresAt?: string; lastUsedAt?: string; isActive: boolean; }
interface ConnectionResult { status: string; safeMessage: string; providerType: string; testedAt: string; correlationId: string; }
interface Log { integrationLogId: number; integrationId: number; eventType: string; status: string; httpStatusCode?: number; message?: string; errorCode?: string; durationMs?: number; correlationId?: string; attemptNumber: number; createdAt: string; }

@Component({ selector: 'app-integrations', standalone: true, imports: [LucideAngularModule, BaseButton, BaseInput], templateUrl: './integrations.html', styleUrl: './integrations.css' })
export class IntegrationsPage {
  private readonly http = inject(HttpClient); private readonly toast = inject(ToastService); protected readonly permissions = inject(PermissionService);
  protected readonly tab = signal<'directory'|'credentials'|'webhooks'|'logs'>('directory'); protected readonly loading = signal(false); protected readonly saving = signal(false); protected readonly message = signal('');
  protected readonly integrations = signal<Integration[]>([]); protected readonly selected = signal<Integration | null>(null); protected readonly credentials = signal<Credential[]>([]); protected readonly logs = signal<Log[]>([]); protected readonly connection = signal<ConnectionResult | null>(null);
  protected readonly form = signal({ integrationCode: '', integrationName: '', integrationType: 'Payment', providerName: '', configurationJson: '', isEnabled: false });
  protected readonly credentialForm = signal({ credentialName: '', credentialType: '', secretReference: '', keyPrefix: '', expiresAt: '' });
  protected readonly eventForm = signal({ integrationId: 0, eventType: '', endpointUrl: '', signingSecretReference: '', isEnabled: false });
  protected page = 1; protected total = 0;
  constructor() { void this.load(); }
  protected async load(): Promise<void> { this.loading.set(true); this.message.set(''); try { const p = await firstValueFrom(this.http.get<Page<Integration>>('/api/integrations', { params: new HttpParams().set('page', this.page).set('pageSize', 25) })); this.integrations.set(p.items ?? []); this.total = p.totalCount ?? 0; } catch { this.message.set('Unable to load integrations.'); } finally { this.loading.set(false); } }
  protected choose(i: Integration): void { this.selected.set(i); this.eventForm.update(f => ({ ...f, integrationId: i.integrationId })); this.connection.set(null); if (this.tab() === 'credentials') void this.loadCredentials(i.integrationId); }
  protected async loadCredentials(id: number): Promise<void> { try { this.credentials.set(await firstValueFrom(this.http.get<Credential[]>(`/api/integrations/${id}/credentials`))); } catch { this.toast.error('Credentials unavailable', 'Unable to load credential metadata.'); } }
  protected async create(): Promise<void> { if (this.saving()) return; this.saving.set(true); try { await firstValueFrom(this.http.post('/api/integrations', this.form())); this.toast.success('Integration created'); await this.load(); } catch { } finally { this.saving.set(false); } }
  protected async toggle(i: Integration): Promise<void> { try { await firstValueFrom(this.http.patch(`/api/integrations/${i.integrationId}/status`, { isEnabled: !i.isEnabled })); this.toast.success('Integration status updated'); await this.load(); } catch { } }
  protected async deactivate(i: Integration): Promise<void> { if (!confirm(`Deactivate ${i.integrationName}?`)) return; try { await firstValueFrom(this.http.delete(`/api/integrations/${i.integrationId}`)); this.toast.success('Integration deactivated'); await this.load(); } catch { } }
  protected async test(i: Integration): Promise<void> { this.connection.set(null); try { this.connection.set(await firstValueFrom(this.http.post<ConnectionResult>(`/api/integrations/${i.integrationId}/test`, {}))); } catch { this.toast.error('Connection test failed', 'The server could not complete the test.'); } }
  protected async addCredential(): Promise<void> { const i=this.selected(); if(!i)return; try { await firstValueFrom(this.http.post(`/api/integrations/${i.integrationId}/credentials`, this.credentialForm())); this.toast.success('Credential metadata saved'); await this.loadCredentials(i.integrationId); } catch { } }
  protected async revoke(c: Credential): Promise<void> { const i=this.selected(); if(!i||!confirm(`Revoke ${c.credentialName}?`))return; try { await firstValueFrom(this.http.delete(`/api/integrations/${i.integrationId}/credentials/${c.credentialId}`)); this.toast.success('Credential revoked'); await this.loadCredentials(i.integrationId); } catch { } }
  protected async loadLogs(): Promise<void> { try { const p=await firstValueFrom(this.http.get<Page<Log>>('/api/integration-logs',{params:{page:1,pageSize:50}})); this.logs.set(p.items??[]); } catch { this.message.set('Unable to load integration logs.'); } }
  protected async saveEvent(): Promise<void> { try { await firstValueFrom(this.http.post('/api/integration-events',this.eventForm())); this.toast.success('Webhook subscription saved'); } catch { } }
  protected setForm(key: string, value: string|boolean): void { this.form.update(f=>({...f,[key]:value} as typeof f)); }
  protected setCredential(key: string, value: string): void { this.credentialForm.update(f=>({...f,[key]:value})); }
  protected setEvent(key: string, value: string|boolean|number): void { this.eventForm.update(f=>({...f,[key]:value} as typeof f)); }
  protected async selectTab(tab: 'directory'|'credentials'|'webhooks'|'logs'): Promise<void> { this.tab.set(tab); if(tab==='logs')await this.loadLogs(); const i=this.selected(); if(tab==='credentials'&&i)await this.loadCredentials(i.integrationId); }
}
