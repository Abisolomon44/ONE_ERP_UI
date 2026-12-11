import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { BasePermission } from '../../shared/base-permission';

type GroupType = 'Customer' | 'Supplier';
interface Group { id: number; groupCode: string; groupName: string; groupType: GroupType; parentGroupId: number | null; parentGroupName: string | null; description: string | null; isActive: boolean; createdBy: number | null; createdAt: string; modifiedBy: number | null; modifiedAt: string | null; }
interface Mapping { id: number; businessPartnerId: number; partnerCode: string; partnerName: string; hasCustomerRole: boolean; hasSupplierRole: boolean; partnerGroupId: number; groupCode: string; groupName: string; groupType: GroupType; isActive: boolean; createdAt: string; }
interface Partner { id: number; partnerCode: string; partnerName: string; hasCustomerRole: boolean; hasSupplierRole: boolean; }
interface Page<T> { items: T[]; totalCount: number; pageNumber: number; pageSize: number; }
interface Details { group: Group; children: Group[]; mappings: Mapping[]; }

function errorText(error: unknown): string {
  const e = error as { error?: { message?: string }; message?: string };
  return e?.error?.message || e?.message || 'Request failed. Please try again.';
}

@Component({
  selector: 'app-partner-groups', standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, BasePermission],
  templateUrl: './partner-groups.html', styleUrl: './partner-groups.css',
})
export class PartnerGroupsPage {
  private http = inject(HttpClient);
  groups: Group[] = [];
  total = 0; page = 1; size = 25; search = ''; type = ''; active = ''; sort = 'name'; desc = false;
  loading = false; error = '';
  constructor() { void this.load(); }
  async load() {
    this.loading = true; this.error = '';
    try {
      const params: Record<string, string> = { page: String(this.page), size: String(this.size), sort: this.sort, desc: String(this.desc) };
      if (this.search.trim()) params['search'] = this.search.trim();
      if (this.type) params['type'] = this.type;
      if (this.active) params['active'] = this.active;
      const result = await firstValueFrom(this.http.get<Page<Group>>('/api/partner-groups', { params }));
      this.groups = result.items; this.total = result.totalCount;
    } catch (e) { this.error = errorText(e); } finally { this.loading = false; }
  }
  filter() { this.page = 1; void this.load(); }
  next() { if (this.page * this.size < this.total) { this.page++; void this.load(); } }
  previous() { if (this.page > 1) { this.page--; void this.load(); } }
  async status(group: Group) {
    if (!confirm(`${group.isActive ? 'Deactivate' : 'Activate'} ${group.groupName}?`)) return;
    try { await firstValueFrom(this.http.patch(`/api/partner-groups/${group.id}/status`, { isActive: !group.isActive })); await this.load(); }
    catch (e) { this.error = errorText(e); }
  }
}

@Component({
  selector: 'app-partner-group-editor', standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, BasePermission],
  templateUrl: './partner-group-editor.html', styleUrl: './partner-groups.css',
})
export class PartnerGroupEditorPage {
  private http = inject(HttpClient); private route = inject(ActivatedRoute); private router = inject(Router);
  id = Number(this.route.snapshot.paramMap.get('id') || 0);
  view = this.route.snapshot.data['mode'] === 'view';
  group: Group | null = null; children: Group[] = []; mappings: Mapping[] = []; parents: Group[] = [];
  name = ''; type: GroupType = 'Customer'; parentId: number | null = null; description = ''; active = true;
  loading = false; saving = false; error = '';
  constructor() { void this.load(); }
  async load() {
    this.loading = true; this.error = '';
    try {
      if (this.id) {
        const result = await firstValueFrom(this.http.get<Details>(`/api/partner-groups/${this.id}`));
        this.group = result.group; this.children = result.children; this.mappings = result.mappings;
        this.name = result.group.groupName; this.type = result.group.groupType; this.parentId = result.group.parentGroupId;
        this.description = result.group.description || ''; this.active = result.group.isActive;
      }
      await this.loadParents();
    } catch (e) { this.error = errorText(e); } finally { this.loading = false; }
  }
  async loadParents() {
    try { this.parents = await firstValueFrom(this.http.get<Group[]>('/api/partner-groups/dropdown', { params: { type: this.type, ...(this.id ? { excludeId: this.id } : {}) } })); }
    catch (e) { this.error = errorText(e); }
  }
  onTypeChange() { this.parentId = null; void this.loadParents(); }
  async save() {
    if (!this.name.trim()) { this.error = 'Group name is required.'; return; }
    this.saving = true; this.error = '';
    const body = { groupName: this.name.trim(), groupType: this.type, parentGroupId: this.parentId, description: this.description.trim() || null, isActive: this.active };
    try {
      const group = this.id
        ? await firstValueFrom(this.http.put<Group>(`/api/partner-groups/${this.id}`, body))
        : await firstValueFrom(this.http.post<Group>('/api/partner-groups', body));
      await this.router.navigate(['/partner-groups', group.id]);
    } catch (e) { this.error = errorText(e); } finally { this.saving = false; }
  }
}

@Component({
  selector: 'app-partner-group-mappings', standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, BasePermission],
  templateUrl: './partner-group-mappings.html', styleUrl: './partner-groups.css',
})
export class PartnerGroupMappingsPage {
  private http = inject(HttpClient);
  mappings: Mapping[] = []; partners: Partner[] = []; groups: Group[] = [];
  total = 0; page = 1; size = 25; search = ''; type = ''; active = ''; sort = 'created'; desc = true;
  formOpen = false; editing: Mapping | null = null; formType: GroupType = 'Customer'; partnerSearch = '';
  partnerId: number | null = null; groupId: number | null = null;
  existing: Mapping | null = null;
  loading = false; saving = false; error = '';
  constructor() { void this.load(); }
  async load() {
    this.loading = true; this.error = '';
    try {
      const params: Record<string, string> = { page: String(this.page), size: String(this.size), sort: this.sort, desc: String(this.desc) };
      if (this.search.trim()) params['search'] = this.search.trim();
      if (this.type) params['type'] = this.type;
      if (this.active) params['active'] = this.active;
      const result = await firstValueFrom(this.http.get<Page<Mapping>>('/api/partner-group-mappings', { params }));
      this.mappings = result.items; this.total = result.totalCount;
    } catch (e) { this.error = errorText(e); } finally { this.loading = false; }
  }
  filter() { this.page = 1; void this.load(); }
  next() { if (this.page * this.size < this.total) { this.page++; void this.load(); } }
  previous() { if (this.page > 1) { this.page--; void this.load(); } }
  async open(mapping: Mapping | null = null) {
    this.editing = mapping; this.formType = mapping?.groupType || 'Customer';
    this.partnerId = mapping?.businessPartnerId || null; this.groupId = mapping?.partnerGroupId || null;
    this.partnerSearch = mapping?.partnerName || ''; this.existing = mapping; this.formOpen = true; this.error = '';
    await this.loadChoices();
  }
  async loadChoices() {
    try {
      const [groups, partners] = await Promise.all([
        firstValueFrom(this.http.get<Group[]>('/api/partner-groups/dropdown', { params: { type: this.formType } })),
        firstValueFrom(this.http.get<Partner[]>('/api/partner-group-mappings/partners', { params: { type: this.formType, search: this.partnerSearch } })),
      ]);
      this.groups = groups; this.partners = partners;
    } catch (e) { this.error = errorText(e); }
  }
  async typeChanged() { this.partnerId = null; this.groupId = null; this.partnerSearch = ''; await this.loadChoices(); }
  async partnerChanged() {
    this.existing = null;
    if (!this.partnerId) return;
    try {
      const mappings = await firstValueFrom(this.http.get<Mapping[]>(`/api/business-partners/${this.partnerId}/groups`));
      const current = mappings.find(m => m.isActive && m.groupType === this.formType) || null;
      if (current) { this.existing = current; this.editing = current; this.groupId = current.partnerGroupId; }
    } catch (e) { this.error = errorText(e); }
  }
  async save() {
    if (!this.partnerId || !this.groupId) { this.error = 'Select a business partner and group.'; return; }
    this.saving = true; this.error = '';
    const body = { businessPartnerId: this.partnerId, partnerGroupId: this.groupId };
    try {
      if (this.editing) await firstValueFrom(this.http.put(`/api/partner-group-mappings/${this.editing.id}`, body));
      else await firstValueFrom(this.http.post('/api/partner-group-mappings', body));
      this.formOpen = false; await this.load();
    } catch (e) { this.error = errorText(e); } finally { this.saving = false; }
  }
  async deactivate(mapping: Mapping) {
    if (!confirm(`Deactivate mapping for ${mapping.partnerName}?`)) return;
    try { await firstValueFrom(this.http.patch(`/api/partner-group-mappings/${mapping.id}/deactivate`, {})); await this.load(); }
    catch (e) { this.error = errorText(e); }
  }
  roleNames(mapping: Mapping): string { return [mapping.hasCustomerRole ? 'Customer' : '', mapping.hasSupplierRole ? 'Supplier' : ''].filter(Boolean).join(', ') || '—'; }
}
