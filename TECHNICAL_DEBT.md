# Technical Debt & Architecture Limitations - Regdar

This document outlines the known architectural constraints, technical debt, workarounds, and scalability considerations identified during Phases 1 and 2 of building the Regdar compliance platform.

---

## 💾 1. Database & pgvector Constraints

### Prisma `Unsupported("vector(1536)")` Workaround
* **Limitation:** Prisma ORM does not natively support `vector` column types for `pgvector`.
* **Workaround:** 
  - The vector column is defined as `Unsupported("vector(1536)")` in `schema.prisma`.
  - Standard Prisma client query API (`prisma.embedding.create`) cannot be used to write vector data.
  - Raw SQL (`$executeRaw` / `INSERT INTO "Embedding" ...`) is used for vector insertion in `impact-mapper.worker.ts` and `ai.worker.ts`.
  - Raw SQL (`$queryRawUnsafe` with cosine distance operator `<=>`) is utilized inside `vector.service.ts` to perform similarity evaluations.
* **Risk:** Prisma migration generation ignores unsupported database features, requiring manual migrations (e.g., `add_vector_index.sql`) to enable pgvector extensions and setup HNSW/IVFFlat indexes.

### HNSW Index Construction Settings
* **Limitation:** The current HNSW index `Embedding_vector_hnsw_idx` uses static parameters: `WITH (m = 16, ef_construction = 64)`.
* **Concern:** As vector records scale to tens of thousands, these parameters may yield lower recall or slower index construction. Performance tuning will require custom index drops and rebuilds.

---

## 🤖 2. AI Provider Limitations & Workarounds

### Model Pricing Hardcoded in Services
* **Limitation:** In `openai.provider.ts` and `gemini.provider.ts`, token rates (e.g., `$0.15/1M` input tokens for `gpt-4o-mini`) are hardcoded directly into the provider classes.
* **Workaround:** Cost metrics logged inside `PromptExecution` are calculated using these hardcoded rates.
* **Scalability Concern:** Price changes from OpenAI or Google will cause discrepancies in token costs until code adjustments are redeployed. Rates should be moved into configuration or databases.

### Zero-Padding for Embedding Vector Alignment
* **Limitation:** If the Gemini embedding model (`text-embedding-004`) returns a vector with dimension size less than 1536, the system pads the remaining positions with `0` in `gemini.provider.ts`.
* **Risk:** Padding vectors alters the mathematical properties and cosine distance results when compared to 1536-dimensional OpenAI embeddings, diluting semantic similarity accuracy.

---

## 📂 3. Document Ingestion & Normalization

### Regex-Based Regulation Parser
* **Limitation:** The parser splitting rules in `normalization.service.ts` split raw government document feeds line-by-line using regular expressions to detect titles like `PART`, `CHAPTER`, `SCHEDULE`, `ANNEX`, `APPENDIX`, `SECTION`, `ARTICLE`, or `CLAUSE`.
* **Workaround:** If a regulatory feed has complex styling, unusual formatting, or multi-line section headers, the parser fallback defaults to registering sections as flat `PARAGRAPH` elements, losing the document hierarchy.
* **TODO:** Replace regex parsing with LLM-assisted structural parsers or native PDF XML layout schema analysis.

### Scraper Network Payload & Parsing Gates
* **Limitation:** Crawlers for the Federal Register crawl only the first 5 rule records, fetching the metadata abstract rather than downloading full legal PDFs to prevent memory bloat and long network runs.
* **Scalability Concern:** Tracking full regulatory changes across entire jurisdictions will require paginated crawling, parallel downloads, and optical character parsing on full PDF annexes.

---

## 🔒 4. Multi-Tenant Security & Organization Isolation

### Application-Level scoping
* **Limitation:** Organization isolation (`orgId`) is enforced solely at the application level inside NestJS queries.
* **Risk:** A single developer query omitting `where: { orgId }` could expose tenant data to other organizations.
* **Scalability Concern:** Implementing PostgreSQL Row-Level Security (RLS) or database schemas per-organization will be necessary to ensure absolute isolation for enterprise clients.

---

## ⛓️ 5. Immutable Audit Hash Chain

### Synchronous Chain Ordering
* **Limitation:** Hashing inside `AuditService` relies on referencing the immediately preceding log's hash (`previousHash`). 
* **Workaround:** Transactions must execute sequentially to preserve hash sequence sanity.
* **Risk:** Highly concurrent audit events from background jobs or multiple API clients can cause write races, resulting in database transaction lockups or verification chain breaks.

### Partial Payload Signatures
* **Limitation:** The SHA-256 hash chains sign the transaction metadata and action names, but do not sign massive raw text uploads or PDF content blobs to keep database rows lightweight.
* **Risk:** Tampering with the source PDF document in S3 will not trigger a hash validation failure during audit chain checks.

---

## ⚙️ 6. Queue Processing & Worker Threading

### Single-Threaded Worker Blocking
* **Limitation:** BullMQ workers in `apps/api` run inside a single-threaded Node.js event loop thread.
* **Concern:** Long-running OCR processing or heavy embeddings generation will block the execution of subsequent impact mappings, delaying dashboard updates.
* **TODO:** Offload PDF text/image conversion and OCR pipelines onto independent sandbox worker processes or serverless computing functions.
