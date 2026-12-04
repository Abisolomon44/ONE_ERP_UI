import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { ThemeService } from '../../core/services/theme.service';

@Component({
  selector: 'app-company-setup',
  standalone: true,
  imports: [FormsModule],
  template: `
    <main class="setup-page">
      <div class="topbar"><span class="brand">◈ ONEERP</span><span>Company Setup Wizard</span><span class="help">Need help? Contact your administrator.</span><button type="button" class="theme-toggle" (click)="theme.toggleMode()" aria-label="Toggle color theme">{{theme.mode() === 'light' ? '☾ Dark' : '☀ Light'}}</button></div>
      <section class="setup-card"><div class="content">
        <nav class="steps" aria-label="Company setup progress">@for (name of stepNames; track name; let i = $index) {<button type="button" [class.active]="step()===i+1" [class.done]="step()>i+1" [attr.aria-current]="step()===i+1 ? 'step' : null" [disabled]="i+1>step() || saving()" (click)="step.set(i+1)"><b>{{step()>i+1 ? '✓' : i+1}}</b>{{name}}</button>}</nav>
        <div class="step-body">
        @if (step() === 1) {
          <div class="grid"><label>Company Code<input [value]="form.companyCode" readonly></label><label>Company Name *<input [(ngModel)]="form.companyName"></label></div>
        } @else if (step() === 2) {
          <div class="grid"><label>Business Type *<select [(ngModel)]="form.businessTypeId"><option [ngValue]="null">Select business type</option>@for (item of options.businessTypes; track item.value) {<option [ngValue]="item.value">{{item.label}}</option>}</select></label><label>Industry Type *<select [(ngModel)]="form.industryTypeId"><option [ngValue]="null">Select industry</option>@for (item of options.industries; track item.value) {<option [ngValue]="item.value">{{item.label}}</option>}</select></label><label>Business Category<select [(ngModel)]="form.businessCategoryId"><option [ngValue]="null">Select category</option>@for (item of options.businessCategories; track item.value) {<option [ngValue]="item.value">{{item.label}}</option>}</select></label><label>Country<select disabled [(ngModel)]="form.countryId"><option [ngValue]="null">Select country</option>@for (item of options.countries; track item.value) {<option [ngValue]="item.value">{{item.label}}</option>}</select></label><label>Base Currency *<select [(ngModel)]="form.currencyId"><option [ngValue]="null">Select currency</option>@for (item of options.currencies; track item.value) {<option [ngValue]="item.value">{{item.label}}</option>}</select></label><label>Default Language *<select disabled [(ngModel)]="form.languageId"><option [ngValue]="null">Select language</option>@for (item of options.languages; track item.value) {<option [ngValue]="item.value">{{item.label}}</option>}</select></label><label>Time Zone *<select disabled [(ngModel)]="form.timeZoneId"><option [ngValue]="null">Select time zone</option>@for (item of options.timeZones; track item.value) {<option [ngValue]="item.value">{{item.label}}</option>}</select></label></div>
        } @else if (step() === 3) {
          <div class="grid"><label>Company Logo<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" (change)="logoSelected($event)">@if (form.logoUrl) {<img class="logo-preview" [src]="form.logoUrl" alt="Company logo preview">}</label><label>Date Format<select disabled [(ngModel)]="form.dateFormat"><option value="">Select date format</option><option value="dd/MM/yyyy">DD/MM/YYYY</option><option value="MM/dd/yyyy">MM/DD/YYYY</option><option value="yyyy-MM-dd">YYYY-MM-DD</option><option value="dd-MMM-yyyy">DD-MMM-YYYY</option></select></label><label>Time Format<select disabled [(ngModel)]="form.timeFormat"><option value="">Select time format</option><option value="12-hour">12-hour</option><option value="24-hour">24-hour</option></select></label><label>Number Format<select disabled [(ngModel)]="form.numberFormat"><option value="">Select number format</option><option value="1,23,456.78">1,23,456.78 (India)</option><option value="1,234.56">1,234.56</option><option value="1.234,56">1.234,56</option><option value="1 234,56">1 234,56</option></select></label></div>
        } @else {
          <dl class="review"><div><dt>Company Code</dt><dd>{{form.companyCode}}</dd></div><div><dt>Company Name</dt><dd>{{form.companyName}}</dd></div><div><dt>PAN</dt><dd>{{form.panNumber || '—'}}</dd></div><div><dt>GST</dt><dd>{{form.gstNumber || '—'}}</dd></div></dl>
        }
        </div>
        @if (error()) { <p class="error" role="alert">{{error()}}</p> }
        <footer><button type="button" class="secondary" [disabled]="step()===1" (click)="back()">Back</button><span></span>@if (step()<4) { <button type="button" (click)="next()">Continue</button> } @else { <button type="button" [disabled]="saving()" (click)="complete()">{{saving() ? 'Saving…' : 'Complete Setup'}}</button> }</footer>
      </div></section>
    </main>
  `,
  styleUrl: './company-setup.css',
})
export class CompanySetupPage {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly theme = inject(ThemeService);
  protected readonly stepNames = ['Company', 'Classification', 'Configuration', 'Review'];
  protected readonly step = signal(1);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly options = { countries: [] as { value: number; label: string }[], businessTypes: [] as { value: number; label: string }[], industries: [] as { value: number; label: string }[], businessCategories: [] as { value: number; label: string }[], companyGroups: [] as { value: number; label: string }[], gstTypes: [] as { value: number; label: string }[], currencies: [] as { value: number; label: string }[], languages: [] as { value: number; label: string }[], timeZones: [] as { value: number; label: string }[], financialYears: [] as { value: number; label: string }[], warehouses: [] as { value: number; label: string }[] };
  protected form: any = { companyCode: 'COMP-001', companyName: '', shortName: '', abbreviation: '', businessTypeId: null, industryTypeId: null, businessCategoryId: null, countryId: null, companyGroupId: null, businessUnitId: null, gstRegistrationTypeId: null, gstNumber: '', panNumber: '', tanNumber: '', cinNumber: '', registrationNumber: '', currencyId: null, languageId: null, timeZoneId: null, website: '', email: '', phone: '', mobile: '', logoUrl: '', logoData: '', defaultFinancialYearId: null, defaultWarehouseId: null, dateFormat: '', timeFormat: '', numberFormat: '', firstDayOfWeek: '', multiBranchEnabled: true, multiWarehouseEnabled: true, multiCurrencyEnabled: false, theme: '', primaryColor: '', secondaryColor: '', remarks: '', isActive: true, isBlocked: false };

  constructor() {
    const company: any = this.auth.company();
    if (company) this.form = { ...this.form, ...company, companyCode: company.companyCode || 'COMP-001' };
    const setupKey = `oneerp-company-setup-complete:${localStorage.getItem('oneerp-erp-tenant') || 'tenant'}:${localStorage.getItem('userId') || this.auth.user()?.userId || 'user'}`;
    if (localStorage.getItem(setupKey) === '1') {
      void this.router.navigateByUrl('/dashboard');
      return;
    }
    void this.loadOptions();
  }
  private async loadOptions(): Promise<void> {
    const load = async (url: string, target: keyof typeof this.options, value: (x: any) => number, label: (x: any) => string): Promise<void> => {
      try {
        const response: any = await firstValueFrom(this.http.get(url));
        const rows = Array.isArray(response) ? response : (response?.items ?? response?.data ?? []);
        this.options[target] = rows.map((row: any) => ({ value: value(row), label: label(row) })).filter((x: any) => Number.isFinite(x.value));
      } catch { this.options[target] = []; }
    };
    await Promise.all([
      load('/api/business-types', 'businessTypes', x => Number(x.id ?? x.businessTypeId), x => x.name ?? x.businessTypeName),
      load('/api/countries', 'countries', x => Number(x.countryId ?? x.id), x => x.name),
      load('/api/industry-types', 'industries', x => Number(x.industryTypeId ?? x.id), x => x.name ?? x.industryTypeName),
      load('/api/business-categories/active', 'businessCategories', x => Number(x.businessCategoryId ?? x.id), x => x.name),
      load('/api/company-groups', 'companyGroups', x => Number(x.id ?? x.companyGroupId), x => x.groupName ?? x.name),
      load('/api/gst-registration-types', 'gstTypes', x => Number(x.gstRegistrationTypeId ?? x.id), x => x.name ?? x.registrationTypeName),
      load('/api/Administration/currencies?includeInactive=false', 'currencies', x => Number(x.id ?? x.currencyId), x => `${x.currencyCode} - ${x.currencyName}`),
      load('/api/languages', 'languages', x => Number(x.languageId ?? x.id), x => x.name ?? x.languageName),
      load('/api/timezones', 'timeZones', x => Number(x.timeZoneId ?? x.id), x => x.name ?? x.timeZoneName),
      load('/api/financial-years?includeInactive=true', 'financialYears', x => Number(x.financialYearId ?? x.id), x => `${x.code} (${x.name})`),
      load('/api/organization/warehouses/all', 'warehouses', x => Number(x.id ?? x.warehouseId), x => x.warehouseName ?? x.name),
    ]);
    const findDefault = (items: { value: number; label: string }[], terms: string[]): number | null => {
      const match = items.find(item => terms.some(term => item.label.toLowerCase().includes(term)));
      return match?.value ?? null;
    };
    if (this.form.countryId == null) this.form.countryId = findDefault(this.options.countries, ['india']);
    if (this.form.languageId == null) this.form.languageId = findDefault(this.options.languages, ['english']);
    if (this.form.timeZoneId == null) this.form.timeZoneId = findDefault(this.options.timeZones, ['asia/kolkata', 'india standard', 'kolkata']);
    if (!this.form.dateFormat) this.form.dateFormat = 'dd/MM/yyyy';
    if (!this.form.timeFormat) this.form.timeFormat = '24-hour';
    if (!this.form.numberFormat) this.form.numberFormat = '1,23,456.78';
  }
  protected next(): void {
    if (this.saving()) return;
    if (this.step() === 1 && !this.form.companyName?.trim()) { this.error.set('Company Name is required.'); return; }
    if (this.step() === 2 && ['businessTypeId', 'industryTypeId', 'countryId', 'currencyId', 'languageId', 'timeZoneId'].some(key => !(Number(this.form[key]) > 0))) { this.error.set('Business Type, Industry, Country, Currency, Language and Time Zone are required.'); return; }
    if (this.step() === 3 && (!this.form.dateFormat || !this.form.timeFormat)) { this.error.set('Date Format and Time Format are required.'); return; }
    if (this.step() === 3 && this.form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.form.email)) { this.error.set('Enter a valid email address.'); return; }
    this.error.set(''); this.step.update(v => Math.min(4, v + 1));
  }
  protected back(): void { this.error.set(''); this.step.update(v => Math.max(1, v - 1)); }
  protected logoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) { this.error.set('Please select a valid image file.'); input.value = ''; return; }
    if (file.size > 1_500_000) { this.error.set('Logo must be smaller than 1.5 MB.'); input.value = ''; return; }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      this.form.logoUrl = dataUrl;
      this.form.logoData = dataUrl.split(',', 2)[1] ?? '';
      this.error.set('');
    };
    reader.readAsDataURL(file);
  }
  protected async complete(): Promise<void> {
    if (this.saving()) return;
    if (!this.form.companyName?.trim()) { this.error.set('Company Name is required.'); return; }
    const companyId = this.auth.company()?.id;
    if (!companyId) { this.error.set('Company record was not found.'); return; }
    this.saving.set(true); this.error.set('');
    try {
      this.form.isSetupCompleted = true;
      await firstValueFrom(this.http.put(`/api/companies/${companyId}`, this.form));
      localStorage.setItem(`oneerp-company-setup-complete:${localStorage.getItem('oneerp-erp-tenant') || 'tenant'}:${localStorage.getItem('userId') || 'user'}`, '1');
      await this.router.navigateByUrl('/dashboard');
    } catch (e: any) { this.error.set(e?.error?.message || 'Unable to save company setup.'); } finally { this.saving.set(false); }
  }
}
