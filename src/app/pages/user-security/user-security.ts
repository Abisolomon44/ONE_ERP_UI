import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { BaseButton } from '../../shared/base-button';
import { BaseEmpty, BasePagination, BasePill } from '../../shared/base-data';
import { BaseDialog } from '../../shared/base-feedback';
import { PermissionService } from '../../core/services/permission.service';
import { ToastService } from '../../core/services/toast.service';

interface Envelope<T> { data: T; message?: string; }
interface Page<T> { items: T[]; totalCount: number; pageNumber: number; pageSize: number; }
interface Policy { minimumPasswordLength: number; requireUppercase: boolean; requireLowercase: boolean; requireNumber: boolean; requireSpecialCharacter: boolean; maximumFailedLoginAttempts: number; lockoutDurationMinutes: number; passwordExpiryDays: number | null; }
interface Session { sessionId: string; userId: number; username: string; fullName: string; deviceName?: string; browserName?: string; ipAddress?: string; loginAt: string; lastActivityDate: string; expiryDate: string; revokedDate?: string; status: string; }
interface History { id: number; userId?: number; usernameAttempted?: string; eventType?: string; outcome?: string; failureReason?: string; resource?: string; actionAttempted?: string; denialReason?: string; createdAt: string; ipAddress?: string; userAgent?: string; }

@Component({ selector: 'app-user-security', standalone: true, imports: [DatePipe, FormsModule, BaseButton, BaseEmpty, BasePagination, BasePill, BaseDialog], templateUrl: './user-security.html', styleUrl: './user-security.css' })
export class UserSecurityPage {
  private readonly http = inject(HttpClient); private readonly toast = inject(ToastService); protected readonly perms = inject(PermissionService);
  protected readonly tab = signal<'policy'|'sessions'|'login'|'denied'>('policy'); protected readonly loading = signal(false); protected readonly error = signal<string | null>(null);
  protected readonly policy = signal<Policy | null>(null); protected readonly sessions = signal<Session[]>([]); protected readonly login = signal<History[]>([]); protected readonly denied = signal<History[]>([]); protected readonly total = signal(0); protected readonly page = signal(1); protected readonly size = signal(25); protected readonly revokeTarget = signal<Session | null>(null); protected readonly saving = signal(false);
  protected readonly canEdit = this.perms.has('settings.edit'); protected readonly canManageSessions = this.perms.has('users.edit'); protected readonly canAudit = this.perms.has('audit.view');
  constructor() { void this.loadPolicy(); }
  protected selectTab(tab: 'policy'|'sessions'|'login'|'denied') { this.tab.set(tab); this.page.set(1); if (tab === 'policy') void this.loadPolicy(); else void this.loadTab(); }
  protected async loadPolicy() { this.loading.set(true); this.error.set(null); try { this.policy.set((await firstValueFrom(this.http.get<Envelope<Policy>>('/api/v1/security/policy'))).data); } catch (e) { this.fail(e); } finally { this.loading.set(false); } }
  protected async savePolicy() { const value = this.policy(); if (!value || !this.canEdit || this.saving()) return; this.saving.set(true); try { await firstValueFrom(this.http.put('/api/v1/security/policy', value)); this.toast.success('Policy saved', 'Security policy updated.'); await this.loadPolicy(); } catch (e) { this.fail(e); } finally { this.saving.set(false); } }
  protected async loadTab() { this.loading.set(true); this.error.set(null); const endpoint = this.tab() === 'sessions' ? 'sessions' : this.tab() === 'login' ? 'login-history' : 'access-denied-history'; const params = new HttpParams().set('pageNumber', this.page()).set('pageSize', this.size()); try { const result = (await firstValueFrom(this.http.get<Envelope<Page<any>>>(`/api/v1/security/${endpoint}`, { params }))).data; this.total.set(result.totalCount); if (this.tab() === 'sessions') this.sessions.set(result.items); else if (this.tab() === 'login') this.login.set(result.items); else this.denied.set(result.items); } catch (e) { this.fail(e); } finally { this.loading.set(false); } }
  protected changePage(page: number) { this.page.set(page); void this.loadTab(); }
  protected openRevoke(session: Session) { this.revokeTarget.set(session); }
  protected closeRevoke() { this.revokeTarget.set(null); }
  protected async revoke() { const target = this.revokeTarget(); if (!target) return; try { await firstValueFrom(this.http.post(`/api/v1/security/sessions/${target.sessionId}/revoke?userId=${target.userId}`, JSON.stringify('Revoked from User Security'))); this.toast.success('Session revoked', 'The session is no longer authorized.'); this.closeRevoke(); await this.loadTab(); } catch (e) { this.fail(e); } }
  protected statusTone(status: string) { return status.toLowerCase() === 'active' ? 'success' : 'failed'; }
  private fail(e: any) { this.error.set(e?.error?.message || 'The request failed.'); }
}
