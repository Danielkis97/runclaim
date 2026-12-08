import { describe, expect, it } from "vitest";

import { humanizeErrorMessage } from "../services/errorMessages";

describe("humanizeErrorMessage", () => {
  it("maps known internal codes to friendly German", () => {
    expect(humanizeErrorMessage("load_failed")).toMatch(/erneut versuchen/i);
    expect(humanizeErrorMessage("authentication_required")).toMatch(/melde dich.*an/i);
  });

  it("treats fetch/network failures as offline", () => {
    expect(humanizeErrorMessage("Network request failed")).toMatch(/Verbindung/i);
    expect(humanizeErrorMessage("TypeError: Failed to fetch")).toMatch(/Verbindung/i);
  });

  it("replaces bare snake_case codes with a generic friendly message", () => {
    expect(humanizeErrorMessage("some_unmapped_code")).toMatch(/schiefgelaufen/i);
  });

  it("passes already-friendly sentences through unchanged", () => {
    const friendly = "Noch keine Daten für diese Woche.";
    expect(humanizeErrorMessage(friendly)).toBe(friendly);
  });

  it("falls back to a generic message for empty input", () => {
    expect(humanizeErrorMessage("")).toMatch(/schiefgelaufen/i);
    expect(humanizeErrorMessage(null)).toMatch(/schiefgelaufen/i);
  });
});
