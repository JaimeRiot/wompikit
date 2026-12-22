import { describe, expect, it } from "vitest";
import { CentralAmericaFraudPresets, FraudEngine, rule, VelocityTracker } from "../src/index.js";

describe("@wompikit/fraud-rules", () => {
  describe("Rule Builder DSL", () => {
    it("creates a well-formed fraud rule with conditions and action", () => {
      const customRule = rule("Cobro sospechoso en dólares")
        .description("Regla de prueba")
        .priority(5)
        .when("amountCents", ">", 10000)
        .and("currency", "==", "USD")
        .setAction("challenge_3ds", 40);

      expect(customRule.name).toBe("Cobro sospechoso en dólares");
      expect(customRule.priority).toBe(5);
      expect(customRule.conditions).toHaveLength(2);
      expect(customRule.action).toBe("challenge_3ds");
      expect(customRule.riskWeight).toBe(40);
      expect(customRule.conditionLogic).toBe("AND");
    });
  });

  describe("FraudEngine Evaluation", () => {
    it("allows clean transaction with score 0 when no rules trigger", () => {
      const engine = new FraudEngine();
      const assessment = engine.evaluate({
        amountCents: 2500,
        currency: "USD",
        region: "sv",
      });

      expect(assessment.score).toBe(0);
      expect(assessment.level).toBe("low");
      expect(assessment.action).toBe("allow");
      expect(assessment.suggested3DS).toBe(false);
    });

    it("triggers 3DS challenge on high amount", () => {
      const engine = new FraudEngine({
        rules: [CentralAmericaFraudPresets.highAmount3DS()],
      });

      const assessment = engine.evaluate({
        amountCents: 65000, // $650.00 USD
        currency: "USD",
        region: "sv",
      });

      expect(assessment.score).toBe(35);
      expect(assessment.level).toBe("medium");
      expect(assessment.action).toBe("challenge_3ds");
      expect(assessment.suggested3DS).toBe(true);
      expect(assessment.matchedRules).toHaveLength(1);
    });

    it("immediately blocks transactions on blacklisted IP or email", () => {
      const engine = new FraudEngine({
        blacklistedIps: ["192.168.1.100"],
        blacklistedEmails: ["fraudster@spam.com"],
        blacklistedCards: ["9999"],
      });

      const ipBlock = engine.evaluate({
        amountCents: 1000,
        currency: "USD",
        region: "sv",
        ipAddress: "192.168.1.100",
      });
      expect(ipBlock.score).toBe(100);
      expect(ipBlock.action).toBe("block");
      expect(ipBlock.level).toBe("critical");

      const emailBlock = engine.evaluate({
        amountCents: 1000,
        currency: "USD",
        region: "sv",
        customerEmail: "fraudster@spam.com",
      });
      expect(emailBlock.score).toBe(100);
      expect(emailBlock.action).toBe("block");

      const cardBlock = engine.evaluate({
        amountCents: 1000,
        currency: "USD",
        region: "sv",
        cardLast4: "9999",
      });
      expect(cardBlock.score).toBe(100);
      expect(cardBlock.action).toBe("block");
    });

    it("bypasses rules if user email is whitelisted", () => {
      const engine = new FraudEngine({
        rules: [CentralAmericaFraudPresets.highAmount3DS()],
        whitelistedEmails: ["trusted.vip@acme.com"],
      });

      const assessment = engine.evaluate({
        amountCents: 90000,
        currency: "USD",
        region: "sv",
        customerEmail: "trusted.vip@acme.com",
      });

      expect(assessment.score).toBe(0);
      expect(assessment.action).toBe("allow");
      expect(assessment.reasons[0]).toContain("lista blanca");
    });

    it("evaluates regex rules against suspicious emails", () => {
      const engine = new FraudEngine({
        rules: [CentralAmericaFraudPresets.disposableEmailAlert()],
      });

      const assessment = engine.evaluate({
        amountCents: 5000,
        currency: "USD",
        region: "sv",
        customerEmail: "attacker@throwaway.com",
      });

      expect(assessment.score).toBe(50);
      expect(assessment.level).toBe("high");
      expect(assessment.action).toBe("manual_review");
    });
  });

  describe("VelocityTracker", () => {
    it("counts events in the window regardless of insertion order", () => {
      const tracker = new VelocityTracker();
      const now = Date.now();
      try {
        tracker.record("key", now - 1000);
        tracker.record("key", now - 20_000);
        tracker.record("key", now - 10_000);
        tracker.record("other", now);
        expect(tracker.count("key", 10, now)).toBe(2);
        expect(tracker.isExceeded("key", 2, 10, now)).toBe(true);
        expect(tracker.count("missing", 10, now)).toBe(0);
      } finally {
        tracker.destroy();
      }
    });

    it("tracks sliding window events and detects carding thresholds", () => {
      const tracker = new VelocityTracker();
      const ip = "200.80.120.5";
      const now = Date.now();

      tracker.record(`ip:${ip}`, now - 4000);
      tracker.record(`ip:${ip}`, now - 2000);
      tracker.record(`ip:${ip}`, now);

      expect(tracker.count(`ip:${ip}`, 10, now)).toBe(3);
      expect(tracker.isExceeded(`ip:${ip}`, 3, 10, now)).toBe(true);
      expect(tracker.isExceeded(`ip:${ip}`, 4, 10, now)).toBe(false);

      tracker.destroy();
    });
  });
});
