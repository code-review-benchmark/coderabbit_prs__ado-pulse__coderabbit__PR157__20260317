/**
 * @jest-environment jsdom
 */
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { AiFlaggedCommitsTable } from "@/components/AiFlaggedCommitsTable";
import type { CommitAiData } from "@/components/CodeInsightsTab";

const COMMITS: CommitAiData[] = [
  { commitId: "abc1", repoName: "api-svc", author: "Alice", message: "Add comprehensive error handling and validation across all endpoints", date: "2026-03-10T10:00:00Z", score: 0.92, classification: "AI-Generated", signals: ["verboseNaming", "formalDocumentation", "highCommentDensity"] },
  { commitId: "abc2", repoName: "web-app", author: "Bob", message: "Fix login bug", date: "2026-03-09T08:00:00Z", score: 0.55, classification: "AI-Assisted", signals: ["templatePatterns"] },
  { commitId: "abc3", repoName: "infra", author: "Carol", message: "Update config", date: "2026-03-08T09:00:00Z", score: 0.35, classification: "Mixed", signals: [] },
];

describe("AiFlaggedCommitsTable", () => {
  it("renders section header", () => {
    render(<AiFlaggedCommitsTable commits={COMMITS} />);
    expect(screen.getByText("Top AI-Flagged Commits")).toBeInTheDocument();
    expect(screen.getByText(/top 15/)).toBeInTheDocument();
  });

  it("renders 7 columns including Classification", () => {
    render(<AiFlaggedCommitsTable commits={COMMITS} />);
    expect(screen.getByText("Repo")).toBeInTheDocument();
    expect(screen.getByText("Date")).toBeInTheDocument();
    expect(screen.getByText("Author")).toBeInTheDocument();
    expect(screen.getByText("Message")).toBeInTheDocument();
    expect(screen.getByText("AI Score")).toBeInTheDocument();
    expect(screen.getByText("Classification")).toBeInTheDocument();
    expect(screen.getByText("Signals")).toBeInTheDocument();
  });

  it("renders commit rows with data", () => {
    render(<AiFlaggedCommitsTable commits={COMMITS} />);
    const table = screen.getByTestId("ai-flagged-commits-table");
    const rows = table.querySelectorAll("tbody tr");
    expect(rows).toHaveLength(3);

    expect(rows[0].textContent).toContain("api-svc");
    expect(rows[0].textContent).toContain("Alice");
    expect(rows[0].textContent).toContain("0.92");
  });

  it("renders signal pills", () => {
    render(<AiFlaggedCommitsTable commits={COMMITS} />);
    const pills = document.querySelectorAll(".signal-pill");
    expect(pills.length).toBe(4); // 3 + 1
    expect(pills[0].textContent).toBe("verboseNaming");
  });

  it("truncates long commit messages", () => {
    render(<AiFlaggedCommitsTable commits={COMMITS} />);
    // The first commit message is > 50 chars, should be truncated
    expect(screen.getByText(/Add comprehensive error handling.*\.\.\./)).toBeInTheDocument();
  });

  it("renders empty state when no commits", () => {
    render(<AiFlaggedCommitsTable commits={[]} />);
    expect(screen.getByText("No flagged commits found")).toBeInTheDocument();
  });

  it("limits to top 15 commits", () => {
    const manyCommits: CommitAiData[] = Array.from({ length: 20 }, (_, i) => ({
      commitId: `c${i}`,
      repoName: "repo",
      author: "user",
      message: `commit ${i}`,
      date: "2026-03-10",
      score: 0.5 + i * 0.01,
      classification: "AI-Assisted" as const,
      signals: [],
    }));

    render(<AiFlaggedCommitsTable commits={manyCommits} />);
    const rows = screen.getByTestId("ai-flagged-commits-table").querySelectorAll("tbody tr");
    expect(rows).toHaveLength(15);
  });

  describe("author filter mode", () => {
    it("shows author name in title when selectedAuthor is set", () => {
      render(<AiFlaggedCommitsTable commits={COMMITS} selectedAuthor="Alice" />);
      expect(screen.getByText("Commits by Alice")).toBeInTheDocument();
      expect(screen.queryByText("Top AI-Flagged Commits")).not.toBeInTheDocument();
    });

    it("shows all commits (no top-15 limit) when filtered by author", () => {
      const manyCommits: CommitAiData[] = Array.from({ length: 20 }, (_, i) => ({
        commitId: `c${i}`,
        repoName: "repo",
        author: "Alice",
        message: `commit ${i}`,
        date: "2026-03-10",
        score: 0.1 + i * 0.01,
        classification: "Human" as const,
        signals: [],
      }));

      render(<AiFlaggedCommitsTable commits={manyCommits} selectedAuthor="Alice" />);
      const rows = screen.getByTestId("ai-flagged-commits-table").querySelectorAll("tbody tr");
      expect(rows).toHaveLength(20);
    });

    it("hides Author column when filtered by author", () => {
      render(<AiFlaggedCommitsTable commits={COMMITS} selectedAuthor="Alice" />);
      expect(screen.queryByText("Author")).not.toBeInTheDocument();
    });

    it("shows filter bar with clear button when author is selected", () => {
      const onClear = jest.fn();
      render(<AiFlaggedCommitsTable commits={COMMITS} selectedAuthor="Alice" onClearAuthor={onClear} />);
      expect(screen.getByText("Filtering by:")).toBeInTheDocument();
      fireEvent.click(screen.getByText("Clear filter"));
      expect(onClear).toHaveBeenCalledTimes(1);
    });

    it("does not show filter bar when no author is selected", () => {
      render(<AiFlaggedCommitsTable commits={COMMITS} />);
      expect(screen.queryByText("Filtering by:")).not.toBeInTheDocument();
    });

    it("shows classification badges in rows", () => {
      render(<AiFlaggedCommitsTable commits={COMMITS} />);
      expect(screen.getByText("AI-Generated")).toBeInTheDocument();
      expect(screen.getByText("AI-Assisted")).toBeInTheDocument();
      expect(screen.getByText("Mixed")).toBeInTheDocument();
    });

    it("shows empty state with author name when no commits for author", () => {
      render(<AiFlaggedCommitsTable commits={[]} selectedAuthor="Alice" />);
      expect(screen.getByText("No commits found for Alice")).toBeInTheDocument();
    });
  });
});
