// apps/api/src/ai/embedding.service.spec.ts
import { EmbeddingService } from './embedding.service';
import { EMBEDDING_CONFIG } from './embedding.config';

describe('EmbeddingService — provider enforcement', () => {
  let service: EmbeddingService;
  let mockOpenAI: any;
  let mockPrisma: any;

  beforeEach(() => {
    mockOpenAI = {
      embeddings: {
        create: jest.fn().mockResolvedValue({
          data: [{ embedding: new Array(1536).fill(0.1) }],
        }),
      },
    };
    mockPrisma = {
      $executeRaw: jest.fn().mockResolvedValue(1),
      internalDocument: {
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          id: 'doc-1',
          contentText: 'test text',
        }),
      },
    };
    service = new EmbeddingService(mockPrisma, mockOpenAI);
  });

  it('returns a 1536-dimension vector', async () => {
    const vector = await service.generateEmbedding('test text');
    expect(vector).toHaveLength(1536);
    expect(vector.every((v) => typeof v === 'number')).toBe(true);
  });

  it('calls OpenAI with correct model', async () => {
    await service.generateEmbedding('hello');
    expect(mockOpenAI.embeddings.create).toHaveBeenCalledWith(
      expect.objectContaining({ model: 'text-embedding-3-small' }),
    );
  });

  it('throws if returned vector dimension does not match config', async () => {
    mockOpenAI.embeddings.create.mockResolvedValueOnce({
      data: [{ embedding: new Array(512).fill(0.1) }],
    });
    await expect(service.generateEmbedding('test')).rejects.toThrow(
      'Embedding dimension mismatch',
    );
  });

  it('truncates input text to 8000 characters before sending', async () => {
    const longText = 'a'.repeat(10000);
    await service.generateEmbedding(longText);
    const calledWith = mockOpenAI.embeddings.create.mock.calls[0][0];
    expect(calledWith.input.length).toBeLessThanOrEqual(8000);
  });

  it('EMBEDDING_CONFIG.provider is openai', () => {
    expect(EMBEDDING_CONFIG.provider).toBe('openai');
    expect(EMBEDDING_CONFIG.dimensions).toBe(1536);
  });

  it('throws if a non-openai provider is configured', async () => {
    const originalProvider = EMBEDDING_CONFIG.provider;
    Object.defineProperty(EMBEDDING_CONFIG, 'provider', {
      value: 'gemini',
      writable: true,
      configurable: true,
    });

    await expect(service.generateEmbedding('test')).rejects.toThrow(
      'Only "openai" is permitted',
    );

    Object.defineProperty(EMBEDDING_CONFIG, 'provider', {
      value: originalProvider,
      writable: true,
      configurable: true,
    });
  });

  it('throws if OpenAI embeddings client is not initialized', async () => {
    const serviceWithNoEmbeddings = new EmbeddingService(mockPrisma, {} as any);
    await expect(
      serviceWithNoEmbeddings.generateEmbedding('test'),
    ).rejects.toThrow('OpenAI embeddings client is not initialized');
  });

  describe('storeEmbedding', () => {
    it('throws error if provider mismatch', async () => {
      const vector = new Array(1536).fill(0.1);
      await expect(
        service.storeEmbedding('Document', 'doc-1', vector, 'gemini'),
      ).rejects.toThrow('Embedding provider mismatch');
    });

    it('throws error if vector dimension mismatch', async () => {
      const vector = new Array(512).fill(0.1);
      await expect(
        service.storeEmbedding('Document', 'doc-1', vector, 'openai'),
      ).rejects.toThrow('Embedding dimension mismatch');
    });

    it('saves embedding to database successfully', async () => {
      const vector = new Array(1536).fill(0.1);
      await service.storeEmbedding('Document', 'doc-1', vector, 'openai');
      expect(mockPrisma.$executeRaw).toHaveBeenCalled();
    });
  });

  describe('embedDocument', () => {
    it('fetches document and saves generated embedding', async () => {
      await service.embedDocument('doc-1');
      expect(
        mockPrisma.internalDocument.findUniqueOrThrow,
      ).toHaveBeenCalledWith({
        where: { id: 'doc-1' },
      });
      expect(mockOpenAI.embeddings.create).toHaveBeenCalled();
      expect(mockPrisma.$executeRaw).toHaveBeenCalled();
    });
  });

  it('covers the decorator metadata undefined branch', () => {
    jest.resetModules();
    jest.doMock('../prisma/prisma.service', () => ({
      PrismaService: undefined,
    }));
    jest.doMock('./providers/openai.provider', () => ({
      OpenAIProvider: undefined,
    }));
    require('./embedding.service');
  });
});
