import { nanoid } from "nanoid";
import type {
  ComparisonOperator,
  FraudAction,
  FraudRule,
  RuleCondition,
  TransactionContext,
} from "./types.js";

export class RuleBuilder {
  private rule: FraudRule;

  constructor(name: string, id = `rule_${nanoid(8)}`) {
    this.rule = {
      id,
      name,
      enabled: true,
      priority: 10,
      conditions: [],
      conditionLogic: "AND",
      action: "allow",
      riskWeight: 0,
    };
  }

  public priority(priority: number): this {
    this.rule.priority = priority;
    return this;
  }

  public description(desc: string): this {
    this.rule.description = desc;
    return this;
  }

  public logic(logic: "AND" | "OR"): this {
    this.rule.conditionLogic = logic;
    return this;
  }

  public when(
    field: keyof TransactionContext | string,
    operator: ComparisonOperator,
    value: unknown
  ): this {
    this.rule.conditions.push({ field, operator, value });
    return this;
  }

  public and(
    field: keyof TransactionContext | string,
    operator: ComparisonOperator,
    value: unknown
  ): this {
    this.rule.conditionLogic = "AND";
    this.rule.conditions.push({ field, operator, value });
    return this;
  }

  public or(
    field: keyof TransactionContext | string,
    operator: ComparisonOperator,
    value: unknown
  ): this {
    this.rule.conditionLogic = "OR";
    this.rule.conditions.push({ field, operator, value });
    return this;
  }

  public setAction(action: FraudAction, riskWeight = 20): FraudRule {
    this.rule.action = action;
    this.rule.riskWeight = riskWeight;
    return { ...this.rule };
  }

  public build(): FraudRule {
    return { ...this.rule };
  }
}

export function rule(name: string, id?: string): RuleBuilder {
  return new RuleBuilder(name, id);
}
