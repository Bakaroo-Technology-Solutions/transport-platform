import { describe, expect, it } from "vitest";
import {
  resolveRideBillingTypeOptions,
  rideBillingTypeOptions,
} from "./ridesApi";

describe("resolveRideBillingTypeOptions", () => {
  it("preserves an explicitly empty tenant billing model list", () => {
    expect(resolveRideBillingTypeOptions([])).toEqual([]);
  });

  it("uses legacy billing options only when tenant configuration is absent", () => {
    expect(resolveRideBillingTypeOptions(undefined)).toEqual(rideBillingTypeOptions);
  });
});
