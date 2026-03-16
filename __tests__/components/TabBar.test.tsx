/**
 * @jest-environment jsdom
 */
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { TabBar } from "@/components/TabBar";

describe("TabBar", () => {
  it("renders Code Insights tab", () => {
    render(<TabBar activeTab="team" onTabChange={() => {}} />);
    expect(screen.getByText("Code Insights")).toBeInTheDocument();
  });

  it("renders Code Insights between Time Tracking and Debug", () => {
    render(<TabBar activeTab="team" onTabChange={() => {}} />);

    const buttons = screen.getAllByRole("button");
    const labels = buttons.map((b) => b.textContent);

    const timeTrackingIdx = labels.indexOf("Time Tracking");
    const codeInsightsIdx = labels.indexOf("Code Insights");
    const debugIdx = labels.indexOf("Debug");

    expect(timeTrackingIdx).toBeGreaterThan(-1);
    expect(codeInsightsIdx).toBeGreaterThan(-1);
    expect(debugIdx).toBeGreaterThan(-1);
    expect(codeInsightsIdx).toBe(timeTrackingIdx + 1);
    expect(debugIdx).toBe(codeInsightsIdx + 1);
  });
});
