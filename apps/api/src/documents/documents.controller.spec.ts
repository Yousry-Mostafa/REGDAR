import { Test, TestingModule } from '@nestjs/testing';
import {
  DocumentsController,
  UploadUrlDto,
  ConfirmDocumentDto,
  UpdateDocumentDto,
} from './documents.controller';
import { DocumentsService } from './documents.service';
import { AuthGuard } from '../auth/auth.guard';

describe('DocumentsController', () => {
  let controller: DocumentsController;

  const mockGetUploadUrl = jest.fn();
  const mockConfirmUpload = jest.fn();
  const mockListDocuments = jest.fn();
  const mockGetVersionHistory = jest.fn();
  const mockGetDocument = jest.fn();
  const mockUpdateDocument = jest.fn();
  const mockDeleteDocument = jest.fn();

  const mockDocsService = {
    getUploadUrl: mockGetUploadUrl,
    confirmUpload: mockConfirmUpload,
    listDocuments: mockListDocuments,
    getVersionHistory: mockGetVersionHistory,
    getDocument: mockGetDocument,
    updateDocument: mockUpdateDocument,
    deleteDocument: mockDeleteDocument,
  };

  const mockAuthGuard = {
    canActivate: jest.fn(() => true),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [DocumentsController],
      providers: [{ provide: DocumentsService, useValue: mockDocsService }],
    })
      .overrideGuard(AuthGuard)
      .useValue(mockAuthGuard)
      .compile();

    controller = module.get<DocumentsController>(DocumentsController);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  const req = { orgId: 'org-1', userId: 'user-1' };
  const ip = '127.0.0.1';

  it('should call getUploadUrl', async () => {
    const dto: UploadUrlDto = {
      filename: 'test.pdf',
      mimeType: 'application/pdf',
    };
    const expected = { uploadUrl: 'http://s3.url', documentId: 'doc-1' };
    mockGetUploadUrl.mockResolvedValue(expected);

    const result = await controller.getUploadUrl(req, dto);

    expect(result).toBe(expected);
    expect(mockGetUploadUrl).toHaveBeenCalledWith(
      'org-1',
      'test.pdf',
      'application/pdf',
    );
  });

  it('should call confirmUpload', async () => {
    const dto: ConfirmDocumentDto = {
      documentId: 'doc-1',
      name: 'doc.pdf',
      type: 'policy',
      s3Key: 'key/path',
      fileSize: 1234,
      mimeType: 'application/pdf',
    };
    const expected = { id: 'doc-1', status: 'confirmed' };
    mockConfirmUpload.mockResolvedValue(expected);

    const result = await controller.confirm(req, dto, ip);

    expect(result).toBe(expected);
    expect(mockConfirmUpload).toHaveBeenCalledWith({
      documentId: 'doc-1',
      orgId: 'org-1',
      userId: 'user-1',
      name: 'doc.pdf',
      type: 'policy',
      s3Key: 'key/path',
      fileSize: 1234,
      mimeType: 'application/pdf',
      replacesDocumentId: undefined,
      ipAddress: ip,
    });
  });

  it('should call confirmUpload for createVersion', async () => {
    const dto: ConfirmDocumentDto = {
      documentId: 'doc-2',
      name: 'doc_v2.pdf',
      type: 'policy',
      s3Key: 'key/path/v2',
      fileSize: 1234,
      mimeType: 'application/pdf',
    };
    const expected = { id: 'doc-2', status: 'confirmed' };
    mockConfirmUpload.mockResolvedValue(expected);

    const result = await controller.createVersion(req, 'doc-1', dto, ip);

    expect(result).toBe(expected);
    expect(mockConfirmUpload).toHaveBeenCalledWith({
      documentId: 'doc-2',
      orgId: 'org-1',
      userId: 'user-1',
      name: 'doc_v2.pdf',
      type: 'policy',
      s3Key: 'key/path/v2',
      fileSize: 1234,
      mimeType: 'application/pdf',
      replacesDocumentId: 'doc-1',
      ipAddress: ip,
    });
  });

  it('should call listDocuments with parsed params', async () => {
    const expected = { data: [], total: 0 };
    mockListDocuments.mockResolvedValue(expected);

    const result = await controller.list(
      req,
      '2',
      '10',
      'policy',
      'search-term',
    );

    expect(result).toBe(expected);
    expect(mockListDocuments).toHaveBeenCalledWith({
      orgId: 'org-1',
      page: 2,
      limit: 10,
      type: 'policy',
      search: 'search-term',
    });
  });

  it('should call getVersionHistory', async () => {
    const expected = [{ id: 'doc-1' }];
    mockGetVersionHistory.mockResolvedValue(expected);

    const result = await controller.versions(req, 'doc-1');

    expect(result).toBe(expected);
    expect(mockGetVersionHistory).toHaveBeenCalledWith('org-1', 'doc-1');
  });

  it('should call getDocument', async () => {
    const expected = { id: 'doc-1' };
    mockGetDocument.mockResolvedValue(expected);

    const result = await controller.get(req, 'doc-1');

    expect(result).toBe(expected);
    expect(mockGetDocument).toHaveBeenCalledWith('org-1', 'doc-1');
  });

  it('should call updateDocument', async () => {
    const dto: UpdateDocumentDto = { name: 'New Name', type: 'contract' };
    const expected = { id: 'doc-1', name: 'New Name' };
    mockUpdateDocument.mockResolvedValue(expected);

    const result = await controller.update(req, 'doc-1', dto);

    expect(result).toBe(expected);
    expect(mockUpdateDocument).toHaveBeenCalledWith({
      orgId: 'org-1',
      id: 'doc-1',
      name: 'New Name',
      type: 'contract',
    });
  });

  it('should call deleteDocument', async () => {
    const expected = { success: true };
    mockDeleteDocument.mockResolvedValue(expected);

    const result = await controller.delete(req, 'doc-1', ip);

    expect(result).toBe(expected);
    expect(mockDeleteDocument).toHaveBeenCalledWith(
      'org-1',
      'user-1',
      'doc-1',
      ip,
    );
  });
});
