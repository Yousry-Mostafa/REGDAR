export const PLAN_LIMITS = {
  free: {
    maxDocuments: 100,
    maxJurisdictions: 1,
    maxMembers: 3,
  },
  starter: {
    maxDocuments: 100,
    maxJurisdictions: 1,
    maxMembers: 3,
  },
  growth: {
    maxDocuments: 500,
    maxJurisdictions: 3,
    maxMembers: 10,
  },
  pro: {
    maxDocuments: Number.POSITIVE_INFINITY,
    maxJurisdictions: Number.POSITIVE_INFINITY,
    maxMembers: Number.POSITIVE_INFINITY,
  },
  enterprise: {
    maxDocuments: Number.POSITIVE_INFINITY,
    maxJurisdictions: Number.POSITIVE_INFINITY,
    maxMembers: Number.POSITIVE_INFINITY,
  },
} as const;

export type PlanName = keyof typeof PLAN_LIMITS;

export function normalizePlan(plan: string): PlanName {
  return plan in PLAN_LIMITS ? (plan as PlanName) : 'free';
}
