/**
 * @jest-environment jsdom
 */
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { AiAdoptionChart } from "@/components/trends/AiAdoptionChart";

// Mock recharts — minimal pass-through to avoid canvas errors in jsdom
jest.mock("recharts", () => {
  const React = require("react");
  return {
    ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div data-testid="responsive-container">{children}</div>,
    LineChart: ({ children }: { children: React.ReactNode }) => <div data-testid="line-chart">{children}</div>,
    Line: () => <div data-testid="chart-line" />,
    XAxis: () => null,
    YAxis: () => null,
    CartesianGrid: () => null,
    Tooltip: () => null,
    ReferenceLine: () => null,
    ReferenceArea: () => null,
    Legend: () => null,
  };
});

const mockHeaders = { "x-ado-org": "org", "x-ado-project": "proj", "x-ado-pat": "pat" };

beforeEach(() => {
  jest.resetAllMocks();
});

describe("AiAdoptionChart", () => {
  it("renders chart with forecast data even when API returns empty", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ points: [], days: 90 }),
    });

    render(<AiAdoptionChart adoHeaders={mockHeaders} selectedTeam="MyTeam" />);

    await waitFor(() => {
      // Chart should render with forecast even if no actual data
      expect(screen.getByTestId("ai-adoption-chart")).toBeInTheDocument();
    });
  });

  it("renders chart with actual data points", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({
        points: [
          { date: "2026-03-10", aiPct: 25.5, totalCommits: 30 },
          { date: "2026-03-11", aiPct: 28.0, totalCommits: 35 },
        ],
        days: 90,
      }),
    });

    render(<AiAdoptionChart adoHeaders={mockHeaders} selectedTeam="MyTeam" />);

    await waitFor(() => {
      expect(screen.getByTestId("line-chart")).toBeInTheDocument();
    });
  });

  it("still renders chart (forecast) when API fails", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 500,
      json: () => Promise.resolve({ error: "fail" }),
    });

    render(<AiAdoptionChart adoHeaders={mockHeaders} selectedTeam="MyTeam" />);

    await waitFor(() => {
      // Forecast data always renders the chart
      expect(screen.getByTestId("line-chart")).toBeInTheDocument();
    });
  });

  it("renders day-range toggle buttons", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ points: [], days: 90 }),
    });

    render(<AiAdoptionChart adoHeaders={mockHeaders} selectedTeam="MyTeam" />);

    expect(screen.getByText("30d")).toBeInTheDocument();
    expect(screen.getByText("90d")).toBeInTheDocument();
    expect(screen.getByText("180d")).toBeInTheDocument();
    expect(screen.getByText("1y")).toBeInTheDocument();
  });

  it("refetches when day range changes", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ points: [], days: 90 }),
    });

    render(<AiAdoptionChart adoHeaders={mockHeaders} selectedTeam="MyTeam" />);

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByText("30d"));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledTimes(2);
      expect((global.fetch as jest.Mock).mock.calls[1][0]).toContain("days=30");
    });
  });

  it("renders chart title with target info", () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ points: [], days: 90 }),
    });

    render(<AiAdoptionChart adoHeaders={mockHeaders} selectedTeam="MyTeam" />);

    expect(screen.getByText(/AI Adoption.*Actual vs.*EOY Goal/)).toBeInTheDocument();
  });
});
