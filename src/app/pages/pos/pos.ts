import { Component, OnInit, inject, signal, computed, viewChild, ElementRef } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DecimalPipe } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { LucideAngularModule } from 'lucide-angular';
import {
  SalesService,
  SalesLookupsDto,
  CreateSalesRequest,
  CreateSalesItemInput,
  CreateSalesPaymentInput,
  LookupItem,
} from '../../core/services/sales.service';
import { AdministrationService, ProductDto, StockService, PaginatedResult } from '../../core/services/master_service';
import { ToastService } from '../../core/services/toast.service';
import { PermissionService } from '../../core/services/permission.service';
import { KeyboardShortcutService } from '../../core/keyboard/keyboard-shortcut.service';
import { PosService, POSHoldBillDto, POSSessionDto } from '../../core/services/pos_service';
import { BillingMasterService, PriceListDto, PriceListDetailDto } from '../../core/services/master_service';
import { FullViewService, FullViewToggle } from '../../shared/full-view';
import { ThemeService } from '../../core/services/theme.service';
import { Router } from '@angular/router';
import { SaleEntryContextPopupComponent } from '../sales-entry/sale-entry-context-popup.component';
import { SaleEntryContextResponse, SaleEntryContextService } from '../../core/services/sale-entry-context.service';

type PosMode = 'touch' | 'scan' | 'search';
type ProductViewMode = 'grid' | 'list';
type SaleStatus = 'draft' | 'held' | 'parked' | 'completed';

interface PosItem {
  productId: number | null;
  unitID: number | null;
  productName?: string | null;
  productText?: string | null;
  quantity: number;
  rate: number;
  discountPercentage: number;
  gstPercent: number;
  cgstPercent: number;
  sgstPercent: number;
  igstPercent: number;
  cessPercent: number;
  available?: number | null;
}

interface SaleSession {
  id: number;
  idempotencyKey: string | null;
  saleNumber: string;
  customerId: number | null;
  customerPhone: string;
  branchId: number | null;
  warehouseId: number | null;
  salesperson: string;
  priceList: number | null;
  date: string;
  billDiscount: number;
  paymentMethodID: number | null;
  paymentTypeID: number | null;
  paymentAmount: number;
  paymentReference: string;
  notes: string;
  items: PosItem[];
  discount: number;
  taxes: number;
  status: SaleStatus;
  isDirty: boolean;
}

@Component({
  selector: 'app-pos',
  standalone: true,
  imports: [FormsModule, DecimalPipe, LucideAngularModule, FullViewToggle, SaleEntryContextPopupComponent],
  templateUrl: './pos.html',
  styleUrl: './pos.css',
})
export class PosPage implements OnInit {
  private readonly svc = inject(SalesService);
  private readonly http = inject(HttpClient);
  private readonly stockSvc = inject(StockService);
  private readonly administration = inject(AdministrationService);
  private readonly posSvc = inject(PosService);
  private readonly billing = inject(BillingMasterService);
  protected readonly toast = inject(ToastService);
  private readonly perm = inject(PermissionService);
  private readonly el = inject(ElementRef);
  protected readonly kb = inject(KeyboardShortcutService);
  protected readonly fullView = inject(FullViewService);
  protected readonly theme = inject(ThemeService);
  private readonly router = inject(Router);
  private readonly saleContext = inject(SaleEntryContextService);
  protected readonly Math = Math;

  private readonly barcode = viewChild<ElementRef<HTMLInputElement>>('barcode');

  protected readonly canView = signal(false);
  protected readonly canManage = signal(false);
  protected readonly contextPopupOpen = signal(false);
  protected readonly contextValidated = signal(false);
  protected readonly activeContext = signal<SaleEntryContextResponse | null>(null);
  protected readonly loading = signal(false);
  protected readonly lookups = signal<SalesLookupsDto | null>(null);
  protected readonly saleSessions = signal<SaleSession[]>([]);
  protected readonly activeSaleId = signal<number | null>(null);
  protected readonly recentOpen = signal(false);
  protected readonly shortcutHelpOpen = signal(false);
  protected readonly selectedCartIndex = signal(0);
  protected readonly posSession = signal<POSSessionDto | null>(null);
  protected readonly closeSessionOpen = signal(false);
  protected readonly closeSessionSubmitting = signal(false);
  protected readonly closeSessionLoadingSummary = signal(false);
  protected closingCash: number | null = null;
  protected closingRemarks = '';
  protected readonly heldBills = signal<POSHoldBillDto[]>([]);
  protected readonly priceLists = signal<PriceListDto[]>([]);
  protected readonly priceListDetails = signal<PriceListDetailDto[]>([]);
  protected readonly holdLoading = signal(false);
  protected readonly customerSaving = signal(false);

  protected branchId: number | null = null;
  protected warehouseId: number | null = null;
  protected companyId: number | null = null;
  protected customerId: number | null = null;
  protected invoiceDate = new Date().toISOString().slice(0, 10);
  protected paymentTypeID: number | null = null;
  protected paymentMethodID: number | null = null;

  protected barcodeText = '';
  protected saleNo = '';
  protected lastSaleNumber = '';
  protected lastGrandTotal = 0;

  protected searchOpen = false;
  protected searchText = '';
  protected customerSearchOpen = false;
  protected customerSearchText = '';
  protected addCustomerOpen = false;
  protected customerDraft = { name: '', phone: '', email: '', type: 'Retail', gstin: '', address: '', city: '', state: '', pincode: '' };
  protected productResults: LookupItem[] = [];
  protected productHi = 0;

  protected readonly cart = computed<PosItem[]>(() => this.activeSale()?.items ?? []);
  protected readonly activeSale = computed<SaleSession | undefined>(() => {
    const sessions = this.saleSessions();
    const activeId = this.activeSaleId();
    return sessions.find((sale) => sale.id === activeId) ?? sessions[0];
  });

  protected readonly posMode = signal<PosMode>('touch');
  protected readonly viewMode = signal<ProductViewMode>('grid');
  protected readonly touchProducts = signal<ProductDto[]>([]);
  protected readonly productsLoading = signal(false);
  protected readonly productsLoadError = signal<string | null>(null);
  protected readonly stockByProduct = signal<Map<number, number>>(new Map());
  protected readonly activeCategory = signal<string>('All');
  protected readonly justAddedId = signal<number | null>(null);

  protected readonly categories = computed<string[]>(() => {
    const names = new Set<string>();
    for (const p of this.touchProducts()) {
      if (p.categoryName) names.add(p.categoryName);
    }
    return ['All', ...[...names].sort()];
  });

  protected readonly filteredTouchProducts = computed<ProductDto[]>(() => {
    const cat = this.activeCategory();
    return this.touchProducts().filter((p) => cat === 'All' || p.categoryName === cat);
  });

  protected readonly holdList = computed(() => this.saleSessions().filter((s) => s.status === 'held' || s.status === 'parked'));

  private kbDeregs: (() => void)[] = [];
  private posInitialized = false;

  async ngOnInit(): Promise<void> {
    this.fullView.enable();
    this.canView.set(this.perm.has('sales.view') || this.perm.has('sales.pos.view'));
    this.canManage.set(this.perm.has('sales.manage') || this.perm.has('sales.pos.view'));
    this.registerShortcuts();
    if (this.canView()) {
      const snapshot = this.saleContext.getValidatedSnapshot();
      if (snapshot) {
        try {
          const validation = await this.saleContext.validateContext(snapshot.request);
          if (validation.isValid && validation.contextToken?.trim()) {
            this.saleContext.cacheValidatedContext(snapshot.request, snapshot.context, validation.contextToken);
            await this.enterPos(snapshot.context);
          } else {
            this.saleContext.clearValidatedContext();
            this.contextPopupOpen.set(true);
          }
        } catch {
          this.saleContext.clearValidatedContext();
          this.contextPopupOpen.set(true);
        }
      } else {
        this.contextPopupOpen.set(true);
      }
    }
  }

  protected async onContextContinue(event: { contextToken: string; context: SaleEntryContextResponse }): Promise<void> {
    if (!event.contextToken?.trim()) return;
    this.contextPopupOpen.set(false);
    this.activeContext.set(event.context);
    await this.enterPos(event.context);
  }

  protected sessionIsOpen(): boolean {
    return this.contextValidated() && this.posSession()?.status === 1;
  }

  protected canCloseSession(): boolean {
    const session = this.posSession();
    const context = this.activeContext();
    return this.perm.has('pos-sessions.edit') && this.sessionIsOpen() && !!session && !!context?.counter &&
      session.posSessionId === context.posSession?.id && session.counterId === context.counter.id;
  }

  protected async openCloseSession(): Promise<void> {
    if (!this.canCloseSession() || this.closeSessionSubmitting() || this.closeSessionLoadingSummary()) return;
    this.closingCash = this.posSession()?.expectedClosingCash ?? 0;
    this.closingRemarks = '';
    this.closeSessionOpen.set(true);
    const sessionId = this.posSession()!.posSessionId;
    this.closeSessionLoadingSummary.set(true);
    try {
      const summary = await this.posSvc.shiftSummary(sessionId);
      if (this.closeSessionOpen() && this.posSession()?.posSessionId === sessionId) {
        const current = this.posSession()!;
        this.posSession.set({ ...current, expectedClosingCash: summary.expectedClosingCash });
        this.closingCash = summary.expectedClosingCash;
      }
    } catch (error: any) {
      if (this.closeSessionOpen()) this.toast.error('Could not load expected cash for this shift', error?.error?.message ?? error?.message ?? '');
    } finally {
      this.closeSessionLoadingSummary.set(false);
    }
  }

  protected cancelCloseSession(): void {
    if (this.closeSessionSubmitting()) return;
    this.closeSessionOpen.set(false);
  }

  protected async confirmCloseSession(): Promise<void> {
    const session = this.posSession();
    if (this.closeSessionSubmitting()) return;
    if (!this.canCloseSession() || !session) {
      this.toast.error('This POS session is no longer open or you are not authorized to close it.');
      this.closeSessionOpen.set(false);
      return;
    }
    if (this.closeSessionLoadingSummary()) return;
    if (this.closingCash === null || !Number.isFinite(this.closingCash) || this.closingCash < 0) {
      this.toast.error('Enter a valid actual closing cash amount.');
      return;
    }

    this.closeSessionSubmitting.set(true);
    try {
      const actualClosingCash = this.closingCash;
      await this.posSvc.closeSession(session.posSessionId, actualClosingCash, this.closingRemarks.trim() || undefined);
      this.posSession.set({
        ...session,
        status: 2,
        actualClosingCash,
        cashDifference: actualClosingCash - session.expectedClosingCash,
        closedAt: new Date().toISOString(),
        closingRemarks: this.closingRemarks.trim() || null,
      });
      this.closeSessionOpen.set(false);
      this.toast.success(`POS session ${session.sessionNumber} closed successfully. You remain signed in.`);
    } catch (error: any) {
      this.toast.error('Could not close POS session', error?.error?.message ?? error?.message ?? 'Please refresh and try again.');
    } finally {
      this.closeSessionSubmitting.set(false);
    }
  }

  protected onContextCancel(): void {
    this.contextPopupOpen.set(false);
    this.saleContext.clearValidatedContext();
    void this.router.navigate(['/sales'], { queryParams: { tab: 'list' } });
  }

  private async enterPos(context: SaleEntryContextResponse): Promise<void> {
    if (this.posInitialized) return;
    if (!context.company || !context.branch || !context.store || !context.counter || !context.operator || !context.posSession) {
      this.saleContext.clearValidatedContext();
      this.contextValidated.set(false);
      this.contextPopupOpen.set(true);
      return;
    }
    // Context validation is the gate for entering POS. Catalog and pricing are
    // auxiliary data; a transient lookup failure must not trap the operator in
    // the context popup after Continue has succeeded.
    const companyId = context.company.id;
    const branchId = context.branch.id;
    const warehouseId = context.selectedWarehouseId ?? null;
    const session = context.posSession;
    this.companyId = companyId;
    this.branchId = branchId;
    this.warehouseId = warehouseId;
    this.posSession.set({
      posSessionId: session.id, id: session.id, companyId: context.company.id, companyName: context.company.name,
      branchId: context.branch.id, branchName: context.branch.name, storeId: context.store.id, storeName: context.store.name,
      counterId: context.counter.id, counterName: context.counter.name, counterAssignmentId: context.counter.assignmentId,
      operatorId: context.operator.id, operatorNameSnapshot: context.operator.name, sessionNumber: session.sessionNumber,
      openingCash: session.openingCash, expectedClosingCash: 0, actualClosingCash: 0, cashDifference: 0,
      openedAt: session.openedAt, status: 1, createdAt: session.openedAt,
    });
    this.activeContext.set(context);
    this.contextValidated.set(true);
    this.contextPopupOpen.set(false);
    this.posInitialized = true;
    this.addSaleTab(true);

    // Load supplementary POS data in the background. Keep the selected
    // company/branch/warehouse from the validated context even if lookups
    // return defaults for a different company or are temporarily unavailable.
    const results = await Promise.allSettled([
      (async () => {
        await this.refreshLookups(companyId);
        this.alignDefaultsFromLookups();
        this.companyId = companyId;
        this.branchId = branchId;
        this.warehouseId = warehouseId;
      })(),
      this.loadTouchProducts(),
      this.loadStock(),
      this.loadPriceLists(),
    ]);
    if (results.some((result) => result.status === 'rejected')) {
      this.toast.error('POS opened, but some product or stock data could not be loaded. Refresh to try again.');
    }
  }

  ngOnDestroy(): void {
    this.fullView.exit();
    this.kbDeregs.forEach((d) => d());
    this.kbDeregs = [];
  }

  private registerShortcuts(): void {
    const reg = (cfg: Parameters<KeyboardShortcutService['register']>[0]) =>
      this.kbDeregs.push(this.kb.register(cfg));
    const G = 'POS';
    const outsideDialogs = () => !this.hasOpenDialog();
    reg({ combo: 'ctrl+n', global: true, preventDefault: true, group: G, description: 'New sale', enabled: outsideDialogs, handler: () => this.addSaleTab() });
    reg({ combo: 'ctrl+tab', global: true, preventDefault: true, group: G, description: 'Next sale', enabled: outsideDialogs, handler: () => this.moveSaleTab(1) });
    reg({ combo: 'ctrl+shift+tab', global: true, preventDefault: true, group: G, description: 'Previous sale', enabled: outsideDialogs, handler: () => this.moveSaleTab(-1) });
    reg({ combo: 'f1', preventDefault: true, group: G, description: 'Focus product search', enabled: outsideDialogs, handler: () => this.focusBarcode() });
    reg({ combo: 'f2', preventDefault: true, group: G, description: 'New sale', enabled: outsideDialogs, handler: () => this.addSaleTab() });
    reg({ combo: 'f3', preventDefault: true, group: G, description: 'Hold sale', enabled: outsideDialogs, handler: () => void this.holdCurrentSale() });
    reg({ combo: 'f4', preventDefault: true, group: G, description: 'Search customer', enabled: outsideDialogs, handler: () => this.customerSearchOpen = true });
    reg({ combo: 'f5', preventDefault: true, group: G, description: 'Save draft', enabled: outsideDialogs, handler: () => void this.parkCurrentSale() });
    reg({ combo: 'f6', preventDefault: true, group: G, description: 'Focus cart', enabled: outsideDialogs, handler: () => this.focusCart() });
    reg({ combo: 'f7', preventDefault: true, group: G, description: 'Focus payment method', enabled: outsideDialogs, handler: () => this.focusPaymentMethod() });
    reg({ combo: 'f8', preventDefault: true, group: G, description: 'Focus amount received', enabled: outsideDialogs, handler: () => this.focusField('paymentAmount') });
    reg({ combo: 'f9', preventDefault: true, group: G, description: 'Complete sale', enabled: () => outsideDialogs() && !this.loading(), handler: () => void this.checkout() });
    reg({ combo: 'shift+?', preventDefault: true, group: G, description: 'Show keyboard shortcuts', enabled: outsideDialogs, handler: () => this.shortcutHelpOpen.set(true) });
    reg({ combo: 'shift++', preventDefault: true, group: G, description: 'Increase selected cart quantity', enabled: () => outsideDialogs() && this.cartHasFocus(), handler: () => this.adjustSelectedQuantity(1) });
    reg({ combo: '-', preventDefault: true, group: G, description: 'Decrease selected cart quantity', enabled: () => outsideDialogs() && this.cartHasFocus(), handler: () => this.adjustSelectedQuantity(-1) });
    reg({ combo: 'delete', preventDefault: true, group: G, description: 'Remove selected cart item', enabled: () => outsideDialogs() && this.cartHasFocus(), handler: () => void this.removeSelectedCartItem() });
    reg({ combo: 'arrowup', preventDefault: true, group: G, description: 'Select previous cart item', enabled: () => outsideDialogs() && this.cartHasFocus(), handler: () => this.moveCartSelection(-1) });
    reg({ combo: 'arrowdown', preventDefault: true, group: G, description: 'Select next cart item', enabled: () => outsideDialogs() && this.cartHasFocus(), handler: () => this.moveCartSelection(1) });
    reg({ combo: 'escape', global: true, preventDefault: true, group: G, description: 'Close dialog or exit full view', handler: () => this.escapeAction() });
  }

  private hasOpenDialog(): boolean {
    return this.contextPopupOpen() || this.searchOpen || this.recentOpen() || this.customerSearchOpen || this.addCustomerOpen || this.shortcutHelpOpen();
  }

  private escapeAction(): void {
    if (this.contextPopupOpen()) return;
    if (this.searchOpen) {
      this.searchOpen = false;
      return;
    }
    if (this.recentOpen()) {
      this.recentOpen.set(false);
      return;
    }
    if (this.customerSearchOpen) { this.customerSearchOpen = false; return; }
    if (this.addCustomerOpen) { this.addCustomerOpen = false; return; }
    if (this.shortcutHelpOpen()) { this.shortcutHelpOpen.set(false); return; }
    this.fullView.exit();
  }

  protected posShortcutItems(): { combo: string; description?: string }[] {
    return this.kb.getHelp().filter((item) => item.group === 'POS');
  }

  protected focusCart(): void {
    const root = this.el.nativeElement as HTMLElement;
    const target = root.querySelector('[data-field="cart"]') as HTMLElement | null;
    target?.focus();
    this.selectCartRow(Math.min(this.selectedCartIndex(), Math.max(0, this.cart().length - 1)));
  }

  protected focusPaymentMethod(): void {
    const root = this.el.nativeElement as HTMLElement;
    (root.querySelector('[data-field="paymentMethod"] button') as HTMLElement | null)?.focus();
  }

  protected selectCartRow(index: number): void {
    this.selectedCartIndex.set(Math.max(0, Math.min(index, this.cart().length - 1)));
  }

  private cartHasFocus(): boolean {
    return !!(this.el.nativeElement as HTMLElement).querySelector('[data-field="cart"]')?.contains(document.activeElement);
  }

  private moveCartSelection(offset: number): void {
    const count = this.cart().length;
    if (!count) return;
    const index = (this.selectedCartIndex() + offset + count) % count;
    this.selectCartRow(index);
    (this.el.nativeElement as HTMLElement).querySelector(`[data-cart-row="${index}"]`)?.scrollIntoView({ block: 'nearest' });
  }

  private adjustSelectedQuantity(delta: number): void {
    const index = this.selectedCartIndex();
    const item = this.cart()[index];
    if (item) this.setItemQuantity(index, item.quantity + delta);
  }

  private async removeSelectedCartItem(): Promise<void> {
    const item = this.cart()[this.selectedCartIndex()];
    if (!item) return;
    if (window.confirm(`Remove ${this.itemLabel(item)} from this sale?`)) this.removeItem(this.selectedCartIndex());
  }

  private alignDefaultsFromLookups(): void {
    this.branchId = this.lookups()?.branches?.[0]?.id ?? null;
    this.warehouseId = this.lookups()?.warehouses?.[0]?.id ?? null;
    this.companyId = this.lookups()?.currentCompanyId ?? this.lookups()?.companies?.[0]?.id ?? null;
    this.paymentTypeID = this.lookups()?.paymentTypes?.[0]?.id ?? null;
    this.invoiceDate = new Date().toISOString().slice(0, 10);
  }

  private async refreshLookups(companyId?: number): Promise<void> {
    this.lookups.set(await this.svc.getLookups(companyId));
  }

  private async loadTouchProducts(): Promise<void> {
    this.productsLoading.set(true);
    this.productsLoadError.set(null);
    try {
      const result = await this.administration.products.getPaged(1, 500, '', this.companyId);
      this.touchProducts.set((result.items ?? []).filter((product) => product.isSaleable && product.isActive));
    } catch (error: any) {
      this.productsLoadError.set(error?.error?.message ?? error?.message ?? 'Could not load products.');
      throw error;
    } finally {
      this.productsLoading.set(false);
    }
  }

  protected async reloadTouchProducts(): Promise<void> {
    try {
      await this.loadTouchProducts();
    } catch {
      this.toast.error('Products could not be loaded. Check your connection and retry.');
    }
  }

  private async loadStock(): Promise<void> {
    const page = await this.stockSvc.getPaged(1, 500, '', this.warehouseId, null);
    const map = new Map<number, number>();
    for (const stock of page.items ?? []) {
      map.set(stock.productId, stock.availableQuantity ?? 0);
    }
    this.stockByProduct.set(map);
  }

  private async loadPriceLists(): Promise<void> {
    try {
      const result = await this.billing.priceLists.getPaged(1, 500, '');
      const lists = (result.items ?? []).filter((list) => list.isActive);
      this.priceLists.set(lists);
      const defaultList = lists.find((list) => list.isDefault) ?? lists[0];
      if (defaultList) await this.loadPriceListDetails(defaultList.priceListId);
    } catch {
      this.priceLists.set([]);
    }
  }

  private async loadCurrentSession(): Promise<void> {
    if (!this.perm.has('pos-sessions.view') && !this.perm.has('sales.pos.view')) {
      this.posSession.set(null);
      return;
    }
    try {
      const result = await this.posSvc.posSessions.getPaged({
        companyId: this.companyId ?? 0,
        branchId: this.branchId,
        status: 1,
        page: 1,
        size: 50,
      });
      this.posSession.set(result.items?.[0] ?? null);
    } catch {
      this.posSession.set(null);
    }
  }

  private async loadPriceListDetails(priceListId: number | null): Promise<void> {
    if (!priceListId) { this.priceListDetails.set([]); return; }
    try {
      this.priceListDetails.set(await this.billing.priceLists.getDetails(priceListId));
    } catch {
      this.priceListDetails.set([]);
    }
  }

  private buildSession(index = 1): SaleSession {
    return {
      id: Date.now() + Math.random(),
      idempotencyKey: null,
      saleNumber: `Sale #${index}`,
      customerId: this.customerId,
      customerPhone: '',
      branchId: this.branchId,
      warehouseId: this.warehouseId,
      salesperson: '',
      priceList: this.priceLists().find((list) => list.isDefault)?.priceListId ?? this.priceLists()[0]?.priceListId ?? null,
      date: this.invoiceDate,
      billDiscount: 0,
      paymentMethodID: this.paymentMethodID,
      paymentTypeID: this.paymentTypeID,
      paymentAmount: 0,
      paymentReference: '',
      notes: '',
      items: [],
      discount: 0,
      taxes: 0,
      status: 'draft',
      isDirty: false,
    };
  }

  private syncFormFromActiveSale(): void {
    const active = this.activeSale();
    if (!active) return;
    this.customerId = active.customerId ?? null;
    this.branchId = active.branchId ?? this.branchId;
    this.warehouseId = active.warehouseId ?? this.warehouseId;
    this.invoiceDate = active.date || new Date().toISOString().slice(0, 10);
    this.paymentMethodID = active.paymentMethodID ?? null;
  }

  private updateActiveSale(mutator: (sale: SaleSession) => void): void {
    const current = this.activeSale();
    if (!current) return;
    const nextSale: SaleSession = {
      ...current,
      items: [...current.items],
      isDirty: true,
    };
    mutator(nextSale);
    this.saleSessions.update((sessions) => sessions.map((sale) => (sale.id === current.id ? nextSale : sale)));
    this.syncFormFromActiveSale();
  }

  protected addSaleTab(forceFirst = false): void {
    if (!forceFirst && !this.sessionIsOpen()) {
      this.toast.error('Open a valid POS session before starting another sale.');
      return;
    }
    const sessions = this.saleSessions();
    if (!sessions.length || forceFirst) {
      const newSale = this.buildSession(Math.max(1, sessions.length + 1));
      this.saleSessions.set([newSale]);
      this.activeSaleId.set(newSale.id);
      this.syncFormFromActiveSale();
      return;
    }

    const newSale = this.buildSession(sessions.length + 1);
    this.saleSessions.update((list) => [...list, newSale]);
    this.activeSaleId.set(newSale.id);
    this.syncFormFromActiveSale();
  }

  protected switchSale(saleId: number): void {
    this.activeSaleId.set(saleId);
    this.syncFormFromActiveSale();
  }

  protected moveSaleTab(offset: number): void {
    const sessions = this.saleSessions();
    if (!sessions.length) return;
    const currentIndex = sessions.findIndex((sale) => sale.id === this.activeSaleId());
    const nextIndex = currentIndex >= 0 ? (currentIndex + offset + sessions.length) % sessions.length : 0;
    this.switchSale(sessions[nextIndex].id);
  }

  protected closeSale(saleId: number): void {
    const sessions = this.saleSessions();
    if (sessions.length <= 1) {
      const resetSale = this.buildSession(1);
      this.saleSessions.set([resetSale]);
      this.activeSaleId.set(resetSale.id);
      this.syncFormFromActiveSale();
      return;
    }

    const remaining = sessions.filter((sale) => sale.id !== saleId);
    const previousActive = remaining[0];
    this.saleSessions.set(remaining);
    this.activeSaleId.set(previousActive.id);
    this.syncFormFromActiveSale();
  }

  protected setActiveField<T extends 'customerId' | 'branchId' | 'warehouseId' | 'paymentMethodID'>(field: T, value: SaleSession[T]): void {
    this.updateActiveSale((sale) => {
      sale[field] = value;
      sale.isDirty = true;
    });
    if (field === 'customerId') this.customerId = value as number | null;
    if (field === 'branchId') this.branchId = value as number | null;
    if (field === 'warehouseId') this.warehouseId = value as number | null;
    if (field === 'paymentMethodID') this.paymentMethodID = value as number | null;
  }

  protected setActiveValue<T extends 'customerPhone' | 'salesperson' | 'billDiscount' | 'paymentTypeID' | 'paymentAmount' | 'paymentReference' | 'notes'>(field: T, value: SaleSession[T]): void {
    this.updateActiveSale((sale) => {
      sale[field] = value;
    });
  }

  protected async setPriceList(value: number | null): Promise<void> {
    await this.loadPriceListDetails(value);
    this.updateActiveSale((sale) => { sale.priceList = value; });
    const list = this.priceLists().find((item) => item.priceListId === value);
    this.updateActiveSale((sale) => {
      for (const item of sale.items) {
        const price = this.priceListDetails().find((detail) => detail.productId === item.productId && detail.priceTypeId === list?.priceTypeId && (!detail.unitId || detail.unitId === item.unitID));
        item.rate = price?.price ?? this.touchProducts().find((product) => product.id === item.productId)?.salesPrice ?? item.rate;
      }
    });
  }

  protected productPrice(product: ProductDto): number {
    const list = this.priceLists().find((item) => item.priceListId === this.activeSale()?.priceList);
    const detail = this.priceListDetails().find((item) => item.productId === product.id && item.priceTypeId === list?.priceTypeId && (!item.unitId || item.unitId === product.uomId));
    return detail?.price ?? product.salesPrice ?? 0;
  }

  protected setItemQuantity(index: number, quantity: number): void {
    this.updateActiveSale((sale) => {
      const item = sale.items[index];
      if (item) item.quantity = Math.max(0, quantity);
    });
  }

  protected customerName(): string {
    const id = this.activeSale()?.customerId;
    return this.lookups()?.customers.find((customer) => customer.id === id)?.name ?? 'Walk-in Customer';
  }

  protected selectedCustomer(): LookupItem | undefined {
    const id = this.activeSale()?.customerId;
    return this.lookups()?.customers.find((customer) => customer.id === id);
  }

  protected filteredCustomers(): LookupItem[] {
    const query = this.customerSearchText.trim().toLowerCase();
    const customers = this.lookups()?.customers ?? [];
    if (!query) return customers.slice(0, 30);
    return customers.filter((customer) => `${customer.name ?? ''} ${customer.code ?? ''}`.toLowerCase().includes(query)).slice(0, 30);
  }

  protected chooseCustomer(customerId: number | null): void {
    this.setActiveField('customerId', customerId);
    this.customerSearchOpen = false;
  }

  protected async saveCustomer(): Promise<void> {
    const name = this.customerDraft.name.trim();
    const phone = this.customerDraft.phone.trim();
    if (!name || !phone) {
      this.toast.error('Customer name and mobile number are required');
      return;
    }
    if (this.customerSaving()) return;
    this.customerSaving.set(true);
    try {
      const roles = await firstValueFrom(this.http.get<Array<{ businessPartnerRoleId: number; code: string; name: string; isActive: boolean }>>('/api/business-partner-roles?includeInactive=false'));
      const customerRole = roles.find((role) => role.isActive && (/customer/i.test(role.code) || /customer/i.test(role.name)));
      if (!customerRole) throw new Error('An active Customer business partner role is required.');
      const partnerCode = await firstValueFrom(this.http.get<string>('/api/business-partners/next-code'));
      await firstValueFrom(this.http.post('/api/business-partners', {
        partnerCode,
        partnerName: name,
        patnerRoleIds: String(customerRole.businessPartnerRoleId),
        contactPerson: null,
        mobileNo: phone,
        email: this.customerDraft.email.trim() || null,
        taxRegistrationNo: this.customerDraft.gstin.trim() || null,
        creditLimit: 0,
        creditDays: 0,
        paymentTermId: null,
        currencyId: null,
        priceListId: this.activeSale()?.priceList ?? null,
        notes: [this.customerDraft.address, this.customerDraft.city, this.customerDraft.state, this.customerDraft.pincode].map((value) => value.trim()).filter(Boolean).join(', ') || null,
        isActive: true,
      }));
      await this.refreshLookups();
      const customer = this.lookups()?.customers.find((item) => item.code === partnerCode || item.name?.toLowerCase() === name.toLowerCase());
      if (customer) {
        this.chooseCustomer(customer.id);
        this.updateActiveSale((sale) => { sale.customerPhone = phone; });
      }
      this.customerDraft = { name: '', phone: '', email: '', type: 'Retail', gstin: '', address: '', city: '', state: '', pincode: '' };
      this.addCustomerOpen = false;
      this.toast.success('Customer created');
    } catch (e: any) {
      this.toast.error('Could not create customer', e?.error?.message ?? e?.message ?? '');
    } finally {
      this.customerSaving.set(false);
    }
  }

  protected setActiveInvoiceDate(value: string): void {
    this.invoiceDate = value;
    this.updateActiveSale((sale) => {
      sale.date = value;
      sale.isDirty = true;
    });
  }

  protected onWarehouseChange(): void {
    const active = this.activeSale();
    if (!active) return;
    this.updateActiveSale((sale) => {
      sale.warehouseId = this.warehouseId;
      sale.isDirty = true;
    });
    this.focusBarcode();
  }

  protected async openRecent(): Promise<void> {
    const branch = this.activeSale()?.branchId ?? this.branchId ?? 0;
    this.holdLoading.set(true);
    try {
      const result = await this.posSvc.heldBills(branch, 1, 100);
      this.heldBills.set(result.items ?? []);
    } catch (e: any) {
      this.toast.error('Could not load held sales', e?.error?.message ?? e?.message ?? '');
    } finally {
      this.holdLoading.set(false);
    }
    this.recentOpen.set(true);
  }

  protected async restoreRecentSale(hold: POSHoldBillDto): Promise<void> {
    this.holdLoading.set(true);
    try {
      const restored = await this.posSvc.recallBill(hold.posHoldBillId);
      const sale = JSON.parse(restored.cartJson ?? hold.cartJson ?? '') as SaleSession;
      sale.id = Date.now() + Math.random();
      sale.saleNumber = restored.holdNumber || hold.holdNumber;
      sale.status = 'draft';
      sale.isDirty = false;
      this.saleSessions.update((list) => [...list, sale]);
      this.activeSaleId.set(sale.id);
      this.syncFormFromActiveSale();
      this.heldBills.update((list) => list.filter((item) => item.posHoldBillId !== hold.posHoldBillId));
      this.recentOpen.set(false);
    } catch (e: any) {
      this.toast.error('Could not recall held sale', e?.error?.message ?? e?.message ?? '');
    } finally {
      this.holdLoading.set(false);
    }
  }

  protected async holdCurrentSale(): Promise<void> {
    if (!this.sessionIsOpen()) { this.toast.error('An open POS session is required to hold a sale.'); return; }
    await this.persistCurrentSale('held');
  }

  protected async parkCurrentSale(): Promise<void> {
    if (!this.sessionIsOpen()) { this.toast.error('An open POS session is required to save a sale.'); return; }
    await this.persistCurrentSale('parked');
  }

  private async persistCurrentSale(status: 'held' | 'parked'): Promise<void> {
    if (this.holdLoading()) return;
    const sale = this.activeSale();
    if (!sale?.branchId) { this.toast.error('Select a branch before holding the sale.'); return; }
    if (!sale.items.length) { this.toast.error('Add at least one product before saving this sale.'); return; }
    this.holdLoading.set(true);
    try {
      const savedSale = { ...sale, status, isDirty: false };
      const held = await this.posSvc.holdBill({
        branchId: sale.branchId,
        storeId: this.posSession()?.storeId,
        counterId: this.posSession()?.counterId,
        customerId: sale.customerId,
        customerName: this.customerName(),
        itemCount: sale.items.length,
        totalAmount: this.saleTotal(sale),
        cartJson: JSON.stringify(savedSale),
      });
      this.saleSessions.update((list) => list.map((item) => item.id === sale.id ? savedSale : item));
      this.toast.success(status === 'held' ? `Sale held as ${held.holdNumber}` : `Draft saved as ${held.holdNumber}`);
    } catch (e: any) {
      this.toast.error('Could not hold sale', e?.error?.message ?? e?.message ?? '');
    } finally {
      this.holdLoading.set(false);
    }
  }

  protected saleTabLabel(sale: SaleSession): string {
    return sale.isDirty ? `${sale.saleNumber} *` : sale.saleNumber;
  }

  protected saleCustomerName(sale: SaleSession): string {
    return this.lookups()?.customers.find((customer) => customer.id === sale.customerId)?.name ?? 'Walk-in Customer';
  }

  protected saleTotal(sale: SaleSession): number {
    return round2(sale.items.reduce((sum, item) => sum + this.lineTotal(item), 0) - sale.billDiscount);
  }

  protected saleTabState(sale: SaleSession): string {
    return sale.status === 'held' ? 'Held' : sale.status === 'parked' ? 'Parked' : sale.isDirty ? 'Dirty' : 'Open';
  }

  protected focusField(name: string): void {
    const node = (this.el.nativeElement as HTMLElement).querySelector(`[data-field="${name}"]`) as HTMLInputElement | HTMLSelectElement | null;
    node?.focus();
  }

  protected setCategory(name: string): void {
    this.activeCategory.set(name);
  }

  protected setViewMode(mode: ProductViewMode): void {
    this.viewMode.set(mode);
  }

  protected setPosMode(mode: PosMode): void {
    this.posMode.set(mode);
    if (mode === 'scan') this.focusBarcode();
    if (mode === 'search') this.openSearch();
  }

  protected stockQty(p: ProductDto): number | null {
    return p.isStockItem ? this.stockByProduct().get(p.id) ?? 0 : null;
  }

  protected stockLabel(p: ProductDto): string {
    const qty = this.stockQty(p);
    if (qty == null) return '';
    if (qty <= 0) return 'Out of Stock';
    if (qty <= 5) return `Low Stock ${qty}`;
    return `Stock ${qty}`;
  }

  protected canTapProduct(p: ProductDto): boolean {
    const qty = this.stockQty(p);
    return qty == null || qty > 0;
  }

  protected tapProduct(p: ProductDto): void {
    if (!this.canTapProduct(p)) return;
    void this.addLine({ id: p.id, code: p.productCode, name: p.productName });
    this.justAddedId.set(p.id);
    setTimeout(() => {
      if (this.justAddedId() === p.id) this.justAddedId.set(null);
    }, 350);
  }

  protected focusBarcode(): void {
    this.barcode()?.nativeElement?.focus();
  }

  protected openSearch(): void {
    this.searchOpen = true;
    this.searchText = '';
    this.productQuery('');
    setTimeout(() => {
      const node = (this.el.nativeElement as HTMLElement).querySelector('[data-pos-search]') as HTMLInputElement | null;
      node?.focus();
    });
  }

  protected onSearchType(value: string): void {
    this.searchText = value;
    this.productQuery(value);
  }

  private productQuery(q: string): void {
    const query = q.trim().toLowerCase();
    const all = this.lookups()?.products ?? [];
    this.productResults = query
      ? all.filter((p) => p.name?.toLowerCase().includes(query) || p.code?.toLowerCase().includes(query))
      : all.slice(0, 60);
    this.productHi = 0;
  }

  protected moveHi(delta: number): void {
    const n = this.productResults.length;
    if (!n) return;
    this.productHi = (this.productHi + delta + n) % n;
  }

  protected pickProduct(p: LookupItem): void {
    this.searchOpen = false;
    this.searchText = '';
    this.barcodeText = '';
    void this.addLine(p);
    this.focusBarcode();
  }

  protected async onBarcodeEnter(): Promise<void> {
    const val = this.barcodeText.trim();
    if (!val) return;
    try {
      const weighted = await this.billing.barcodes.parseWeight(val);
      if (weighted?.valid && weighted.productId) {
        await this.addLine({ id: weighted.productId, code: weighted.productCode, name: weighted.productName }, Number(weighted.quantity) || 1);
        this.barcodeText = '';
        return;
      }
    } catch { /* continue with packaging and normal barcode lookup */ }
    try {
      const packaging = await this.billing.barcodes.resolvePackaging(val);
      if (packaging?.productId) {
        await this.addLine({ id: packaging.productId, code: val }, Number(packaging.conversionQuantity) || 1);
        this.barcodeText = '';
        return;
      }
    } catch { /* continue with normal barcode lookup */ }
    try {
      const resolved = await this.billing.barcodes.lookup(val);
      if (resolved?.productId) {
        await this.addLine({ id: resolved.productId, name: resolved.productName ?? undefined, code: resolved.barcode }, 1);
        this.barcodeText = '';
        return;
      }
    } catch { /* fall back to existing product-code/name search */ }
    const barcode = val.toLowerCase();
    const match =
      this.lookups()?.products.find(
        (p) => (p.code ?? '').toLowerCase() === barcode || (p.name ?? '').toLowerCase() === barcode,
      ) ||
      this.lookups()?.products.find(
        (p) => (p.code ?? '').toLowerCase().includes(barcode) || (p.name ?? '').toLowerCase().includes(barcode),
      );
    if (match) {
      void this.addLine(match);
      this.barcodeText = '';
    } else {
      this.toast.error(`Product not found: ${val}`);
      this.barcodeText = '';
    }
  }

  private async addLine(p: LookupItem, quantity = 1): Promise<void> {
    let unitId = this.lookups()?.units?.[0]?.id ?? null;
    let available: number | null = null;
    try {
      const stocks = await this.svc.getProductStock(p.id);
      if (stocks.length) {
        const picked = stocks.find((s) => this.warehouseId == null || s.warehouseId === this.warehouseId) ?? stocks[0];
        unitId = picked.unitId;
        available = picked.availableQuantity;
      }
    } catch {
      // best effort stock lookup
    }

    const product = this.touchProducts().find((candidate) => candidate.id === p.id);
    const list = this.priceLists().find((item) => item.priceListId === this.activeSale()?.priceList);
    const productPrice = this.priceListDetails().find((detail) => detail.productId === p.id && detail.priceTypeId === list?.priceTypeId && (!detail.unitId || detail.unitId === unitId))?.price ?? product?.salesPrice ?? 0;

    this.updateActiveSale((sale) => {
      const existing = sale.items.find((item) => item.productId === p.id && item.unitID === unitId);
      if (existing) {
        existing.quantity += quantity;
        if (available != null) existing.available = available;
        return;
      }

      sale.items.push({
        productId: p.id,
        unitID: unitId,
        productName: p.name,
        productText: `${p.name} (${p.code})`,
        quantity,
        rate: productPrice,
        discountPercentage: 0,
        gstPercent: 0,
        cgstPercent: 0,
        sgstPercent: 0,
        igstPercent: 0,
        cessPercent: 0,
        available,
      });
    });
  }

  protected removeItem(index: number): void {
    this.updateActiveSale((sale) => {
      sale.items = sale.items.filter((_, i) => i !== index);
      sale.isDirty = true;
    });
  }

  protected clearCart(): void {
    if (!this.cart().length) return;
    const ok = window.confirm('Clear the active cart?');
    if (!ok) return;
    this.updateActiveSale((sale) => {
      sale.items = [];
      sale.isDirty = true;
    });
  }

  protected itemLabel(it: PosItem): string {
    return it.productText ?? it.productName ?? '';
  }

  protected lineBase(it: PosItem): number {
    return (it.quantity || 0) * (it.rate || 0);
  }

  protected lineDisc(it: PosItem): number {
    return (this.lineBase(it) * (it.discountPercentage || 0)) / 100;
  }

  protected lineTaxable(it: PosItem): number {
    return round2(this.lineBase(it) - this.lineDisc(it));
  }

  protected lineCgst(it: PosItem): number {
    return round2((this.lineTaxable(it) * (it.cgstPercent || 0)) / 100);
  }

  protected lineSgst(it: PosItem): number {
    return round2((this.lineTaxable(it) * (it.sgstPercent || 0)) / 100);
  }

  protected lineIgst(it: PosItem): number {
    return round2((this.lineTaxable(it) * (it.igstPercent || 0)) / 100);
  }

  protected lineCess(it: PosItem): number {
    return round2((this.lineTaxable(it) * (it.cessPercent || 0)) / 100);
  }

  protected lineTotal(it: PosItem): number {
    return round2(this.lineTaxable(it) + this.lineCgst(it) + this.lineSgst(it) + this.lineIgst(it) + this.lineCess(it));
  }

  protected get totalGross(): number {
    return round2(this.cart().reduce((sum, item) => sum + this.lineBase(item), 0));
  }

  protected get totalDiscount(): number {
    return round2(this.cart().reduce((sum, item) => sum + this.lineDisc(item), 0));
  }

  protected get taxable(): number {
    return round2(this.cart().reduce((sum, item) => sum + this.lineTaxable(item), 0));
  }

  protected get totalTax(): number {
    return round2(
      this.cart().reduce(
        (sum, item) => sum + this.lineCgst(item) + this.lineSgst(item) + this.lineIgst(item) + this.lineCess(item),
        0,
      ),
    );
  }

  protected get totalCgst(): number { return round2(this.cart().reduce((sum, item) => sum + this.lineCgst(item), 0)); }
  protected get totalSgst(): number { return round2(this.cart().reduce((sum, item) => sum + this.lineSgst(item), 0)); }
  protected get totalIgst(): number { return round2(this.cart().reduce((sum, item) => sum + this.lineIgst(item), 0)); }
  protected get totalCess(): number { return round2(this.cart().reduce((sum, item) => sum + this.lineCess(item), 0)); }

  protected get grandTotal(): number {
    return round2(Math.max(0, this.taxable + this.totalTax - (this.activeSale()?.billDiscount ?? 0)));
  }

  protected get paymentApplied(): number {
    const entered = this.activeSale()?.paymentAmount ?? 0;
    return Math.min(Math.max(0, entered), this.grandTotal);
  }

  protected get balanceOrChange(): number {
    return round2((this.activeSale()?.paymentAmount ?? this.grandTotal) - this.grandTotal);
  }

  protected async checkout(): Promise<void> {
    if (this.loading()) return;
    if (!this.canManage()) return;
    if (!this.sessionIsOpen()) {
      this.toast.error('An open POS session is required before checkout.');
      return;
    }
    if (!this.contextValidated() || !this.activeContext() || !this.saleContext.getValidatedSnapshot()) {
      this.contextValidated.set(false);
      this.contextPopupOpen.set(true);
      this.toast.error('Validate the POS counter context before checkout');
      return;
    }
    if (!this.cart().length) {
      this.toast.error('Cart is empty');
      this.focusBarcode();
      return;
    }
    const active = this.activeSale();
    if (!active?.branchId || !active.warehouseId) {
      this.toast.error('Branch and Warehouse are required');
      return;
    }

    if (!active) return;
    this.loading.set(true);
    try {
      const contextSnapshot = this.saleContext.getValidatedSnapshot();
      if (!contextSnapshot) throw new Error('POS context is missing. Reopen the counter context and retry.');
      const contextValidation = await this.saleContext.validateContext(contextSnapshot.request);
      if (!contextValidation.isValid || !contextValidation.contextToken?.trim()) {
        this.saleContext.clearValidatedContext();
        this.contextValidated.set(false);
        this.contextPopupOpen.set(true);
        throw new Error(contextValidation.message || 'POS context validation failed.');
      }
      this.saleContext.cacheValidatedContext(contextSnapshot.request, contextSnapshot.context, contextValidation.contextToken);
      const invoiceNumber = this.saleNo || (await this.svc.getNextNumber()) || 'AUTO';
      const items: CreateSalesItemInput[] = active.items.map((it) => ({
        productId: it.productId!,
        unitID: it.unitID!,
        quantity: it.quantity,
        freeQuantity: 0,
        rate: it.rate,
        discountPercentage: it.discountPercentage || 0,
        gstPercent: it.gstPercent || 0,
        cgstPercent: it.cgstPercent || 0,
        sgstPercent: it.sgstPercent || 0,
        igstPercent: it.igstPercent || 0,
        cessPercent: it.cessPercent || 0,
      }));

      const payment: CreateSalesPaymentInput = {
        amount: this.paymentApplied,
        paymentTypeID: active.paymentTypeID ?? null,
        paymentMethodID: active.paymentMethodID ?? null,
        referenceNo: active.paymentReference || null,
        remarks: 'POS sale',
      };

      const req: CreateSalesRequest = {
        branchId: active.branchId ?? this.branchId,
        warehouseId: active.warehouseId ?? this.warehouseId,
        customerId: active.customerId ?? this.customerId ?? 0,
        companyId: this.activeContext()!.company!.id,
        invoiceNumber,
        invoiceDate: active.date || this.invoiceDate,
        sourceType: 'POS',
        posSessionId: this.posSession()?.posSessionId ?? null,
        counterId: this.activeContext()!.counter!.id,
        operatorId: this.activeContext()!.operator!.id,
        counterAssignmentId: this.activeContext()!.counter!.assignmentId,
        contextToken: contextValidation.contextToken,
        contextWarehouseId: active.warehouseId,
        storeId: this.activeContext()!.store!.id,
        priceListId: active.priceList,
        referenceNo: active.paymentReference || null,
        paymentTypeID: active.paymentTypeID ?? null,
        paymentMethodID: active.paymentMethodID ?? this.paymentMethodID ?? null,
        remarks: active.notes || 'POS sale',
        items,
        payment,
      };

      active.idempotencyKey ??= globalThis.crypto?.randomUUID?.() ?? `pos-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const created = await this.svc.create(req, active.idempotencyKey);
      this.lastSaleNumber = created.salesInvoiceNo;
      this.lastGrandTotal = created.grandTotal;
      this.saleNo = '';

      this.saleSessions.update((sessions) =>
        sessions.map((sale) =>
          sale.id === active.id
            ? { ...sale, status: 'completed', isDirty: false, saleNumber: `Invoice #${created.salesInvoiceNo}` }
            : sale,
        ),
      );

      this.toast.success(`Sale ${created.salesInvoiceNo} complete`);
      this.addSaleTab();
      this.focusBarcode();
    } catch (e: any) {
      this.toast.error('Checkout failed', e?.error?.message ?? e?.message ?? '');
    } finally {
      this.loading.set(false);
    }
  }

  protected windowPrint(): void {
    window.print();
  }

  protected readonly trackByIndex = (i: number): number => i;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
