import type {
  ComparisonOperator,
  FraudAction,
  FraudRule,
  RiskAssessment,
  RiskLevel,
  RuleCondition,
  RuleExecutionMatch,
  TransactionContext,
} from "./types.js";
import { VelocityTracker } from "./velocity.js";

export interface FraudEngineConfig {
  rules?: FraudRule[];
  blacklistedIps?: string[];
  blacklistedEmails?: string[];
  blacklistedCards?: string[];
  whitelistedEmails?: string[];
  whitelistedCards?: string[];
  challengeThreshold?: number; // Score >= threshold requires 3DS (default 30)
  reviewThreshold?: number; // Score >= threshold requires manual review (default 65)
  blockThreshold?: number; // Score >= threshold blocks transaction (default 85)
}

const ACTION_SEVERITY: Record<FraudAction, number> = {
  allow: 0,
  challenge_3ds: 1,
  manual_review: 2,
  block: 3,
};

export class FraudEngine {
  private rules: FraudRule[] = [];
  private blacklistedIps: Set<string>;
  private blacklistedEmails: Set<string>;
  private blacklistedCards: Set<string>;
  private whitelistedEmails: Set<string>;
  private whitelistedCards: Set<string>;
  public velocity: VelocityTracker;

  private challengeThreshold: number;
  private reviewThreshold: number;
  private blockThreshold: number;

  constructor(config: FraudEngineConfig = {}) {
    this.rules = config.rules ? [...config.rules].sort((a, b) => a.priority - b.priority) : [];
    this.blacklistedIps = new Set(config.blacklistedIps ?? []);
    this.blacklistedEmails = new Set(config.blacklistedEmails ?? []);
    this.blacklistedCards = new Set(config.blacklistedCards ?? []);
    this.whitelistedEmails = new Set(config.whitelistedEmails ?? []);
    this.whitelistedCards = new Set(config.whitelistedCards ?? []);

    this.challengeThreshold = config.challengeThreshold ?? 30;
    this.reviewThreshold = config.reviewThreshold ?? 65;
    this.blockThreshold = config.blockThreshold ?? 85;

    this.velocity = new VelocityTracker();
  }

  public addRule(rule: FraudRule): this {
    this.rules.push(rule);
    this.rules.sort((a, b) => a.priority - b.priority);
    return this;
  }

  public setRules(rules: FraudRule[]): this {
    this.rules = [...rules].sort((a, b) => a.priority - b.priority);
    return this;
  }

  public getRules(): readonly FraudRule[] {
    return this.rules;
  }

  public addToBlacklist(type: "ip" | "email" | "card", value: string): void {
    if (type === "ip") this.blacklistedIps.add(value.trim());
    if (type === "email") this.blacklistedEmails.add(value.trim().toLowerCase());
    if (type === "card") this.blacklistedCards.add(value.trim());
  }

  public addToWhitelist(type: "email" | "card", value: string): void {
    if (type === "email") this.whitelistedEmails.add(value.trim().toLowerCase());
    if (type === "card") this.whitelistedCards.add(value.trim());
  }

  public evaluate(context: TransactionContext): RiskAssessment {
    const evaluatedAt = new Date().toISOString();

    // 1. Whitelist immediate pass
    if (
      (context.customerEmail && this.whitelistedEmails.has(context.customerEmail.toLowerCase())) ||
      (context.cardLast4 && this.whitelistedCards.has(context.cardLast4))
    ) {
      return {
        score: 0,
        level: "low",
        action: "allow",
        reasons: ["Entidad presente en lista blanca autorizada"],
        matchedRules: [],
        evaluatedAt,
        suggested3DS: false,
      };
    }

    // 2. Blacklist immediate block
    if (context.ipAddress && this.blacklistedIps.has(context.ipAddress)) {
      return {
        score: 100,
        level: "critical",
        action: "block",
        reasons: [`Dirección IP ${context.ipAddress} presente en lista negra`],
        matchedRules: [],
        evaluatedAt,
        suggested3DS: false,
      };
    }
    if (context.customerEmail && this.blacklistedEmails.has(context.customerEmail.toLowerCase())) {
      return {
        score: 100,
        level: "critical",
        action: "block",
        reasons: [`Correo electrónico ${context.customerEmail} presente en lista negra`],
        matchedRules: [],
        evaluatedAt,
        suggested3DS: false,
      };
    }
    if (context.cardLast4 && this.blacklistedCards.has(context.cardLast4)) {
      return {
        score: 100,
        level: "critical",
        action: "block",
        reasons: [`Tarjeta terminada en ${context.cardLast4} presente en lista negra`],
        matchedRules: [],
        evaluatedAt,
        suggested3DS: false,
      };
    }

    // 3. Evaluate configured rules
    let cumulativeScore = 0;
    let highestAction: FraudAction = "allow";
    const matchedRules: RuleExecutionMatch[] = [];
    const reasons: string[] = [];

    for (const rule of this.rules) {
      if (!rule.enabled) continue;

      const isOr = rule.conditionLogic === "OR";
      let rulePassed = !isOr; // if AND start true, if OR start false
      const matchedConditionsForThisRule: string[] = [];

      for (const cond of rule.conditions) {
        const matches = this.evaluateCondition(cond, context);
        if (matches) {
          matchedConditionsForThisRule.push(`${cond.field} ${cond.operator} ${String(cond.value)}`);
        }

        if (isOr) {
          if (matches) {
            rulePassed = true;
            break;
          }
        } else {
          if (!matches) {
            rulePassed = false;
            break;
          }
        }
      }

      if (rulePassed && rule.conditions.length > 0) {
        cumulativeScore += rule.riskWeight;
        if (ACTION_SEVERITY[rule.action] > ACTION_SEVERITY[highestAction]) {
          highestAction = rule.action;
        }
        matchedRules.push({
          ruleId: rule.id,
          ruleName: rule.name,
          action: rule.action,
          riskWeight: rule.riskWeight,
          matchedConditions: matchedConditionsForThisRule,
        });
        reasons.push(`Regla activada: "${rule.name}" (${rule.action})`);
      }
    }

    // Cap score at 100
    const finalScore = Math.min(100, Math.max(0, cumulativeScore));

    // Determine action from score thresholds if score overrides highest action
    let finalAction = highestAction;
    if (finalScore >= this.blockThreshold) {
      finalAction = "block";
    } else if (
      finalScore >= this.reviewThreshold &&
      ACTION_SEVERITY[finalAction] < ACTION_SEVERITY.manual_review
    ) {
      finalAction = "manual_review";
    } else if (
      finalScore >= this.challengeThreshold &&
      ACTION_SEVERITY[finalAction] < ACTION_SEVERITY.challenge_3ds
    ) {
      finalAction = "challenge_3ds";
    }

    // Determine level
    let level: RiskLevel = "low";
    if (finalScore >= 80) level = "critical";
    else if (finalScore >= 50) level = "high";
    else if (finalScore >= 25) level = "medium";

    return {
      score: finalScore,
      level,
      action: finalAction,
      reasons: reasons.length > 0 ? reasons : ["Evaluación completada sin incidencias"],
      matchedRules,
      evaluatedAt,
      suggested3DS: finalAction === "challenge_3ds" || finalScore >= this.challengeThreshold,
    };
  }

  private evaluateCondition(condition: RuleCondition, context: TransactionContext): boolean {
    const contextRecord = context as unknown as Record<string, unknown>;
    const actual = contextRecord[condition.field];

    const expected = condition.value;
    const op = condition.operator;

    if (actual === undefined || actual === null) {
      return op === "!=";
    }

    switch (op) {
      case ">":
        return typeof actual === "number" && typeof expected === "number" && actual > expected;
      case ">=":
        return typeof actual === "number" && typeof expected === "number" && actual >= expected;
      case "<":
        return typeof actual === "number" && typeof expected === "number" && actual < expected;
      case "<=":
        return typeof actual === "number" && typeof expected === "number" && actual <= expected;
      case "==":
        return actual === expected;
      case "!=":
        return actual !== expected;
      case "in":
        if (Array.isArray(expected)) return expected.includes(actual);
        if (expected instanceof Set) return expected.has(actual);
        return false;
      case "not_in":
        if (Array.isArray(expected)) return !expected.includes(actual);
        if (expected instanceof Set) return !expected.has(actual);
        return true;
      case "contains":
        return (
          typeof actual === "string" && typeof expected === "string" && actual.includes(expected)
        );
      case "regex":
        if (typeof actual !== "string") return false;
        try {
          const regex = expected instanceof RegExp ? expected : new RegExp(String(expected), "i");
          return regex.test(actual);
        } catch {
          return false;
        }
      default:
        return false;
    }
  }
}
