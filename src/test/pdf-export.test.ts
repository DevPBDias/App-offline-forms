import { afterEach, describe, expect, it, vi } from "vitest";
import { PDFDocument } from "pdf-lib";
import { exportPdf } from "@/features/pdf/service";

const matchMediaDescriptor = Object.getOwnPropertyDescriptor(
  window,
  "matchMedia",
);
const createObjectUrlDescriptor = Object.getOwnPropertyDescriptor(
  URL,
  "createObjectURL",
);
const revokeObjectUrlDescriptor = Object.getOwnPropertyDescriptor(
  URL,
  "revokeObjectURL",
);

function setMatchMedia(matches: boolean) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn().mockReturnValue({ matches }),
  });
}

function restoreProperty(
  target: object,
  key: PropertyKey,
  descriptor: PropertyDescriptor | undefined,
) {
  if (descriptor) Object.defineProperty(target, key, descriptor);
  else Reflect.deleteProperty(target, key);
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  restoreProperty(window, "matchMedia", matchMediaDescriptor);
  restoreProperty(URL, "createObjectURL", createObjectUrlDescriptor);
  restoreProperty(URL, "revokeObjectURL", revokeObjectUrlDescriptor);
});

describe("PDF export", () => {
  it("downloads the PDF directly on desktop, even when file sharing is available", async () => {
    setMatchMedia(false);
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { share });
    const createObjectURL = vi.fn().mockReturnValue("blob:report");
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: createObjectURL,
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      value: vi.fn(),
    });
    const clickedAnchors: HTMLAnchorElement[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(
      function (this: HTMLAnchorElement) {
        clickedAnchors.push(this);
      },
    );

    await exportPdf(await PDFDocument.create(), "Anexo-A.pdf");

    expect(share).not.toHaveBeenCalled();
    expect(createObjectURL).toHaveBeenCalledOnce();
    expect(clickedAnchors).toHaveLength(1);
    expect(clickedAnchors[0].download).toBe("Anexo-A.pdf");
    expect(clickedAnchors[0].href).toBe("blob:report");
  });

  it("keeps the file sharing flow on touch devices", async () => {
    setMatchMedia(true);
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { share });

    await exportPdf(await PDFDocument.create(), "Anexo-A.pdf");

    expect(share).toHaveBeenCalledOnce();
    expect(share.mock.calls[0][0]).toMatchObject({
      title: "Anexo-A.pdf",
      files: [expect.objectContaining({ name: "Anexo-A.pdf" })],
    });
  });
});
