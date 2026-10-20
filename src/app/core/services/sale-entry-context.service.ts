import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface LookupItem {
  id: number;
  name: string;
  code?: string | null;
}

export interface SaleEntryCompany {
  id: number;
  name: string;
  code?: string | null;
}

export interface SaleEntryBranch {
  id: number;
  companyId: number;
  name: string;
  code?: string | null;
}

export interface SaleEntryStore {
  id: number;
  branchId: number;
  name: string;
  code?: string | null;
}

export interface SaleEntryWarehouse {
  id: number;
  companyId: number;
  branchId?: number | null;
  name: string;
  code?: string | null;
  isDefault: boolean;
}

export interface SaleEntryCounter {
  assignmentId: number;
  id: number;
  code: string;
  name: string;
  assignment: string;
  storeId?: number;
  storeName?: string;
}

export interface SaleEntryOperator {
  id: number;
  code: string;
  name: string;
  type: string;
}

export interface SaleEntryPOSSession {
  id: number;
  sessionNumber: string;
  status: string | number;
  statusText?: string;
  openingCash: number;
  openedAt: string;
  openedBy: string;
}

export interface SaleEntryContextResponse {
  isValid: boolean;
  message: string | null;

  companies: SaleEntryCompany[];
  branches: SaleEntryBranch[];
  stores: SaleEntryStore[];
  warehouses: SaleEntryWarehouse[];

  company: SaleEntryCompany | null;
  branch: SaleEntryBranch | null;
  store: SaleEntryStore | null;

  counter: SaleEntryCounter | null;
  operator: SaleEntryOperator | null;
  posSession: SaleEntryPOSSession | null;
  selectedWarehouseId?: number | null;
}

export interface SaleEntryContextValidateRequest {
  companyId: number;
  branchId: number;
  storeId: number;
  counterId: number;
  operatorId: number;
  posSessionId: number;
  assignmentId: number;
  warehouseId?: number | null;
}

export interface SaleEntryContextValidateResponse {
  isValid: boolean;
  code: string | null;
  message: string;
  contextToken: string | null;
}

@Injectable({ providedIn: 'root' })
export class SaleEntryContextService {
  private readonly baseUrl = `${environment.apiUrl}/api/sales`;
  private validatedSnapshot: { request: SaleEntryContextValidateRequest; context: SaleEntryContextResponse; contextToken: string } | null = null;

  constructor(private readonly http: HttpClient) {}

  async getContext(
    companyId?: number,
    branchId?: number,
    storeId?: number,
    counterId?: number
  ): Promise<SaleEntryContextResponse> {
    let params = new HttpParams();
    if (companyId) params = params.set('companyId', companyId);
    if (branchId) params = params.set('branchId', branchId);
    if (storeId) params = params.set('storeId', storeId);
    if (counterId) params = params.set('counterId', counterId);

    return firstValueFrom(
      this.http.get<SaleEntryContextResponse>(`${this.baseUrl}/sale-entry-context`, { params })
    );
  }

  async validateContext(request: SaleEntryContextValidateRequest): Promise<SaleEntryContextValidateResponse> {
    return firstValueFrom(
      this.http.post<SaleEntryContextValidateResponse>(`${this.baseUrl}/sale-entry-context/validate`, request)
    );
  }

  cacheValidatedContext(request: SaleEntryContextValidateRequest, context: SaleEntryContextResponse, contextToken: string): void {
    this.validatedSnapshot = { request: { ...request }, context, contextToken };
  }

  getValidatedSnapshot(): { request: SaleEntryContextValidateRequest; context: SaleEntryContextResponse; contextToken: string } | null {
    return this.validatedSnapshot;
  }

  clearValidatedContext(): void {
    this.validatedSnapshot = null;
  }
}
