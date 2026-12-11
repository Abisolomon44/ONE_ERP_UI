import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { LucideAngularModule } from 'lucide-angular';
import { MasterPage, MasterConfig, MasterToolbarAction } from '../shared/master-page/master-page';
import { AdministrationService, CompanyDto, CreateCompanyRequest, UpdateCompanyRequest } 
from '../../core/services/master_service';
import { ToastService } from '../../core/services/toast.service';
import { Action } from '../../core/models';
import { PermissionService } from '../../core/services/permission.service';

@Component({
  selector: 'app-company',
  standalone: true,
  imports: [FormsModule, LucideAngularModule, MasterPage],
  templateUrl: './company.html',
  styleUrl: './company.css',
})
export class CompanyPage implements OnInit {
  private readonly admin = inject(AdministrationService);
  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);
  private readonly perm = inject(PermissionService);

  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly showEntry = signal(false);
  protected readonly companies = signal<CompanyDto[]>([]);
  protected readonly editing = signal<CompanyDto | null>(null);
  private companyLimitReached = false;
  private billingAddressTypeId: number | null = null;

  protected userModel: Record<string, any> = {};

  protected config: MasterConfig = {
    title: 'Company Master',
    description: 'Manage companies registered in the system',
    icon: 'Building2',
    api: '/api/companies',
    permissionName: 'Companies',
    createLabel: 'New Company',

    allowCreate: true,
    allowEdit: true,
    allowDelete: true,
    allowImport: false,
    allowExport: true,
    allowRefresh: true,

    columns: [
      { field: 'companyCode', header: 'Code', width: '100px' },
      { field: 'companyName', header: 'Company Name' },
      { field: 'gstNumber', header: 'GST No.' },
      { field: 'registrationNumber', header: 'Reg. No.' },
      { field: 'isActive', header: 'Active', type: 'checkbox', width: '90px' },
      { field: 'isBlocked', header: 'Blocked', type: 'checkbox', width: '90px' },
    ],

    tabs: [
      // Short Name and Abbreviation remain supported by the API but are intentionally hidden from the UI.
      { name: 'General', fields: ['companyCode', 'companyName'] },
      { name: 'Classification', fields: ['businessTypeId', 'industryTypeId', 'companyGroupId'] },
      { name: 'Statutory', fields: ['gstRegistrationTypeId', 'gstNumber', 'panNumber', 'tanNumber', 'cinNumber', 'registrationNumber'] },
      { name: 'Contact', fields: ['website', 'email', 'phone', 'mobile'] },
      { name: 'Localization', fields: ['currencyId', 'languageId', 'timeZoneId', 'dateFormat', 'timeFormat', 'numberFormat'] },
      { name: 'Configuration', fields: ['multiBranchEnabled', 'multiWarehouseEnabled', 'multiCurrencyEnabled', 'defaultFinancialYearId', 'defaultWarehouseId'] },
      { name: 'Address, Contact & Files', fields: [], entity: true, entitySections: ['address', 'contact', 'files'], entityType: 'COMPANY' },
      { name: 'Status', fields: ['isActive', 'isBlocked'] },
    ],

    fields: [
      { name: 'companyCode', label: 'Company Code', type: 'text', required: true, maxLength: 20, readonly: true },
      { name: 'companyName', label: 'Company Name', type: 'text', required: true, maxLength: 200 },
      { name: 'shortName', label: 'Short Name', type: 'text', maxLength: 50 },
      { name: 'abbreviation', label: 'Abbreviation', type: 'text', maxLength: 20 },

      { name: 'businessTypeId', label: 'Business Type', type: 'dropdown', required: true, options: [] },
      { name: 'industryTypeId', label: 'Industry Type', type: 'dropdown', required: true, options: [] },
      { name: 'companyGroupId', label: 'Company Group', type: 'dropdown', options: [] },

      { name: 'gstRegistrationTypeId', label: 'GST Registration Type', type: 'dropdown', options: [] },
      { name: 'gstNumber', label: 'GST Number', type: 'text', maxLength: 15 },
      { name: 'panNumber', label: 'PAN Number', type: 'text', maxLength: 10 },
      { name: 'tanNumber', label: 'TAN Number', type: 'text', maxLength: 10 },
      { name: 'cinNumber', label: 'CIN Number', type: 'text', maxLength: 21 },
      { name: 'registrationNumber', label: 'Registration Number', type: 'text' },

      { name: 'website', label: 'Website', type: 'text', maxLength: 200 },
      { name: 'email', label: 'Email', type: 'text', maxLength: 150 },
      { name: 'phone', label: 'Phone', type: 'text', maxLength: 30 },
      { name: 'mobile', label: 'Mobile', type: 'text', maxLength: 30 },

      { name: 'currencyId', label: 'Base Currency', type: 'dropdown', required: true, options: [] },
      { name: 'languageId', label: 'Default Language', type: 'dropdown', required: true, options: [] },
      { name: 'timeZoneId', label: 'Time Zone', type: 'dropdown', required: true, options: [] },
      { name: 'dateFormat', label: 'Date Format', type: 'text', maxLength: 20 },
      { name: 'timeFormat', label: 'Time Format', type: 'text', maxLength: 20 },
      { name: 'numberFormat', label: 'Number Format', type: 'text', maxLength: 20 },

      { name: 'multiBranchEnabled', label: 'Multi-Branch', type: 'checkbox' },
      { name: 'multiWarehouseEnabled', label: 'Multi-Warehouse', type: 'checkbox' },
      { name: 'multiCurrencyEnabled', label: 'Multi-Currency', type: 'checkbox' },
      { name: 'defaultFinancialYearId', label: 'Default Financial Year', type: 'dropdown', options: [] },
      { name: 'defaultWarehouseId', label: 'Default Warehouse', type: 'dropdown', options: [] },

      { name: 'isActive', label: 'Active', type: 'checkbox' },
      { name: 'isBlocked', label: 'Blocked', type: 'checkbox' },
    ],
  };

  ngOnInit(): void {
    if (!this.perm.has('companies.view')) {
      this.loading.set(false);
      return;
    }
    void this.loadDropdowns();
    void this.load();
    void this.loadToolbarActions();
  }

  //===========================
  // Permission-based toolbar actions (loaded from the Actions master)
  //===========================

  private async loadToolbarActions(): Promise<void> {
    try {
      const actions = await firstValueFrom(this.http.get<Action[]>('/api/actions'));
      const wanted = ['export', 'import', 'print'];
      const mapping: Record<string, { label: string; variant: MasterToolbarAction['variant'] }> = {
        export: { label: 'Export', variant: 'warning' },
        import: { label: 'Import', variant: 'success' },
        print: { label: 'Print', variant: 'secondary' },
      };
      const toolbar = (actions ?? [])
        .filter(a => a.isActive && wanted.includes(a.actionCode))
        .map<MasterToolbarAction>(a => ({
          code: a.actionCode,
          label: mapping[a.actionCode]?.label ?? a.actionName,
          variant: mapping[a.actionCode]?.variant ?? 'secondary',
        }));
      this.config = { ...this.config, toolbarActions: toolbar };
    } catch {
      /* actions are optional; toolbar simply stays empty */
    }
  }

  protected onAction(code: string): void {
    if (code === 'export') this.exportCsv();
    else if (code === 'print') this.print();
    else if (code === 'import') this.importFile();
  }

  private exportCsv(): void {
    const rows = this.companies();
    if (!rows.length) {
      this.toast.info('No records to export');
      return;
    }
    const headers = ['companyCode', 'companyName', 'gstNumber', 'registrationNumber', 'isActive', 'isBlocked'];
    const lines = [headers.join(',')];
    for (const r of rows) {
      lines.push(
        headers
          .map(h => {
            const v = (r as any)[h];
            const s = v == null ? '' : String(v);
            return `"${s.replace(/"/g, '""')}"`;
          })
          .join(',')
      );
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'companies.csv';
    a.click();
    URL.revokeObjectURL(url);
    this.toast.success('Exported companies.csv');
  }

  private print(): void {
    window.print();
  }

  private importFile(): void {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.csv';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => this.processImport(reader.result as string);
      reader.readAsText(file);
    };
    input.click();
  }

  private async processImport(csv: string): Promise<void> {
    try {
      const lines = csv.split(/\r?\n/).filter(l => l.trim());
      if (!lines.length) return;
      const headers = lines[0].split(',').map(h => h.trim());
      let ok = 0;
      let fail = 0;
      for (let i = 1; i < lines.length; i++) {
        const cells = lines[i].split(',').map(c => c.trim().replace(/^"|"$/g, ''));
        const row: Record<string, any> = {};
        headers.forEach((h, idx) => (row[h] = cells[idx]));
        if (!row['companyCode'] || !row['companyName']) {
          fail++;
          continue;
        }
        const payload: any = {
          companyCode: String(row['companyCode']).toUpperCase(),
          companyName: row['companyName'],
          shortName: row['shortName'] || null,
          abbreviation: row['abbreviation'] || null,
          businessTypeId: row['businessTypeId'] ? +row['businessTypeId'] : null,
          industryTypeId: row['industryTypeId'] ? +row['industryTypeId'] : null,
          gstRegistrationTypeId: row['gstRegistrationTypeId'] ? +row['gstRegistrationTypeId'] : null,
          gstNumber: row['gstNumber'] || null,
          panNumber: row['panNumber'] || null,
          tanNumber: row['tanNumber'] || null,
          cinNumber: row['cinNumber'] || null,
          registrationNumber: row['registrationNumber'] || null,
          currencyId: row['currencyId'] ? +row['currencyId'] : null,
          languageId: row['languageId'] ? +row['languageId'] : null,
          timeZoneId: row['timeZoneId'] ? +row['timeZoneId'] : null,
        };
        try {
          await this.admin.company.create(payload);
          ok++;
        } catch {
          fail++;
        }
      }
      this.toast.success(`Imported ${ok} compan(ies)${fail ? `, ${fail} failed` : ''}`);
      await this.load();
    } catch {
      this.toast.error('Failed to process import file');
    }
  }

  //===========================
  // Data load
  //===========================

 private async load(): Promise<void> {
  this.loading.set(true);
  try {
    if (!this.perm.has('companies.view')) {
      this.companies.set([]);
      return;
    }
    console.log('[CompanyPage] fetching companies...');
    const res = await this.admin.company.getPaged(1, 100, '');
    console.log('[CompanyPage] raw response:', res);
    console.log('[CompanyPage] items:', res?.items);
    this.companies.set(res.items ?? []);
    await this.refreshCompanyLimit();
  } catch (err) {
    console.error('[CompanyPage] load failed:', err);
  } finally {
    this.loading.set(false);
    console.log('[CompanyPage] loading finished, companies count:', this.companies().length);
  }
}
  private async loadDropdowns(): Promise<void> {
    const load = async (
      field: string,
      url: string,
      labelFn: (x: any) => string,
      valueFn: (x: any) => any
    ): Promise<void> => {
      try {
        const res: any = await firstValueFrom(this.http.get(url));
        const list: any[] = Array.isArray(res) ? res : (res?.items ?? res?.data ?? []);
        this.setOptions(field, list.map((x: any) => ({ value: valueFn(x), label: labelFn(x) })));
      } catch {
        this.setOptions(field, []);
      }
    };

    await Promise.all([
      load('currencyId', '/api/Administration/currencies?includeInactive=false', c => `${c.currencyCode} - ${c.currencyName}`, c => c.id),
      load('languageId', '/api/languages', l => l.name, l => l.languageId),
      load('timeZoneId', '/api/timezones', t => t.name, t => t.timeZoneId),
      load('industryTypeId', '/api/industry-types', i => i.name, i => i.industryTypeId),
      load('gstRegistrationTypeId', '/api/gst-registration-types', g => g.name, g => g.gstRegistrationTypeId),
      load('businessTypeId', '/api/business-types', b => b.name ?? b.businessTypeName, b => b.id ?? b.businessTypeId),
      load('companyGroupId', '/api/company-groups', g => g.groupName || g.name, g => g.id),
      load('defaultFinancialYearId', '/api/financial-years?includeInactive=true', f => `${f.code} (${f.name})`, f => f.financialYearId),
      load('defaultWarehouseId', '/api/organization/warehouses/all', w => w.warehouseName ?? w.name, w => w.id),
      this.loadBillingAddressType(),
    ]);
  }

  private async loadBillingAddressType(): Promise<void> {
    try {
      const res: any = await firstValueFrom(this.http.get('/api/address-types'));
      const types: any[] = Array.isArray(res) ? res : (res?.items ?? res?.data ?? []);
      const billing = types.find(t => String(t.name ?? '').trim().toLowerCase() === 'billing');
      this.billingAddressTypeId = billing ? Number(billing.addressTypeId) : null;
    } catch {
      this.billingAddressTypeId = null;
    }
  }

  private setOptions(fieldName: string, options: { value: any; label: string }[]): void {
    const field = this.config.fields.find((f) => f.name === fieldName);
    if (field) field.options = options;
  }

  //===========================
  // MasterPage event handlers
  //===========================

  private async refreshCompanyLimit(): Promise<boolean> {
    try {
      const response: any = await firstValueFrom(this.http.get('/api/dashboard'));
      const data = response?.data ?? response;
      const maxCompanies = Number(data?.maxCompanies ?? 0);
      const totalCompanies = Number(data?.totalCompanies ?? 0);
      this.companyLimitReached = maxCompanies > 0 && totalCompanies >= maxCompanies;
      this.config = { ...this.config, allowCreate: !this.companyLimitReached };
      return !this.companyLimitReached;
    } catch {
      // Keep the create action available if the quota endpoint is temporarily unavailable;
      // the API remains the authoritative enforcement point.
      this.companyLimitReached = false;
      this.config = { ...this.config, allowCreate: true };
      return true;
    }
  }

  protected async createCompany(): Promise<void> {
    if (!(await this.refreshCompanyLimit())) {
      this.toast.error('Company limit reached for this tenant. Upgrade the plan or contact the platform administrator.');
      return;
    }
    this.editing.set(null);
    let nextCode = '';
    try {
      const res: any = await firstValueFrom(this.http.get('/api/companies/next-code'));
      nextCode = res?.code ?? res ?? '';
    } catch {
      nextCode = '';
    }
    this.userModel = {
      companyCode: nextCode,
      companyName: '',
      shortName: '',
      abbreviation: '',
      businessTypeId: null,
      industryTypeId: null,
      companyGroupId: null,
      gstRegistrationTypeId: null,
      gstNumber: '',
      panNumber: '',
      tanNumber: '',
      cinNumber: '',
      registrationNumber: '',
      website: '',
      email: '',
      phone: '',
      mobile: '',
      currencyId: null,
      languageId: null,
      timeZoneId: null,
      // India-friendly defaults for a new company; existing company values are preserved on edit.
      dateFormat: 'dd/MM/yyyy',
      timeFormat: '24-hour',
      numberFormat: '1,23,456.78',
      multiBranchEnabled: true,
      multiWarehouseEnabled: true,
      multiCurrencyEnabled: false,
      defaultFinancialYearId: null,
      defaultWarehouseId: null,
      theme: '',
      primaryColor: '',
      secondaryColor: '',
      remarks: '',
      isActive: true,
      isBlocked: false,
      addresses: [],
      contacts: [],
      files: [],
      notes: [],
      tags: [],
    };
    this.config = { ...this.config, tabs: this.withEntityTab() };
    this.showEntry.set(true);
  }

  protected async editCompany(row: Record<string, any>): Promise<void> {
    this.editing.set(row as CompanyDto);
    this.userModel = {
      ...row,
      addresses: [],
      contacts: [],
      files: [],
      notes: [],
      tags: [],
    };
    this.config = { ...this.config, tabs: this.withEntityTab() };
    this.showEntry.set(true);

    const entityId = row['entityId'] ?? row['EntityId'];
    if (entityId == null) return;
    try {
      const entity = await this.loadEntity(entityId);
      if (entity) {
        this.userModel['addresses'] = entity.addresses ?? [];
        this.userModel['contacts'] = entity.contacts ?? [];
        this.userModel['files'] = entity.files ?? [];
        this.userModel['notes'] = entity.notes ?? [];
        this.userModel['tags'] = entity.tags ?? [];
      }
    } catch {
      /* entity fetch is optional; tab stays empty */
    }
  }

  private async loadEntity(entityId: number): Promise<any | null> {
    const res: any = await firstValueFrom(this.http.get(`/api/entities/${entityId}`));
    return res ?? null;
  }

  private withEntityTab() {
    const tabs = this.config.tabs;
    if (tabs.some(t => t.entity)) return tabs;
    return [...tabs, { name: 'Address & Contacts', fields: [] as string[], entity: true as const }];
  }

  private validateBillingAddress(): boolean {
    if (this.billingAddressTypeId == null) {
      this.toast.error('Billing address type is unavailable. Please try again.');
      return false;
    }
    const addresses: any[] = this.userModel['addresses'] ?? [];
    const billing = addresses.filter(a => Number(a?.addressTypeId) === this.billingAddressTypeId);
    if (billing.length !== 1 || addresses.length !== 1) {
      this.toast.error('Add exactly one Billing Address in Address & Contacts.');
      return false;
    }
    const address = billing[0];
    if (!address.addressLine1?.trim() || !address.postalCode?.trim() ||
        !Number(address.countryId) || !Number(address.stateId) || !Number(address.cityId)) {
      this.toast.error('Billing Address requires Address Line 1, city, state, postal code, and country.');
      return false;
    }
    return true;
  }

  /** Persist the address tab before company update so the API validates the same
   * billing address the user currently sees in the form. */
  private async syncEntityAddresses(): Promise<void> {
    const entityId = Number(this.userModel['entityId']);
    if (!Number.isInteger(entityId) || entityId <= 0) return;
    const addresses = Array.isArray(this.userModel['addresses']) ? this.userModel['addresses'] : [];
    await firstValueFrom(this.http.put(`/api/entities/${entityId}/addresses`, addresses));
  }

  protected async saveCompany(): Promise<void> {
    if (this.saving() || !this.validateBillingAddress()) return;
    this.saving.set(true);
    try {
      const editing = this.editing();
      if (editing) {
        await this.syncEntityAddresses();
        const payload: UpdateCompanyRequest = {
          companyName: this.userModel['companyName']?.trim(),
          shortName: this.userModel['shortName'] || null,
          abbreviation: this.userModel['abbreviation'] || null,
          businessTypeId: this.userModel['businessTypeId'],
          industryTypeId: this.userModel['industryTypeId'],
          companyGroupId: this.userModel['companyGroupId'] || null,
          gstRegistrationTypeId: this.userModel['gstRegistrationTypeId'] || null,
          gstNumber: this.userModel['gstNumber']?.trim().toUpperCase() || null,
          panNumber: this.userModel['panNumber']?.trim().toUpperCase() || null,
          tanNumber: this.userModel['tanNumber']?.trim().toUpperCase() || null,
          cinNumber: this.userModel['cinNumber']?.trim().toUpperCase() || null,
          registrationNumber: this.userModel['registrationNumber'] || null,
          website: this.userModel['website'] || null,
          email: this.userModel['email'] || null,
          phone: this.userModel['phone'] || null,
          mobile: this.userModel['mobile'] || null,
          currencyId: this.userModel['currencyId'],
          languageId: this.userModel['languageId'],
          timeZoneId: this.userModel['timeZoneId'],
          dateFormat: this.userModel['dateFormat'] || null,
          timeFormat: this.userModel['timeFormat'] || null,
          numberFormat: this.userModel['numberFormat'] || null,
          multiBranchEnabled: this.userModel['multiBranchEnabled'],
          multiWarehouseEnabled: this.userModel['multiWarehouseEnabled'],
          multiCurrencyEnabled: this.userModel['multiCurrencyEnabled'],
          defaultFinancialYearId: this.userModel['defaultFinancialYearId'] || null,
          defaultWarehouseId: this.userModel['defaultWarehouseId'] || null,
          theme: this.userModel['theme'] || null,
          primaryColor: this.userModel['primaryColor'] || null,
          secondaryColor: this.userModel['secondaryColor'] || null,
          remarks: this.userModel['remarks'] || null,
          isActive: this.userModel['isActive'],
          isBlocked: this.userModel['isBlocked'],
        };
        await this.admin.company.update(editing.id, payload);
      } else {
        // The prior implementation POSTed /api/entities first and then POST /api/companies —
        // two transactions with no rollback (orphaned Entity rows on failure). The backend
        // now accepts the same entity payload inside the Company create request and wraps
        // BOTH inserts in one SQL transaction, so the UI must never call /api/entities here.
        // An entityId may already be present when the user saved the "Address & Contacts"
        // tab before saving the company — it is validated (existence + not-already-linked)
        // server-side and reused instead of creating another Entity row.
        const anyEntityData =
          (this.userModel['addresses']?.length > 0) ||
          (this.userModel['contacts']?.length > 0) ||
          (this.userModel['files']?.length > 0) ||
          (this.userModel['notes']?.length > 0) ||
          (this.userModel['tags']?.length > 0);

        const entityId = this.userModel['entityId'] as number | null ?? null;

        const payload: any = {
          companyCode: this.userModel['companyCode']?.trim().toUpperCase(),
          companyName: this.userModel['companyName']?.trim(),
          shortName: this.userModel['shortName'] || null,
          abbreviation: this.userModel['abbreviation'] || null,
          businessTypeId: this.userModel['businessTypeId'],
          industryTypeId: this.userModel['industryTypeId'],
          companyGroupId: this.userModel['companyGroupId'] || null,
          gstRegistrationTypeId: this.userModel['gstRegistrationTypeId'] || null,
          gstNumber: this.userModel['gstNumber']?.trim().toUpperCase() || null,
          panNumber: this.userModel['panNumber']?.trim().toUpperCase() || null,
          tanNumber: this.userModel['tanNumber']?.trim().toUpperCase() || null,
          cinNumber: this.userModel['cinNumber']?.trim().toUpperCase() || null,
          registrationNumber: this.userModel['registrationNumber'] || null,
          website: this.userModel['website'] || null,
          email: this.userModel['email'] || null,
          phone: this.userModel['phone'] || null,
          mobile: this.userModel['mobile'] || null,
          currencyId: this.userModel['currencyId'],
          languageId: this.userModel['languageId'],
          timeZoneId: this.userModel['timeZoneId'],
          dateFormat: this.userModel['dateFormat'] || null,
          timeFormat: this.userModel['timeFormat'] || null,
          numberFormat: this.userModel['numberFormat'] || null,
          multiBranchEnabled: this.userModel['multiBranchEnabled'],
          multiWarehouseEnabled: this.userModel['multiWarehouseEnabled'],
          multiCurrencyEnabled: this.userModel['multiCurrencyEnabled'],
          defaultFinancialYearId: this.userModel['defaultFinancialYearId'] || null,
          defaultWarehouseId: this.userModel['defaultWarehouseId'] || null,
          theme: this.userModel['theme'] || null,
          primaryColor: this.userModel['primaryColor'] || null,
          secondaryColor: this.userModel['secondaryColor'] || null,
          remarks: this.userModel['remarks'] || null,
        };

        if (entityId != null) {
          payload.entityId = entityId;
        } else if (anyEntityData) {
          payload.entity = {
            addresses: this.userModel['addresses'] ?? [],
            contacts: this.userModel['contacts'] ?? [],
            files: this.userModel['files'] ?? [],
            notes: this.userModel['notes'] ?? [],
            tags: this.userModel['tags'] ?? [],
          };
        }

        await this.admin.company.create(payload);
      }
      this.showEntry.set(false);
      await this.load();
    } catch {
      /* handled by interceptor */
    } finally {
      this.saving.set(false);
    }
  }

  protected async deleteCompany(row: Record<string, any>): Promise<void> {
    if (!confirm(`Delete company "${row['companyName']}"? This cannot be undone.`)) return;
    try {
      await this.admin.company.delete(row['id']);
      await this.load();
    } catch {
      /* handled by interceptor */
    }
  }

  protected cancel(): void {
    this.showEntry.set(false);
  }

  protected refresh(): void {
    void this.load();
  }
}
