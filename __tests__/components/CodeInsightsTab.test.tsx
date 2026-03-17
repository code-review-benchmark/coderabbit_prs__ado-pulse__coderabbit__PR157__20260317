/**
 * @jest-environment jsdom
 */
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { CodeInsightsTab } from "@/components/CodeInsightsTab";

const mockHeaders = { "x-ado-org": "org", "x-ado-project": "proj", "x-ado-pat": "pat" };

const TEAM_RESPONSE = {
  period: { days: 14, from: "2026-03-01T00:00:00.000Z", to: "2026-03-15T00:00:00.000Z", label: "last 14 days" },
  team: { name: "MyTeam" },
  totalCommitsAnalyzed: 42,
  aiAdoptionPct: 38.1,
  distribution: { human: 20, mixed: 8, aiAssisted: 10, aiGenerated: 4 },
  topRepos: [
    { repoName: "api-service", total: 12, human: 2, mixed: 3, aiAssisted: 4, aiGenerated: 3, aiPct: 58.3 },
    { repoName: "web-app", total: 10, human: 3, mixed: 2, aiAssisted: 3, aiGenerated: 2, aiPct: 50.0 },
  ],
  lowestRepos: [
    { repoName: "infra", total: 5, human: 4, mixed: 1, aiAssisted: 0, aiGenerated: 0, aiPct: 0 },
    { repoName: "docs", total: 3, human: 3, mixed: 0, aiAssisted: 0, aiGenerated: 0, aiPct: 0 },
  ],
};

const MEMBERS_RESPONSE = {
  period: { days: 14, from: "2026-03-01T00:00:00.000Z", to: "2026-03-15T00:00:00.000Z", label: "last 14 days" },
  team: { name: "MyTeam" },
  members: [
    { displayName: "User 1", commits: 10, aiScore: 0.72, classification: "AI-Generated" },
    { displayName: "User 2", commits: 8, aiScore: 0.35, classification: "Mixed" },
  ],
};

const COMMITS_RESPONSE = {
  period: { days: 14, from: "2026-03-01T00:00:00.000Z", to: "2026-03-15T00:00:00.000Z", label: "last 14 days" },
  team: { name: "MyTeam" },
  commits: [
    { commitId: "abc123", repoName: "api-service", author: "user1", message: "add feature", date: "2026-03-10", score: 0.85, classification: "AI-Generated", commitUrl: "https://dev.azure.com/org/proj/_git/api-service/commit/abc123", signals: ["verboseNaming", "formalDocumentation"] },
  ],
};

beforeEach(() => {
  jest.resetAllMocks();
});

function mockFetchSuccess() {
  global.fetch = jest.fn().mockImplementation((url: string) => {
    if (url.includes("/api/ai-scores/team")) {
      return Promise.resolve({ ok: true, json: () => Promise.resolve(TEAM_RESPONSE) });
    }
    if (url.includes("/api/ai-scores/members")) {
      return Promise.resolve({ ok: true, json: () => Promise.resolve(MEMBERS_RESPONSE) });
    }
    if (url.includes("/api/ai-scores/commits")) {
      return Promise.resolve({ ok: true, json: () => Promise.resolve(COMMITS_RESPONSE) });
    }
    return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
  });
}

function mockFetchFailure() {
  global.fetch = jest.fn().mockImplementation(() =>
    Promise.resolve({
      ok: false,
      status: 500,
      json: () => Promise.resolve({ error: "Internal server error" }),
    })
  );
}

describe("CodeInsightsTab", () => {
  it("renders loading state initially", () => {
    global.fetch = jest.fn().mockImplementation(() => new Promise(() => {}));

    render(<CodeInsightsTab adoHeaders={mockHeaders} selectedTeam="MyTeam" range="14" />);

    const container = document.querySelector(".animate-pulse");
    expect(container).toBeTruthy();
  });

  it("renders empty state when no team selected", () => {
    global.fetch = jest.fn();

    render(<CodeInsightsTab adoHeaders={mockHeaders} selectedTeam="" range="14" />);

    expect(screen.getByText("Select a team to view Code Insights")).toBeInTheDocument();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("renders error state with retry button on fetch failure", async () => {
    mockFetchFailure();

    render(<CodeInsightsTab adoHeaders={mockHeaders} selectedTeam="MyTeam" range="14" />);

    await waitFor(() => {
      expect(screen.getByText("Internal server error")).toBeInTheDocument();
    });

    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });

  it("renders data sections on successful fetch", async () => {
    mockFetchSuccess();

    render(<CodeInsightsTab adoHeaders={mockHeaders} selectedTeam="MyTeam" range="14" />);

    await waitFor(() => {
      expect(screen.getByTestId("team-summary-section")).toBeInTheDocument();
    });

    expect(screen.getByTestId("members-section")).toBeInTheDocument();
    expect(screen.getByTestId("commits-section")).toBeInTheDocument();
  });

  it("renders KPI cards with correct data", async () => {
    mockFetchSuccess();

    render(<CodeInsightsTab adoHeaders={mockHeaders} selectedTeam="MyTeam" range="14" />);

    await waitFor(() => {
      expect(screen.getByTestId("ai-kpi-cards")).toBeInTheDocument();
    });

    // AI Adoption card
    expect(screen.getByText("38.1%")).toBeInTheDocument();
    expect(screen.getByText("of new code committed")).toBeInTheDocument();

    // Classification table
    expect(screen.getByTestId("classification-table")).toBeInTheDocument();
    expect(screen.getAllByText("AI-Generated").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("AI-Assisted").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Mixed").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Human").length).toBeGreaterThanOrEqual(1);

    // Top repos table
    expect(screen.getByTestId("top-repos-table")).toBeInTheDocument();
    expect(screen.getAllByText("api-service").length).toBeGreaterThanOrEqual(1);

    // Lowest repos table
    expect(screen.getByTestId("lowest-repos-table")).toBeInTheDocument();
    expect(screen.getAllByText("infra").length).toBeGreaterThanOrEqual(1);
  });

  it("retry button re-fetches data", async () => {
    mockFetchFailure();

    render(<CodeInsightsTab adoHeaders={mockHeaders} selectedTeam="MyTeam" range="14" />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    });

    // Switch to success
    mockFetchSuccess();

    fireEvent.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => {
      expect(screen.getByTestId("team-summary-section")).toBeInTheDocument();
    });
  });
});
