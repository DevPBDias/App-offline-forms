import { describe, expect, it } from "vitest";
import { classifySession } from "@/features/auth/session-state";

describe("session validation", () => {
  it("classifies a missing session as unauthenticated", () => {
    expect(classifySession(null, null).status).toBe("unauthenticated");
  });

  it("classifies an authentication error as unauthenticated", () => {
    const error = { message: "token expired" } as never;
    expect(classifySession(null, error).status).toBe("unauthenticated");
  });
});
