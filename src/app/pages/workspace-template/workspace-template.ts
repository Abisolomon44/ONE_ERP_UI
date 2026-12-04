import { Component, Input, inject } from '@angular/core';
import { LucideAngularModule } from 'lucide-angular';
import { Router, RouterModule, UrlTree } from '@angular/router';

import {
  WorkspaceModel,
  WorkspaceScreenLink,
  ShortcutCard,
  QuickAction,
} from './workspace.model';

@Component({
  selector: 'app-workspace-template',
  standalone: true,
  imports: [
    LucideAngularModule,
    RouterModule
  ],
  templateUrl: './workspace-template.html',
  styleUrls: ['./workspace-template.css']
})
export class WorkspaceTemplate {
  private readonly router = inject(Router);

  @Input({ required: true })
  workspace!: WorkspaceModel;

  protected screenUrl(route: string): UrlTree {
    // Screen routes are stored as URL strings (often with query params).
    // Parse them as URLs so `/sales?tab=list` becomes path `/sales` + query,
    // instead of treating the query string as part of a RouterLink segment.
    return this.router.parseUrl(route);
  }

  protected onScreenClick(screen: WorkspaceScreenLink): void {
    console.log('[workspace] screen link clicked:', { title: screen.title, route: screen.route });
  }

  protected onShortcutClick(card: ShortcutCard): void {
    console.log('[workspace] shortcut clicked:', { title: card.title, route: card.route });
  }

  protected onQuickActionClick(action: QuickAction): void {
    console.log('[workspace] quick action clicked:', { title: action.title, route: action.route });
  }

  protected displayTitle(): string {
    const title = (this.workspace?.title || '').trim();
    return title.toUpperCase().startsWith('ONE ') ? title : `ONE ${title.toUpperCase()}`;
  }

}
