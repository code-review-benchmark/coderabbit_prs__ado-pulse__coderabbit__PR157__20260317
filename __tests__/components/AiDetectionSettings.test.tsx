/**
 * @jest-environment jsdom
 */
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { AiDetectionSettings } from "@/components/AiDetectionSettings";

// ── localStorage mock ────────────────────────────────────────

const localStorageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: jest.fn((key: string) => store[key] ?? null),
    setItem: jest.fn((key: string, value: string) => {
      store[key] = value;
    }),
    removeItem: jest.fn((key: string) => {
      delete store[key];
    }),
    clear: jest.fn(() => {
      store = {};
    }),
  };
})();

Object.defineProperty(window, "localStorage", { value: localStorageMock });

// ── fetch mock ───────────────────────────────────────────────

const mockFetch = jest.fn();
global.fetch = mockFetch;

const defaultResponse = {
  verboseNaming: 0.12,
  formalDocumentation: 0.15,
  highCommentDensity: 0.10,
  genericComments: 0.08,
  templatePatterns: 0.12,
  excessiveErrorHandling: 0.10,
  perfectFormatting: 0.08,
  modernOnlySyntax: 0.05,
  noTodos: 0.05,
  largeCodeDumps: 0.08,
  perfectMarkdown: 0.07,
  commitWeights: {
    aiStylePhrasing: 0.15,
    conventionalVerboseBody: 0.05,
    humanCasual: 0.20,
    paragraphLength: 0.10,
    explicitAiMention: 0.40,
  },
  thresholds: {
    humanMax: 0.30,
    mixedMax: 0.50,
    aiAssistedMax: 0.70,
  },
  activeRepoThreshold: 5,
};

function mockFetchSuccess(data = defaultResponse) {
  mockFetch.mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(data),
  });
}

/** Expand the collapsible section by clicking the toggle button */
function expandSection() {
  const toggle = screen.getByRole("button", { name: /AI Detection/i });
  fireEvent.click(toggle);
}

beforeEach(() => {
  jest.clearAllMocks();
  localStorageMock.clear();
});

describe("AiDetectionSettings", () => {
  it("renders all code signal weight inputs after loading", async () => {
    mockFetchSuccess();
    render(<AiDetectionSettings />);
    expandSection();

    await waitFor(() => {
      expect(screen.getByText("Verbose Naming")).toBeInTheDocument();
    });

    expect(screen.getByText("Formal Documentation")).toBeInTheDocument();
    expect(screen.getByText("High Comment Density")).toBeInTheDocument();
    expect(screen.getByText("Generic Comments")).toBeInTheDocument();
    expect(screen.getByText("Template Patterns")).toBeInTheDocument();
    expect(screen.getByText("Excessive Error Handling")).toBeInTheDocument();
    expect(screen.getByText("Perfect Formatting")).toBeInTheDocument();
    expect(screen.getByText("Modern-Only Syntax")).toBeInTheDocument();
    expect(screen.getByText("No TODOs")).toBeInTheDocument();
    expect(screen.getByText("Large Code Dumps")).toBeInTheDocument();
    expect(screen.getByText("Perfect Markdown")).toBeInTheDocument();
  });

  it("renders commit weight inputs", async () => {
    mockFetchSuccess();
    render(<AiDetectionSettings />);
    expandSection();

    await waitFor(() => {
      expect(screen.getByText("AI-Style Phrasing")).toBeInTheDocument();
    });

    expect(screen.getByText("Verbose Body")).toBeInTheDocument();
    expect(screen.getByText("Human Casual (negative)")).toBeInTheDocument();
    expect(screen.getByText("Paragraph Length")).toBeInTheDocument();
    expect(screen.getByText("Explicit AI Mention")).toBeInTheDocument();
  });

  it("renders threshold inputs", async () => {
    mockFetchSuccess();
    render(<AiDetectionSettings />);
    expandSection();

    await waitFor(() => {
      expect(screen.getByText("Human Max (below = Human)")).toBeInTheDocument();
    });

    expect(screen.getByText("Mixed Max (below = Mixed)")).toBeInTheDocument();
    expect(screen.getByText("AI-Assisted Max (below = AI-Assisted)")).toBeInTheDocument();
    expect(screen.getByText("Active Repo Threshold (min PRs)")).toBeInTheDocument();
  });

  it("loads saved settings on mount", async () => {
    mockFetchSuccess();
    render(<AiDetectionSettings />);

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith("/api/settings/ai-detection");
    });
  });

  it("save button is disabled when clean", async () => {
    mockFetchSuccess();
    render(<AiDetectionSettings />);
    expandSection();

    await waitFor(() => {
      expect(screen.getByText("Verbose Naming")).toBeInTheDocument();
    });

    const saveButton = screen.getByText("Save");
    expect(saveButton).toBeDisabled();
  });

  it("save button is enabled when dirty", async () => {
    mockFetchSuccess();
    render(<AiDetectionSettings />);
    expandSection();

    await waitFor(() => {
      expect(screen.getByText("Verbose Naming")).toBeInTheDocument();
    });

    // Change a threshold value to make form dirty
    const humanMaxInput = screen.getAllByRole("spinbutton")[0];
    fireEvent.change(humanMaxInput, { target: { value: "0.25" } });

    const saveButton = screen.getByText("Save");
    expect(saveButton).not.toBeDisabled();
  });

  it("shows reset to defaults button", async () => {
    mockFetchSuccess();
    render(<AiDetectionSettings />);

    await waitFor(() => {
      expect(screen.getByText("Reset to Defaults")).toBeInTheDocument();
    });
  });
});
