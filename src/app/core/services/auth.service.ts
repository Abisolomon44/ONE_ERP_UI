import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiResponse, LoginResponse } from '../models';
import { PermissionService, UserPermission } from './permission.service';
import { NavigationStoreService } from './navigation-store.service';

export const TOKEN_KEY = 'oneerp-erp-token';
export const REFRESH_KEY = 'oneerp-erp-refresh';
export const USER_KEY = 'oneerp-erp-user';
export const PERMS_KEY = 'oneerp-erp-permissions';
export const MODULE_PERMS_KEY = 'oneerp-erp-module-permissions';
export const TENANT_KEY = 'oneerp-erp-tenant';
export const COMPANY_KEY = 'oneerp-erp-company';

export interface CompanyChoice {
  id: number;
  companyCode: string;
  companyName: string;
  businessCategory: string | null;
}

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly token = signal<string | null>(localStorage.getItem(TOKEN_KEY));
  private companySwitchEpoch = 0;

  readonly isAuthenticated = computed(() => !!this.token());

  readonly user = signal<LoginResponse['user'] | null>(this.readUser());

  // The user's own company (id/name), known from login without needing Companies.View permission
  readonly company = signal<LoginResponse['company'] | null>(this.readCompany());
  readonly switchingCompany = signal(false);

  private readonly router = inject(Router);

  constructor(
    private http: HttpClient,
    private perms: PermissionService,
    private navigation: NavigationStoreService
  ) {
    setInterval(() => void this.checkSession(), 60_000);
    const permissions = localStorage.getItem(PERMS_KEY);

    // Keep the UI permission state aligned with the persisted user profile.
    // A super-admin may have an older/stale permission list in local storage;
    // product pages and shared master controls still consult PermissionService.
    if (this.user()?.isSuperAdmin) {
      this.perms.permissions.set(['*']);
      localStorage.setItem(PERMS_KEY, JSON.stringify(['*']));
    } else if (permissions) {
      try {
        this.perms.permissions.set(JSON.parse(permissions));
      } catch {
        this.perms.permissions.set([]);
      }
    }

    const modulePerms = localStorage.getItem(MODULE_PERMS_KEY);
    if (modulePerms) {
      try {
        this.perms.userPermissions.set(JSON.parse(modulePerms));
      } catch {
        this.perms.userPermissions.set([]);
      }
    }
  }

  async login(username: string, password: string, tenantCode?: string): Promise<LoginResponse> {
    const response = await firstValueFrom(
      this.http.post<LoginResponse>('/api/auth/login', {
        username,
        password,
        tenantCode,
      })
    );

    await this.persist(response);

    return response;
  }

  async refresh(): Promise<boolean> {
    const epoch = this.companySwitchEpoch;
    const refreshToken = localStorage.getItem(REFRESH_KEY);
    const username = this.currentUsername();

    if (!refreshToken || !username) {
      this.clearSession();
      return false;
    }

    try {
      const response = await firstValueFrom(
        this.http.post<LoginResponse>('/api/auth/refresh', {
          username,
          refreshToken,
          companyId: this.company()?.id ?? undefined,
          tenantCode: localStorage.getItem(TENANT_KEY) ?? undefined,
        })
      );

      if (epoch !== this.companySwitchEpoch) return true;
      await this.persist(response);

      return true;
    } catch {
      if (epoch !== this.companySwitchEpoch) return true;
      this.clearSession();
      return false;
    }
  }

  async getSelectableCompanies(): Promise<CompanyChoice[]> {
    return firstValueFrom(this.http.get<CompanyChoice[]>('/api/auth/companies'));
  }

  async switchCompany(companyId: number): Promise<void> {
    if (this.switchingCompany() || this.company()?.id === companyId) return;
    const refreshToken = localStorage.getItem(REFRESH_KEY);
    if (!refreshToken) throw new Error('Session expired. Please sign in again.');
    this.companySwitchEpoch++;
    this.switchingCompany.set(true);
    try {
      const response = await firstValueFrom(this.http.post<LoginResponse>(
        '/api/auth/switch-company', { companyId }, { headers: { 'X-Refresh-Token': refreshToken } },
      ));
      this.navigation.clear();
      this.perms.clearPermissions();
      this.switchingCompany.set(false);
      await this.persist(response);
      window.location.assign('/dashboard');
    } catch (error) {
      this.switchingCompany.set(false);
      throw error;
    }
  }

  // ---- Forgot password (public, pre-authentication) ----

  async forgotPassword(username: string, newPassword: string): Promise<string> {
    const res = await firstValueFrom(
      this.http.post<ApiResponse>('/api/auth/forgot-password', { username, newPassword })
    );
    return res.message;
  }

  // ---- Profile & photo (authenticated) ----

  async getProfile(): Promise<any> {
    const res = await firstValueFrom(
      this.http.get<any>('/api/profile')
    );
    return res;
  }

  async updateProfile(payload: {
    fullName: string;
    email: string;
    mobile: string;
    username: string;
  }): Promise<void> {
    await firstValueFrom(
      this.http.put<ApiResponse>('/api/profile', payload)
    );
  }

  async uploadPhoto(file: File): Promise<void> {
    const formData = new FormData();
    formData.append('file', file);
    await firstValueFrom(
      this.http.post<ApiResponse>('/api/profile/photo', formData)
    );
  }

  async changePassword(currentPassword: string, newPassword: string): Promise<string> {
    const res = await firstValueFrom(
      this.http.put<ApiResponse>('/api/profile/password', { currentPassword, newPassword })
    );
    return res.message;
  }

  async logout(): Promise<void> {
    const refreshToken = localStorage.getItem(REFRESH_KEY);
    const username = this.currentUsername();

    try {
      if (refreshToken) {
        await firstValueFrom(
          this.http.post('/api/auth/logout', {
            username,
            refreshToken,
          })
        );
      }
    } catch {}

    this.clearSession();
  }

  private currentUsername(): string | null {
    return this.user()?.username ?? null;
  }

  private async checkSession(): Promise<void> {
    if (!this.isAuthenticated()) return;
    try {
      await firstValueFrom(this.http.get('/api/auth/session'));
    } catch (error) {
      // The interceptor handles a 401 and refresh attempt; other failures may
      // be temporary connectivity issues and must not discard the session.
      if (error instanceof HttpErrorResponse && error.status === 401) {
        this.clearSession();
      }
    }
  }

  private clearSession(): void {
    for (const key of [TOKEN_KEY, REFRESH_KEY, USER_KEY, PERMS_KEY, MODULE_PERMS_KEY, TENANT_KEY, COMPANY_KEY, 'companyId', 'userId']) {
      localStorage.removeItem(key);
    }
    this.token.set(null);
    this.user.set(null);
    this.company.set(null);
    this.perms.permissions.set([]);
    this.perms.userPermissions.set([]);
    this.navigation.clear();
    void this.router.navigate(['/login']);
  }

  private async persist(data: LoginResponse): Promise<void> {

  localStorage.setItem(TOKEN_KEY, data.accessToken);
  localStorage.setItem(REFRESH_KEY, data.refreshToken);
  localStorage.setItem(TENANT_KEY, data.tenantCode);
  localStorage.setItem(USER_KEY, JSON.stringify(data.user));
  localStorage.setItem(COMPANY_KEY, JSON.stringify(data.company));
  // Super admins bypass authorization server-side, so treat them as having
  // every permission on the client too (otherwise their UI controls hide).
  const effectivePermissions = data.user?.isSuperAdmin ? ['*'] : data.permissions;
  localStorage.setItem(PERMS_KEY, JSON.stringify(effectivePermissions));
  localStorage.setItem('companyId', data.user.companyId.toString());
  localStorage.setItem('userId', data.user.userId.toString());

  console.log('CompanyId Saved:', localStorage.getItem('companyId'));

  console.log('User Roles:', data.roles);
  console.log('User Permissions:', effectivePermissions);

  this.token.set(data.accessToken);
  this.user.set(data.user);
  this.company.set(data.company);
  this.perms.permissions.set(effectivePermissions);

  // Load module-scoped permissions
  await this.loadModulePermissions();
}
  private readUser(): LoginResponse['user'] | null {
    const raw = localStorage.getItem(USER_KEY);

    if (!raw) {
      return null;
    }

    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  private readCompany(): LoginResponse['company'] | null {
    const raw = localStorage.getItem(COMPANY_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  private async loadModulePermissions(): Promise<void> {
    try {
      const res = await firstValueFrom(
        this.http.get<UserPermission[]>('/api/permission/user-permissions')
      );
      this.perms.userPermissions.set(res);
      localStorage.setItem(MODULE_PERMS_KEY, JSON.stringify(res));
    } catch {
      this.perms.userPermissions.set([]);
    }
  }
}
