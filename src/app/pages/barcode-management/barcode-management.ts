import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';

@Component({selector:'app-barcode-management',standalone:true,imports:[CommonModule,FormsModule,RouterLink],templateUrl:'./barcode-management.html',styleUrl:'./barcode-management.css'})
export class BarcodeManagementPage {
 private http=inject(HttpClient); tabs=['Dashboard','Barcode List','Create / Edit','Barcode Mapping','Packaging Mapping','Serial / IMEI','Batch / Expiry','Weight Configuration','Label Designer / Printing','Settings']; active=signal(0); dashboard:any={}; recent=signal<any[]>([]); types=signal<any[]>([]); sources=signal<any[]>([]); packaging=signal<any[]>([]); weights=signal<any[]>([]); settings:any={defaultBarcodeType:'CODE128',defaultBarcodeSource:'MANUAL',manualEntryAllowed:true,packagingEnabled:true,serialEnabled:true,batchEnabled:true}; message=signal('');
 constructor(){this.load();}
 load(){this.http.get<any>('/api/barcodes/dashboard').subscribe(x=>this.dashboard=x);this.http.get<any[]>('/api/barcodes/dashboard/recent').subscribe(x=>this.recent.set(x));this.http.get<any[]>('/api/barcodes/types').subscribe(x=>this.types.set(x));this.http.get<any[]>('/api/barcodes/sources').subscribe(x=>this.sources.set(x));this.http.get<any[]>('/api/barcodes/packaging').subscribe(x=>this.packaging.set(x));this.http.get<any[]>('/api/barcodes/weight-configurations').subscribe(x=>this.weights.set(x));this.http.get<any>('/api/barcodes/settings').subscribe(x=>{if(x)this.settings=x;});}
 saveSettings(){this.http.put('/api/barcodes/settings',this.settings).subscribe({next:()=>this.message.set('Barcode settings saved'),error:e=>this.message.set(e.error?.message||'Save failed')});}
 generate(){this.http.post<any>('/api/barcodes/generate',{}).subscribe(x=>this.message.set(`Generated barcode: ${x.barcode}`));}
}
