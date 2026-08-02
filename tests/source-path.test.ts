import { describe, expect, it } from "vitest";
import { resolveVaultSourcePath } from "../src/core/source-path";

describe("vault-relative Sioyek source links", () => {
  it("resolves a portable vault-relative path on the current machine", () => {
    expect(resolveVaultSourcePath("/Users/me/Vault", "Papers/Book.pdf")).toBe(
      "/Users/me/Vault/Papers/Book.pdf",
    );
  });

  it("rejects absolute and traversal paths", () => {
    expect(resolveVaultSourcePath("/Users/me/Vault", "/other-machine/Book.pdf")).toBeUndefined();
    expect(resolveVaultSourcePath("/Users/me/Vault", "../outside.pdf")).toBeUndefined();
  });
});
