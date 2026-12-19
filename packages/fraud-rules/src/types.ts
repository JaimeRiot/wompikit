import type { WompiRegion } from "@wompikit/types";

export type RiskLevel = "low" | "medium" | "high" | "critical";

export type FraudAction = "allow" | "challenge_3ds" | "manual_review" | "block";

export interface TransactionContext {
  id?: string;
  amountCents: number;
  currency: string;
  region: WompiRegion;
  cardBin?: string;
  cardLast4?: string;
  cardCountry?: string;
  ipAddress?: string;
  customerEmail?: string;
  customerId?: string;
  customerPhone?: string;
  deviceFingerprint?: string;
  isCrossBorder?: boolean;
  timestamp?: number;
}

export type ComparisonOperator =
  | ">"
  | ">="
  | "<"
  | "<="
  | "=="
  | "!="
  | "in"
  | "not_in"
  | "contains"
  | "regex";

export interface RuleCondition {
  field: keyof TransactionContext | string;
  operator: ComparisonOperator;
  value: unknown;
}

export interface FraudRule {
  id: string;
  name: string;
  description?: string;
  enabled: boolean;
  priority: number;
  conditions: RuleCondition[];
  conditionLogic?: "AND" | "OR";
  action: FraudAction;
  riskWeight: number;
}

export interface RuleExecutionMatch {
  ruleId: string;
  ruleName: string;
  action: FraudAction;
  riskWeight: number;
  matchedConditions: string[];
}

export interface RiskAssessment {
  score: number;
  level: RiskLevel;
  action: FraudAction;
  reasons: string[];
  matchedRules: RuleExecutionMatch[];
  evaluatedAt: string;
  suggested3DS: boolean;
}
