import { Component, HostListener, Injectable, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';

/**
 * Global full-view state. Any entry-style workstation screen can bind its root
 * element to `isFullView` and let the shared <app-full-view-toggle> control it,
 * so every screen uses the same exit affordance.
 */
export interface FullViewScope {
  readonly isFullView: boolean;
  toggle(): void;
  exit(): void;
}

@Injectable({ providedIn: 'root' })
export class FullViewService {
  private readonly active = signal(false);

  /** True while a full view (fullscreen overlay) is active. */
  readonly isFullView = this.active.asReadonly();

  /** Enable full view explicitly (e.g. when a workstation form loads). */
  enable(): void {
    this.active.set(true);
  }

  toggle(): void {
    this.active.update((v) => !v);
  }

  /** Escape hatch — same icon/behaviour used by every page that opts in. */
  exit(): void {
    this.active.set(false);
  }
}

/**
 * Common full-view / exit control.
 *
 * Off state  → "Full View" (expand icon) — enables full-screen mode.
 * On state   → prominent red "Exit" icon (x) — leaves full-screen mode.
 * Esc also exits while the full view is active (handled here, globally,
 * so the behaviour is identical no matter which screen is expanded).
 */
@Component({
  selector: 'app-full-view-toggle',
  standalone: true,
  imports: [LucideAngularModule],
  template: `
    @if (fullView().isFullView()) {
      <button class="fv-btn fv-exit" [class.fv-light]="variant() === 'light'" type="button" (click)="exitView()" title="Exit full view (Esc)" aria-label="Exit full view">
        <lucide-icon name="x" size="13"></lucide-icon>
        <span>Exit Full View</span>
      </button>
    } @else {
      <button class="fv-btn" [class.fv-light]="variant() === 'light'" type="button" (click)="toggleView()" title="Full view (Esc exits)" aria-label="Enable full view">
        <lucide-icon name="maximize-2" size="13"></lucide-icon>
        <span>Full View</span>
      </button>
    }
  `,
  styles: `
    .fv-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 24px;
      padding: 0 9px;
      border-radius: 4px;
      border: 1px solid rgba(180, 200, 235, 0.35);
      background: transparent;
      color: #f3f6fc;
      font-size: 10.5px;
      font-weight: 600;
      letter-spacing: 0.2px;
      white-space: nowrap;
      cursor: pointer;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    .fv-btn:hover {
      border-color: rgba(255, 255, 255, 0.55);
      background: rgba(255, 255, 255, 0.08);
    }
    .fv-btn.fv-exit {
      border-color: rgba(248, 113, 113, 0.65);
      background: rgba(220, 60, 60, 0.2);
      color: #ffdada;
    }
    .fv-btn.fv-exit:hover {
      background: rgba(220, 60, 60, 0.32);
    }
    .fv-btn.fv-light {
      border-color: var(--border-strong, #c9d2e2);
      color: var(--text, #141b2d);
    }
    .fv-btn.fv-light:hover {
      border-color: var(--accent, #2563eb);
      background: var(--accent-soft, rgba(37, 99, 235, .1));
    }
    .fv-btn.fv-light.fv-exit {
      border-color: rgba(220, 60, 60, .45);
      background: rgba(220, 60, 60, .1);
      color: #b42318;
    }
  `,
})
export class FullViewToggle {
  private readonly fullViewService = inject(FullViewService);
  private readonly router = inject(Router);

  /** Optional route to navigate to when exiting full view (e.g. '/sales'). */
  readonly exitLink = input<string>();
  readonly variant = input<'light' | 'dark'>('dark');
  readonly escapeEnabled = input(true);

  protected readonly fullView = () => this.fullViewService;

  protected toggleView(): void {
    this.fullViewService.toggle();
  }

  protected exitView(): void {
    this.fullViewService.exit();
    const link = this.exitLink();
    if (link) void this.router.navigate([link]);
  }

  /** Esc is the universal exit for full view — common behaviour for all screens. */
  @HostListener('window:keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    if (this.escapeEnabled() && event.key === 'Escape' && this.fullViewService.isFullView()) {
      event.preventDefault();
      this.fullViewService.exit();
    }
  }
}
