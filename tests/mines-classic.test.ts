import { describe, expect, it } from "vitest";
import { getMaxMinesWin, getMinesMultiplierLadder, TRAP_OPTIONS } from "@/lib/casino/mines-classic";

describe("Mines Classic multiplier ladder (1win table)", () => {
  it("only offers 1, 3, 5 and 7 traps", () => {
    expect([...TRAP_OPTIONS]).toEqual([1, 3, 5, 7]);
  });

  it("matches the exact 1win odds for every trap count", () => {
    expect(getMinesMultiplierLadder(1).slice(0, 7)).toEqual([0.97, 1.02, 1.06, 1.11, 1.17, 1.23, 1.3]);
    expect(getMinesMultiplierLadder(3).slice(0, 6)).toEqual([1.06, 1.22, 1.4, 1.62, 1.89, 2.23]);
    expect(getMinesMultiplierLadder(5).slice(0, 6)).toEqual([1.17, 1.48, 1.89, 2.45, 3.22, 4.29]);
    expect(getMinesMultiplierLadder(7).slice(0, 6)).toEqual([1.3, 1.84, 2.64, 3.88, 5.82, 8.96]);
  });

  it("shows TZS 1,081,000.00 max win for 3 traps at TZS 500", () => {
    expect(getMaxMinesWin(500, 3)).toBe(1_081_000);
  });
});
