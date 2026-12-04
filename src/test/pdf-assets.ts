import { readFile } from "node:fs/promises";
import path from "node:path";

const publicLogoFiles = new Map([
  [
    "/reports%20logo/logo_pilares_piaui.png",
    path.resolve("public", "reports logo", "logo_pilares_piaui.png"),
  ],
  [
    "/reports%20logo/logo_gov_piaui.png",
    path.resolve("public", "reports logo", "logo_gov_piaui.png"),
  ],
]);

export async function fetchPdfLogo(input: RequestInfo | URL) {
  const requestUrl =
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.href
        : input.url;
  const pathname = new URL(requestUrl, "http://localhost").pathname;
  const file = publicLogoFiles.get(pathname);
  if (!file) throw new Error(`Unexpected PDF asset request: ${pathname}`);
  const bytes = await readFile(file);
  return new Response(new Uint8Array(bytes), {
    status: 200,
    headers: { "Content-Type": "image/png" },
  });
}
