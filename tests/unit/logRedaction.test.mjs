// tests/unit/logRedaction.test.mjs
// Unit tests for log redaction utilities

import { describe, it, expect } from "vitest";
import { redactString, redactObject, hasPII, createSafeLogData } from "../../server/utils/logRedaction.mjs";

const STRIPE_LIVE = "sk_" + "live_" + "51TESTKEY999";
const STRIPE_TEST = "sk_" + "test_" + "51TESTKEY999";
const STRIPE_RESTRICTED = "rk_" + "live_" + "51TESTKEY999";
const WHSEC = "whsec_" + "testsecret999";
const JWT_HEADER = "eyJ" + "hbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9";
const JWT = JWT_HEADER + "." + "eyJzdWIiOiIxMjM0NTY3ODkwIn0" + "." + "signature";

describe("Log Redaction Utilities", () => {
  describe("redactString", () => {
    it("should redact email addresses", () => {
      const input = "Contact user@example.com for help";
      const result = redactString(input);
      expect(result).toBe("Contact [EMAIL_REDACTED] for help");
      expect(result).not.toContain("user@example.com");
    });

    it("should redact SSN patterns", () => {
      const input = "SSN: 123-45-6789";
      const result = redactString(input);
      expect(result).toBe("SSN: [SSN_REDACTED]");
    });

    it("should redact credit card numbers", () => {
      const input = "Card: 4111-1111-1111-1111";
      const result = redactString(input);
      expect(result).toBe("Card: [CARD_REDACTED]");
    });

    it("should redact phone numbers", () => {
      const input = "Call 555-123-4567";
      const result = redactString(input);
      expect(result).toBe("Call [PHONE_REDACTED]");
    });

    it("should redact password fields", () => {
      const input = 'password: "mySecret123"';
      const result = redactString(input);
      expect(result).toContain("[REDACTED]");
      expect(result).not.toContain("mySecret123");
    });

    it("should redact Stripe keys, webhook secrets, JWTs, URL credentials, and cookies", () => {
      const input = [
        STRIPE_LIVE,
        STRIPE_TEST,
        STRIPE_RESTRICTED,
        WHSEC,
        JWT,
        "postgresql://u:p@ssword@host/db",
        "Cookie: connect.sid=s%3Asecretcookie; session=sess_abc123",
      ].join(" ");
      const result = redactString(input);
      expect(result).not.toContain(STRIPE_LIVE);
      expect(result).not.toContain(WHSEC);
      expect(result).not.toContain("p@ssword");
      expect(result).not.toContain("secretcookie");
      expect(result).not.toContain("sess_abc123");
      expect(result).not.toContain(JWT_HEADER);
    });

    it("should leave ordinary cookie mentions intact", () => {
      const input = "cookie banner failed after login";
      expect(redactString(input)).toBe(input);
    });

    it("should redact quoted cookie headers and the app session cookie", () => {
      const quoted = redactString('{"cookie":"tglp.sid=s%3Aabc123session"}');
      expect(quoted).not.toContain("abc123session");
      expect(quoted).not.toContain("tglp.sid=s%3Aabc123session");
      const bare = redactString("tglp.sid=s%3Aabc123session");
      expect(bare).not.toContain("abc123session");
    });

    it("should redact JSON tglp.sid values", () => {
      const result = redactString('{"tglp.sid":"s%3Ajsonsessionvalue"}');
      expect(result).not.toContain("jsonsessionvalue");
      expect(result).toContain("tglp.sid");
    });

    it("should redact session identifiers with one exact input-to-output table", () => {
      const keys = ["sessionId", "session_id", "sid", "connect.sid", "tglp.sid"];
      const separators = ["=", " = ", ":", ": ", " : "];
      const keyQuotes = ["", "\"", "'"];
      const valueQuotes = ["", "\"", "'"];
      const value = "sessLiveValue999";
      for (const key of keys) {
        for (const separator of separators) {
          for (const keyQuote of keyQuotes) {
            for (const valueQuote of valueQuotes) {
              const input = `${keyQuote}${key}${keyQuote}${separator}${valueQuote}${value}${valueQuote}`;
              const expected = `${keyQuote}${key}${keyQuote}${separator}${valueQuote}[REDACTED]${valueQuote}`;
              expect(redactString(input), input).toBe(expected);
            }
          }
        }
      }

      const mixed = [
        ["sessionId=\"abc'defSUFFIX\"", "sessionId=\"[REDACTED]\""],
        ["sid=\"abc'defSUFFIX\"", "sid=\"[REDACTED]\""],
        ["session_id='abc\"defSUFFIX'", "session_id='[REDACTED]'"],
        ["{\"sessionId\":\"abc'def\"}", "{\"sessionId\":\"[REDACTED]\"}"],
        ["{'session_id':\"abc'def\"}", "{'session_id':\"[REDACTED]\"}"],
        ["{\"connect.sid\":'abc\"def'}", "{\"connect.sid\":'[REDACTED]'}"],
        ["{'tglp.sid':'abc\"def'}", "{'tglp.sid':'[REDACTED]'}"],
        ["cookies.tglp.sid=synthetic-session-value", "cookies.tglp.sid=[REDACTED]"],
        ["cookies.connect.sid=synthetic-session-value", "cookies.connect.sid=[REDACTED]"],
        ["req.sessionId=synthetic-session-value", "req.sessionId=[REDACTED]"],
        ["req.sid=synthetic-session-value", "req.sid=[REDACTED]"],
        ["cookies.tglp.sid: synthetic-session-value", "cookies.tglp.sid: [REDACTED]"],
        ["xsid=synthetic-session-value", "xsid=synthetic-session-value"],
        ["mysessionId=synthetic-session-value", "mysessionId=synthetic-session-value"],
      ];
      for (const key of keys) {
        mixed.push(
          [`cookies."${key}"='synthetic-session-value'`, `cookies."${key}"='[REDACTED]'`],
          [`req.'${key}'="synthetic-session-value"`, `req.'${key}'="[REDACTED]"`],
        );
      }
      for (const [input, expected] of mixed) {
        expect(redactString(input), input).toBe(expected);
      }
    });

    it("should redact Set-Cookie JSON, connect.sid=, and header objects", () => {
      const setCookie = redactString('{"Set-Cookie":"tglp.sid=s%3Asetcookievalue; Path=/"}');
      expect(setCookie).not.toContain("setcookievalue");
      const connect = redactString("connect.sid=s%3Aconnectsidvalue");
      expect(connect).not.toContain("connectsidvalue");
      const headers = redactObject({
        headers: {
          cookie: "tglp.sid=s%3Aheadersession",
          "set-cookie": "tglp.sid=s%3Asetcookieheader",
          "tglp.sid": "s%3Aheaderkeyvalue",
        },
      });
      const dumped = JSON.stringify(headers);
      expect(dumped).not.toContain("headersession");
      expect(dumped).not.toContain("setcookieheader");
      expect(dumped).not.toContain("headerkeyvalue");
    });

    it("should handle non-string input", () => {
      expect(redactString(123)).toBe(123);
      expect(redactString(null)).toBe(null);
      expect(redactString(undefined)).toBe(undefined);
    });
  });

  describe("redactObject", () => {
    it("should redact sensitive fields by name", () => {
      const input = {
        username: "john",
        password: "secret123",
        email: "john@example.com",
      };
      const result = redactObject(input);
      expect(result.username).toBe("john");
      expect(result.password).toBe("[REDACTED]");
      expect(result.email).toBe("[EMAIL_REDACTED]");
    });

    it("should not treat sid as a substring of unrelated field names", () => {
      const result = redactObject({
        decision: "allow",
        consideration: "keep",
        sid: "abc",
        sessionId: "xyz",
      });
      expect(result.decision).toBe("allow");
      expect(result.consideration).toBe("keep");
      expect(result.sid).toBe("[REDACTED]");
      expect(result.sessionId).toBe("[REDACTED]");
    });

    it("should handle nested objects", () => {
      const input = {
        user: {
          name: "John",
          credentials: {
            apiKey: "sk-12345",
            token: "jwt-token",
          },
        },
      };
      const result = redactObject(input);
      expect(result.user.name).toBe("John");
      expect(result.user.credentials.apiKey).toBe("[REDACTED]");
      expect(result.user.credentials.token).toBe("[REDACTED]");
    });

    it("should handle arrays", () => {
      const input = [{ email: "a@b.com" }, { email: "c@d.com" }];
      const result = redactObject(input);
      expect(result[0].email).toBe("[EMAIL_REDACTED]");
      expect(result[1].email).toBe("[EMAIL_REDACTED]");
    });

    it("should handle null and undefined", () => {
      expect(redactObject(null)).toBe(null);
      expect(redactObject(undefined)).toBe(undefined);
    });

    it("should limit recursion depth", () => {
      let deep = { value: "test" };
      for (let i = 0; i < 15; i++) {
        deep = { nested: deep };
      }
      const result = redactObject(deep);
      expect(result).toBeDefined();
    });
  });

  describe("hasPII", () => {
    it("should detect email addresses", () => {
      expect(hasPII("Contact test@example.com")).toBe(true);
    });

    it("should detect SSN", () => {
      expect(hasPII("SSN 123-45-6789")).toBe(true);
    });

    it("should detect credit cards", () => {
      expect(hasPII("Card 4111111111111111")).toBe(true);
    });

    it("should return false for clean text", () => {
      expect(hasPII("Hello world")).toBe(false);
    });

    it("should handle non-string input", () => {
      expect(hasPII(12345)).toBe(false);
    });
  });

  describe("createSafeLogData", () => {
    it("should create safe log data from object", () => {
      const input = {
        action: "login",
        email: "user@example.com",
        password: "secret",
      };
      const result = createSafeLogData(input);
      expect(result.action).toBe("login");
      expect(result.email).toBe("[EMAIL_REDACTED]");
      expect(result.password).toBe("[REDACTED]");
    });
  });
});
