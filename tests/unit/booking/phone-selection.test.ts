import { describe, expect, it } from "vitest";
import { formatPhone, normalizePhone } from "@/lib/booking/phone";
import { canAddService, resolveSelection } from "@/lib/booking/selection";
import { seedCatalog } from "@/content/catalog.seed";

describe("phone normalisation", () => {
  const ok = (input: string, e164: string) => expect(normalizePhone(input)).toEqual({ ok: true, e164 });
  const bad = (input: string) => expect(normalizePhone(input).ok).toBe(false);

  it("accepts Serbian national formats", () => {
    ok("064 123 4567", "+381641234567");
    ok("064/123-45-67", "+381641234567");
    ok("024 554 992", "+38124554992");
    ok("(024) 554-992", "+38124554992");
    ok("0601234567", "+381601234567");
    ok("641234567", "+381641234567");
  });

  it("accepts international formats", () => {
    ok("+381 64 123 4567", "+381641234567");
    ok("00381 64 123 4567", "+381641234567");
    ok("+381 064 123 4567", "+381641234567");
    ok("381641234567", "+381641234567");
    ok("+36 30 123 4567", "+36301234567");
    ok("0036 30 123 4567", "+36301234567");
    ok("+36 06 30 123 4567", "+36301234567");
    ok("+43 664 1234567", "+436641234567");
  });

  it("accepts Hungarian domestic mobile format", () => {
    ok("06 30 123 4567", "+36301234567");
    ok("06-20-123-4567", "+36201234567");
    ok("36301234567", "+36301234567");
  });

  it("rejects invalid numbers", () => {
    expect(normalizePhone("   ")).toEqual({ ok: false, reason: "empty" });
    bad("12345");
    bad("064 12");
    bad("abc 064 123 4567");
    bad("+381 64 123");
    bad("+1 23");
    bad("064+1234567");
    bad("0 1234 5678 9012");
  });

  it("formats numbers for display", () => {
    expect(formatPhone("+381641234567")).toBe("+381 64 123 4567");
    expect(formatPhone("+38124554992")).toBe("+381 24 554992");
    expect(formatPhone("+36301234567")).toBe("+36 30 123 4567");
  });
});

describe("service selection rules", () => {
  it("combines combinable services of one department", () => {
    const r = resolveSelection(seedCatalog, ["men-haircut", "men-beard"]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.durationMin).toBe(50);
    expect(r.value.bufferMin).toBe(5);
    expect(r.value.priceRsd).toBe(2000);
    expect(r.value.department).toBe("men");
    expect(r.value.staff.map((s) => s.id)).toEqual(["sample-barber-1", "sample-barber-2"]);
  });

  it("rejects non-combinable combinations, mixed departments and consultation services", () => {
    expect(resolveSelection(seedCatalog, ["men-cut-beard", "men-beard"])).toEqual({ ok: false, error: "not_combinable" });
    expect(resolveSelection(seedCatalog, ["men-haircut", "women-blowdry"])).toEqual({ ok: false, error: "mixed_departments" });
    expect(resolveSelection(seedCatalog, ["women-colour-correction"])).toEqual({ ok: false, error: "consultation_only" });
    expect(resolveSelection(seedCatalog, [])).toEqual({ ok: false, error: "empty" });
    expect(resolveSelection(seedCatalog, ["men-haircut", "men-haircut"])).toEqual({ ok: false, error: "duplicate" });
    expect(resolveSelection(seedCatalog, ["nope"])).toEqual({ ok: false, error: "unknown_service" });
    expect(resolveSelection(seedCatalog, ["a1", "a2", "a3", "a4", "a5"])).toEqual({ ok: false, error: "too_many" });
  });

  it("only offers staff who perform ALL chosen services", () => {
    const any = resolveSelection(seedCatalog, ["women-updo"]);
    expect(any.ok && any.value.staff.map((s) => s.id)).toEqual(["sample-stylist-1"]);
    expect(resolveSelection(seedCatalog, ["women-updo"], "sample-stylist-2")).toEqual({ ok: false, error: "staff_not_qualified" });
    expect(resolveSelection(seedCatalog, ["men-haircut"], "sample-stylist-1")).toEqual({ ok: false, error: "staff_not_qualified" });
  });

  it("respects bookableStaffIds", () => {
    const r = resolveSelection({ ...seedCatalog, bookableStaffIds: ["sample-barber-2"] }, ["men-haircut"]);
    expect(r.ok && r.value.staff.map((s) => s.id)).toEqual(["sample-barber-2"]);
  });

  it("UI hint canAddService mirrors the rules", () => {
    const s = (id: string) => seedCatalog.services.find((x) => x.id === id)!;
    expect(canAddService([], s("men-cut-beard"))).toBe(true);
    expect(canAddService([s("men-haircut")], s("men-beard"))).toBe(true);
    expect(canAddService([s("men-haircut")], s("men-cut-beard"))).toBe(false);
    expect(canAddService([s("men-haircut")], s("women-blowdry"))).toBe(false);
    expect(canAddService([], s("women-colour-correction"))).toBe(false);
  });
});
