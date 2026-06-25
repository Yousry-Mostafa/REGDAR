export const EMBEDDING_CONFIG = {
  provider: 'openai' as const,
  model: 'text-embedding-3-small',
  dimensions: 1536,
} as const;

export type EmbeddingProvider = typeof EMBEDDING_CONFIG.provider;
