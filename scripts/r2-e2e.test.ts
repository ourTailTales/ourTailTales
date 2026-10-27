import { createHash, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

/**
 * A real round trip through the R2 bucket, by the same code the site uses:
 * the browser's multipart client (`multipart-upload.ts`) PUTting parts to
 * URLs presigned by the server half (`print-multipart.ts`), completed there,
 * then a presigned GET (the kind Lulu is given) downloaded and compared by
 * SHA-256, then the object deleted. Also checks the bucket's CORS answers a
 * browser's preflight from the site and exposes the ETag.
 *
 * Skipped unless asked for. With the R2_* variables in `.env.local`:
 *
 *   R2_E2E=1 npx vitest run scripts/r2-e2e.test.ts
 *
 * Writes one ~60 MB object under `e2e/` in R2_BUCKET and removes it.
 */

const enabled = process.env.R2_E2E === "1";
if (enabled) {
  const envFile = path.resolve(__dirname, "..", ".env.local");
  if (existsSync(envFile)) process.loadEnvFile(envFile);
}

const SIZE = 60 * 1024 * 1024 + 12_345; // 13 parts, the last a short one
const ORIGIN = process.env.R2_E2E_ORIGIN ?? "https://www.ourtailtales.com";

describe.skipIf(!enabled)("R2 end to end", () => {
  it("is configured", async () => {
    const { r2Configured, r2Endpoint } = await import("@/lib/storage/r2");
    expect(r2Configured(), "Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET in .env.local").toBe(true);
    console.log(`R2 endpoint ${r2Endpoint()}, bucket ${process.env.R2_BUCKET}`);
  });

  it(
    "uploads a 60 MB file in parts, downloads it through a presigned GET intact, and deletes it",
    async () => {
      const r2 = await import("@/lib/storage/r2");
      const server = await import("@/lib/storage/print-multipart");
      const { multipartUpload, PART_SIZE, UploadGoneError } = await import("@/lib/order/multipart-upload");

      const key = `e2e/${Date.now()}-${randomBytes(4).toString("hex")}/interior.pdf`;
      const bytes = randomBytes(SIZE);
      const sha = createHash("sha256").update(bytes).digest("hex");
      const blob = new Blob([bytes]);
      const calls: string[] = [];
      let lastProgress = 0;

      try {
        const started = Date.now();
        await multipartUpload({
          file: blob,
          path: `r2:${key}`,
          store: null,
          onProgress: (sent) => {
            lastProgress = sent;
          },
          api: {
            create: async () => {
              calls.push("create");
              return server.startPrintUpload(key);
            },
            sign: async (uploadId, partNumbers) => {
              calls.push(`sign ${partNumbers.length}`);
              return server.signPrintParts(key, uploadId, partNumbers);
            },
            list: async (uploadId) => {
              calls.push("list");
              try {
                return await r2.listParts(key, uploadId);
              } catch (error) {
                if (error instanceof r2.R2Error && error.code === "NoSuchUpload") throw new UploadGoneError("gone");
                throw error;
              }
            },
            complete: async (uploadId, size, parts) => {
              calls.push("complete");
              // The browser read every part's ETag (outside a browser, CORS does not apply).
              expect(parts.every((part) => part.etag.length > 0)).toBe(true);
              const outcome = await server.completePrintUpload(key, uploadId, size, parts);
              expect(outcome).toBe("ok");
            },
          },
        }).start();
        const seconds = (Date.now() - started) / 1000;
        console.log(`Uploaded ${(SIZE / 1e6).toFixed(1)} MB in ${Math.ceil(SIZE / PART_SIZE)} parts in ${seconds.toFixed(1)} s; calls: ${calls.join(" | ")}`);
        expect(lastProgress).toBe(SIZE);

        const head = await r2.headObject(key);
        expect(head?.size).toBe(SIZE);

        const url = await r2.presignGet(key, r2.MAX_PRESIGN_SECONDS);
        const download = await fetch(url);
        expect(download.status).toBe(200);
        expect(download.headers.get("content-type")).toBe("application/pdf");
        const got = createHash("sha256").update(Buffer.from(await download.arrayBuffer())).digest("hex");
        expect(got).toBe(sha);

        const copyKey = key.replace("interior.pdf", "frozen-interior.pdf");
        await r2.copyObject(key, copyKey);
        expect((await r2.headObject(copyKey))?.size).toBe(SIZE);
        const listed = await r2.listObjects(key.slice(0, key.lastIndexOf("/") + 1));
        expect(listed.map((entry) => entry.key).sort()).toEqual([copyKey, key].sort());
      } finally {
        const prefix = key.slice(0, key.lastIndexOf("/") + 1);
        for (const entry of await r2.listObjects(prefix).catch(() => [])) await r2.deleteObject(entry.key);
      }
      expect(await r2.headObject(key)).toBeNull();
    },
    15 * 60 * 1000,
  );

  it("answers a browser's preflight for a part PUT from the site, exposing ETag", async () => {
    const r2 = await import("@/lib/storage/r2");
    const key = `e2e/cors-${Date.now()}.pdf`;
    const uploadId = await r2.createMultipartUpload(key, "application/pdf");
    try {
      const url = await r2.presignUploadPart(key, uploadId, 1, 600);
      const preflight = await fetch(url, {
        method: "OPTIONS",
        headers: { Origin: ORIGIN, "Access-Control-Request-Method": "PUT", "Access-Control-Request-Headers": "content-type" },
      });
      console.log(`Preflight from ${ORIGIN}: ${preflight.status}`, Object.fromEntries(preflight.headers));
      expect(preflight.status).toBeLessThan(300);
      expect(preflight.headers.get("access-control-allow-origin")).toBe(ORIGIN);

      const put = await fetch(url, { method: "PUT", body: "x", headers: { Origin: ORIGIN } });
      expect(put.status).toBe(200);
      expect((put.headers.get("access-control-expose-headers") ?? "").toLowerCase()).toContain("etag");
    } finally {
      await r2.abortMultipartUpload(key, uploadId);
    }
  });
});
