import { describe, expect, it } from "vitest";
import {
  END_MARKER,
  ManagedSectionError,
  START_MARKER,
  updateManagedSection,
} from "../src/core/note";

describe("managed highlight synchronization", () => {
  it("replaces only the unambiguous managed section in document order", () => {
    const before = `---\ntitle: My title\n---\nUser before  \n${START_MARKER}\nstale\n${END_MARKER}\n\nUser after\n`;
    const highlights = [
      { id: "later", text: "Second", comment: "A thought", page: 2, beginX: 3, beginY: 20, endX: 5, endY: 21 },
      { id: "earlier", text: "First", page: 1, beginX: 1, beginY: 10, endX: 2, endY: 11 },
    ];

    const after = updateManagedSection(before, highlights, "/Vault/Papers/Ünicode name.pdf");

    expect(after.slice(0, after.indexOf(START_MARKER))).toBe(before.slice(0, before.indexOf(START_MARKER)));
    expect(after.slice(after.indexOf(END_MARKER) + END_MARKER.length)).toBe(
      before.slice(before.indexOf(END_MARKER) + END_MARKER.length),
    );
    expect(after.indexOf("> First")).toBeLessThan(after.indexOf("> Second"));
    expect(after).toContain("**Comment:** A thought");
    expect(after).toContain("id=earlier");
    expect(after).toContain("%C3%9Cnicode+name.pdf");
    expect(updateManagedSection(after, highlights, "/Vault/Papers/Ünicode name.pdf")).toBe(after);
  });

  it("fails safely when markers are damaged or ambiguous", () => {
    expect(() => updateManagedSection(`notes\n${START_MARKER}\nunsafe`, [], "/a.pdf")).toThrow(
      ManagedSectionError,
    );
    expect(() =>
      updateManagedSection(`${START_MARKER}\na\n${END_MARKER}\n${END_MARKER}`, [], "/a.pdf"),
    ).toThrow(ManagedSectionError);
  });
});
