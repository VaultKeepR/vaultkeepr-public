





import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { Toggle, Badge, SectionTitle, SettingsCard, SettingsRow } from "./SettingsUI";


vi.mock("framer-motion", () => {
  const React = require("react");
  return {
    motion: {
      div: ({ children, ...props }: any) => React.createElement("div", { ...props, "data-motion": true }, children)
    }
  };
});

describe("Toggle", () => {
  it("renders with aria-checked true when on", () => {
    render(<Toggle on={true} onChange={() => {}} />);
    const btn = screen.getByRole("switch");
    expect(btn.getAttribute("aria-checked")).toBe("true");
  });

  it("renders with aria-checked false when off", () => {
    render(<Toggle on={false} onChange={() => {}} />);
    const btn = screen.getByRole("switch");
    expect(btn.getAttribute("aria-checked")).toBe("false");
  });

  it("calls onChange with true when toggled from off", () => {
    const onChange = vi.fn();
    render(<Toggle on={false} onChange={onChange} />);
    fireEvent.click(screen.getByRole("switch"));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("calls onChange with false when toggled from on", () => {
    const onChange = vi.fn();
    render(<Toggle on={true} onChange={onChange} />);
    fireEvent.click(screen.getByRole("switch"));
    expect(onChange).toHaveBeenCalledWith(false);
  });

  it("does not call onChange when disabled", () => {
    const onChange = vi.fn();
    render(<Toggle on={false} onChange={onChange} disabled={true} />);
    fireEvent.click(screen.getByRole("switch"));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("applies disabled class when disabled", () => {
    render(<Toggle on={false} onChange={() => {}} disabled={true} />);
    const btn = screen.getByRole("switch");
    expect(btn.className).toContain("disabled");
  });

  it("applies on class when on", () => {
    render(<Toggle on={true} onChange={() => {}} />);
    const btn = screen.getByRole("switch");
    expect(btn.className).toContain("on");
  });

  it("applies off class when off", () => {
    render(<Toggle on={false} onChange={() => {}} />);
    const btn = screen.getByRole("switch");
    expect(btn.className).toContain("off");
  });
});

describe("Badge", () => {
  it("renders children text", () => {
    render(<Badge variant="green">Active</Badge>);
    expect(screen.getByText("Active")).toBeDefined();
  });

  it("applies variant class", () => {
    render(<Badge variant="green">Active</Badge>);
    const badge = screen.getByText("Active");
    expect(badge.className).toContain("vk-badge-green");
  });

  it("renders all variant classes", () => {
    const variants = ["green", "yellow", "red", "accent", "muted", "blue"] as const;
    for (const v of variants) {
      const { unmount } = render(<Badge variant={v}>{v}</Badge>);
      expect(screen.getByText(v).className).toContain(`vk-badge-${v}`);
      unmount();
    }
  });

  it("accepts custom style prop", () => {
    render(<Badge variant="green" style={{ fontSize: 20 }}>Big</Badge>);
    const badge = screen.getByText("Big");
    expect(badge.getAttribute("style")).toContain("font-size: 20px");
  });
});

describe("SectionTitle", () => {
  it("renders children text", () => {
    render(<SectionTitle>Security</SectionTitle>);
    expect(screen.getByText("Security")).toBeDefined();
  });

  it("applies section title class", () => {
    render(<SectionTitle>Security</SectionTitle>);
    expect(screen.getByText("Security").className).toContain("vk-section-title");
  });
});

describe("SettingsCard", () => {
  it("renders children", () => {
    render(<SettingsCard><span>Content</span></SettingsCard>);
    expect(screen.getByText("Content")).toBeDefined();
  });

  it("applies default card class", () => {
    render(<SettingsCard><span>Content</span></SettingsCard>);
    const card = screen.getByText("Content").parentElement;
    expect(card?.className).toContain("vk-settings-card");
  });

  it("applies custom className", () => {
    render(<SettingsCard className="custom-class"><span>Content</span></SettingsCard>);
    const card = screen.getByText("Content").parentElement;
    expect(card?.className).toContain("custom-class");
  });

  it("applies custom style", () => {
    render(<SettingsCard style={{ padding: 0 }}><span>Content</span></SettingsCard>);
    const card = screen.getByText("Content").parentElement;
    expect(card?.getAttribute("style")).toContain("padding: 0px");
  });
});

describe("SettingsRow", () => {
  it("renders label and description", () => {
    render(<SettingsRow label="Auto-fill" description="Automatically fill forms" />);
    expect(screen.getByText("Auto-fill")).toBeDefined();
    expect(screen.getByText("Automatically fill forms")).toBeDefined();
  });

  it("renders action element", () => {
    render(<SettingsRow label="Test" action={<button>Action</button>} />);
    expect(screen.getByText("Action")).toBeDefined();
  });

  it("renders icon when provided", () => {
    render(<SettingsRow label="Test" icon={<span data-testid="icon">LOCK</span>} />);
    expect(screen.getByText("LOCK")).toBeDefined();
  });

  it("applies clickable class when onClick provided", () => {
    render(<SettingsRow label="Clickable" onClick={() => {}} />);
    const row = screen.getByText("Clickable").closest(".vk-settings-row");
    expect(row?.className).toContain("clickable");
  });

  it("calls onClick when clicked", () => {
    const onClick = vi.fn();
    render(<SettingsRow label="Clickable" onClick={onClick} />);
    fireEvent.click(screen.getByText("Clickable"));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("applies last class when last prop is true", () => {
    render(<SettingsRow label="Last" last />);
    const row = screen.getByText("Last").closest(".vk-settings-row");
    expect(row?.className).toContain("last");
  });

  it("renders description as ReactNode", () => {
    render(<SettingsRow label="Test" description={<span>Rich desc</span>} />);
    expect(screen.getByText("Rich desc")).toBeDefined();
  });

  it("renders children", () => {
    render(<SettingsRow label="Test"><span>Extra child</span></SettingsRow>);
    expect(screen.getByText("Extra child")).toBeDefined();
  });
});