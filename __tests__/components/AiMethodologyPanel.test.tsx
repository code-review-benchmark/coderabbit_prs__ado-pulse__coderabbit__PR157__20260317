/**
 * @jest-environment jsdom
 */
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { AiMethodologyPanel } from "@/components/AiMethodologyPanel";

describe("AiMethodologyPanel", () => {
  it("renders collapsed by default", () => {
    render(<AiMethodologyPanel />);
    expect(screen.getByText("Methodology")).toBeInTheDocument();
    expect(screen.getByText(/Heuristic-based pattern matching/)).toBeInTheDocument();
    expect(screen.queryByTestId("methodology-content")).not.toBeInTheDocument();
  });

  it("expands when clicked", () => {
    render(<AiMethodologyPanel />);
    fireEvent.click(screen.getByText("Methodology"));
    expect(screen.getByTestId("methodology-content")).toBeInTheDocument();
    expect(screen.getByText("What we measure")).toBeInTheDocument();
    expect(screen.getByText("How scoring works")).toBeInTheDocument();
  });

  it("shows code signal weights in expanded state", () => {
    render(<AiMethodologyPanel />);
    fireEvent.click(screen.getByText("Methodology"));
    expect(screen.getByText("Code Signals (11)")).toBeInTheDocument();
    expect(screen.getByText("Verbose naming (12%)")).toBeInTheDocument();
    expect(screen.getByText("Formal documentation (15%)")).toBeInTheDocument();
  });

  it("shows message signals in expanded state", () => {
    render(<AiMethodologyPanel />);
    fireEvent.click(screen.getByText("Methodology"));
    expect(screen.getByText("Message Signals (5)")).toBeInTheDocument();
    expect(screen.getByText("AI-style phrasing")).toBeInTheDocument();
    expect(screen.getByText("Explicit AI mention")).toBeInTheDocument();
  });

  it("shows known limitations callout", () => {
    render(<AiMethodologyPanel />);
    fireEvent.click(screen.getByText("Methodology"));
    expect(screen.getByTestId("limitations-callout")).toBeInTheDocument();
    expect(screen.getByText(/not a performance review tool/)).toBeInTheDocument();
  });

  it("collapses when clicked again", () => {
    render(<AiMethodologyPanel />);
    fireEvent.click(screen.getByText("Methodology"));
    expect(screen.getByTestId("methodology-content")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Methodology"));
    expect(screen.queryByTestId("methodology-content")).not.toBeInTheDocument();
  });
});
