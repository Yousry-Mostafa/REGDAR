import { Injectable, Logger } from '@nestjs/common';
import { GoogleGenerativeAI } from '@google/generative-ai';
import {
  AIProvider,
  ExtractedObligation,
  ImpactOutput,
} from '../ai-provider.interface';
import { TelemetryService } from '../../common/telemetry.service';

@Injectable()
export class GeminiProvider implements AIProvider {
  private readonly logger = new Logger(GeminiProvider.name);
  private ai: GoogleGenerativeAI | null = null;
  readonly name = 'gemini';

  constructor(private readonly telemetry: TelemetryService) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey) {
      this.ai = new GoogleGenerativeAI(apiKey);
      this.logger.log('Google Generative AI client initialized for Gemini.');
    } else {
      this.logger.warn(
        'GEMINI_API_KEY is not defined. Running in mock simulation mode.',
      );
    }
  }

  async extractObligations(text: string): Promise<ExtractedObligation[]> {
    if (!this.ai) {
      throw new Error(
        'GEMINI_API_KEY is not configured. Gemini obligations extraction cannot proceed.',
      );
    }

    const prompt = `
You are a senior regulatory compliance auditor.
Analyze the following regulatory text and extract all explicit compliance obligations for organizations.
Return a JSON object conforming exactly to this structure (do not return any markdown or extra text):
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

Regulatory Text:
${text}
`;

    try {
      const model = this.ai.getGenerativeModel({ model: 'gemini-1.5-flash' });
      const result = await model.generateContent({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.1,
        },
      });

      const response = result.response;
      const jsonText = response.text() || '{}';
      const parsed = JSON.parse(jsonText);

      const inputTokens = Math.round(prompt.length / 4);
      const outputTokens = Math.round(jsonText.length / 4);
      const cost =
        (inputTokens * 0.075) / 1000000 + (outputTokens * 0.3) / 1000000;
      this.telemetry.recordAiUsage(inputTokens + outputTokens, cost);

      return parsed.obligations || [];
    } catch (err) {
      this.logger.error(`Gemini obligation extraction failed: ${err.message}`);
      throw err;
    }
  }

  async assessImpact(
    documentText: string,
    obligationText: string,
  ): Promise<ImpactOutput> {
    if (!this.ai) {
      throw new Error(
        'GEMINI_API_KEY is not configured. Gemini impact assessment cannot proceed.',
      );
    }

    const prompt = `
You are a compliance risk officer. Compare the internal policy text with the legal obligation.
Determine if the organization is affected and compile a mapping evaluation.
Return a JSON object conforming exactly to this structure:
{
  "impactLevel": "One of: LOW, MEDIUM, HIGH, CRITICAL",
  "confidence": 0.95,
  "reasoning": "Clear, detailed explanation of how the document matches the obligation, quoting relevant parts of the document."
}

Legal Obligation:
${obligationText}

Internal Document Text:
${documentText}
`;

    try {
      const model = this.ai.getGenerativeModel({ model: 'gemini-1.5-flash' });
      const result = await model.generateContent({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.1,
        },
      });

      const response = result.response;
      const jsonText = response.text() || '{}';
      const parsed = JSON.parse(jsonText);

      const inputTokens = Math.round(prompt.length / 4);
      const outputTokens = Math.round(jsonText.length / 4);
      const cost =
        (inputTokens * 0.075) / 1000000 + (outputTokens * 0.3) / 1000000;
      this.telemetry.recordAiUsage(inputTokens + outputTokens, cost);

      return {
        obligationId: '',
        documentId: '',
        impactLevel: parsed.impactLevel || 'LOW',
        confidence: parsed.confidence || 0.5,
        reasoning: parsed.reasoning || 'No explanation provided.',
      };
    } catch (err) {
      this.logger.error(`Gemini impact assessment failed: ${err.message}`);
      throw err;
    }
  }
}
