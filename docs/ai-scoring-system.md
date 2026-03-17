# AI Detection Scoring System

## How It Works

Every commit goes through two scoring pipelines that analyze different aspects of the code change:

1. **Code Pattern Analysis (85% of final score)** — examines the actual lines of code added in the diff
2. **Commit Message Analysis (15% of final score)** — examines the commit message text

The two scores are combined into a single 0–1 score and classified:

| Score Range | Classification |
|-------------|---------------|
| < 0.30 | Human |
| 0.30 – 0.49 | Mixed |
| 0.50 – 0.69 | AI-Assisted |
| ≥ 0.70 | AI-Generated |

All weights and thresholds are configurable via Settings > AI Detection.

---

## Code Signals (14 total)

Each signal has a **weight** (how much it matters) and a **threshold** (minimum conditions to fire). When a signal fires, it contributes its weighted score to the average.

### Naming & Documentation

| Signal | Weight | What it detects | Fires when |
|--------|--------|----------------|------------|
| `verboseNaming` | 0.10 | Identifiers longer than 12 characters (e.g., `authenticationConfigurationManager`) | >15% of identifiers are long |
| `formalDocumentation` | 0.12 | JSDoc/docstring tags (`@param`, `@returns`, `@throws`) | 2+ doc lines at >3% ratio |

### Code Structure

| Signal | Weight | What it detects | Fires when |
|--------|--------|----------------|------------|
| `templatePatterns` | 0.10 | Structurally repeated lines (copy-paste boilerplate) | 6+ repeated structures at >15% ratio |
| `perfectFormatting` | 0.07 | Perfectly consistent indentation, no trailing spaces | 5+ lines with uniform indent multiples |
| `modernOnlySyntax` | 0.05 | Exclusively modern JS/TS (`const`/`let`, arrow functions, `?.`, `??`) with zero legacy (`var`, `.apply()`) | 3+ modern patterns, 0 legacy, 5+ code lines |

### Comments

| Signal | Weight | What it detects | Fires when |
|--------|--------|----------------|------------|
| `highCommentDensity` | 0.08 | Unusually high comment-to-code ratio | >15% of lines are comments |
| `genericComments` | 0.06 | Comments that restate the code (`// Set the value`, `// Handle error`) | 2+ generic comments at >25% of all comments |
| `noTodos` | 0.04 | Absence of `TODO`/`FIXME`/`HACK` markers (AI rarely leaves these) | 16+ lines with no TODO markers |

### Defensive Coding Patterns

| Signal | Weight | What it detects | Fires when |
|--------|--------|----------------|------------|
| `nullSafety` | 0.10 | Systematic null/undefined checking (`?.`, `??`, `=== null`, `!== undefined`) | 2+ null-safety lines at >8% ratio |
| `guardClauses` | 0.10 | Early-return guard patterns at function entry (`if (!x) return`) | 2+ guards at >5% ratio |
| `defensiveDefaults` | 0.08 | Fallback value patterns (`value ?? default`, `value \|\| fallback`, ternary defaults) | 2+ defaults at >8% ratio |

### Error Handling & Size

| Signal | Weight | What it detects | Fires when |
|--------|--------|----------------|------------|
| `excessiveErrorHandling` | 0.08 | Dense try/catch blocks and null-check guards | 3+ error-handling lines at >8% ratio |
| `largeCodeDumps` | 0.06 | Very large single code additions | >200 added lines |
| `perfectMarkdown` | 0.06 | Perfectly structured markdown (tables, headers, mermaid diagrams) | 3+ markdown elements at >10% ratio |

### Signal Density Bonus

Small diffs are penalized by the weighted-average formula because most signals *can't* fire on a 20-line change. To compensate:

- If a diff is **< 50 lines** and **3+ signals fire**, the code score gets a proportional boost: `score × (1 + firedCount/totalSignals)`
- This means a 20-line diff with 4 of 14 signals firing gets a ~29% boost
- Does not apply to diffs ≥ 50 lines

---

## Commit Message Signals (5 total)

| Signal | Weight | What it detects | Fires when |
|--------|--------|----------------|------------|
| `aiStylePhrasing` | 0.15 | AI-typical verb+noun patterns ("Implement authentication functionality") | First line matches pattern, tolerates ticket prefixes and conventional commits |
| `conventionalVerboseBody` | 0.05 | Multi-paragraph commit body | 3+ non-empty body lines |
| `humanCasual` | 0.20 (negative) | Casual/informal language (`wip`, `oops`, `typo`, emoji) | Any casual marker found — **subtracts** from score |
| `paragraphLength` | 0.10 | Unusually detailed commit message | >200 characters |
| `explicitAiMention` | 0.40 | Direct AI tool references (`Copilot`, `Claude`, `ChatGPT`, `Co-authored-by`) | Any AI tool name found |

---

## Scoring Formula

```
codeScore = weightedAverage(firedSignals) × densityBonus
commitScore = sum(firedSignalScores), clamped to [0, 1]
combined = round(0.85 × codeScore + 0.15 × commitScore, 2)
classification = classify(combined, thresholds)
```

---

## Known Limitations

1. **Commit messages are only 15% of the score** — teams with conventions (ticket prefixes, short messages) will always score near 0 on this axis regardless of AI usage
2. **Small diffs with clean code are hard to distinguish** — a 10-line bug fix written by AI looks identical to one written by a senior developer
3. **AI adapts to codebase style** — when editing existing files, AI matches surrounding patterns, defeating "smell" detection
4. **No diff context** — the scorer only sees added lines, not what was changed or the surrounding file context
5. **Language-agnostic gaps** — signals are tuned for JavaScript/TypeScript; other languages may not trigger the same patterns

---

## Key Files

| File | Purpose |
|------|---------|
| `lib/ai/scorer.ts` | All signal detectors, scoring functions, and classification logic |
| `lib/ai/types.ts` | TypeScript interfaces for weights, thresholds, and results |
| `lib/ai/orchestrate.ts` | Orchestrates fetching commits and running the scorer |
| `lib/ai/fetchCommitDiffs.ts` | Fetches commit diffs from Azure DevOps |
| `app/api/ai-scores/commits/route.ts` | API endpoint returning scored commits |
| `app/api/settings/ai-detection/route.ts` | API for reading/writing weight and threshold settings |
| `__tests__/lib/ai/scorer.test.ts` | Unit tests for all signals and scoring logic |
