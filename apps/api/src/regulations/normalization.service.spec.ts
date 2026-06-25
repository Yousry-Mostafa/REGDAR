import { Test, TestingModule } from '@nestjs/testing';
import { NormalizationService } from './normalization.service';
import { PrismaService } from '../prisma/prisma.service';

describe('NormalizationService', () => {
  let service: NormalizationService;
  let prisma: PrismaService;

  const mockPrismaService = {
    regulationSection: {
      create: jest
        .fn()
        .mockImplementation(({ data }) =>
          Promise.resolve({ id: `sec-${data.type}-${Math.random()}`, ...data }),
        ),
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NormalizationService,
        { provide: PrismaService, useValue: mockPrismaService },
      ],
    }).compile();

    service = module.get<NormalizationService>(NormalizationService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('normalizeAndStore', () => {
    it('should parse Parts, Chapters, Schedules, Annexes, Appendices, Sections, Articles, and Clauses correctly', async () => {
      const regulationVersionId = 'version-123';
      const text = `
Part A: Cryptography Standards
Chapter 1: Encryption Requirements
Section 1.1: Symmetric Keys
Article 5: AES 256 Usage
Clause 5.1: Minimum key sizes
General paragraph text describing enforcement guidelines.

Schedule 1: Pre-approved Cipher Suites
Annex I: Reporting Metrics
Appendix A: Compliance Checklist
`;

      await service.normalizeAndStore(regulationVersionId, text);

      // Verify that prisma.regulationSection.create was called for each element
      expect(prisma.regulationSection.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            regulationVersionId,
            type: 'PART',
            title: 'Part A: Cryptography Standards',
          }),
        }),
      );

      expect(prisma.regulationSection.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            regulationVersionId,
            type: 'CHAPTER',
            title: 'Chapter 1: Encryption Requirements',
          }),
        }),
      );

      expect(prisma.regulationSection.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            regulationVersionId,
            type: 'SECTION',
            title: 'Section 1.1: Symmetric Keys',
          }),
        }),
      );

      expect(prisma.regulationSection.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            regulationVersionId,
            type: 'ARTICLE',
            title: 'Article 5: AES 256 Usage',
          }),
        }),
      );

      expect(prisma.regulationSection.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            regulationVersionId,
            type: 'CLAUSE',
          }),
        }),
      );

      expect(prisma.regulationSection.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            regulationVersionId,
            type: 'SCHEDULE',
            title: 'Schedule 1: Pre-approved Cipher Suites',
          }),
        }),
      );

      expect(prisma.regulationSection.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            regulationVersionId,
            type: 'ANNEX',
            title: 'Annex I: Reporting Metrics',
          }),
        }),
      );

      expect(prisma.regulationSection.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            regulationVersionId,
            type: 'APPENDIX',
            title: 'Appendix A: Compliance Checklist',
          }),
        }),
      );

      expect(prisma.regulationSection.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            regulationVersionId,
            type: 'PARAGRAPH',
            textContent:
              'General paragraph text describing enforcement guidelines.',
          }),
        }),
      );
    });
  });
});
