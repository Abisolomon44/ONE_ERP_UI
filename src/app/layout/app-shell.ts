import { Component, ElementRef, HostListener, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs/operators';
import { LucideAngularModule } from 'lucide-angular';
import { AuthService, CompanyChoice } from '../core/services/auth.service';
import { ThemeService } from '../core/services/theme.service';
import { NavigationStoreService } from '../core/services/navigation-store.service';
import { BaseButton } from '../shared/base-button';
import { BaseToast } from '../shared/base-feedback';
import { NotificationBell } from './notification-bell';

interface WorkspaceNode {
  workspace: { id: number; code: string; name: string; icon?: string | null };
}

interface ScreenSearchResult {
  name: string;
  routeUrl: string;
  breadcrumb: string;
}

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    LucideAngularModule,
    BaseButton,
    BaseToast,
    NotificationBell,
  ],
  templateUrl: './app-shell.html',
  styleUrl: './app-shell.css',
})
export class AppShell {
  protected readonly maintenance = inject(MaintenanceModeService);
  protected readonly auth = inject(AuthService);
  protected readonly theme = inject(ThemeService);
  private readonly router = inject(Router);
  private readonly host = inject(ElementRef<HTMLElement>);
  protected readonly companies = signal<CompanyChoice[]>([]);
  protected readonly companyOpen = signal(false);
  protected readonly companySearch = signal('');
  protected readonly companyLoading = signal(true);
  protected readonly companyError = signal('');
  protected readonly hasCompanyAccess = computed(() =>
    this.companies().some(company => company.id === this.auth.company()?.id));
  protected readonly filteredCompanies = computed(() => {
    const query = this.companySearch().trim().toLowerCase();
    return this.companies().filter(c =>
      (c.companyName + ' ' + c.companyCode + ' ' + (c.businessCategory ?? '')).toLowerCase().includes(query));
  });

  @HostListener('document:click', ['$event'])
  protected closeCompanyOnOutsideClick(event: MouseEvent): void {
    if (!this.host.nativeElement.querySelector('.company-selector')?.contains(event.target as Node))
      this.companyOpen.set(false);
  }

  @HostListener('document:keydown.escape')
  protected closeCompanyOnEscape(): void { this.companyOpen.set(false); }
  private readonly nav = inject(NavigationStoreService);

  protected readonly collapsed = signal(false);
  protected readonly mobileOpen = signal(false);
  protected readonly isMobile = signal(this.initIsMobile());
  private onPurchaseEntry = false;
  private onSalesEntry = false;
  private collapsePrior = false;

  protected readonly workspaces = signal<WorkspaceNode[]>([]);
  protected readonly screenSearch = signal('');
  protected readonly screenSearchOpen = signal(false);
  private readonly currentUrl = signal(this.router.url);
  protected readonly screenSearchResults = computed<ScreenSearchResult[]>(() => {
    const term = this.screenSearch().trim().toLowerCase();
    if (!term) return [];
    const nav = this.nav.navigation();
    if (!nav) return [];
    const results: ScreenSearchResult[] = [];
    for (const ws of nav.workspaces) for (const domain of ws.domains) for (const module of domain.modules)
      for (const subModule of module.subModules) for (const screen of subModule.screens) {
        if (!screen.canView || !screen.routeUrl) continue;
        const haystack = `${screen.name} ${screen.code} ${subModule.name} ${module.name} ${domain.name} ${ws.code}`.toLowerCase();
        if (haystack.includes(term)) results.push({ name: screen.name, routeUrl: screen.routeUrl, breadcrumb: `${ws.code} / ${module.name} / ${subModule.name}` });
      }
    return results.slice(0, 12);
  });

  constructor() {
    void this.maintenance.refresh();
    window.setInterval(() => void this.maintenance.refresh(), 5000);
    const mq =
      typeof window !== 'undefined' && window.matchMedia
        ? window.matchMedia('(max-width: 1024px)')
        : null;
    mq?.addEventListener?.('change', (e: MediaQueryListEvent) => {
      this.isMobile.set(e.matches);
      if (e.matches) {
        this.mobileOpen.set(false);
        this.collapsed.set(false);
      }
    });

    void this.loadCompanies();
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => {
        this.currentUrl.set(e.urlAfterRedirects);
        this.applyRouteCollapse(e.urlAfterRedirects);
      });
    this.applyRouteCollapse(this.router.url);
  }

  protected isMaintenancePage(): boolean { return this.router.url.startsWith('/maintenance'); }
  protected async openMaintenancePage(): Promise<void> { await this.router.navigate(['/maintenance']); }

  private applyRouteCollapse(url: string): void {
    const path = url.split('?')[0];
    const enteringPurchase = path === '/purchase-entry' || path.startsWith('/purchase-entry/');
    const enteringSales = path === '/sales-entry' || path.startsWith('/sales-entry/');
    const entering = enteringPurchase || enteringSales;

    if (entering && !this.onPurchaseEntry && !this.onSalesEntry) {
      // First time on Purchase/Sales Entry: remember current state, force collapsed.
      this.collapsePrior = this.collapsed();
      this.collapsed.set(true);
    } else if (!entering && (this.onPurchaseEntry || this.onSalesEntry)) {
      // Leaving Purchase/Sales Entry: restore the sidebar state used elsewhere.
      this.collapsed.set(this.collapsePrior);
    }
    this.onPurchaseEntry = enteringPurchase;
    this.onSalesEntry = enteringSales;
  }

  private initIsMobile(): boolean {
    return (
      typeof window !== 'undefined' &&
      !!window.matchMedia &&
      window.matchMedia('(max-width: 1024px)').matches
    );
  }

  protected toggleSidebar(): void {
    if (this.isMobile()) this.mobileOpen.update((v) => !v);
    else this.collapsed.update((v) => !v);
  }

  protected closeMobile(): void {
    if (this.isMobile()) this.mobileOpen.set(false);
  }

  protected readonly tenantLabel = computed(() => {
    const raw = localStorage.getItem('oneerp-erp-tenant');
    return raw ? `Tenant \u00B7 ${raw.toUpperCase()}` : 'Tenant Workspace';
  });

  protected readonly roleLabel = computed(() => {
    const roles = JSON.parse(localStorage.getItem('oneerp-erp-user') ?? '{}')?.roles;
    return Array.isArray(roles) && roles.length ? roles[0] : 'Member';
  });

  protected readonly pageTitle = computed(() => {
    const url = this.currentUrl().split('?')[0];
    const parts = url.split('/').filter(Boolean);
    const top = parts[0] ?? '';
    const map: Record<string, string> = {
      dashboard: 'Dashboard',
      workspace: 'Workspace',
      workspaces: 'Workspaces',
      domains: 'Domains',
      modules: 'Modules',
      submodules: 'Sub Modules',
      screens: 'Screens',
      fields: 'Fields',
      settings: 'Settings',
      'my-profile': 'My Profile',
      'enterprise-permissions': 'Enterprise Permissions',
      'business-master': 'Business Master',
    };
    return map[top] ?? 'ONE ERP';
  });

  protected readonly routeBreadcrumb = computed<string[] | null>(() => {
    const path = this.currentUrl().split('?')[0].replace(/\/+$/, '') || '/';
    const nav = this.nav.navigation();
    if (!nav) return null;

    for (const ws of nav.workspaces ?? []) {
      for (const domain of ws.domains ?? []) {
        for (const module of domain.modules ?? []) {
          for (const sub of module.subModules ?? []) {
            for (const screen of sub.screens ?? []) {
              const route = (screen.routeUrl ?? '').split('?')[0].replace(/\/+$/, '') || '/';
              if (route === path || (route.includes(':') && path.startsWith(route.split('/:')[0]))) {
                return [ws.name, domain.name, module.name, sub.name, screen.name];
              }
            }
          }
        }
      }
    }
    return null;
  });

  protected readonly initials = computed(() => {
    const name = this.auth.user()?.fullName || this.auth.user()?.username || 'A';
    const parts = name.trim().split(/\s+/);
    return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || 'A';
  });

  protected async loadWorkspaces(): Promise<void> {
    try {
      const nav = await this.nav.ensureLoaded();

      const nodes: WorkspaceNode[] = (nav.workspaces ?? []).map((ws) => ({
        workspace: { id: ws.id, code: ws.code, name: ws.name, icon: ws.icon },
      }));

      this.workspaces.set(nodes);
    } catch {
      /* handled by interceptor */
    }
  }

  private async loadCompanies(): Promise<void> {
    try {
      const list = await this.auth.getSelectableCompanies();
      this.companies.set(list);
      this.companyError.set(list.length ? '' : 'No company access is assigned to your account. Contact your administrator.');
      if (list.length && !list.some(c => c.id === this.auth.company()?.id)) {
        await this.selectCompany(list[0]);
      }
      if (list.some(c => c.id === this.auth.company()?.id))
        await this.loadWorkspaces();
    } catch {
      this.companyError.set('Unable to load your companies. Please try again.');
    } finally {
      this.companyLoading.set(false);
    }
  }

  protected async selectCompany(company: CompanyChoice): Promise<void> {
    if (this.auth.switchingCompany() || !this.companies().some(c => c.id === company.id)) return;
    this.companyOpen.set(false);
    try {
      await this.auth.switchCompany(company.id);
    } catch {
      this.companyError.set('Could not switch company. Please try again.');
      this.companyOpen.set(true);
    }
  }

  protected onScreenSearch(value: string): void {
    this.screenSearch.set(value);
    this.screenSearchOpen.set(value.trim().length > 0);
  }

  protected async openScreen(result: ScreenSearchResult): Promise<void> {
    this.screenSearch.set('');
    this.screenSearchOpen.set(false);
    await this.router.navigateByUrl(result.routeUrl);
  }

  protected closeScreenSearch(): void {
    window.setTimeout(() => this.screenSearchOpen.set(false), 120);
  }

  protected logout(): void {
    void this.auth.logout().then(() => this.router.navigate(['/login']));
  }
}
import { MaintenanceModeService } from '../core/services/maintenance-mode.service';
