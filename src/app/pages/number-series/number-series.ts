import { Component, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { PermissionService } from '../../core/services/permission.service';

interface Series { id:number; companyId:number; documentType:string; scopeLevel:string; branchId:number|null; financialYearId:number|null; prefix:string; suffix:string; startingNumber:number; padding:number; resetFrequency:string; isActive:boolean; nextPreview?:string; isLocked:boolean; }
interface Api<T> { data:T; }

@Component({ selector:'app-number-series', standalone:true, imports:[FormsModule], templateUrl:'./number-series.html', styleUrl:'./number-series.css' })
export class NumberSeriesPage {
  private readonly http=inject(HttpClient);
  protected readonly perms=inject(PermissionService);
  protected get canManage(){ return this.perms.has(['number-series.manage','settings.edit']); }
  protected readonly loading=signal(true); protected readonly saving=signal(false); protected readonly error=signal(''); protected readonly items=signal<Series[]>([]); protected readonly types=signal<any[]>([]); protected readonly editing=signal<Series|null>(null); protected readonly preview=signal('');
  protected form: any = { companyId: 0, documentType:'SALES_INVOICE', scopeLevel:'COMPANY', branchId:null, financialYearId:null, prefix:'SIN', suffix:'', startingNumber:1, padding:5, resetFrequency:'YEAR', isActive:true };
  constructor(){ this.load(); }
  async load(){ this.loading.set(true); this.error.set(''); try { const [list,types]=await Promise.all([firstValueFrom(this.http.get<Api<any>>('/api/number-series?page=1&pageSize=100')),firstValueFrom(this.http.get<Api<any[]>>('/api/number-series/document-types'))]); this.items.set(list.data?.items ?? list.data?.items ?? []); this.types.set(types.data ?? []); } catch { this.error.set('Unable to load number series.'); } finally { this.loading.set(false); } }
  protected newSeries(){ this.editing.set(null); const t=this.types().find(x=>x.documentType===this.form.documentType); this.form={...this.form,prefix:t?.defaultPrefix ?? '',startingNumber:1,padding:t?.defaultPadding ?? 5,resetFrequency:t?.defaultResetFrequency ?? 'YEAR'}; this.preview.set(''); }
  protected edit(s:Series){ this.editing.set(s); this.form={...s}; this.preview.set(s.nextPreview ?? ''); }
  protected async refreshPreview(){ if(!this.form.companyId || !this.form.documentType)return; try { const r=await firstValueFrom(this.http.get<Api<any>>('/api/number-series/preview',{params:{documentType:this.form.documentType,companyId:this.form.companyId,branchId:this.form.branchId ?? '',financialYearId:this.form.financialYearId ?? ''}})); this.preview.set(r.data?.formattedPreview ?? ''); } catch { this.preview.set('Preview unavailable'); } }
  protected async save(){ if(this.saving()||this.form.prefix===undefined)return; this.saving.set(true); this.error.set(''); try { if(this.editing()){ await firstValueFrom(this.http.put(`/api/number-series/${this.editing()!.id}`,{prefix:this.form.prefix,suffix:this.form.suffix,padding:this.form.padding,resetFrequency:this.form.resetFrequency,isActive:this.form.isActive})); } else { await firstValueFrom(this.http.post('/api/number-series',this.form)); } this.editing.set(null); await this.load(); } catch { this.error.set('Could not save this series. Existing issued series may be locked.'); } finally { this.saving.set(false); } }
}
