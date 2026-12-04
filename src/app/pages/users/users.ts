import { HttpClient } from '@angular/common/http';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { LucideAngularModule } from 'lucide-angular';
import { MasterPage, MasterConfig } from '../shared/master-page/master-page';
import { BaseDialog } from '../../shared/base-feedback';
import { BaseButton } from '../../shared/base-button';
import { BaseInput } from '../../shared/base-controls';
import { Paginated, Role, UserWithRoles, RolePermissionEntry } from '../../core/models';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';

interface RoleToggle {
  roleId: number;
  name: string;
  checked: boolean;
}

@Component({
  selector: 'app-users',
  standalone: true,
  imports: [LucideAngularModule, MasterPage, BaseDialog, BaseInput, BaseButton],
  templateUrl: './users.html',
  styleUrl: './users.css',
})
export class UsersPage {
  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);

  protected readonly canViewAllUsers = computed(() => {
    const roles = this.auth.user()?.roles ?? [];
    return roles.some((r) => r.toLowerCase() === 'super admin' || r.toLowerCase() === 'administrator');
  });

  protected readonly rows = signal<UserWithRoles[]>([]);
  protected readonly total = signal(0);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly page = signal(1);
  protected readonly size = signal(10);
  protected readonly search = signal('');
  protected readonly roles = signal<Role[]>([]);
  protected readonly roleToggles = signal<RoleToggle[]>([]);
  protected readonly dialogOpen = signal(false);
  protected readonly editing = signal<UserWithRoles | null>(null);
  protected readonly resetOpen = signal(false);
  protected readonly resetUser = signal<UserWithRoles | null>(null);
  protected readonly resetPassword = signal('');
  protected readonly resetSaving = signal(false);
  protected readonly showEntry = signal(false);
  protected userModel: Record<string, any> = {};

  protected config: MasterConfig = {
    title: 'Users', description: 'Manage tenant users and their role assignments.', icon: 'Users',
    api: '/api/users', permissionName: 'users', createLabel: 'New User', allowCreate: true,
    allowEdit: true, allowDelete: true, allowRefresh: true, tabs: [],
    columns: [
      { field: 'fullName', header: 'User' }, { field: 'email', header: 'Email' },
      { field: 'username', header: 'User Name' }, { field: 'roleNames', header: 'Roles', type: 'badge' },
      { field: 'status', header: 'Status', type: 'badge' }, { field: 'createdDate', header: 'Created', type: 'date' },
    ],
    fields: [
      { name: 'username', label: 'Username', type: 'text', required: true, maxLength: 100 },
      { name: 'fullName', label: 'Full Name', type: 'text', required: true, maxLength: 200 },
      { name: 'email', label: 'Email', type: 'email', required: false, maxLength: 200 },
      { name: 'mobile', label: 'Mobile', type: 'text', maxLength: 30 },
      { name: 'password', label: 'Password', type: 'password', minLength: 8 },
      { name: 'status', label: 'User Status', type: 'dropdown', required: true,
        options: [{ value: 'Active', label: 'Active' }, { value: 'Inactive', label: 'Inactive' }] },
      { name: 'roleIds', label: 'Roles', type: 'multiselect', required: true, options: [], cardMode: true },
    ],
  };

  protected readonly form = {
    username: signal(''),
    fullName: signal(''),
    email: signal(''),
    mobile: signal(''),
    password: signal(''),
  };

  protected readonly selectedRoleIds = signal<number[]>([]);
  protected readonly assignedScreens = signal<{ id: number; name: string; path: string }[]>([]);

  constructor() {
    void this.ensureRoles();
    effect(() => {
      this.page();
      this.search();
      void this.load();
    });
  }

  protected initials(name: string): string {
    const parts = (name || 'A').trim().split(/\s+/);
    return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || 'A';
  }

  protected async openCreate(): Promise<void> {
    this.editing.set(null);
    this.form.username.set('');
    this.form.fullName.set('');
    this.form.email.set('');
    this.form.mobile.set('');
    this.form.password.set('');
    await this.ensureRoles();
    this.setToggles([]);
    this.userModel = { username: '', fullName: '', email: '', mobile: '', password: '', status: 'Active', roleIds: [] };
    this.assignedScreens.set([]);
    this.showEntry.set(true);
  }

  protected async openEdit(user: UserWithRoles): Promise<void> {
    this.editing.set(user);
    this.form.username.set(user.username);
    this.form.fullName.set(user.fullName);
    this.form.email.set(user.email);
    this.form.mobile.set(user.mobile ?? '');
    this.form.password.set('');
    await this.ensureRoles();
    this.setToggles(user.roleIds);
    this.userModel = { username: user.username, fullName: user.fullName, email: user.email, mobile: user.mobile ?? '', password: '', status: user.status || 'Active', roleIds: user.roleIds, concurrencyVersion: user.concurrencyVersion };
    await this.loadAssignedScreens(user.roleIds);
    this.showEntry.set(true);
  }

  protected async onUserFieldChange(change: { name: string; value: any }): Promise<void> {
    if (change.name === 'roleIds') await this.loadAssignedScreens(change.value ?? []);
  }

  private async loadAssignedScreens(roleIds: number[]): Promise<void> {
    if (!roleIds.length) { this.assignedScreens.set([]); return; }
    try {
      const responses = await Promise.all(roleIds.map((id) => firstValueFrom(this.http.get<RolePermissionEntry[]>(`/api/role-permissions/role/${id}`))));
      const map = new Map<number, { id: number; name: string; path: string }>();
      responses.flat().filter((p) => p.allow !== false && p.isActive !== false).forEach((p) => map.set(p.screenId, {
        id: p.screenId, name: p.screenName || `Screen ${p.screenId}`,
        path: [p.workspaceName, p.domainName, p.moduleName, p.subModuleName].filter(Boolean).join(' / '),
      }));
      this.assignedScreens.set([...map.values()].sort((a, b) => a.name.localeCompare(b.name)));
    } catch { this.assignedScreens.set([]); }
  }

  protected toggleRole(roleId: number, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.selectedRoleIds.update((list) => (checked ? [...list, roleId] : list.filter((id) => id !== roleId)));
  }

  protected async save(): Promise<void> {
    if (this.saving()) return;
    if (!this.editing() && !this.userModel['password']) {
      this.toast.error('Password is required for a new user');
      return;
    }
    const roleIds = this.userModel['roleIds'] ?? this.selectedRoleIds();
    const superAdminRoleId = this.roles().find((role) => role.code.toLowerCase() === 'superadmin')?.roleId;
    if (superAdminRoleId && roleIds.includes(superAdminRoleId) && !this.editing()?.isSuperAdmin) {
      this.toast.error('Only the tenant owner can be Super Admin.');
      return;
    }
    this.saving.set(true);
    try {
      if (this.editing()) {
        const id = this.editing()!.userId;
        await firstValueFrom(
          this.http.put(`/api/users/${id}`, {
            fullName: this.userModel['fullName'], email: this.userModel['email'], mobile: this.userModel['mobile'] || null,
            roleIds,
            status: this.userModel['status'] || 'Active',
            concurrencyVersion: this.userModel['concurrencyVersion'] || null,
          }),
        );
        this.toast.success('User updated');
      } else {
        await firstValueFrom(
          this.http.post('/api/users', {
            username: this.userModel['username'], fullName: this.userModel['fullName'], email: this.userModel['email'],
            mobile: this.userModel['mobile'] || null, password: this.userModel['password'],
            roleIds,
            status: 'Active',
          }),
        );
        this.toast.success('User created');
      }
      this.showEntry.set(false);
      await this.load();
    } catch {
      /* handled by interceptor */
    } finally {
      this.saving.set(false);
    }
  }

  protected create(): void { void this.openCreate(); }
  protected async editRow(row: Record<string, any>): Promise<void> {
    const user = this.rows().find((u) => u.userId === row['id'] || u.userId === row['userId']);
    if (user) await this.openEdit(user);
  }
  protected async deleteRow(row: Record<string, any>): Promise<void> {
    const user = this.rows().find((u) => u.userId === row['id'] || u.userId === row['userId']);
    if (user) await this.remove(user);
  }
  protected cancel(): void { this.showEntry.set(false); }
  protected refresh(): void { void this.load(); }

  protected async remove(user: UserWithRoles): Promise<void> {
    if (!confirm(`Delete user ${user.username}? This cannot be undone.`)) return;
    try {
      await firstValueFrom(this.http.delete(`/api/users/${user.userId}`));
      this.toast.success('User deleted');
      await this.load();
    } catch {
      /* handled by interceptor */
    }
  }

  protected openReset(user: UserWithRoles): void {
    this.resetUser.set(user);
    this.resetPassword.set('');
    this.resetOpen.set(true);
  }

  protected closeReset(): void {
    this.resetOpen.set(false);
  }

  protected async submitReset(): Promise<void> {
    if (this.resetSaving() || !this.resetUser()) return;
    this.resetSaving.set(true);
    try {
      await firstValueFrom(
        this.http.put(`/api/users/${this.resetUser()!.userId}/password`, { password: this.resetPassword() }),
      );
      this.toast.success('Password reset successfully');
      this.resetOpen.set(false);
    } catch {
      /* handled by interceptor */
    } finally {
      this.resetSaving.set(false);
    }
  }

  private async ensureRoles(): Promise<void> {
    if (this.roles().length > 0) return;
    try {
      const res = await firstValueFrom(this.http.get<Role[]>('/api/roles'));
      this.roles.set(res.filter((r) => r.isActive));
      this.config = { ...this.config, fields: this.config.fields.map((f) => f.name === 'roleIds' ? { ...f, options: this.roles().map((r) => ({ value: r.roleId, label: r.name })) } : f) };
    } catch {
      /* ignored */
    }
  }

  private setToggles(selected: number[]): void {
    this.selectedRoleIds.set(selected);
    this.roleToggles.set(
      this.roles().map((r) => ({ roleId: r.roleId, name: r.name, checked: selected.includes(r.roleId) })),
    );
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    try {
      const res = await firstValueFrom(
        this.http.get<Paginated<UserWithRoles>>(`/api/users?page=${this.page()}&size=${this.size()}&search=${encodeURIComponent(this.search())}`),
      );
      const items = this.canViewAllUsers()
        ? res.items
        : res.items.filter((u) => u.userId === this.auth.user()?.userId);
      this.rows.set(items);
      this.total.set(this.canViewAllUsers() ? res.totalCount : items.length);
    } catch {
      this.toast.error('Failed to load users');
    } finally {
      this.loading.set(false);
    }
  }
}
