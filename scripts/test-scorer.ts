/**
 * Manual test harness for the AI scoring engine.
 *
 * Usage:
 *   npx tsx scripts/test-scorer.ts
 *   npx tsx scripts/test-scorer.ts --file path/to/diff.txt --msg "commit message"
 */
import { scoreAiLikelihoodSync } from "../lib/ai/scorer";

const args = process.argv.slice(2);
const fileIdx = args.indexOf("--file");
const msgIdx = args.indexOf("--msg");

async function run() {
  let lines: string[];
  if (fileIdx !== -1 && args[fileIdx + 1]) {
    const fs = await import("fs");
    lines = fs.readFileSync(args[fileIdx + 1], "utf-8").split("\n");
  } else {
    // Sample AI-looking code
    lines = [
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
  }

  const commitMsg = msgIdx !== -1 && args[msgIdx + 1]
    ? args[msgIdx + 1]
    : "Implement comprehensive authentication functionality";

  const result = scoreAiLikelihoodSync(lines, commitMsg);

  console.log("\n=== AI Scoring Engine — Manual Test ===\n");
  console.log(`Classification: ${result.classification}`);
  console.log(`Combined Score: ${result.combined}`);
  console.log(`  Code Score:   ${result.codeScore}`);
  console.log(`  Commit Score: ${result.commitScore}`);

  console.log("\n--- Code Signals ---");
  for (const s of result.codeSignals) {
    const status = s.fired ? "FIRED" : "     ";
    console.log(`  [${status}] ${s.signal.padEnd(25)} weight=${s.weight.toFixed(2)}  score=${s.score.toFixed(2)}`);
  }

  console.log("\n--- Commit Message Signals ---");
  for (const s of result.commitSignals) {
    const status = s.fired ? "FIRED" : "     ";
    console.log(`  [${status}] ${s.signal.padEnd(25)} weight=${s.weight.toFixed(2)}  score=${s.score.toFixed(2)}`);
  }

  console.log(`\nCommit message: "${commitMsg}"`);
  console.log(`Lines analyzed: ${lines.length}`);
}

run().catch(console.error);
