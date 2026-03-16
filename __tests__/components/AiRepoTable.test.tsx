/**
 * @jest-environment jsdom
 */
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { AiRepoTable } from "@/components/AiRepoTable";
import type { RepoBreakdown } from "@/components/CodeInsightsTab";

const REPOS: RepoBreakdown[] = [
  { repoName: "high-ai", total: 20, human: 2, mixed: 3, aiAssisted: 8, aiGenerated: 7, aiPct: 75 },
  { repoName: "mid-ai", total: 15, human: 3, mixed: 4, aiAssisted: 5, aiGenerated: 3, aiPct: 53.3 },
  { repoName: "low-ai", total: 10, human: 5, mixed: 2, aiAssisted: 2, aiGenerated: 1, aiPct: 30 },
  { repoName: "human-repo", total: 8, human: 7, mixed: 1, aiAssisted: 0, aiGenerated: 0, aiPct: 0 },
];

describe("AiRepoTable", () => {
  it("renders section header", () => {
    render(<AiRepoTable repos={REPOS} />);
    expect(screen.getByText("Repository AI Breakdown")).toBeInTheDocument();
    expect(screen.getByText("Repos with commits in window")).toBeInTheDocument();
  });

  it("renders 4 columns", () => {
    render(<AiRepoTable repos={REPOS} />);
    expect(screen.getByText("Repository")).toBeInTheDocument();
    expect(screen.getByText("Commits")).toBeInTheDocument();
    expect(screen.getByText("AI %")).toBeInTheDocument();
    expect(screen.getByText("Classification")).toBeInTheDocument();
  });

  it("sorts by AI % descending", () => {
    render(<AiRepoTable repos={REPOS} />);
    const table = screen.getByTestId("ai-repo-table");
    const rows = table.querySelectorAll("tbody tr");
    expect(rows).toHaveLength(4);
    expect(rows[0].textContent).toContain("high-ai");
    expect(rows[3].textContent).toContain("human-repo");
  });

  it("applies correct badge classes", () => {
    render(<AiRepoTable repos={REPOS} />);
    const badges = screen.getByTestId("ai-repo-table").querySelectorAll("span[class*='badge-']");
    expect(badges[0].className).toContain("badge-ai-high"); // 75%
    expect(badges[1].className).toContain("badge-ai-mid");  // 53.3%
    expect(badges[2].className).toContain("badge-ai-low");  // 30%
    expect(badges[3].className).toContain("badge-human");   // 0%
  });

  it("renders empty state when no repos", () => {
    render(<AiRepoTable repos={[]} />);
    expect(screen.getByText("No repository data available")).toBeInTheDocument();
  });
});
