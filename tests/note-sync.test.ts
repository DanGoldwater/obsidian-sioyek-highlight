import { describe, expect, it } from "vitest";
import {
  END_MARKER,
  ManagedSectionError,
  START_MARKER,
  markSourceMissing,
  updateManagedSection,
} from "../src/core/note";

describe("managed highlight synchronization", () => {
  it("replaces only the unambiguous managed section in document order", () => {
    const before = `---\ntitle: My title\n---\nUser before  \n${START_MARKER}\nstale\n${END_MARKER}\n\nUser after\n`;
    const highlights = [
      { id: "later", text: "Second", comment: "A thought", page: 2, pageX: 203, pageY: 20, beginX: 3, beginY: 520, endX: 5, endY: 521 },
      { id: "earlier", text: "First", page: 1, pageX: 201, pageY: 10, beginX: 1, beginY: 10, endX: 2, endY: 11 },
    ];

    const after = updateManagedSection(before, highlights, "Papers/Ünicode name.pdf");

    expect(after.slice(0, after.indexOf(START_MARKER))).toBe(before.slice(0, before.indexOf(START_MARKER)));
    expect(after.slice(after.indexOf(END_MARKER) + END_MARKER.length)).toBe(
      before.slice(before.indexOf(END_MARKER) + END_MARKER.length),
    );
    expect(after.indexOf("> First")).toBeLessThan(after.indexOf("> Second"));
    expect(after).toContain("**Comment:** A thought");
    expect(after).toContain("id=earlier");
    expect(after).toContain("page=2&x=203&y=20");
    expect(after).toContain("path=Papers%2F%C3%9Cnicode+name.pdf");
    expect(after).not.toContain("/Vault/");
    expect(updateManagedSection(after, highlights, "Papers/Ünicode name.pdf")).toBe(after);
  });

  it("fails safely when markers are damaged or ambiguous", () => {
    expect(() => updateManagedSection(`notes\n${START_MARKER}\nunsafe`, [], "/a.pdf")).toThrow(
      ManagedSectionError,
    );
    expect(() =>
      updateManagedSection(`${START_MARKER}\na\n${END_MARKER}\n${END_MARKER}`, [], "/a.pdf"),
    ).toThrow(ManagedSectionError);
  });

  it("retains the full note and last highlight snapshot when its PDF is deleted", () => {
    const synchronized = updateManagedSection(
      `User before\n\n${START_MARKER}\nold\n${END_MARKER}\n\nUser after\n`,
      [{ id: "kept", text: "Last known highlight", page: 3, beginX: 1, beginY: 2, endX: 3, endY: 4 }],
      "/vault/Papers/Book.pdf",
    );

    const missing = markSourceMissing(synchronized);

    expect(missing.replace("<!-- sioyek-source:missing -->", "<!-- sioyek-source:present -->")).toBe(
      synchronized,
    );
    expect(missing).toContain("Last known highlight");
    expect(missing).toMatch(/^User before/);
    expect(missing).toMatch(/User after\n$/);
  });
});
