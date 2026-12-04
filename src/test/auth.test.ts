import { describe, expect, it } from "vitest";
import { isSigaAdmin } from "@/features/auth/admin";
import {
  classifySession,
  shouldPreserveUnlockedVault,
} from "@/features/auth/session-state";

describe("session validation", () => {
  it("classifies a missing session as unauthenticated", () => {
    expect(classifySession(null, null).status).toBe("unauthenticated");
  });

  it("classifies an authentication error as unauthenticated", () => {
    const error = { message: "token expired" } as never;
    expect(classifySession(null, error).status).toBe("unauthenticated");
  });

  it("uses the trusted app metadata role when it is present", () => {
    expect(isSigaAdmin({ app_metadata: { siga_role: "admin" } })).toBe(true);
    expect(isSigaAdmin({ app_metadata: { siga_role: "member" } })).toBe(false);
    expect(isSigaAdmin({ app_metadata: { siga_role: "other" } })).toBe(false);
  });

  it("keeps the unlocked vault for same-user auth events unless signed out", () => {
    expect(shouldPreserveUnlockedVault("SIGNED_IN", "member-1", "member-1")).toBe(
      true,
    );
    expect(
      shouldPreserveUnlockedVault("TOKEN_REFRESHED", "member-1", "member-1"),
    ).toBe(true);
    expect(shouldPreserveUnlockedVault("SIGNED_IN", "member-1", "member-2")).toBe(
      false,
    );
    expect(shouldPreserveUnlockedVault("SIGNED_OUT", "member-1", "member-1")).toBe(
      false,
    );
    expect(shouldPreserveUnlockedVault("SIGNED_IN", null, "member-1")).toBe(
      false,
    );
  });
});
