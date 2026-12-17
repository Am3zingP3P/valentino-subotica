import { describe, expect, it } from "vitest";
import { beatState } from "@/components/home/arch/beats";
import { FrameBudget } from "@/components/three/gates";
import { FLUID_CONFIG, generateInkColor } from "@/components/fx/fluid/engine";

describe("ArchPassage beats", () => {
  it("shows exactly one beat at the start, at each beat centre and at the end", () => {
    for (const n of [2, 3]) {
      for (const p of [0, ...Array.from({ length: n }, (_, i) => (i + 0.5) / n), 1]) {
        const visible = Array.from({ length: n }, (_, i) => beatState(i, n, p).o).filter((o) => o > 0.99);
        expect(visible.length).toBe(1);
      }
    }
  });
  it("never overlaps two beats above half opacity", () => {
    for (let p = 0; p <= 1; p += 0.005) {
      const strong = [0, 1, 2].map((i) => beatState(i, 3, p).o).filter((o) => o > 0.5);
      expect(strong.length).toBeLessThanOrEqual(1);
    }
  });
  it("first beat visible at 0, last at 1", () => {
    expect(beatState(0, 3, 0).o).toBe(1);
    expect(beatState(2, 3, 1).o).toBe(1);
    expect(beatState(2, 3, 0).o).toBe(0);
  });
});

describe("FrameBudget", () => {
  it("trips after 2 s above 20 ms, not before", () => {
    const b = new FrameBudget(20, 2000, 0, false);
    let tripped = false;
    let t = 0;
    while (t < 1900) {
      tripped = b.tick(30);
      t += 30;
    }
    expect(tripped).toBe(false);
    for (let i = 0; i < 20; i++) tripped = b.tick(30);
    expect(tripped).toBe(true);
  });
  it("stays healthy at 16 ms and ignores long gaps", () => {
    const b = new FrameBudget(20, 2000, 0, false);
    for (let i = 0; i < 500; i++) b.tick(i % 50 === 0 ? 1000 : 16);
    expect(b.tripped).toBe(false);
  });
});

describe("FluidInk palette", () => {
  it("uses the ember band with one cream splat in five", () => {
    let warm = 0;
    let cream = 0;
    for (let i = 0; i < 100; i++) {
      const c = generateInkColor();
      expect(c.r).toBeGreaterThanOrEqual(c.g);
      expect(c.g).toBeGreaterThanOrEqual(c.b);
      const sat = (c.r - c.b) / c.r;
      if (sat < 0.2) cream++;
      else warm++;
    }
    expect(cream).toBe(20);
    expect(warm).toBe(80);
    expect(FLUID_CONFIG.SIM_RESOLUTION).toBe(128);
    expect(FLUID_CONFIG.LOAD_BURST).toBe(12);
  });
});
