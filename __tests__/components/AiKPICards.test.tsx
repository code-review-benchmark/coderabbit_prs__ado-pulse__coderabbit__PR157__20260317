/**
 * @jest-environment jsdom
 */
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { AiKPICards } from "@/components/AiKPICards";
import type { TeamAiData } from "@/components/CodeInsightsTab";

const DATA: TeamAiData = {
  period: { days: 14, from: "2026-03-01T00:00:00.000Z", to: "2026-03-15T00:00:00.000Z", label: "last 14 days" },
  team: { name: "MyTeam" },
  totalCommitsAnalyzed: 100,
  aiAdoptionPct: 45.0,
  distribution: { human: 30, mixed: 25, aiAssisted: 25, aiGenerated: 20 },
  topRepos: [
    { repoName: "repo-a", total: 20, human: 2, mixed: 3, aiAssisted: 8, aiGenerated: 7, aiPct: 75.0 },
    { repoName: "repo-b", total: 15, human: 3, mixed: 4, aiAssisted: 5, aiGenerated: 3, aiPct: 53.3 },
  ],
  lowestRepos: [
    { repoName: "low-1", total: 5, human: 5, mixed: 0, aiAssisted: 0, aiGenerated: 0, aiPct: 0 },
    { repoName: "low-2", total: 4, human: 4, mixed: 0, aiAssisted: 0, aiGenerated: 0, aiPct: 0 },
    { repoName: "low-3", total: 3, human: 3, mixed: 0, aiAssisted: 0, aiGenerated: 0, aiPct: 0 },
    { repoName: "low-4", total: 3, human: 2, mixed: 1, aiAssisted: 0, aiGenerated: 0, aiPct: 0 },
    { repoName: "low-5", total: 2, human: 2, mixed: 0, aiAssisted: 0, aiGenerated: 0, aiPct: 0 },
    { repoName: "low-6", total: 2, human: 1, mixed: 1, aiAssisted: 0, aiGenerated: 0, aiPct: 0 },
    { repoName: "low-7", total: 1, human: 1, mixed: 0, aiAssisted: 0, aiGenerated: 0, aiPct: 0 },
  ],
};

describe("AiKPICards", () => {
  it("renders 4-column KPI grid", () => {
    render(<AiKPICards data={DATA} />);
    const grid = screen.getByTestId("ai-kpi-cards");
    expect(grid).toBeInTheDocument();
    expect(grid.className).toContain("md:grid-cols-4");
  });

  it("renders AI Adoption card with percentage and footer", () => {
    render(<AiKPICards data={DATA} />);
    expect(screen.getByText("AI Adoption")).toBeInTheDocument();
    expect(screen.getByText("45%")).toBeInTheDocument();
    expect(screen.getByText("of new code committed")).toBeInTheDocument();
    expect(screen.getByText(/100 commits/)).toBeInTheDocument();
    expect(screen.getByText(/last 14 days/)).toBeInTheDocument();
  });

  it("renders classification table with 4 tiers", () => {
    render(<AiKPICards data={DATA} />);
    const table = screen.getByTestId("classification-table");
    const rows = table.querySelectorAll("tr");
    expect(rows).toHaveLength(4);

    expect(screen.getByText("AI-Generated")).toBeInTheDocument();
    expect(screen.getByText("AI-Assisted")).toBeInTheDocument();
    expect(screen.getByText("Mixed")).toBeInTheDocument();
    expect(screen.getByText("Human")).toBeInTheDocument();
  });

  it("calculates tier percentages correctly", () => {
    render(<AiKPICards data={DATA} />);
    // 20/100 = 20%, 25/100 = 25%, 25/100 = 25%, 30/100 = 30%
    expect(screen.getByText("20%")).toBeInTheDocument(); // AI-Generated
    // 25% appears twice (mixed + aiAssisted) — just check it exists
    expect(screen.getAllByText("25%")).toHaveLength(2);
    expect(screen.getByText("30%")).toBeInTheDocument(); // Human
  });

  it("renders top 5 repos table", () => {
    render(<AiKPICards data={DATA} />);
    expect(screen.getByText("Top 5 AI-Heavy Repos")).toBeInTheDocument();
    expect(screen.getByText("repo-a")).toBeInTheDocument();
    expect(screen.getByText("repo-b")).toBeInTheDocument();
  });

  it("renders lowest repos with expand/collapse", () => {
    render(<AiKPICards data={DATA} />);
    expect(screen.getByText("Lowest AI Repos")).toBeInTheDocument();

    // Initially shows 5 of 7
    expect(screen.getByText("low-1")).toBeInTheDocument();
    expect(screen.getByText("low-5")).toBeInTheDocument();
    expect(screen.queryByText("low-6")).not.toBeInTheDocument();

    // Expand
    fireEvent.click(screen.getByText("Show all 7"));
    expect(screen.getByText("low-6")).toBeInTheDocument();
    expect(screen.getByText("low-7")).toBeInTheDocument();

    // Collapse
    fireEvent.click(screen.getByText("Show less"));
    expect(screen.queryByText("low-6")).not.toBeInTheDocument();
  });

  it("shows 'No data' when repos are empty", () => {
    const emptyData = { ...DATA, topRepos: [], lowestRepos: [] };
    render(<AiKPICards data={emptyData} />);
    expect(screen.getAllByText("No data")).toHaveLength(2);
  });
});
