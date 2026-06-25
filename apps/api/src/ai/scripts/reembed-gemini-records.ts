// apps/api/src/ai/scripts/reembed-gemini-records.ts
// This script generates SQL to re-embed non-OpenAI records.
// Run manually in a live environment after deployment.
console.log(`
-- Run this in production after deploying embedding unification:
-- UPDATE "Embedding" SET provider = 'openai' WHERE provider != 'openai';
-- Then re-run the embedding pipeline for affected document IDs.
`);
