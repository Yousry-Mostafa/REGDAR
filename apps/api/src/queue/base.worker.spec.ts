// apps/api/src/queue/base.worker.spec.ts
import { BaseWorker } from './base.worker';

describe('BaseWorker — error recovery', () => {
  let worker: TestWorker;
  let mockAuditService: { log: jest.Mock };
  let mockMarkEntityFailed: jest.Mock;
  let mockBullWorker: { on: jest.Mock };

  class TestWorker extends BaseWorker {
    workerName = 'test-worker';
    auditService = mockAuditService;
    markEntityFailed = mockMarkEntityFailed;
  }

  beforeEach(() => {
    mockAuditService = { log: jest.fn().mockResolvedValue(undefined) };
    mockMarkEntityFailed = jest.fn().mockResolvedValue(undefined);
    mockBullWorker = { on: jest.fn() };
    worker = new TestWorker();
  });

  function getFailedHandler(): (job: any, error: Error) => Promise<void> {
    worker.attachFailureHandler(mockBullWorker as any);
    const call = mockBullWorker.on.mock.calls.find((c) => c[0] === 'failed');
    return call[1];
  }

  function getErrorHandler(): (error: Error) => void {
    worker.attachFailureHandler(mockBullWorker as any);
    const call = mockBullWorker.on.mock.calls.find((c) => c[0] === 'error');
    return call[1];
  }

  it('registers failed and error event listeners', () => {
    worker.attachFailureHandler(mockBullWorker as any);
    const events = mockBullWorker.on.mock.calls.map((c) => c[0]);
    expect(events).toContain('failed');
    expect(events).toContain('error');
  });

  it('calls markEntityFailed on permanent failure (attempt 4 of 4)', async () => {
    const handler = getFailedHandler();
    await handler(
      {
        attemptsMade: 4,
        opts: { attempts: 4 },
        id: 'job-1',
        data: { documentId: 'doc-1' },
      },
      new Error('permanent error'),
    );
    expect(mockMarkEntityFailed).toHaveBeenCalledWith({ documentId: 'doc-1' });
  });

  it('uses default attempts = 4 if opts.attempts is undefined', async () => {
    const handler = getFailedHandler();
    await handler(
      {
        attemptsMade: 4,
        opts: {},
        id: 'job-1',
        data: { documentId: 'doc-1' },
      },
      new Error('permanent error with default attempts'),
    );
    expect(mockMarkEntityFailed).toHaveBeenCalledWith({ documentId: 'doc-1' });
  });

  it('writes audit log on permanent failure', async () => {
    const handler = getFailedHandler();
    await handler(
      { attemptsMade: 4, opts: { attempts: 4 }, id: 'job-1', data: {} },
      new Error('fatal'),
    );
    expect(mockAuditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'JOB_PERMANENTLY_FAILED' }),
    );
  });

  it('does NOT call markEntityFailed on intermediate retry (attempt 2 of 4)', async () => {
    const handler = getFailedHandler();
    await handler(
      { attemptsMade: 2, opts: { attempts: 4 }, id: 'job-1', data: {} },
      new Error('transient'),
    );
    expect(mockMarkEntityFailed).not.toHaveBeenCalled();
  });

  it('handles undefined job gracefully (BullMQ edge case)', async () => {
    const handler = getFailedHandler();
    await expect(handler(undefined, new Error('crash'))).resolves.not.toThrow();
  });

  it('logs error on worker error listener', () => {
    const handler = getErrorHandler();
    const consoleErrorSpy = jest
      .spyOn(console, 'error')
      .mockImplementation(() => {});
    handler(new Error('connection failed'));
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      expect.stringContaining('[test-worker] Worker connection error:'),
      'connection failed',
    );
    consoleErrorSpy.mockRestore();
  });

  it('logs error when markEntityFailed throws an exception', async () => {
    mockMarkEntityFailed.mockRejectedValueOnce(new Error('DB is locked'));
    const handler = getFailedHandler();
    const consoleErrorSpy = jest
      .spyOn(console, 'error')
      .mockImplementation(() => {});

    await handler(
      {
        attemptsMade: 4,
        opts: { attempts: 4 },
        id: 'job-1',
        data: { documentId: 'doc-1' },
      },
      new Error('permanent error'),
    );

    expect(consoleErrorSpy).toHaveBeenCalledWith(
      expect.stringContaining('markEntityFailed error:'),
      expect.any(Error),
    );
    consoleErrorSpy.mockRestore();
  });
});
