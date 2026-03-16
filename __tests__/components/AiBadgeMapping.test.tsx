/**
 * @jest-environment jsdom
 */
import { render } from "@testing-library/react";
import "@testing-library/jest-dom";
import { AiDeveloperTable } from "@/components/AiDeveloperTable";
import { AiRepoTable } from "@/components/AiRepoTable";
import type { MemberAiData, RepoBreakdown } from "@/components/CodeInsightsTab";

describe("Badge class mapping", () => {
  it("maps AI-Generated to badge-ai-high", () => {
    const members: MemberAiData[] = [
      { displayName: "A", commits: 1, aiScore: 0.85, classification: "AI-Generated" },
    ];
    const { container } = render(<AiDeveloperTable members={members} teamName="T" periodLabel="p" />);
    const badge = container.querySelector(".badge-ai-high");
    expect(badge).toBeTruthy();
    expect(badge?.textContent).toBe("AI-Generated");
  });

  it("maps AI-Assisted to badge-ai-mid", () => {
    const members: MemberAiData[] = [
      { displayName: "B", commits: 1, aiScore: 0.55, classification: "AI-Assisted" },
    ];
    const { container } = render(<AiDeveloperTable members={members} teamName="T" periodLabel="p" />);
    const badge = container.querySelector(".badge-ai-mid");
    expect(badge).toBeTruthy();
    expect(badge?.textContent).toBe("AI-Assisted");
  });

  it("maps Mixed to badge-ai-low", () => {
    const members: MemberAiData[] = [
      { displayName: "C", commits: 1, aiScore: 0.35, classification: "Mixed" },
    ];
    const { container } = render(<AiDeveloperTable members={members} teamName="T" periodLabel="p" />);
    const badge = container.querySelector(".badge-ai-low");
    expect(badge).toBeTruthy();
    expect(badge?.textContent).toBe("Mixed");
  });

  it("maps Human to badge-human", () => {
    const members: MemberAiData[] = [
      { displayName: "D", commits: 1, aiScore: 0.10, classification: "Human" },
    ];
    const { container } = render(<AiDeveloperTable members={members} teamName="T" periodLabel="p" />);
    const badge = container.querySelector(".badge-human");
    expect(badge).toBeTruthy();
    expect(badge?.textContent).toBe("Human");
  });

  it("maps repo AI% >= 70 to badge-ai-high", () => {
    const repos: RepoBreakdown[] = [
      { repoName: "r1", total: 10, human: 1, mixed: 1, aiAssisted: 3, aiGenerated: 5, aiPct: 80 },
    ];
    const { container } = render(<AiRepoTable repos={repos} />);
    expect(container.querySelector(".badge-ai-high")).toBeTruthy();
  });

  it("maps repo AI% 50-69 to badge-ai-mid", () => {
    const repos: RepoBreakdown[] = [
      { repoName: "r1", total: 10, human: 3, mixed: 2, aiAssisted: 3, aiGenerated: 2, aiPct: 55 },
    ];
    const { container } = render(<AiRepoTable repos={repos} />);
    expect(container.querySelector(".badge-ai-mid")).toBeTruthy();
  });

  it("maps repo AI% 30-49 to badge-ai-low", () => {
    const repos: RepoBreakdown[] = [
      { repoName: "r1", total: 10, human: 5, mixed: 2, aiAssisted: 2, aiGenerated: 1, aiPct: 35 },
    ];
    const { container } = render(<AiRepoTable repos={repos} />);
    expect(container.querySelector(".badge-ai-low")).toBeTruthy();
  });

  it("maps repo AI% < 30 to badge-human", () => {
    const repos: RepoBreakdown[] = [
      { repoName: "r1", total: 10, human: 9, mixed: 1, aiAssisted: 0, aiGenerated: 0, aiPct: 0 },
    ];
    const { container } = render(<AiRepoTable repos={repos} />);
    expect(container.querySelector(".badge-human")).toBeTruthy();
  });
});
