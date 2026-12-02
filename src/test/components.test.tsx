import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ConnectionIndicator } from "@/components/connection-indicator";

describe("main components", () => {
  it("renders a connection status", () => {
    render(<ConnectionIndicator />);
    expect(screen.getByRole("status")).toBeInTheDocument();
  });
});
