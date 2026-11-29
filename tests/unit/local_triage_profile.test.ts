import { describe, expect, it } from "vitest";
import {
  localTriagePrompt,
  plainLocalSummary,
  runLocalSingleClauseTriage,
} from "../../src/core/orchestration/nanoAdapter.ts";
import { plainFinding } from "../../src/ui/viewModel.ts";

describe("on-device check follows the kind of document", () => {
  it("never asks about contract liability for a bill", () => {
    const p = localTriagePrompt("BILL", "Room charges 2 days ... Total due 4,812.00");
    expect(p).toMatch(/what this bill charges for/);
    expect(p).not.toMatch(/Summarize contract liability/);
    expect(p).toMatch(/Do not mention contracts, liability or damages/);
  });

  it("keeps a contract question for contracts", () => {
    expect(localTriagePrompt("CONTRACT", "x")).toMatch(/agreement/);
  });

  it("strips Markdown marks from the on-device answer", () => {
    expect(plainLocalSummary("**Summary:** The bill charges for a **2-day** stay.\n- Check the X-ray line"))
      .toBe("Summary: The bill charges for a 2-day stay. Check the X-ray line");
    expect(plainLocalSummary("```json\n[]\n```")).toBe("");
  });

  it("does not flag liability carve-outs on a bill when the model cannot run", async () => {
    delete (globalThis as unknown as { LanguageModel?: unknown }).LanguageModel;
    const f = await runLocalSingleClauseTriage(
      "Hospital bill. Patient Jordan Ellis. Excluding insurance adjustments, total due $4,812.",
      "ONLY_ON_DEVICE",
      { profile: { kind: "BILL", label: "bill or invoice" } }
    );
    expect(f.findingId).toBe("LOCAL-TRIAGE-DET-DOC");
    expect(f.severity).toBe("LOW");
    const plain = plainFinding(f);
    expect(plain.title).toBe("Checked this bill or invoice on this device");
    expect(plain.message).not.toMatch(/liab|cap|clause/i);
  });

  it("still flags carve-outs on a contract", async () => {
    delete (globalThis as unknown as { LanguageModel?: unknown }).LanguageModel;
    const f = await runLocalSingleClauseTriage("Cap is $1M excluding unlimited confidentiality carve-out.", "ONLY_ON_DEVICE", {
      profile: { kind: "CONTRACT", label: "contract or agreement" },
    });
    expect(f.findingId).toBe("LOCAL-TRIAGE-DET-1");
    expect(f.severity).toBe("HIGH");
  });
});
