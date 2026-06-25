import { ObligationCategory, Severity } from '@prisma/client';

export interface ExtractedObligation {
  title: string;
  description: string;
  category: ObligationCategory;
  severity: Severity;
  articleReference: string;
  confidence: number;
}

export interface ImpactOutput {
  obligationId: string;
  documentId: string;
  impactLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  confidence: number;
  reasoning: string;
}

export interface AIProvider {
  name: string;
  extractObligations(text: string): Promise<ExtractedObligation[]>;
  assessImpact(
    documentText: string,
    obligationText: string,
  ): Promise<ImpactOutput>;
}
