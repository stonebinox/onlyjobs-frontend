// y7c2 AC3/AC4: resolveMinScore. Literal 60 expected.
import { resolveMinScore } from "@/utils/today-selection";

describe("y7c2 resolveMinScore", () => {
  it("undefined -> 60 (AC3)", () => expect(resolveMinScore(undefined)).toBe(60));
  it("null (runtime, from API) -> 60 (AC3)", () => expect(resolveMinScore(null as unknown as undefined)).toBe(60));
  it.each([0, 30, 40, 59, 60, 65, 70, 95, 100])("explicit %p honoured (AC4)", (v) => expect(resolveMinScore(v)).toBe(v));
  it("0 is not replaced by default", () => expect(resolveMinScore(0)).not.toBe(60));
  it("30 is not replaced by default", () => expect(resolveMinScore(30)).toBe(30));
});
