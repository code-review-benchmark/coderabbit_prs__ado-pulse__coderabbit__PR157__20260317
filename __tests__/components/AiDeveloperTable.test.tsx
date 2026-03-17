/**
 * @jest-environment jsdom
 */
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { AiDeveloperTable } from "@/components/AiDeveloperTable";
import type { MemberAiData } from "@/components/CodeInsightsTab";

const MEMBERS: MemberAiData[] = [
  { displayName: "Alice", commits: 15, aiScore: 0.82, classification: "AI-Generated" },
  { displayName: "Bob", commits: 10, aiScore: 0.55, classification: "AI-Assisted" },
  { displayName: "Carol", commits: 8, aiScore: 0.40, classification: "Mixed" },
  { displayName: "Dave", commits: 5, aiScore: 0.15, classification: "Human" },
];

describe("AiDeveloperTable", () => {
  it("renders section header with team name and period", () => {
    render(<AiDeveloperTable members={MEMBERS} teamName="Engineering" periodLabel="last 14 days" />);
    expect(screen.getByText("Developer AI Breakdown")).toBeInTheDocument();
    expect(screen.getByText("Engineering / last 14 days")).toBeInTheDocument();
  });

  it("renders 4 columns: Developer, Commits, AI Score, Classification", () => {
    render(<AiDeveloperTable members={MEMBERS} teamName="Eng" periodLabel="14d" />);
    expect(screen.getByText("Developer")).toBeInTheDocument();
    expect(screen.getByText("Commits")).toBeInTheDocument();
    expect(screen.getByText("AI Score")).toBeInTheDocument();
    expect(screen.getByText("Classification")).toBeInTheDocument();
  });

  it("sorts by AI Score descending", () => {
    render(<AiDeveloperTable members={MEMBERS} teamName="Eng" periodLabel="14d" />);
    const table = screen.getByTestId("ai-developer-table");
    const rows = table.querySelectorAll("tbody tr");
    expect(rows).toHaveLength(4);

    // First row should be Alice (highest score)
    expect(rows[0].textContent).toContain("Alice");
    expect(rows[0].textContent).toContain("0.82");
    // Last row should be Dave (lowest score)
    expect(rows[3].textContent).toContain("Dave");
    expect(rows[3].textContent).toContain("0.15");
  });

  it("applies correct badge classes for each classification", () => {
    render(<AiDeveloperTable members={MEMBERS} teamName="Eng" periodLabel="14d" />);
    const badges = screen.getByTestId("ai-developer-table").querySelectorAll("span[class*='badge-']");
    expect(badges[0].className).toContain("badge-ai-high");
    expect(badges[1].className).toContain("badge-ai-mid");
    expect(badges[2].className).toContain("badge-ai-low");
    expect(badges[3].className).toContain("badge-human");
  });

  it("renders empty state when no members", () => {
    render(<AiDeveloperTable members={[]} teamName="Eng" periodLabel="14d" />);
    expect(screen.getByText("No developer data available")).toBeInTheDocument();
  });

  it("calls onSelectDeveloper with name when developer is clicked", () => {
    const onSelect = jest.fn();
    render(<AiDeveloperTable members={MEMBERS} teamName="Eng" periodLabel="14d" onSelectDeveloper={onSelect} />);
    fireEvent.click(screen.getByText("Alice"));
    expect(onSelect).toHaveBeenCalledWith("Alice");
  });

  it("calls onSelectDeveloper with null when selected developer is clicked again", () => {
    const onSelect = jest.fn();
    render(
      <AiDeveloperTable members={MEMBERS} teamName="Eng" periodLabel="14d" selectedDeveloper="Alice" onSelectDeveloper={onSelect} />
    );
    fireEvent.click(screen.getByText("Alice"));
    expect(onSelect).toHaveBeenCalledWith(null);
  });

  it("highlights selected developer row", () => {
    render(
      <AiDeveloperTable members={MEMBERS} teamName="Eng" periodLabel="14d" selectedDeveloper="Alice" />
    );
    const aliceRow = screen.getByText("Alice").closest("tr");
    expect(aliceRow?.className).toContain("ring-1");
  });
});
