import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ToastService } from '../../core/services/toast.service';
import { AuditLogsPage } from './audit-logs';

/**
 * NOTE: ONEERP.ERP.UI currently declares no `test` target in angular.json, so
 * this spec cannot be executed in this workspace. It is kept alongside the
 * other component specs and will run once a test target is configured.
 */
describe('AuditLogsPage', () => {
  let component: AuditLogsPage;
  let httpTesting: HttpTestingController;
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    toast = { success: vi.fn(), error: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToastService, useValue: toast },
      ],
    });
    component = TestBed.runInInjectionContext(() => new AuditLogsPage());
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('loads the first page and its summary', () => {
    httpTesting
      .expectOne({ method: 'GET', url: '/api/audit-logs/actors' })
      .flush([{ id: 7, name: 'Admin', eventCount: 3 }]);

    httpTesting
      .expectOne((req) => req.url === '/api/audit-logs' && req.params.get('page') === '1')
      .flush({
        items: [
          {
            id: 1,
            occurredAtUtc: '2026-10-17T10:00:00Z',
            actorUserId: 7,
            actorDisplayName: 'Admin',
            eventType: 'Security',
            moduleCode: 'SECURITY',
            actionCode: 'Login',
            entityType: 'User',
            entityId: '7',
            outcome: 'Success',
            companyId: 1,
            branchId: 1,
            requestId: 'req-1',
            correlationId: 'req-1',
            source: 'API',
          },
        ],
        totalCount: 1,
        pageNumber: 1,
        pageSize: 25,
        totalPages: 1,
        hasPrevious: false,
        hasNext: false,
      });

    httpTesting
      .expectOne((req) => req.url === '/api/audit-logs/summary')
      .flush({
        totalEvents: 1,
        successfulEvents: 1,
        failedEvents: 0,
        securityEvents: 1,
        dataChangeEvents: 0,
      });

    expect(component['rows']().length).toBe(1);
    expect(component['total']()).toBe(1);
    expect(component['summary']()?.securityEvents).toBe(1);
    expect(component['actors']().length).toBe(1);
  });

  it('rejects an inverted date range before calling the API', () => {
    httpTesting
      .expectOne({ method: 'GET', url: '/api/audit-logs/actors' })
      .flush([]);
    httpTesting
      .expectOne((req) => req.url === '/api/audit-logs')
      .flush({
        items: [],
        totalCount: 0,
        pageNumber: 1,
        pageSize: 25,
        totalPages: 0,
        hasPrevious: false,
        hasNext: false,
      });
    httpTesting
      .expectOne((req) => req.url === '/api/audit-logs/summary')
      .flush({
        totalEvents: 0,
        successfulEvents: 0,
        failedEvents: 0,
        securityEvents: 0,
        dataChangeEvents: 0,
      });

    component['filters'].fromUtc.set('2026-05-02T00:00');
    component['filters'].toUtc.set('2026-05-01T00:00');
    component['applyFilters']();

    expect(toast.error).toHaveBeenCalled();
    // No additional list request is issued by the rejected filter.
    httpTesting.expectNone((req) => req.url === '/api/audit-logs' && req.params.get('fromUtc') !== null);
  });
});
