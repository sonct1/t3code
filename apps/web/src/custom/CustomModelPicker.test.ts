import type { ProviderOptionDescriptor } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import {
  applyOptionChangeToDescriptors,
  extractEffortLevelsFromDescriptors,
  formatFavoritesForSubagents,
  formatSingleFavoriteInline,
  isCustomReasoningControl,
  splitCustomControls,
} from "./CustomModelPicker";
import { effortHeatColor } from "./CustomStepSlider";

function makeSelect(
  id: string,
  label: string,
  options: Array<{ id: string; label: string }>,
  currentValue?: string,
  role?: "reasoning" | "mode",
): Extract<ProviderOptionDescriptor, { type: "select" }> {
  return {
    id,
    label,
    type: "select",
    options,
    ...(currentValue !== undefined ? { currentValue } : {}),
    ...(role !== undefined ? { role } : {}),
  };
}

function makeBool(
  id: string,
  label: string,
  currentValue = false,
): Extract<ProviderOptionDescriptor, { type: "boolean" }> {
  return { id, label, type: "boolean", currentValue };
}

describe("CustomModelPicker cross-provider option routing", () => {
  it("recognizes reasoning controls across all built-in and ACP providers", () => {
    const providerSamples: Array<[string, ProviderOptionDescriptor]> = [
      ["Codex", makeSelect("reasoningEffort", "Reasoning effort", [{ id: "low", label: "Low" }, { id: "persistent", label: "Persistent" }], "medium")],
      ["Claude", makeSelect("effort", "Effort", [{ id: "low", label: "Low" }, { id: "max", label: "Max" }], "high")],
      ["Antigravity", makeSelect("thought_level", "Thought level", [{ id: "low", label: "Low" }, { id: "xhigh", label: "Extra High" }], "high")],
      ["OpenCode", makeSelect("variant", "Variant", [{ id: "t3:default", label: "Default" }, { id: "high", label: "High" }], "t3:default")],
      ["Pi", makeSelect("thinking", "Thinking", [{ id: "off", label: "Off" }, { id: "high", label: "High" }], "high")],
      ["fx", makeSelect("effort", "Effort", [{ id: "auto", label: "Auto" }, { id: "max", label: "Max" }], "medium")],
      ["Mistral Vibe", makeSelect("thinking", "Thinking", [{ id: "low", label: "Low" }, { id: "high", label: "High" }], "medium")],
      ["Perch", makeSelect("effort", "Effort", [{ id: "off", label: "Off" }, { id: "ultra", label: "Ultra" }], "high")],
      ["Amp (hyphenated)", makeSelect("reasoning-effort", "Reasoning Effort", [{ id: "auto", label: "Auto" }, { id: "max", label: "Max" }], "auto")],
      ["Generic ACP role=reasoning", makeSelect("custom_depth", "Depth", [{ id: "1", label: "1" }, { id: "2", label: "2" }], "1", "reasoning")],
    ];

    for (const [providerName, desc] of providerSamples) {
      expect(isCustomReasoningControl(desc), providerName).toBe(true);
      const levels = extractEffortLevelsFromDescriptors([desc]);
      expect(levels, providerName).not.toBeNull();
      expect(levels?.choices.length, providerName).toBe(2);
    }
  });

  it("splits Codex speed + cyber, Claude fast + ultracode, and Perch extra selects into footer", () => {
    const codex = splitCustomControls([
      makeSelect("reasoningEffort", "Reasoning effort", [{ id: "low", label: "Low" }, { id: "high", label: "High" }], "high"),
      makeSelect("serviceTier", "Speed", [{ id: "default", label: "Standard" }, { id: "priority", label: "Fast" }], "default"),
      makeSelect("cyberAccessProgram", "Cyber", [{ id: "standard", label: "Standard" }, { id: "enabled", label: "Enabled" }], "standard"),
    ]);
    expect(codex.effort?.descriptor.id).toBe("reasoningEffort");
    expect(codex.speedSelect?.id).toBe("serviceTier");
    expect(codex.others.map((c) => c.descriptor.id)).toEqual(["cyberAccessProgram"]);

    const claude = splitCustomControls([
      makeSelect("effort", "Effort", [{ id: "low", label: "Low" }, { id: "high", label: "High" }], "high"),
      makeBool("fastMode", "Fast", false),
      makeBool("ultracode", "Ultracode", true),
    ]);
    expect(claude.effort?.descriptor.id).toBe("effort");
    expect(claude.fastToggle?.id).toBe("fastMode");
    expect(claude.ultracodeToggle?.id).toBe("ultracode");
    expect(claude.others).toHaveLength(0);

    const perch = splitCustomControls([
      makeSelect("effort", "Effort", [{ id: "low", label: "Low" }, { id: "ultra", label: "Ultra" }], "high"),
      makeSelect("mode", "Mode", [{ id: "default", label: "Default" }, { id: "plan", label: "Plan" }], "default"),
      makeSelect("persona", "Persona", [{ id: "saffron", label: "Saffron" }, { id: "quill", label: "Quill" }], "saffron"),
      makeSelect("subagent", "Subagent", [{ id: "inherit", label: "Inherit" }, { id: "kimi-3", label: "Kimi 3" }], "inherit"),
      makeSelect("chat", "Chat", [{ id: "agents", label: "Agents" }, { id: "ask", label: "Ask" }], "agents"),
    ]);
    expect(perch.effort?.descriptor.id).toBe("effort");
    expect(perch.others.map((c) => c.descriptor.id)).toEqual([
      "mode",
      "persona",
      "subagent",
      "chat",
    ]);
  });

  it("updates option values cleanly without dropping sibling options", () => {
    const descriptors: ProviderOptionDescriptor[] = [
      makeSelect("effort", "Effort", [{ id: "low", label: "Low" }, { id: "high", label: "High" }], "low"),
      makeBool("ultracode", "Ultracode", true),
    ];
    const next = applyOptionChangeToDescriptors(descriptors, "effort", "high");
    expect(next).toEqual([
      { id: "effort", value: "high" },
      { id: "ultracode", value: true },
    ]);
  });

  it("computes clamped RGB heat colors across 0..1", () => {
    expect(effortHeatColor(0)).toBe("rgb(96 165 250)");
    expect(effortHeatColor(1)).toBe("rgb(251 146 60)");
    expect(effortHeatColor(-0.5)).toBe("rgb(96 165 250)");
    expect(effortHeatColor(1.5)).toBe("rgb(251 146 60)");
  });

  it("formats favorite model configurations into delegate_task prompt snippets", () => {
    const out = formatFavoritesForSubagents([
      {
        index: 10,
        providerInstanceId: "pi",
        model: "bifrost/Coralbricks/deepseek-v4.1-flash-fast",
        alias: "coral-fast",
        options: [{ id: "thinking", value: "high" }],
      },
      {
        index: 15,
        providerInstanceId: "acpRegistry_mistral_vibe",
        model: "mistral-large-4-0",
      },
    ]);
    expect(out).toContain("delegate_task");
    expect(out).toContain('`#10` (@coral-fast): `providerInstanceId="pi"`, `model="bifrost/Coralbricks/deepseek-v4.1-flash-fast"`, `options={"thinking":"high"}`');
    expect(out).toContain('`#15`: `providerInstanceId="acpRegistry_mistral_vibe"`, `model="mistral-large-4-0"`');

    const inline = formatSingleFavoriteInline({
      index: 1,
      providerInstanceId: "codex",
      model: "gpt-6.3-astra",
      alias: "astra-med",
      options: [{ id: "reasoningEffort", value: "medium" }],
    });
    expect(inline).toBe(
      '@astra-med [providerInstanceId="codex", model="gpt-6.3-astra", options={"reasoningEffort":"medium"}]',
    );
  });
});
