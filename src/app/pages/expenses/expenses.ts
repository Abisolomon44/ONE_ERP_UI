import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { PermissionService } from '../../core/services/permission.service';
import { ToastService } from '../../core/services/toast.service';

interface Category { expenseCategoryId: number; code: string; name: string; description?: string; isActive: boolean }
interface Expense { expenseId: number; expenseNo: string; expenseDate: string; expenseCategoryId: number; categoryName: string; description: string; payee?: string; amount: number; paymentMethodId?: number; referenceNo?: string; status: string; createdByUserId: number }
interface History { action: string; comment?: string; actionByUserId: number; actionAt: string }
interface PettyAccount { pettyCashAccountId: number; name: string; balance: number; isActive: boolean }
interface PettyTransaction { pettyCashTransactionId: number; accountName: string; direction: string; amount: number; expenseNo?: string; notes?: string; createdAt: string }
interface Recurring { recurringExpenseId: number; categoryName: string; expenseCategoryId: number; description: string; payee?: string; amount: number; frequency: string; nextRunDate: string; isActive: boolean }
interface ReportRow { categoryName: string; status: string; expenseCount: number; totalAmount: number }
interface Summary { totalCount: number; approvedTotal: number; pendingCount: number; pendingTotal: number }
interface PaymentMethod { paymentMethodId: number; name: string }

const SCREEN_TITLES: Record<string, string> = {
  dashboard: 'Expense Dashboard',
  categories: 'Expense Category Master',
  'category-new': 'Create Expense Category',
  entry: 'Expense Entry',
  register: 'Expense Register',
  details: 'Expense Details',
  petty: 'Petty Cash Management',
  approvals: 'Expense Approval',
  recurring: 'Recurring Expense',
  reports: 'Expense Reports',
};

@Component({
  selector: 'app-expenses', standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './expenses.html', styleUrl: './expenses.css',
})
export class ExpensesPage {
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly perms = inject(PermissionService);
  protected readonly screen = this.route.snapshot.data['screen'] as string || 'dashboard';
  protected readonly busy = signal(false);
  protected readonly categories = signal<Category[]>([]);
  protected readonly expenses = signal<Expense[]>([]);
  protected readonly approvedExpenses = signal<Expense[]>([]);
  protected readonly expenseTotal = signal(0);
  protected readonly expensePage = signal(1);
  protected readonly history = signal<History[]>([]);
  protected readonly accounts = signal<PettyAccount[]>([]);
  protected readonly transactions = signal<PettyTransaction[]>([]);
  protected readonly recurring = signal<Recurring[]>([]);
  protected readonly reportRows = signal<ReportRow[]>([]);
  protected readonly summary = signal<Summary | null>(null);
  protected readonly selected = signal<Expense | null>(null);
  protected readonly paymentMethods = signal<PaymentMethod[]>([]);
  protected title = SCREEN_TITLES[this.screen] ?? 'Expenses';
  protected today = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; })();
  protected filters = { from: '', to: '', status: '', categoryId: '', search: '' };
  protected categoryForm = { expenseCategoryId: 0, code: '', name: '', description: '', isActive: true };
  protected expenseForm = { expenseId: 0, expenseDate: this.today, expenseCategoryId: 0, description: '', payee: '', amount: 0, referenceNo: '', paymentMethodId: null as number | null };
  protected accountName = '';
  protected movement = { pettyCashAccountId: 0, direction: 'IN', amount: 0, expenseId: null as number | null, notes: '' };
  protected recurringForm = { recurringExpenseId: 0, expenseCategoryId: 0, description: '', payee: '', amount: 0, frequency: 'MONTHLY', nextRunDate: this.today, isActive: true };
  protected decisionComment = '';
  protected paymentForm = { paymentMethodId: 0, referenceNo: '' };

  constructor() { void this.load(); }
  protected can(code: string): boolean { return this.perms.has(code); }
  private async get<T>(url: string): Promise<T> { return firstValueFrom(this.http.get<T>(url)); }
  private async post<T>(url: string, body: unknown): Promise<T> { return firstValueFrom(this.http.post<T>(url, body)); }
  private async put<T>(url: string, body: unknown): Promise<T> { return firstValueFrom(this.http.put<T>(url, body)); }
  private err(e: unknown): void {
    const x = e as { error?: { message?: string }; message?: string };
    this.toast.error(x?.error?.message ?? x?.message ?? 'Expense action failed');
  }
  protected async load(): Promise<void> {
    this.busy.set(true);
    try {
      if (this.screen === 'categories' || this.screen === 'category-new')
        this.categories.set(await this.get<Category[]>('/api/expenses/categories?includeInactive=true'));
      if (['entry','register','details','approvals','petty','recurring','reports','dashboard'].includes(this.screen))
        this.categories.set(await this.get<Category[]>('/api/expenses/categories'));
      if (this.screen === 'entry' || this.screen === 'details') this.paymentMethods.set(await this.get<PaymentMethod[]>('/api/expenses/payment-methods'));
      if (['register','approvals'].includes(this.screen)) await this.loadExpenses();
      if (this.screen === 'dashboard') this.summary.set(await this.get<Summary>('/api/expenses/dashboard'));
      if (this.screen === 'reports') await this.loadReports();
      if (this.screen === 'petty') {
        await this.loadAccounts();
        this.transactions.set(await this.get<PettyTransaction[]>('/api/expenses/petty-cash/transactions'));
        const approved = await this.get<{ items: Expense[] }>('/api/expenses?status=APPROVED&size=100');
        this.approvedExpenses.set(approved.items);
      }
      if (this.screen === 'recurring') this.recurring.set(await this.get<Recurring[]>('/api/expenses/recurring'));
      const id = Number(this.route.snapshot.paramMap.get('id') || this.route.snapshot.queryParamMap.get('id'));
      if (id && (this.screen === 'details' || this.screen === 'entry')) {
        const expense = await this.get<Expense>(`/api/expenses/${id}`);
        this.selected.set(expense);
        if (this.screen === 'entry') this.expenseForm = {
          expenseId: id, expenseDate: expense.expenseDate.slice(0, 10), expenseCategoryId: expense.expenseCategoryId,
          description: expense.description, payee: expense.payee ?? '', amount: expense.amount,
          referenceNo: expense.referenceNo ?? '', paymentMethodId: expense.paymentMethodId ?? null,
        };
        if (this.screen === 'details') this.history.set(await this.get<History[]>(`/api/expenses/${id}/history`));
      }
    } catch (e) { this.err(e); }
    finally { this.busy.set(false); }
  }
  protected async loadExpenses(): Promise<void> {
    const q = new URLSearchParams();
    q.set('page', String(this.expensePage())); q.set('size', '25');
    if (this.screen === 'approvals') q.set('status', 'SUBMITTED');
    else {
      if (this.filters.from) q.set('from', this.filters.from);
      if (this.filters.to) q.set('to', this.filters.to);
      if (this.filters.status) q.set('status', this.filters.status);
      if (this.filters.categoryId) q.set('categoryId', this.filters.categoryId);
      if (this.filters.search) q.set('search', this.filters.search);
    }
    try { const result = await this.get<{ items: Expense[]; totalCount: number }>(`/api/expenses?${q}`); this.expenses.set(result.items); this.expenseTotal.set(result.totalCount); } catch (e) { this.err(e); }
  }
  protected applyExpenseFilters(): void { this.expensePage.set(1); void this.loadExpenses(); }
  protected changeExpensePage(delta: number): void { const next = this.expensePage() + delta; if (next < 1 || (delta > 0 && next > Math.ceil(this.expenseTotal()/25))) return; this.expensePage.set(next); void this.loadExpenses(); }
  protected editCategory(row: Category): void { this.categoryForm = { ...row, description: row.description ?? '' }; }
  protected resetCategory(): void { this.categoryForm = { expenseCategoryId: 0, code: '', name: '', description: '', isActive: true }; }
  protected async saveCategory(): Promise<void> {
    if (!this.categoryForm.code.trim() || !this.categoryForm.name.trim()) return this.toast.error('Enter category code and name');
    try {
      const { expenseCategoryId, ...body } = this.categoryForm;
      if (expenseCategoryId) await this.put(`/api/expenses/categories/${expenseCategoryId}`, body);
      else await this.post('/api/expenses/categories', body);
      this.toast.success('Category saved'); this.resetCategory();
      this.categories.set(await this.get<Category[]>('/api/expenses/categories?includeInactive=true'));
      if (this.screen === 'category-new') void this.router.navigate(['/expenses/categories']);
    } catch (e) { this.err(e); }
  }
  protected async deactivateCategory(row: Category): Promise<void> {
    if (!confirm(`Deactivate ${row.name}?`)) return;
    try { await firstValueFrom(this.http.delete(`/api/expenses/categories/${row.expenseCategoryId}`)); this.categories.set(await this.get<Category[]>('/api/expenses/categories?includeInactive=true')); }
    catch (e) { this.err(e); }
  }
  protected async saveExpense(): Promise<void> {
    const { expenseId, ...body } = this.expenseForm;
    if (!body.expenseCategoryId || !body.description.trim() || body.amount <= 0) return this.toast.error('Enter category, description and amount');
    try {
      const result = expenseId ? await this.put<{ expenseId: number }>(`/api/expenses/${expenseId}`, body) : await this.post<{ expenseId: number }>('/api/expenses', body);
      this.toast.success('Expense saved as draft');
      void this.router.navigate(['/expenses', expenseId || result.expenseId]);
    } catch (e) { this.err(e); }
  }
  protected async submit(expense: Expense): Promise<void> {
    try { await this.post(`/api/expenses/${expense.expenseId}/submit`, {}); this.toast.success('Expense submitted'); await this.load(); }
    catch (e) { this.err(e); }
  }
  protected async decide(expense: Expense, action: 'APPROVE' | 'REJECT'): Promise<void> {
    if (action === 'REJECT' && !this.decisionComment.trim()) return this.toast.error('Enter a rejection reason');
    try { await this.post(`/api/expenses/${expense.expenseId}/decision`, { action, comment: this.decisionComment || null }); this.decisionComment = ''; this.toast.success(action === 'APPROVE' ? 'Expense approved' : 'Expense rejected'); await this.load(); }
    catch (e) { this.err(e); }
  }
  protected async recordPayment(expense: Expense): Promise<void> {
    if (!this.paymentForm.paymentMethodId) return this.toast.error('Choose a payment method');
    if (!confirm(`Record external payment for ${expense.expenseNo}?`)) return;
    try { await this.post(`/api/expenses/${expense.expenseId}/record-payment`, this.paymentForm); this.toast.success('External payment recorded'); await this.load(); }
    catch (e) { this.err(e); }
  }
  private async loadAccounts(): Promise<void> { this.accounts.set(await this.get<PettyAccount[]>('/api/expenses/petty-cash/accounts')); }
  protected async addAccount(): Promise<void> {
    if (!this.accountName.trim()) return;
    try { await this.post('/api/expenses/petty-cash/accounts', { name: this.accountName }); this.accountName = ''; await this.loadAccounts(); }
    catch (e) { this.err(e); }
  }
  protected async addMovement(): Promise<void> {
    if (!this.movement.pettyCashAccountId || this.movement.amount <= 0) return this.toast.error('Choose account and positive amount');
    try {
      await this.post('/api/expenses/petty-cash/transactions', this.movement);
      this.movement = { pettyCashAccountId: this.movement.pettyCashAccountId, direction: 'IN', amount: 0, expenseId: null, notes: '' };
      this.toast.success('Movement recorded'); await this.load();
    } catch (e) { this.err(e); }
  }
  protected editRecurring(r: Recurring): void {
    this.recurringForm = { recurringExpenseId: r.recurringExpenseId, expenseCategoryId: r.expenseCategoryId,
      description: r.description, payee: r.payee ?? '', amount: r.amount, frequency: r.frequency,
      nextRunDate: r.nextRunDate.slice(0, 10), isActive: r.isActive };
  }
  protected async saveRecurring(): Promise<void> {
    const { recurringExpenseId, ...body } = this.recurringForm;
    if (!body.expenseCategoryId || !body.description.trim() || body.amount <= 0) return this.toast.error('Enter category, description and amount');
    try {
      if (recurringExpenseId) await this.put(`/api/expenses/recurring/${recurringExpenseId}`, body);
      else await this.post('/api/expenses/recurring', body);
      this.toast.success('Schedule saved');
      this.recurringForm = { recurringExpenseId: 0, expenseCategoryId: 0, description: '', payee: '', amount: 0, frequency: 'MONTHLY', nextRunDate: this.today, isActive: true };
      this.recurring.set(await this.get<Recurring[]>('/api/expenses/recurring'));
    } catch (e) { this.err(e); }
  }
  protected async generateDue(): Promise<void> {
    try { const r = await this.post<{ generated: number }>('/api/expenses/recurring/run', {}); this.toast.success(`${r.generated} draft expenses generated`); this.recurring.set(await this.get<Recurring[]>('/api/expenses/recurring')); }
    catch (e) { this.err(e); }
  }
  protected async loadReports(): Promise<void> {
    try {
      const q = new URLSearchParams(); if (this.filters.from) q.set('from', this.filters.from); if (this.filters.to) q.set('to', this.filters.to);
      this.reportRows.set(await this.get<ReportRow[]>(`/api/expenses/reports?${q}`));
    } catch (e) { this.err(e); }
  }
  protected exportReport(): void {
    const rows = [['Category','Status','Count','Amount'], ...this.reportRows().map(r => [r.categoryName,r.status,String(r.expenseCount),String(r.totalAmount)])];
    const csv = rows.map(row => row.map(cell => `"${(/^[=+\-@]/.test(cell) ? "'" + cell : cell).replaceAll('"','""')}"`).join(',')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'expense-report.csv'; a.click(); URL.revokeObjectURL(a.href);
  }
}
