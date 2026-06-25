-- Enable pgvector extension if not already present
CREATE EXTENSION IF NOT EXISTS vector;

-- Create an HNSW index on the vector column of the Embedding table for fast cosine similarity lookup
CREATE INDEX IF NOT EXISTS "Embedding_vector_hnsw_idx"
ON "Embedding"
USING hnsw (vector vector_cosine_ops)
WITH (m = 16, ef_construction = 64);
