import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { PaginatedResult } from './crud';

export interface LookupItem {
  id: number;
  code?: string | null;
  name?: string | null;
}

export interface SalesLookupsDto {
  customers: LookupItem[];
  products: LookupItem[];
  units: LookupItem[];
  paymentTypes: LookupItem[];
  paymentMethods: LookupItem[];
  branches: LookupItem[];
  warehouses: LookupItem[];
  companies: LookupItem[];
  currentCompanyId: number;
}

export interface SalesItemDto {
  salesInvoiceItemId: number;
  salesInvoiceId: number;
  productId: number;
  productCodeSnapshot?: string | null;
  productNameSnapshot?: string | null;
  unitID: number;
  unitNameSnapshot?: string | null;
  batchId?: number | null;
  hsnID?: number | null;
  hsnCodeSnapshot?: string | null;
  barcodeSnapshot?: string | null;
  quantity: number;
  freeQuantity: number;
  rate: number;
  grossAmount: number;
  discountPercentage: number;
  discountAmount: number;
  taxableAmount: number;
  gstPercent: number;
  cgstPercent: number;
  sgstPercent: number;
  igstPercent: number;
  cessPercent: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  cessAmount: number;
  lineTotal: number;
  remarks?: string | null;
}

export interface SalesInvoiceDto {
  salesInvoiceId: number;
  companyId: number;
  companyNameSnapshot?: string | null;
  branchId: number;
  warehouseId: number;
  customerId: number;
  customerNameSnapshot?: string | null;
  salesInvoiceNo: string;
  invoiceDate: string;
  sourceType: string;
  salesTypeId?: number | null;
  priceListId?: number | null;
  referenceNo?: string | null;
  referenceDate?: string | null;
  totalGrossAmount: number;
  totalDiscountAmount: number;
  totalTaxableAmount: number;
  totalCGSTAmount: number;
  totalSGSTAmount: number;
  totalIGSTAmount: number;
  totalCESSAmount: number;
  totalRoundOff: number;
  grandTotal: number;
  paidAmount: number;
  balanceAmount: number;
  paymentTypeID?: number | null;
  paymentMethodID?: number | null;
  statusID: number;
  invoiceStatus: string;
  remarks?: string | null;
  isActive: boolean;
  createdByUserID: number;
  createdAt: string;
  items: SalesItemDto[];
}

export interface CreateSalesItemInput {
  productId: number;
  unitID: number;
  quantity: number;
  freeQuantity?: number;
  rate: number;
  batchId?: number | null;
  discountPercentage?: number;
  gstPercent?: number;
  cgstPercent?: number;
  sgstPercent?: number;
  igstPercent?: number;
  cessPercent?: number;
  remarks?: string | null;
}

export interface CreateSalesPaymentInput {
  amount: number;
  paymentTypeID?: number | null;
  paymentMethodID?: number | null;
  referenceNo?: string | null;
  remarks?: string | null;
}

export interface CreateSalesRequest {
  branchId: number;
  warehouseId: number;
  customerId: number;
  companyId: number;
  invoiceNumber: string;
  invoiceDate: string;
  sourceType?: string;
  salesTypeId?: number | null;
  priceListId?: number | null;
  /**
   * Company fiscal period for this invoice. Left null the server resolves it
   * from the invoice date and rejects closed or inactive periods.
   */
  financialYearId?: number | null;
  /** Set when raised inside a POS drawer session; drives cash reconciliation. */
  posSessionId?: number | null;
  counterId?: number | null;
  operatorId?: number | null;
  counterAssignmentId?: number | null;
  contextToken?: string | null;
  contextWarehouseId?: number | null;
  storeId?: number | null;
  referenceNo?: string | null;
  referenceDate?: string | null;
  paymentTypeID?: number | null;
  paymentMethodID?: number | null;
  remarks?: string | null;
  items: CreateSalesItemInput[];
  /** Every tender line. Totals are derived from this on the server. */
  payments?: CreateSalesPaymentInput[] | null;
  /** @deprecated superseded by `payments`; still accepted for older clients. */
  payment?: CreateSalesPaymentInput | null;
}

export interface UpdateSalesRequest {
  branchId: number;
  warehouseId: number;
  customerId: number;
  companyId: number;
  invoiceNumber: string;
  invoiceDate: string;
  salesTypeId?: number | null;
  priceListId?: number | null;
  financialYearId?: number | null;
  posSessionId?: number | null;
  referenceNo?: string | null;
  referenceDate?: string | null;
  paymentTypeID?: number | null;
  paymentMethodID?: number | null;
  remarks?: string | null;
  items: CreateSalesItemInput[];
}

export interface PaymentAllocationDto {
  paymentAllocationId: number;
  paymentId: number;
  referenceType: string;
  referenceId: number;
  allocatedAmount: number;
}

export interface StockTransactionDto {
  stockTransactionId: number;
  companyId: number;
  branchId: number;
  warehouseId: number;
  productId: number;
  unitId: number;
  transactionType: string;
  referenceType: string;
  referenceId: number;
  quantityIn: number;
  quantityOut: number;
  rate: number;
  balanceQuantity: number;
  transactionDate: string;
  remarks?: string | null;
}

export interface ProductStockDto {
  unitId: number;
  unitName?: string | null;
  quantity: number;
  availableQuantity: number;
  branchId: number;
  warehouseId: number;
}

@Injectable({ providedIn: 'root' })
export class SalesService {
  constructor(private readonly http: HttpClient) {}

  private assertInvoiceId(id: number): void {
    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new Error(`A valid sales invoice ID is required; received '${id}'.`);
    }
  }

  getPaged(page: number = 1, size: number = 10, search: string = ''): Promise<PaginatedResult<SalesInvoiceDto>> {
    let params = new HttpParams().set('page', page).set('size', size);
    if (search) params = params.set('search', search);
    return firstValueFrom(this.http.get<PaginatedResult<SalesInvoiceDto>>('/api/sales', { params }));
  }

  getLookups(companyId?: number | null): Promise<SalesLookupsDto> {
    const params = companyId ? new HttpParams().set('companyId', companyId) : undefined;
    return firstValueFrom(this.http.get<SalesLookupsDto>('/api/sales/lookups', { params }));
  }

  getNextNumber(companyId?: number | null): Promise<string> {
    const params = companyId ? new HttpParams().set('companyId', companyId) : undefined;
    return firstValueFrom(this.http.get<string>('/api/sales/next-number', { params }));
  }

  getById(id: number): Promise<SalesInvoiceDto> {
    this.assertInvoiceId(id);
    return firstValueFrom(this.http.get<SalesInvoiceDto>(`/api/sales/${id}`));
  }

  /** Register cancel flow — POST /api/sales/{id}/cancel { reason }. ApiResponse unwrapped by the interceptor. */
  cancel(id: number, reason: string): Promise<boolean> {
    return firstValueFrom(
      this.http.post<boolean>(`/api/sales/${id}/cancel`, { reason }),
    ).then((r) => r ?? true);
  }

  getItems(id: number): Promise<SalesItemDto[]> {
    return firstValueFrom(this.http.get<SalesItemDto[]>(`/api/sales/${id}/items`));
  }

  getPayments(id: number): Promise<PaymentAllocationDto[]> {
    this.assertInvoiceId(id);
    return firstValueFrom(this.http.get<PaymentAllocationDto[]>(`/api/sales/${id}/payments`));
  }

  getStock(id: number): Promise<StockTransactionDto[]> {
    this.assertInvoiceId(id);
    return firstValueFrom(this.http.get<StockTransactionDto[]>(`/api/sales/${id}/stock`));
  }

  getProductStock(productId: number, companyId?: number | null): Promise<ProductStockDto[]> {
    const params = companyId ? new HttpParams().set('companyId', companyId) : undefined;
    return firstValueFrom(this.http.get<ProductStockDto[]>(`/api/sales/products/${productId}/stock`, { params }));
  }

  create(request: CreateSalesRequest, idempotencyKey?: string): Promise<SalesInvoiceDto> {
    const headers = idempotencyKey ? new HttpHeaders({ 'X-Idempotency-Key': idempotencyKey }) : undefined;
    return firstValueFrom(this.http.post<SalesInvoiceDto>('/api/sales', request, { headers }));
  }

  update(id: number, request: UpdateSalesRequest): Promise<SalesInvoiceDto> {
    return firstValueFrom(this.http.put<SalesInvoiceDto>(`/api/sales/${id}`, request));
  }

  delete(id: number): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`/api/sales/${id}`)).then(() => undefined);
  }

  /**
   * Sales Register list call with the register's filter surface. The current
   * server endpoint (GET /api/sales) supports page/size/search; date and
   * status filters are applied client-side until the backend exposes them.
   */
  getRegisterPage(filters: {
    page: number;
    size: number;
    search?: string;
  }): Promise<PaginatedResult<SalesInvoiceDto>> {
    return this.getPaged(filters.page, filters.size, filters.search ?? '');
  }
}
