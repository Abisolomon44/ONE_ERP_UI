import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './services/auth.service';

export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (auth.isAuthenticated()) {
    return true;
  }

  return router.createUrlTree(['/login']);
};

export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (auth.isAuthenticated()) {
    return router.createUrlTree(['/dashboard']);
  }

  return true;
};

/** Only the tenant-specific Administrator can complete the first company setup. */
export const companySetupGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (!auth.isAuthenticated()) return router.createUrlTree(['/login']);

  const roles = auth.user()?.roles ?? [];
  const isTenantAdministrator = auth.user()?.isSuperAdmin !== true &&
    roles.some(role => role.toLowerCase() === 'administrator');
  if (!isTenantAdministrator) return router.createUrlTree(['/contact-administrator']);

  if (auth.company()?.isSetupCompleted) return router.createUrlTree(['/dashboard']);
  return true;
};
