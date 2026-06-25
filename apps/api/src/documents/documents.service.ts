import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { S3Service } from './extraction/s3.service';
import { ExtractionService } from './extraction/extraction.service';
import { AuditService } from '../audit/audit.service';
import { AntivirusService } from './security/antivirus.service';
import { UsageService } from '../common/usage.service';
import { Plan } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PlanGuardService } from '../billing/plan-guard.service';

@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly s3Service: S3Service,
    private readonly extractionService: ExtractionService,
    private readonly auditService: AuditService,
    private readonly antivirusService: AntivirusService,
    private readonly usageService: UsageService,
    private readonly planGuard: PlanGuardService,
  ) {}

  async getUploadUrl(orgId: string, filename: string, mimeType: string) {
    if (
      mimeType !== 'application/pdf' &&
      mimeType !==
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ) {
      throw new BadRequestException('Only PDF and DOCX files are allowed.');
    }

    const ext = filename.split('.').pop()?.toLowerCase();
    if (ext !== 'pdf' && ext !== 'docx') {
      throw new BadRequestException(
        'Only .pdf and .docx file extensions are allowed.',
      );
    }

    const documentId = randomUUID();
    const s3Key = `orgs/${orgId}/documents/${documentId}/${filename}`;
    const uploadUrl = await this.s3Service.generatePresignedUploadUrl(
      s3Key,
      mimeType,
    );

    return {
      documentId,
      s3Key,
      uploadUrl,
    };
  }

  async confirmUpload(params: {
    documentId: string;
    orgId: string;
    userId: string;
    name: string;
    type: string;
    s3Key: string;
    fileSize: number;
    mimeType: string;
    ipAddress?: string;
    replacesDocumentId?: string;
  }) {
    let buffer: Buffer;
    try {
      buffer = await this.s3Service.download(params.s3Key);
    } catch (err) {
      throw new BadRequestException(
        `Failed to retrieve uploaded file from S3: ${err.message}`,
      );
    }

    try {
      await this.antivirusService.scanBuffer(
        buffer,
        params.name,
        params.mimeType,
      );
    } catch (err) {
      try {
        await this.s3Service.deleteObject(params.s3Key);
      } catch (delErr) {
        console.error('Failed to cleanup S3 object:', delErr);
      }

      await this.auditService.log({
        orgId: params.orgId,
        userId: params.userId,
        action: 'DOCUMENT_UPLOAD_BLOCKED',
        entityType: 'Document',
        metadata: { name: params.name, reason: err.message },
        ipAddress: params.ipAddress,
      });

      throw err;
    }

    const org = await this.prisma.organization.findUnique({
      where: { id: params.orgId },
      include: {
        _count: {
          select: { documents: true },
        },
      },
    });

    if (!org) {
      throw new BadRequestException('Organization not found');
    }

    if (params.replacesDocumentId) {
      return this.createNewVersion(params.replacesDocumentId, params);
    }

    await this.planGuard.assertCanUploadDocument(params.orgId);

    const currentDocCount = org._count.documents;
    const newStorageSize = org.storageUsed + params.fileSize;

    if (org.plan === Plan.free) {
      if (currentDocCount >= 3) {
        throw new BadRequestException(
          'Free plan limit exceeded: Maximum 3 documents allowed. Upgrade to Pro.',
        );
      }
      if (newStorageSize > 10 * 1024 * 1024) {
        throw new BadRequestException(
          'Free plan limit exceeded: Maximum 10MB storage allowed. Upgrade to Pro.',
        );
      }
    } else if (org.plan === Plan.pro) {
      if (currentDocCount >= 50) {
        throw new BadRequestException(
          'Pro plan limit exceeded: Maximum 50 documents allowed. Upgrade to Enterprise.',
        );
      }
      if (newStorageSize > 1024 * 1024 * 1024) {
        throw new BadRequestException(
          'Pro plan limit exceeded: Maximum 1GB storage allowed. Upgrade to Enterprise.',
        );
      }
    }

    await this.prisma.organization.update({
      where: { id: params.orgId },
      data: { storageUsed: newStorageSize },
    });

    const bucket = process.env.AWS_S3_BUCKET || 'regdar-documents';
    const region = process.env.AWS_REGION || 'me-central-1';
    const s3Url = `https://${bucket}.s3.${region}.amazonaws.com/${params.s3Key}`;

    const document = await this.prisma.internalDocument.create({
      data: {
        id: params.documentId,
        orgId: params.orgId,
        name: params.name,
        type: params.type,
        s3Key: params.s3Key,
        s3Url,
        fileSize: params.fileSize,
        mimeType: params.mimeType,
        version: 1,
        isLatestVersion: true,
        extractionStatus: 'pending',
      },
    });

    await this.usageService.recordMetric(params.orgId, 'DOCUMENTS_UPLOADED', 1);
    await this.usageService.recordMetric(
      params.orgId,
      'STORAGE_CONSUMED',
      params.fileSize,
    );

    await this.auditService.log({
      orgId: params.orgId,
      userId: params.userId,
      action: 'DOCUMENT_UPLOADED',
      entityType: 'Document',
      entityId: document.id,
      metadata: { name: params.name, fileSize: params.fileSize },
      ipAddress: params.ipAddress,
    });

    void this.extractionService.runExtractionBackground(
      document.id,
      params.orgId,
      params.s3Key,
      params.mimeType,
    );

    return document;
  }

  async listDocuments(params: {
    orgId: string;
    page: number;
    limit: number;
    type?: string;
    search?: string;
  }) {
    const skip = (params.page - 1) * params.limit;

    const where: any = { orgId: params.orgId };
    where.isLatestVersion = true;

    if (params.type) {
      where.type = params.type;
    }

    if (params.search) {
      where.name = {
        contains: params.search,
        mode: 'insensitive',
      };
    }

    const [documents, total] = await Promise.all([
      this.prisma.internalDocument.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: params.limit,
      }),
      this.prisma.internalDocument.count({ where }),
    ]);

    return {
      data: documents,
      meta: {
        page: params.page,
        limit: params.limit,
        total,
        totalPages: Math.ceil(total / params.limit),
      },
    };
  }

  async getDocument(orgId: string, id: string) {
    const document = await this.prisma.internalDocument.findUnique({
      where: { id },
    });

    if (!document || document.orgId !== orgId) {
      throw new NotFoundException('Document not found');
    }

    let presignedReadUrl = '';
    try {
      presignedReadUrl = await this.s3Service.generatePresignedReadUrl(
        document.s3Key,
      );
    } catch (err) {
      console.error('Failed to generate presigned read URL:', err);
    }

    return {
      ...document,
      presignedReadUrl,
    };
  }

  async createNewVersion(
    existingDocId: string,
    params: {
      documentId: string;
      orgId: string;
      userId: string;
      name: string;
      type: string;
      s3Key: string;
      fileSize: number;
      mimeType: string;
      ipAddress?: string;
    },
  ) {
    const existing = await this.prisma.internalDocument.findUnique({
      where: { id: existingDocId },
    });

    if (!existing || existing.orgId !== params.orgId) {
      throw new NotFoundException('Document not found');
    }

    const newDocument = await this.prisma.$transaction(async (tx) => {
      await tx.internalDocument.update({
        where: { id: existingDocId },
        data: { isLatestVersion: false },
      });

      const bucket = process.env.AWS_S3_BUCKET || 'regdar-documents';
      const region = process.env.AWS_REGION || 'me-central-1';
      const s3Url = `https://${bucket}.s3.${region}.amazonaws.com/${params.s3Key}`;

      return tx.internalDocument.create({
        data: {
          id: params.documentId,
          orgId: params.orgId,
          name: params.name,
          type: params.type,
          s3Key: params.s3Key,
          s3Url,
          fileSize: params.fileSize,
          mimeType: params.mimeType,
          contentText: null,
          extractionStatus: 'pending',
          version: existing.version + 1,
          previousVersionId: existingDocId,
          isLatestVersion: true,
        },
      });
    });

    await this.usageService.recordMetric(params.orgId, 'DOCUMENTS_UPLOADED', 1);
    await this.usageService.recordMetric(
      params.orgId,
      'STORAGE_CONSUMED',
      params.fileSize,
    );

    await this.auditService.log({
      orgId: params.orgId,
      userId: params.userId,
      action: 'DOCUMENT_VERSION_CREATED',
      entityType: 'Document',
      entityId: newDocument.id,
      metadata: {
        previousVersionId: existingDocId,
        version: newDocument.version,
      },
      ipAddress: params.ipAddress,
    });

    void this.extractionService.runExtractionBackground(
      newDocument.id,
      params.orgId,
      params.s3Key,
      params.mimeType,
    );

    return newDocument;
  }

  async getVersionHistory(orgId: string, id: string) {
    const start = await this.prisma.internalDocument.findUnique({
      where: { id },
    });

    if (!start || start.orgId !== orgId) {
      throw new NotFoundException('Document not found');
    }

    const allOrgDocs = await this.prisma.internalDocument.findMany({
      where: { orgId },
      orderBy: { version: 'desc' },
    });

    let root = start;
    while (root.previousVersionId) {
      const parent = allOrgDocs.find(
        (doc) => doc.id === root.previousVersionId,
      );
      if (!parent) break;
      root = parent;
    }

    const versions = new Map<string, typeof start>();
    const visit = (doc: typeof start) => {
      versions.set(doc.id, doc);
      for (const child of allOrgDocs.filter(
        (candidate) => candidate.previousVersionId === doc.id,
      )) {
        visit(child);
      }
    };
    visit(root);

    return [...versions.values()].sort((a, b) => b.version - a.version);
  }

  async updateDocument(params: {
    orgId: string;
    id: string;
    name?: string;
    type?: string;
  }) {
    const document = await this.prisma.internalDocument.findUnique({
      where: { id: params.id },
    });

    if (!document || document.orgId !== params.orgId) {
      throw new NotFoundException('Document not found');
    }

    return this.prisma.internalDocument.update({
      where: { id: params.id },
      data: {
        name: params.name ?? document.name,
        type: params.type ?? document.type,
      },
    });
  }

  async deleteDocument(
    orgId: string,
    userId: string,
    id: string,
    ipAddress?: string,
  ) {
    const document = await this.prisma.internalDocument.findUnique({
      where: { id },
    });

    if (!document || document.orgId !== orgId) {
      throw new NotFoundException('Document not found');
    }

    // 1. Delete from S3 first
    try {
      await this.s3Service.deleteObject(document.s3Key);
    } catch (err) {
      console.error(`Failed to delete S3 object: ${document.s3Key}`, err);
    }

    // 2. Clean up related polymorphic embeddings
    await this.prisma
      .$executeRaw`DELETE FROM "Embedding" WHERE "entityId" = ${id}`;

    // 3. Delete from DB
    await this.prisma.internalDocument.delete({
      where: { id },
    });

    await this.usageService.recordMetric(
      orgId,
      'STORAGE_CONSUMED',
      -document.fileSize,
    );

    await this.prisma.organization.update({
      where: { id: orgId },
      data: {
        storageUsed: {
          decrement: document.fileSize,
        },
      },
    });

    await this.auditService.log({
      orgId,
      userId,
      action: 'DOCUMENT_DELETED',
      entityType: 'Document',
      entityId: id,
      metadata: { name: document.name },
      ipAddress,
    });

    return { success: true };
  }
}
