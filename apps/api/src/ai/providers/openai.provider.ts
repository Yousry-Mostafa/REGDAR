import { Injectable, Logger } from '@nestjs/common';
import OpenAI from 'openai';
import {
  AIProvider,
  ExtractedObligation,
  ImpactOutput,
} from '../ai-provider.interface';
import { TelemetryService } from '../../common/telemetry.service';
import { EMBEDDING_CONFIG } from '../embedding.config';

@Injectable()
export class OpenAIProvider implements AIProvider {
  private readonly logger = new Logger(OpenAIProvider.name);
  private openai: OpenAI | null = null;
  readonly name = 'openai';

  constructor(private readonly telemetry: TelemetryService) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (apiKey) {
      this.openai = new OpenAI({ apiKey });
      this.logger.log('OpenAI client initialized.');
    } else {
      this.logger.warn(
        'OPENAI_API_KEY is not defined. Running in mock simulation mode.',
      );
    }
  }

  get embeddings() {
    return this.openai?.embeddings;
  }

  async generateEmbedding(text: string): Promise<number[]> {
    if (!this.openai) {
      throw new Error(
        'OPENAI_API_KEY is not configured. OpenAI embeddings cannot be generated.',
      );
    }

    try {
      const response = await this.openai.embeddings.create({
        model: EMBEDDING_CONFIG.model,
        input: text.slice(0, 8000),
      });

      // text-embedding-3-small pricing: ~$0.02 / 1M tokens
      const tokens = response.usage?.total_tokens || 0;
      this.telemetry.recordAiUsage(tokens, (tokens * 0.02) / 1000000);

      if (response.data?.[0]?.embedding) {
        const vector = response.data[0].embedding;
        if (vector.length !== EMBEDDING_CONFIG.dimensions) {
          throw new Error(
            `Embedding dimension mismatch. Expected ${EMBEDDING_CONFIG.dimensions}, got ${vector.length}. Do not pad or truncate. Fix the model or config.`,
          );
        }
        return vector;
      }
      throw new Error('No embedding values returned from OpenAI API.');
    } catch (err) {
      this.logger.error(`OpenAI embedding failure: ${err.message}`);
      throw err;
    }
  }

  async extractObligations(text: string): Promise<ExtractedObligation[]> {
    if (!this.openai) {
      throw new Error(
        'OPENAI_API_KEY is not configured. OpenAI obligations extraction cannot proceed.',
      );
    }

    const systemPrompt = `
You are a senior regulatory compliance auditor.
Analyze the provided regulatory text and extract all explicit compliance obligations.
You MUST return raw JSON conforming exactly to this structure (no markdown, no code block wrapping):
{
  "obligations": [
    {
      "title": "Short title",
      "description": "Clear explanation of the obligation",
      "category": "One of: Reporting, Data_Protection, Record_Retention, Employee_Rights, Financial_Controls, Operational_Controls, Security, Licensing, Other",
      "severity": "One of: LOW, MEDIUM, HIGH, CRITICAL",
      "articleReference": "e.g. Article 4(b)",
      "confidence": 0.95
    }
  ]
}
`;

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: text },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.1,
      });

      const jsonText = response.choices[0]?.message?.content || '{}';
      const result = JSON.parse(jsonText);

      // gpt-4o-mini pricing: Input $0.15 / 1M, Output $0.60 / 1M
      const inputTokens = response.usage?.prompt_tokens || 0;
      const outputTokens = response.usage?.completion_tokens || 0;
      const cost =
        (inputTokens * 0.15) / 1000000 + (outputTokens * 0.6) / 1000000;
      this.telemetry.recordAiUsage(inputTokens + outputTokens, cost);

      return result.obligations || [];
    } catch (err) {
      this.logger.error(`OpenAI obligation extraction failed: ${err.message}`);
      throw err;
    }
  }

  async assessImpact(
    documentText: string,
    obligationText: string,
  ): Promise<ImpactOutput> {
    if (!this.openai) {
      throw new Error(
        'OPENAI_API_KEY is not configured. OpenAI impact assessment cannot proceed.',
      );
    }

    const systemPrompt = `
You are a compliance risk officer. Compare the internal policy text with the legal obligation.
Determine if the organization is affected and compile a mapping evaluation.
You MUST return raw JSON conforming exactly to this structure:
{
  "impactLevel": "One of: LOW, MEDIUM, HIGH, CRITICAL",
  "confidence": 0.95,
  "reasoning": "Clear explanation of how the document matches the obligation, quoting relevant parts."
}
`;

    const userContent = `Legal Obligation:\n${obligationText}\n\nInternal Document Text:\n${documentText}`;

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userContent },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.1,
      });

      const jsonText = response.choices[0]?.message?.content || '{}';
      const result = JSON.parse(jsonText);

      const inputTokens = response.usage?.prompt_tokens || 0;
      const outputTokens = response.usage?.completion_tokens || 0;
      const cost =
        (inputTokens * 0.15) / 1000000 + (outputTokens * 0.6) / 1000000;
      this.telemetry.recordAiUsage(inputTokens + outputTokens, cost);

      return {
        obligationId: '',
        documentId: '',
        impactLevel: result.impactLevel || 'LOW',
        confidence: result.confidence || 0.5,
        reasoning: result.reasoning || 'No explanation provided.',
      };
    } catch (err) {
      this.logger.error(`OpenAI impact assessment failed: ${err.message}`);
      throw err;
    }
  }
}
