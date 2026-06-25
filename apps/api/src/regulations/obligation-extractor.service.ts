import { Injectable, Logger } from '@nestjs/common';
import Anthropic from '@anthropic-ai/sdk';
import { OpenAIProvider } from '../ai/providers/openai.provider';
import { ObligationCategory, Severity } from '@prisma/client';

export interface ExtractedObligation {
  title: string;
  description: string;
  category: ObligationCategory;
  severity: Severity;
  articleReference: string;
  confidence: number;
}

@Injectable()
export class ObligationExtractor {
  private readonly logger = new Logger(ObligationExtractor.name);
  private anthropic: Anthropic | null = null;

  constructor(private readonly openaiProvider: OpenAIProvider) {
    const anthropicKey = process.env.ANTHROPIC_API_KEY;
    if (anthropicKey) {
      this.anthropic = new Anthropic({ apiKey: anthropicKey });
      this.logger.log(
        'Anthropic Claude client initialized for Obligation Extractor.',
      );
    } else {
      this.logger.warn(
        'ANTHROPIC_API_KEY is not defined. Falling back to OpenAI or Mock Extraction.',
      );
    }
  }

  async extract(
    text: string,
    titleHint: string,
  ): Promise<ExtractedObligation[]> {
    if (this.anthropic) {
      try {
        this.logger.log(
          'Running obligation extraction using Anthropic Claude...',
        );
        const response = await this.anthropic.messages.create({
          model: 'claude-3-5-sonnet-20241022',
          max_tokens: 4000,
          temperature: 0.1,
          system: `You are a senior regulatory compliance auditor.
Analyze the provided regulatory text and extract all explicit compliance obligations.
You MUST return raw JSON conforming exactly to this structure (no markdown wrapper, no backticks, no code block wrapping):
{
  "obligations": [
    {
      "title": "Short title",
      "description": "Clear explanation of the obligation",
      "category": "Reporting | Data_Protection | Record_Retention | Employee_Rights | Financial_Controls | Operational_Controls | Security | Licensing | Other",
      "severity": "LOW | MEDIUM | HIGH | CRITICAL",
      "articleReference": "e.g. Article 4(b)",
      "confidence": 0.95
    }
  ]
}`,
          messages: [
            { role: 'user', content: `Analyze this text:\n\n${text}` },
          ],
        });

        const rawContent = response.content[0];
        let jsonText = '';
        if (rawContent.type === 'text') {
          jsonText = rawContent.text;
        }

        // Clean JSON formatting if Claude added markdown code block wrapper
        jsonText = jsonText
          .replace(/```json/g, '')
          .replace(/```/g, '')
          .trim();
        const parsed = JSON.parse(jsonText);
        return parsed.obligations || [];
      } catch (err) {
        this.logger.warn(
          `Anthropic Claude obligation extraction failed: ${err.message}. Trying OpenAI fallback...`,
        );
      }
    }

    if (process.env.OPENAI_API_KEY) {
      try {
        this.logger.log('Running obligation extraction using OpenAI...');
        const result = await this.openaiProvider.extractObligations(text);
        return result.map((ob) => ({
          title: ob.title,
          description: ob.description,
          category: this.mapCategory(ob.category),
          severity: this.mapSeverity(ob.severity),
          articleReference: ob.articleReference,
          confidence: ob.confidence || 0.9,
        }));
      } catch (err) {
        this.logger.warn(
          `OpenAI extraction failed: ${err.message}. Using offline fallback.`,
        );
      }
    }

    // Default to offline fallback datasets
    this.logger.log('Using offline mock dataset for obligation extraction.');
    return this.getMockObligations(text, titleHint);
  }

  private mapCategory(val: string): ObligationCategory {
    const upper = val ? val.trim().toUpperCase() : '';
    if (upper === 'REPORTING') return ObligationCategory.Reporting;
    if (upper === 'DATA_PROTECTION' || upper === 'DATAPROTECTION')
      return ObligationCategory.Data_Protection;
    if (upper === 'RECORD_RETENTION' || upper === 'RECORDRETENTION')
      return ObligationCategory.Record_Retention;
    if (upper === 'EMPLOYEE_RIGHTS' || upper === 'EMPLOYEERIGHTS')
      return ObligationCategory.Employee_Rights;
    if (upper === 'FINANCIAL_CONTROLS' || upper === 'FINANCIALCONTROLS')
      return ObligationCategory.Financial_Controls;
    if (upper === 'OPERATIONAL_CONTROLS' || upper === 'OPERATIONALCONTROLS')
      return ObligationCategory.Operational_Controls;
    if (upper === 'SECURITY') return ObligationCategory.Security;
    if (upper === 'LICENSING') return ObligationCategory.Licensing;
    return ObligationCategory.Other;
  }

  private mapSeverity(val: string): Severity {
    const upper = val ? val.trim().toUpperCase() : '';
    if (upper === 'CRITICAL') return Severity.CRITICAL;
    if (upper === 'HIGH') return Severity.HIGH;
    if (upper === 'MEDIUM') return Severity.MEDIUM;
    return Severity.LOW;
  }

  private getMockObligations(
    text: string,
    titleHint: string,
  ): ExtractedObligation[] {
    const lowerText = text.toLowerCase();
    const lowerTitle = titleHint.toLowerCase();

    if (
      lowerTitle.includes('cbe') ||
      lowerText.includes('cbe') ||
      lowerText.includes('central bank of egypt')
    ) {
      return [
        {
          title: 'Enforce Encryption of Customer Account Fields',
          description:
            'Banks must encrypt all database fields containing customer accounts details using AES-256 or higher to ensure cryptographic security.',
          category: ObligationCategory.Data_Protection,
          severity: Severity.CRITICAL,
          articleReference: 'Section 4.2.1',
          confidence: 0.98,
        },
        {
          title: 'Implement Administrative Multi-Factor Authentication',
          description:
            'Establish mandatory multi-factor authentication (MFA) for all administrative actions, systems accesses, and operational logins.',
          category: ObligationCategory.Security,
          severity: Severity.HIGH,
          articleReference: 'Section 4.2.2',
          confidence: 0.95,
        },
      ];
    }

    if (
      lowerTitle.includes('fra') ||
      lowerText.includes('fra') ||
      lowerText.includes('fintech')
    ) {
      return [
        {
          title: 'Biometric Identity Verification',
          description:
            'Fintech organizations must verify customer identity using biometric scans or government-approved e-signature APIs.',
          category: ObligationCategory.Licensing,
          severity: Severity.HIGH,
          articleReference: 'Article 3',
          confidence: 0.92,
        },
        {
          title: 'PCI-DSS Storage Restrictions',
          description:
            'Strictly prohibit storage of raw credit card details unless compliant with PCI-DSS requirements.',
          category: ObligationCategory.Security,
          severity: Severity.CRITICAL,
          articleReference: 'Article 7',
          confidence: 0.97,
        },
      ];
    }

    if (
      lowerTitle.includes('tdra') ||
      lowerText.includes('tdra') ||
      lowerText.includes('uae')
    ) {
      return [
        {
          title: 'Sovereign Cloud Data Residency',
          description:
            'Ensure that sensitive user data resides within UAE physical data center borders and is not transferred internationally without authorization.',
          category: ObligationCategory.Operational_Controls,
          severity: Severity.HIGH,
          articleReference: 'Section 12.1',
          confidence: 0.95,
        },
      ];
    }

    if (
      lowerTitle.includes('sama') ||
      lowerText.includes('sama') ||
      lowerText.includes('saudi central bank')
    ) {
      return [
        {
          title: 'OAuth 2.0 and mTLS for Open Banking APIs',
          description:
            'Deploy secure APIs using OAuth 2.0 with Mutual TLS (mTLS) for all transactions and information exchange.',
          category: ObligationCategory.Security,
          severity: Severity.CRITICAL,
          articleReference: 'API Framework 2.3',
          confidence: 0.99,
        },
      ];
    }

    if (
      lowerTitle.includes('gdpr') ||
      lowerText.includes('gdpr') ||
      lowerText.includes('general data protection regulation')
    ) {
      return [
        {
          title: 'Purge Session Monitoring Logs',
          description:
            'Subject metrics collected during session monitoring must be auto-purged within 30 days unless legal hold is active.',
          category: ObligationCategory.Record_Retention,
          severity: Severity.MEDIUM,
          articleReference: 'Article 33 update',
          confidence: 0.9,
        },
      ];
    }

    // Standard default obligation if no specific matches
    return [
      {
        title: 'General Compliance Obligation',
        description:
          'Verify and align general operations with the newly updated regulation specifications.',
        category: ObligationCategory.Other,
        severity: Severity.LOW,
        articleReference: 'Article 1',
        confidence: 0.85,
      },
    ];
  }
}
