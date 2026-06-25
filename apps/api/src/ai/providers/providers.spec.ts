import { Test, TestingModule } from '@nestjs/testing';
import { GeminiProvider } from './gemini.provider';
import { OpenAIProvider } from './openai.provider';
import { TelemetryService } from '../../common/telemetry.service';

const mockTelemetry = {
  recordAiUsage: jest.fn(),
};

jest.mock('@google/generative-ai', () => {
  return {
    GoogleGenerativeAI: jest.fn().mockImplementation(() => {
      return {
        getGenerativeModel: jest.fn().mockReturnValue({
          embedContent: jest.fn().mockResolvedValue({
            embedding: {
              values: new Array(1536).fill(0.1),
            },
          }),
          generateContent: jest.fn().mockResolvedValue({
            response: {
              text: jest.fn().mockReturnValue(
                JSON.stringify({
                  obligations: [
                    {
                      title: 'Test obligation',
                      description: 'Test desc',
                      category: 'Security',
                      severity: 'HIGH',
                      articleReference: 'Article 1',
                      confidence: 0.9,
                    },
                  ],
                  impactLevel: 'HIGH',
                  confidence: 0.9,
                  reasoning: 'Match reasoning',
                }),
              ),
            },
          }),
        }),
      };
    }),
  };
});

jest.mock('openai', () => {
  return jest.fn().mockImplementation(() => {
    return {
      embeddings: {
        create: jest.fn().mockResolvedValue({
          data: [
            {
              embedding: new Array(1536).fill(0.1),
            },
          ],
          usage: {
            total_tokens: 10,
          },
        }),
      },
      chat: {
        completions: {
          create: jest.fn().mockResolvedValue({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    obligations: [
                      {
                        title: 'Test obligation',
                        description: 'Test desc',
                        category: 'Security',
                        severity: 'HIGH',
                        articleReference: 'Article 1',
                        confidence: 0.9,
                      },
                    ],
                    impactLevel: 'HIGH',
                    confidence: 0.9,
                    reasoning: 'Match reasoning',
                  }),
                },
              },
            ],
            usage: {
              prompt_tokens: 10,
              completion_tokens: 20,
            },
          }),
        },
      },
    };
  });
});

describe('AI Providers Integration', () => {
  let geminiProvider: GeminiProvider;
  let openaiProvider: OpenAIProvider;

  beforeEach(async () => {
    process.env.GEMINI_API_KEY = 'test-gemini-key';
    process.env.OPENAI_API_KEY = 'test-openai-key';

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GeminiProvider,
        OpenAIProvider,
        { provide: TelemetryService, useValue: mockTelemetry },
      ],
    }).compile();

    geminiProvider = module.get<GeminiProvider>(GeminiProvider);
    openaiProvider = module.get<OpenAIProvider>(OpenAIProvider);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('GeminiProvider', () => {
    it('should extract obligations successfully', async () => {
      const result = await geminiProvider.extractObligations('regulation text');
      expect(result).toHaveLength(1);
      expect(result[0].title).toBe('Test obligation');
    });

    it('should assess impact successfully', async () => {
      const result = await geminiProvider.assessImpact(
        'policy text',
        'obligation text',
      );
      expect(result.impactLevel).toBe('HIGH');
      expect(result.reasoning).toBe('Match reasoning');
    });
  });

  describe('OpenAIProvider', () => {
    it('should generate embeddings successfully', async () => {
      const result = await openaiProvider.generateEmbedding('hello world');
      expect(result).toHaveLength(1536);
      expect(result[0]).toBe(0.1);
    });

    it('should throw error if OpenAI embeddings create returns no values', async () => {
      const mockOpenAIClient = (openaiProvider as any).openai;
      mockOpenAIClient.embeddings.create.mockResolvedValueOnce({});

      await expect(openaiProvider.generateEmbedding('hello')).rejects.toThrow(
        /No embedding values returned from OpenAI API/,
      );
    });

    it('should extract obligations successfully', async () => {
      const result = await openaiProvider.extractObligations('regulation text');
      expect(result).toHaveLength(1);
      expect(result[0].title).toBe('Test obligation');
    });

    it('should assess impact successfully', async () => {
      const result = await openaiProvider.assessImpact(
        'policy text',
        'obligation text',
      );
      expect(result.impactLevel).toBe('HIGH');
      expect(result.reasoning).toBe('Match reasoning');
    });
  });
});
