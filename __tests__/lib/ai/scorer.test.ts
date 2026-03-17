import {
  classify,
  detectVerboseNaming,
  detectFormalDocumentation,
  detectHighCommentDensity,
  detectGenericComments,
  detectTemplatePatterns,
  detectExcessiveErrorHandling,
  detectPerfectFormatting,
  detectModernOnlySyntax,
  detectNoTodos,
  detectLargeCodeDumps,
  detectPerfectMarkdown,
  detectNullSafety,
  detectGuardClauses,
  detectDefensiveDefaults,
  detectAiStylePhrasing,
  detectConventionalVerboseBody,
  detectHumanCasual,
  detectParagraphLength,
  detectExplicitAiMention,
  scoreCodePatterns,
  scoreCommitMessage,
  scoreAiLikelihoodSync,
  DEFAULT_COMMIT_WEIGHTS,
  DEFAULT_THRESHOLDS,
} from "@/lib/ai/scorer";

// ── classify() boundary tests ──────────────────────────────────

describe("classify", () => {
  it("returns Human below 0.30", () => {
    expect(classify(0)).toBe("Human");
    expect(classify(0.15)).toBe("Human");
    expect(classify(0.29)).toBe("Human");
  });

  it("returns Mixed at 0.30–0.49", () => {
    expect(classify(0.30)).toBe("Mixed");
    expect(classify(0.40)).toBe("Mixed");
    expect(classify(0.49)).toBe("Mixed");
  });

  it("returns AI-Assisted at 0.50–0.69", () => {
    expect(classify(0.50)).toBe("AI-Assisted");
    expect(classify(0.60)).toBe("AI-Assisted");
    expect(classify(0.69)).toBe("AI-Assisted");
  });

  it("returns AI-Generated at 0.70+", () => {
    expect(classify(0.70)).toBe("AI-Generated");
    expect(classify(0.85)).toBe("AI-Generated");
    expect(classify(1.0)).toBe("AI-Generated");
  });
});

// ── Code signal detectors ──────────────────────────────────────

describe("detectVerboseNaming", () => {
  it("fires when many identifiers exceed 12 chars", () => {
    const lines = [
      "const userAuthenticationService = getAuthenticationProvider();",
      "const applicationConfigurationManager = createConfigManager();",
      "const databaseConnectionPoolFactory = buildConnectionPool();",
    ];
    expect(detectVerboseNaming(lines).fired).toBe(true);
  });

  it("does not fire for short identifiers", () => {
    const lines = ["const x = 1;", "let y = foo();", "const bar = baz;"];
    expect(detectVerboseNaming(lines).fired).toBe(false);
  });
});

describe("detectFormalDocumentation", () => {
  it("fires on JSDoc param/returns blocks", () => {
    const lines = [
      "/**",
      " * Calculate the sum of two numbers.",
      " * @param a - First number",
      " * @param b - Second number",
      " * @returns The sum of a and b",
      " */",
      "function add(a: number, b: number) { return a + b; }",
    ];
    expect(detectFormalDocumentation(lines).fired).toBe(true);
  });

  it("does not fire on plain comments", () => {
    const lines = ["// add two numbers", "function add(a, b) { return a + b; }"];
    expect(detectFormalDocumentation(lines).fired).toBe(false);
  });
});

describe("detectHighCommentDensity", () => {
  it("fires when comments exceed 15% of lines", () => {
    const lines = [
      "// Setup",
      "// Initialize",
      "const x = 1;",
      "// Configure",
      "const y = 2;",
      "// Validate",
      "const z = 3;",
      "// Process",
      "return z;",
      "// Done",
    ];
    expect(detectHighCommentDensity(lines).fired).toBe(true);
  });

  it("does not fire on code-heavy diffs", () => {
    const lines = Array.from({ length: 20 }, (_, i) => `const v${i} = ${i};`);
    lines.push("// one comment");
    expect(detectHighCommentDensity(lines).fired).toBe(false);
  });
});

describe("detectGenericComments", () => {
  it("fires on restating-the-code comments", () => {
    const lines = [
      "// Set the value",
      "value = 42;",
      "// Handle error",
      "catch(e) {}",
      "// Get the user",
      "const user = getUser();",
      "// Check the status",
      "if (status) {}",
    ];
    expect(detectGenericComments(lines).fired).toBe(true);
  });

  it("does not fire on descriptive comments", () => {
    const lines = [
      "// Workaround for Safari date parsing bug",
      "const d = new Date(s.replace(/-/g, '/'));",
    ];
    expect(detectGenericComments(lines).fired).toBe(false);
  });
});

describe("detectTemplatePatterns", () => {
  it("fires when many lines share the same shape", () => {
    const lines = Array.from({ length: 12 }, (_, i) =>
      `export const field${i} = createField("field${i}", ${i});`
    );
    expect(detectTemplatePatterns(lines).fired).toBe(true);
  });

  it("does not fire on varied code", () => {
    const lines = [
      "const x = 1;",
      "if (foo) bar();",
      "return baz.map(fn);",
      "throw new Error('oops');",
    ];
    expect(detectTemplatePatterns(lines).fired).toBe(false);
  });
});

describe("detectExcessiveErrorHandling", () => {
  it("fires on heavy try/catch and null checks", () => {
    const lines = [
      "try {",
      "  const a = getData();",
      "  if (a === null) throw new Error('null');",
      "} catch (e) {",
      "  handleError(e);",
      "}",
      "try {",
      "  const b = getMore();",
      "  if (b === undefined) return;",
      "} catch (e2) {",
      "  log(e2);",
      "}",
      "if (c !== null) {",
      "  process(c);",
      "}",
    ];
    expect(detectExcessiveErrorHandling(lines).fired).toBe(true);
  });

  it("does not fire on minimal error handling", () => {
    const lines = Array.from({ length: 50 }, (_, i) => `const v${i} = ${i};`);
    lines.push("try { risky(); } catch(e) { log(e); }");
    expect(detectExcessiveErrorHandling(lines).fired).toBe(false);
  });
});

describe("detectPerfectFormatting", () => {
  it("fires on consistently indented code", () => {
    const lines = [
      "function foo() {",
      "  const a = 1;",
      "  if (a) {",
      "    return a;",
      "  }",
      "  const b = 2;",
      "  if (b) {",
      "    return b;",
      "  }",
      "  return 0;",
      "}",
    ];
    expect(detectPerfectFormatting(lines).fired).toBe(true);
  });

  it("does not fire on fewer than 5 lines", () => {
    const lines = ["const a = 1;", "  const b = 2;"];
    expect(detectPerfectFormatting(lines).fired).toBe(false);
  });

  it("does not fire on exactly 4 lines", () => {
    const lines = [
      "function foo() {",
      "  const a = 1;",
      "  return a;",
      "}",
    ];
    expect(detectPerfectFormatting(lines).fired).toBe(false);
  });

  it("fires on exactly 5 consistently indented lines", () => {
    const lines = [
      "function foo() {",
      "  const a = 1;",
      "  const b = 2;",
      "  return a + b;",
      "}",
    ];
    expect(detectPerfectFormatting(lines).fired).toBe(true);
  });
});

describe("detectModernOnlySyntax", () => {
  it("fires on all-modern JS", () => {
    const lines = [
      "const foo = () => {",
      "  const bar = items?.length ?? 0;",
      "  const baz = arr.map(x => x * 2);",
      "  let count = 0;",
      "  const result = doThing();",
      "  return result;",
    ];
    expect(detectModernOnlySyntax(lines).fired).toBe(true);
  });

  it("does not fire when legacy syntax is present", () => {
    const lines = [
      "var foo = function() {",
      "  const bar = 1;",
      "  const baz = 2;",
      "  let x = 3;",
      "  const y = 4;",
      "  return y;",
    ];
    expect(detectModernOnlySyntax(lines).fired).toBe(false);
  });
});

describe("detectNoTodos", () => {
  it("fires on >15 lines with no TODOs", () => {
    const lines = Array.from({ length: 20 }, (_, i) => `const v${i} = ${i};`);
    expect(detectNoTodos(lines).fired).toBe(true);
  });

  it("does not fire when TODO is present", () => {
    const lines = Array.from({ length: 20 }, (_, i) => `const v${i} = ${i};`);
    lines[10] = "// TODO: refactor this";
    expect(detectNoTodos(lines).fired).toBe(false);
  });

  it("does not fire on exactly 15 lines", () => {
    const lines = Array.from({ length: 15 }, (_, i) => `const v${i} = ${i};`);
    expect(detectNoTodos(lines).fired).toBe(false);
  });

  it("fires on exactly 16 lines with no TODOs", () => {
    const lines = Array.from({ length: 16 }, (_, i) => `const v${i} = ${i};`);
    expect(detectNoTodos(lines).fired).toBe(true);
  });
});

describe("detectLargeCodeDumps", () => {
  it("fires on >200 lines", () => {
    const lines = Array.from({ length: 250 }, (_, i) => `line ${i}`);
    expect(detectLargeCodeDumps(lines).fired).toBe(true);
  });

  it("does not fire on <=200 lines", () => {
    const lines = Array.from({ length: 100 }, (_, i) => `line ${i}`);
    expect(detectLargeCodeDumps(lines).fired).toBe(false);
  });
});

describe("detectPerfectMarkdown", () => {
  it("fires on markdown with tables and headers", () => {
    const lines = [
      "# API Reference",
      "",
      "## Endpoints",
      "",
      "### GET /users",
      "",
      "| Param | Type | Required |",
      "| --- | --- | --- |",
      "| id | string | yes |",
      "| name | string | no |",
      "",
      "### POST /users",
      "",
      "| Param | Type | Required |",
      "| --- | --- | --- |",
      "| name | string | yes |",
    ];
    expect(detectPerfectMarkdown(lines).fired).toBe(true);
  });

  it("does not fire on plain code", () => {
    const lines = ["const x = 1;", "const y = 2;", "return x + y;"];
    expect(detectPerfectMarkdown(lines).fired).toBe(false);
  });
});

// ── Null-safety / guard / defensive-default detectors ─────────

describe("detectNullSafety", () => {
  it("fires on systematic null/undefined checks", () => {
    const lines = [
      "const name = roomName?.trim();",
      "if (value === null) return;",
      "const fallback = data ?? defaultData;",
      "if (item !== undefined) process(item);",
      "const len = arr?.length ?? 0;",
      "console.log(result);",
    ];
    expect(detectNullSafety(lines).fired).toBe(true);
  });

  it("does not fire on code without null checks", () => {
    const lines = [
      "const x = 1;",
      "const y = 2;",
      "return x + y;",
    ];
    expect(detectNullSafety(lines).fired).toBe(false);
  });

  it("does not fire on a single null check", () => {
    const lines = Array.from({ length: 20 }, (_, i) => `const v${i} = ${i};`);
    lines[5] = "if (x === null) return;";
    expect(detectNullSafety(lines).fired).toBe(false);
  });
});

describe("detectGuardClauses", () => {
  it("fires on multiple early-return guards", () => {
    const lines = [
      "function process(input) {",
      "  if (!input) return null;",
      "  if (!input.name) return null;",
      "  if (input.name.length === 0) throw new Error('empty');",
      "  return input.name.trim();",
      "}",
    ];
    expect(detectGuardClauses(lines).fired).toBe(true);
  });

  it("does not fire without guard clauses", () => {
    const lines = [
      "const x = 1;",
      "const y = 2;",
      "if (x > y) {",
      "  console.log('bigger');",
      "}",
    ];
    expect(detectGuardClauses(lines).fired).toBe(false);
  });
});

describe("detectDefensiveDefaults", () => {
  it("fires on multiple fallback patterns", () => {
    const lines = [
      "const name = input.name ?? 'Unknown';",
      "const count = values.length || 0;",
      "const label = isActive ? 'Active' : 'Inactive';",
      "return result;",
    ];
    expect(detectDefensiveDefaults(lines).fired).toBe(true);
  });

  it("does not fire on code without defaults", () => {
    const lines = [
      "const x = 1;",
      "const y = 2;",
      "return x + y;",
    ];
    expect(detectDefensiveDefaults(lines).fired).toBe(false);
  });
});

// ── Signal density bonus ──────────────────────────────────────

describe("signal density bonus", () => {
  it("boosts score for small diffs with 3+ signals firing", () => {
    // Small diff (<50 lines) with null-safety, guard clauses, and perfect formatting
    const lines = [
      "function validate(input) {",
      "  if (!input) return null;",
      "  if (!input.name) return null;",
      "  const name = input.name?.trim() ?? '';",
      "  const value = input.value ?? 0;",
      "  if (name === null) return null;",
      "  return { name, value };",
      "}",
    ];
    const result = scoreCodePatterns(lines);
    const firedCount = result.signals.filter(s => s.fired).length;
    expect(firedCount).toBeGreaterThanOrEqual(3);
    // Score should be boosted above what the raw weighted average would give
    expect(result.score).toBeGreaterThan(0);
  });

  it("does not apply density bonus on large diffs", () => {
    // 100+ lines — no density bonus even with signals firing
    const lines = Array.from({ length: 100 }, (_, i) => `const v${i} = ${i};`);
    lines[0] = "if (!input) return null;";
    lines[1] = "if (!data) return null;";
    lines[2] = "const x = value ?? 0;";
    lines[3] = "const y = name ?? '';";
    const result = scoreCodePatterns(lines);
    // Should still score but without density multiplier
    expect(result.score).toBeDefined();
  });
});

// ── Commit message signal detectors ────────────────────────────

describe("detectAiStylePhrasing", () => {
  it("fires on AI-style commit messages", () => {
    expect(detectAiStylePhrasing("Implement user authentication functionality").fired).toBe(true);
    expect(detectAiStylePhrasing("Add error handling implementation").fired).toBe(true);
  });

  it("fires on ticket-prefixed AI-style messages", () => {
    expect(detectAiStylePhrasing("193798 Implement user authentication functionality").fired).toBe(true);
    expect(detectAiStylePhrasing("12345: Add error handling implementation").fired).toBe(true);
    expect(detectAiStylePhrasing("98765-Enhance logging infrastructure").fired).toBe(true);
  });

  it("fires on conventional-commit-prefixed AI-style messages", () => {
    expect(detectAiStylePhrasing("feat: Implement user authentication functionality").fired).toBe(true);
    expect(detectAiStylePhrasing("fix: Update error handling implementation").fired).toBe(true);
  });

  it("fires on scoped and breaking conventional-commit prefixes", () => {
    expect(detectAiStylePhrasing("feat(auth): Implement user authentication functionality").fired).toBe(true);
    expect(detectAiStylePhrasing("fix!: Update error handling implementation").fired).toBe(true);
    expect(detectAiStylePhrasing("refactor(api)!: Enhance logging infrastructure").fired).toBe(true);
  });

  it("does not fire on human-style messages", () => {
    expect(detectAiStylePhrasing("fix login bug").fired).toBe(false);
    expect(detectAiStylePhrasing("wip auth").fired).toBe(false);
  });

  it("does not fire on ticket-prefixed human-style messages", () => {
    expect(detectAiStylePhrasing("193798 Fix Vervotech bad request for null/empty Room Name").fired).toBe(false);
  });
});

describe("detectConventionalVerboseBody", () => {
  it("fires on multi-line body", () => {
    const msg = "Add feature\n\nThis adds the feature.\nIt does X.\nAnd also Y.";
    expect(detectConventionalVerboseBody(msg).fired).toBe(true);
  });

  it("does not fire on one-liner", () => {
    expect(detectConventionalVerboseBody("fix typo").fired).toBe(false);
  });
});

describe("detectHumanCasual", () => {
  it("fires on casual language", () => {
    expect(detectHumanCasual("wip: half done").fired).toBe(true);
    expect(detectHumanCasual("oops forgot a file").fired).toBe(true);
  });

  it("does not fire on formal messages", () => {
    expect(detectHumanCasual("Add user authentication service").fired).toBe(false);
  });
});

describe("detectParagraphLength", () => {
  it("fires on long commit messages", () => {
    const msg = "A".repeat(201);
    expect(detectParagraphLength(msg).fired).toBe(true);
  });

  it("does not fire on short messages", () => {
    expect(detectParagraphLength("fix bug").fired).toBe(false);
  });
});

describe("detectExplicitAiMention", () => {
  it("fires on copilot/claude references", () => {
    expect(detectExplicitAiMention("Co-authored-by: Copilot").fired).toBe(true);
    expect(detectExplicitAiMention("Generated by Claude").fired).toBe(true);
    expect(detectExplicitAiMention("AI-generated code").fired).toBe(true);
  });

  it("fires on co-authored-by with claude", () => {
    expect(detectExplicitAiMention("Co-Authored-By: Claude <noreply@anthropic.com>").fired).toBe(true);
  });

  it("does not fire on normal messages", () => {
    expect(detectExplicitAiMention("Add login page").fired).toBe(false);
  });
});

// ── Integration: scoreCodePatterns / scoreCommitMessage ────────

describe("scoreCodePatterns", () => {
  it("returns 0 for empty input", () => {
    const result = scoreCodePatterns([]);
    expect(result.score).toBe(0);
    expect(result.signals).toHaveLength(14);
  });

  it("returns higher score for AI-looking code", () => {
    const aiCode = [
      "/**",
      " * Retrieves the authentication configuration for the specified environment.",
      " * @param environmentIdentifier - The environment to configure",
      " * @param configurationOptions - Additional configuration options",
      " * @returns The authentication configuration object",
      " */",
      "// Initialize the authentication configuration manager",
      "const authenticationConfigurationManager = createConfigurationManager();",
      "// Set the default authentication provider",
      "const defaultAuthenticationProvider = getAuthenticationProvider();",
      "// Handle authentication errors",
      "try {",
      "  const authenticationResult = await authenticateUser();",
      "  if (authenticationResult === null) {",
      '    throw new Error("Authentication failed");',
      "  }",
      "} catch (authenticationError) {",
      "  handleAuthenticationError(authenticationError);",
      "}",
    ];

    const humanCode = ["const x = 1;", "// TODO: fix", "var old = fn();"];

    const aiResult = scoreCodePatterns(aiCode);
    const humanResult = scoreCodePatterns(humanCode);
    expect(aiResult.score).toBeGreaterThan(humanResult.score);
  });
});

describe("scoreCommitMessage", () => {
  it("returns low score for human-style messages", () => {
    const result = scoreCommitMessage("wip");
    expect(result.score).toBe(0);
  });

  it("returns higher score for AI-style messages", () => {
    const aiMsg = "Implement comprehensive error handling functionality\n\nThis commit adds robust error handling.\nAll edge cases are covered.\nTests have been updated.";
    const humanMsg = "fix login bug";

    const aiResult = scoreCommitMessage(aiMsg);
    const humanResult = scoreCommitMessage(humanMsg);
    expect(aiResult.score).toBeGreaterThan(humanResult.score);
  });

  it("returns high score for explicit AI mention", () => {
    const result = scoreCommitMessage("Add feature\n\nCo-authored-by: Copilot");
    expect(result.score).toBeGreaterThanOrEqual(0.40);
  });
});

// ── End-to-end: scoreAiLikelihoodSync ──────────────────────────

describe("scoreAiLikelihoodSync", () => {
  it("classifies obvious human code as Human or Mixed", () => {
    const lines = ["const x = 1;", "// TODO: fix later", "var old = fn();"];
    const result = scoreAiLikelihoodSync(lines, "wip");
    expect(["Human", "Mixed"]).toContain(result.classification);
    expect(result.combined).toBeLessThan(0.50);
  });

  it("classifies AI-heavy code + AI commit message higher", () => {
    const lines = Array.from({ length: 250 }, (_, i) =>
      `const variableNameThatIsVeryDescriptive${i} = getValue${i}();`
    );
    lines.unshift("/**", " * @param config - The configuration", " * @returns Result", " */");
    const msg = "Implement comprehensive authentication functionality\n\nThis adds full auth.\nIncludes validation.\nError handling added.\n\nCo-authored-by: Copilot";

    const result = scoreAiLikelihoodSync(lines, msg);
    expect(result.combined).toBeGreaterThan(0.30);
    expect(result.codeSignals.length).toBe(14);
    expect(result.commitSignals.length).toBe(5);
  });

  it("accepts partial custom weights", () => {
    const lines = Array.from({ length: 250 }, (_, i) => `line ${i}`);
    const result = scoreAiLikelihoodSync(lines, "add stuff", { largeCodeDumps: 1.0 });
    expect(result.codeScore).toBeGreaterThan(0);
  });

  it("combined score is weighted average of code and commit", () => {
    const lines = [
      "/**",
      " * @param config - The configuration",
      " * @returns Result",
      " */",
      "const authenticationConfigurationManager = createConfigurationManager();",
      "const defaultAuthenticationProvider = getAuthenticationProvider();",
    ];
    const msg = "Implement authentication functionality";

    const code = scoreCodePatterns(lines);
    const commit = scoreCommitMessage(msg);
    const result = scoreAiLikelihoodSync(lines, msg);
    const expected = Math.round((0.85 * code.score + 0.15 * commit.score) * 100) / 100;

    expect(result.combined).toBe(expected);
  });

  it("accepts custom commit weights", () => {
    const lines = ["const x = 1;"];
    const msg = "Implement comprehensive authentication functionality\n\nFull auth.\nWith validation.\nAnd tests.";
    const result = scoreAiLikelihoodSync(lines, msg, {}, { aiStylePhrasing: 0.50 });
    // The aiStylePhrasing signal should use the custom weight
    const aiStyleSignal = result.commitSignals.find(s => s.signal === "aiStylePhrasing");
    expect(aiStyleSignal?.weight).toBe(0.50);
  });

  it("accepts custom thresholds", () => {
    // Use classify() directly to verify custom thresholds are passed through
    expect(classify(0.25, { humanMax: 0.20, mixedMax: 0.40, aiAssistedMax: 0.60 })).toBe("Mixed");

    // Also verify scoreAiLikelihoodSync passes thresholds to classify
    const lines = Array.from({ length: 250 }, (_, i) =>
      `const variableNameThatIsVeryDescriptive${i} = getValue${i}();`
    );
    const msg = "Implement comprehensive authentication functionality\n\nFull auth.\nWith validation.\nAnd tests.\n\nCo-authored-by: Copilot";
    // With very high thresholds, even a high-scoring result should classify as Human
    const result = scoreAiLikelihoodSync(lines, msg, {}, {}, {
      humanMax: 0.99,
      mixedMax: 0.995,
      aiAssistedMax: 0.999,
    });
    expect(result.classification).toBe("Human");
  });
});

// ── classify() with custom thresholds ─────────────────────────

describe("classify with custom thresholds", () => {
  it("uses custom threshold values", () => {
    expect(classify(0.15, { humanMax: 0.10 })).toBe("Mixed");
    expect(classify(0.15, { humanMax: 0.20 })).toBe("Human");
  });

  it("respects all custom boundaries", () => {
    const thresholds = { humanMax: 0.20, mixedMax: 0.40, aiAssistedMax: 0.60 };
    expect(classify(0.19, thresholds)).toBe("Human");
    expect(classify(0.20, thresholds)).toBe("Mixed");
    expect(classify(0.40, thresholds)).toBe("AI-Assisted");
    expect(classify(0.60, thresholds)).toBe("AI-Generated");
  });
});

// ── scoreCommitMessage with custom weights ────────────────────

describe("scoreCommitMessage with custom weights", () => {
  it("uses custom commit weights", () => {
    const msg = "Implement comprehensive error handling functionality";
    const result = scoreCommitMessage(msg, { aiStylePhrasing: 0.40 });
    const signal = result.signals.find(s => s.signal === "aiStylePhrasing");
    expect(signal?.weight).toBe(0.40);
    expect(signal?.score).toBe(0.40);
  });

  it("falls back to defaults for unspecified weights", () => {
    const msg = "fix bug";
    const result = scoreCommitMessage(msg, { aiStylePhrasing: 0.30 });
    const explicitSignal = result.signals.find(s => s.signal === "explicitAiMention");
    expect(explicitSignal?.weight).toBe(DEFAULT_COMMIT_WEIGHTS.explicitAiMention);
  });
});

// ── DEFAULT_COMMIT_WEIGHTS and DEFAULT_THRESHOLDS exports ─────

describe("exported defaults", () => {
  it("exports DEFAULT_COMMIT_WEIGHTS with expected keys", () => {
    expect(DEFAULT_COMMIT_WEIGHTS).toEqual({
      aiStylePhrasing: 0.15,
      conventionalVerboseBody: 0.05,
      humanCasual: 0.20,
      paragraphLength: 0.10,
      explicitAiMention: 0.40,
    });
  });

  it("exports DEFAULT_THRESHOLDS with expected keys", () => {
    expect(DEFAULT_THRESHOLDS).toEqual({
      humanMax: 0.30,
      mixedMax: 0.50,
      aiAssistedMax: 0.70,
    });
  });
});
