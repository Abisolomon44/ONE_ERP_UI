import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';

@Component({selector:'app-file-management',standalone:true,imports:[CommonModule,FormsModule],templateUrl:'./file-management.html',styleUrl:'./file-management.css'})
export class FileManagementPage {
 private http=inject(HttpClient); tabs=['Common Storage Provider','Tenant Storage Configuration','Storage Limits & Policies','File Categories & Types','File Permissions & Access','Storage Usage & Monitoring','Backup & Migration','File Manager']; active=signal(0); providers=signal<any[]>([]); categories=signal<any[]>([]); files=signal<any[]>([]); config:any={providerCode:'SEAWEEDFS',endpointUrl:'',bucketName:'',secretReference:'',isDefault:true}; selectedFile:File|null=null; message=signal(''); messageKind=signal<'success'|'error'|'info'>('info');
 constructor(){this.load();}
 setMessage(value:string,kind:'success'|'error'|'info'='info'){this.message.set(value);this.messageKind.set(kind);}
 statusClass(value:any){return value===true||value===1||String(value).toLowerCase()==='active'?'status-active':value===false||value===0||String(value).toLowerCase()==='inactive'?'status-inactive':'status-neutral';}
 load(){this.http.get<any[]>('/api/v1/file-management/providers').subscribe({next:x=>this.providers.set(x),error:e=>this.setMessage(e.error?.message||'Unable to load providers','error')});this.http.get<any[]>('/api/v1/file-management/categories').subscribe(x=>this.categories.set(x));this.http.get<any[]>('/api/v1/file-management/files').subscribe(x=>this.files.set(x));}
 save(){this.http.post('/api/v1/file-management/providers',this.config).subscribe({next:()=>{this.setMessage('Provider configuration saved','success');this.load()},error:e=>this.setMessage(e.error?.message||'Save failed','error')});}
 test(){this.http.post('/api/v1/file-management/providers/test',{endpointUrl:this.config.endpointUrl}).subscribe({next:()=>this.setMessage('Provider connection is healthy','success'),error:e=>this.setMessage(e.error?.message||'Connection failed','error')});}
 upload(){if(!this.selectedFile)return;const f=new FormData();f.append('file',this.selectedFile);this.http.post('/api/v1/file-management/files',f).subscribe({next:()=>{this.message.set('File uploaded');this.load()},error:e=>this.message.set(e.error?.message||'Upload failed')});}
 onFile(e:Event){this.selectedFile=((e.target as HTMLInputElement).files||[])[0]||null;}
}
