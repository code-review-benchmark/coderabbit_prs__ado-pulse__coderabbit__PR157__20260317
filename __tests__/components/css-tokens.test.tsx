/**
 * @jest-environment jsdom
 */
import { render } from "@testing-library/react";
import "@testing-library/jest-dom";
import fs from "fs";
import path from "path";

const cssContent = fs.readFileSync(
  path.resolve(__dirname, "../../app/globals.css"),
  "utf-8"
);

describe("CSS design tokens", () => {
  it("defines teal and neutral custom properties in @theme", () => {
    expect(cssContent).toContain("--color-pulse-teal: #0d9488");
    expect(cssContent).toContain("--color-pulse-teal-bg: #f0fdfa");
    expect(cssContent).toContain("--color-pulse-neutral: #6b7280");
    expect(cssContent).toContain("--color-pulse-neutral-bg: #f3f4f6");
  });
});

describe("Badge classes", () => {
  it.each(["badge-ai-high", "badge-ai-mid", "badge-ai-low", "badge-human"])(
    "renders element with .%s class",
    (className) => {
      const { container } = render(
        <span className={className}>label</span>
      );
      expect(container.querySelector(`.${className}`)).toBeInTheDocument();
    }
  );

  it("defines badge classes in the stylesheet", () => {
    expect(cssContent).toContain(".badge-ai-high");
    expect(cssContent).toContain(".badge-ai-mid");
    expect(cssContent).toContain(".badge-ai-low");
    expect(cssContent).toContain(".badge-human");
  });
});

describe("Signal pill class", () => {
  it("renders element with .signal-pill class", () => {
    const { container } = render(
      <span className="signal-pill">signal</span>
    );
    expect(container.querySelector(".signal-pill")).toBeInTheDocument();
  });

  it("defines .signal-pill in the stylesheet", () => {
    expect(cssContent).toContain(".signal-pill");
  });
});

describe("Dot utility classes", () => {
  it.each(["dot-teal", "dot-neutral"])(
    "renders element with .%s class",
    (className) => {
      const { container } = render(<span className={className} />);
      expect(container.querySelector(`.${className}`)).toBeInTheDocument();
    }
  );

  it("defines dot classes in the stylesheet", () => {
    expect(cssContent).toContain(".dot-teal");
    expect(cssContent).toContain(".dot-neutral");
  });
});
