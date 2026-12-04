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

/** Company setup is a one-time tenant bootstrap and is restricted to the tenant Administrator. */
export const companySetupGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (!auth.isAuthenticated()) return router.createUrlTree(['/login']);

  const roles = auth.user()?.roles ?? [];
  const isAdministrator = roles.some(role => role.toLowerCase() === 'administrator');
  if (!isAdministrator) return router.createUrlTree(['/contact-administrator']);

  if (auth.company()?.isSetupCompleted) return router.createUrlTree(['/dashboard']);
  return true;
};
