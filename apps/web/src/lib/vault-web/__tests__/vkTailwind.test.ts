import { describe, expect, it } from "vitest";
import tailwindConfig from "../../../../tailwind.config.js";

describe("tailwind VK mapping", () => {
  it("maps VK tokens into utilities", () => {
    const colors = tailwindConfig.theme?.extend?.colors as Record<string, unknown>;
    const vk = colors?.vk as Record<string, string>;
    expect(vk.bg).toBe("var(--vk-bg)");
    expect(vk.surface).toBe("var(--vk-surface)");
    expect(vk.border).toBe("var(--vk-border)");
    // Opacity-capable tokens map to RGB triplets so utilities accept alpha
    // modifiers (text-vk-accent/80). Solid base colors stay plain vars.
    expect(vk.accent).toBe("rgb(var(--vk-accent-rgb) / <alpha-value>)");
    expect(vk["accent-solid"]).toBe("rgb(var(--vk-accent-solid-rgb) / <alpha-value>)");
    expect(vk.text).toBe("rgb(var(--vk-text-rgb) / <alpha-value>)");
    expect(vk.muted).toBe("rgb(var(--vk-text-muted-rgb) / <alpha-value>)");
    const radius = tailwindConfig.theme?.extend?.borderRadius as Record<string, string>;
    expect(radius.vk).toBe("var(--vk-radius)");
    expect(radius["vk-sm"]).toBe("var(--vk-radius-sm)");
  });
});
