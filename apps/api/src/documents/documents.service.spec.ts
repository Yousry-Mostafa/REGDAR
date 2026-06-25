// apps/api/src/documents/documents.service.spec.ts
import { DocumentsService } from './documents.service';

describe('DocumentVersioning', () => {
  let service: DocumentsService;
  let mockPrisma: any;
  let mockAuditService: { log: jest.Mock };
  let mockS3Service: any;
  let mockExtractionService: any;
  let mockAntivirusService: any;
  let mockUsageService: any;
  let mockPlanGuardService: any;

  const orgId = 'org-uuid-1';
  const userId = 'user-uuid-1';
  const v1Id = 'doc-v1-uuid';

  const newFileData = {
    documentId: 'doc-v2-uuid',
    name: 'Policy v2.pdf',
    type: 'policy',
    s3Key: 'orgs/test/documents/v2.pdf',
    fileSize: 2048,
    mimeType: 'application/pdf',
    orgId,
    userId,
  };

  beforeEach(() => {
    mockAuditService = { log: jest.fn().mockResolvedValue(undefined) };
    mockPrisma = {
      internalDocument: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ id: v1Id, version: 1, orgId }),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        update: jest.fn().mockResolvedValue({}),
        create: jest.fn().mockResolvedValue({
          id: 'doc-v2-uuid',
          version: 2,
          previousVersionId: v1Id,
          isLatestVersion: true,
          orgId,
        }),
      },
      $transaction: jest.fn((fn) => fn(mockPrisma)),
    };
    mockS3Service = {};
    mockExtractionService = {
      runExtractionBackground: jest.fn(),
    };
    mockAntivirusService = {};
    mockUsageService = {
      recordMetric: jest.fn(),
    };
    mockPlanGuardService = {};

    service = new DocumentsService(
      mockPrisma,
      mockS3Service,
      mockExtractionService,
      mockAuditService as any,
      mockAntivirusService,
      mockUsageService,
      mockPlanGuardService,
    );
  });

  it('creates version 2 with correct metadata', async () => {
    const v2 = await service.createNewVersion(v1Id, newFileData);
    expect(v2.version).toBe(2);
    expect(v2.previousVersionId).toBe(v1Id);
    expect(v2.isLatestVersion).toBe(true);
  });

  it('marks old version as isLatestVersion = false', async () => {
    await service.createNewVersion(v1Id, newFileData);
    expect(mockPrisma.internalDocument.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: v1Id },
        data: { isLatestVersion: false },
      }),
    );
  });

  it('listDocuments always includes isLatestVersion: true filter', async () => {
    await service.listDocuments({ orgId, page: 1, limit: 20 });
    expect(mockPrisma.internalDocument.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ isLatestVersion: true }),
      }),
    );
  });

  it('getVersionHistory returns chain newest to oldest', async () => {
    mockPrisma.internalDocument.findUnique
      .mockResolvedValueOnce({
        id: 'v3',
        version: 3,
        previousVersionId: 'v2',
        orgId,
      })
      .mockResolvedValueOnce({
        id: 'v3',
        version: 3,
        previousVersionId: 'v2',
        orgId,
      }) // loop condition starts
      .mockResolvedValueOnce({
        id: 'v2',
        version: 2,
        previousVersionId: 'v1',
        orgId,
      })
      .mockResolvedValueOnce({
        id: 'v1',
        version: 1,
        previousVersionId: null,
        orgId,
      });

    mockPrisma.internalDocument.findMany.mockResolvedValue([
      { id: 'v3', version: 3, previousVersionId: 'v2', orgId },
      { id: 'v2', version: 2, previousVersionId: 'v1', orgId },
      { id: 'v1', version: 1, previousVersionId: null, orgId },
    ]);

    const history = await service.getVersionHistory(orgId, 'v3');
    expect(history).toHaveLength(3);
    expect(history[0].version).toBe(3);
    expect(history[2].version).toBe(1);
  });

  it('logs DOCUMENT_VERSION_CREATED in audit trail', async () => {
    await service.createNewVersion(v1Id, newFileData);
    expect(mockAuditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'DOCUMENT_VERSION_CREATED' }),
    );
  });
});
