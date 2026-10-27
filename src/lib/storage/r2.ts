import { AwsClient } from "aws4fetch";

import { isConfigured, readEnv, requireEnv } from "@/lib/env";

/**
 * Cloudflare R2, spoken to through its S3 API. Server only.
 *
 * Print files live here rather than in Supabase Storage, whose free plan
 * refuses any object over 50 MB; a real interior is 100 to 250 MB. Requests
 * are signed with SigV4 by `aws4fetch` (a few kilobytes, no AWS SDK), and the
 * browser only ever receives presigned URLs for one object, never the keys.
 *
 * Path-style URLs (`https://<account>.r2.cloudflarestorage.com/<bucket>/<key>`)
 * throughout, so every request, and the page's CSP, names one host.
 */

export const R2_ENV = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"] as const;

export function r2Configured(): boolean {
  return isConfigured(...R2_ENV);
}

/**
 * `https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com`, or `R2_ENDPOINT` when it
 * is set (a jurisdiction endpoint such as `<account>.eu.r2…`, or a local
 * S3-compatible server in tests).
 */
export function r2Endpoint(): string {
  const explicit = readEnv("R2_ENDPOINT");
  if (explicit) return explicit.replace(/\/+$/, "");
  const [account] = requireEnv("R2_ACCOUNT_ID");
  return `https://${account}.r2.cloudflarestorage.com`;
}

/** R2 caps a presigned URL at seven days. */
export const MAX_PRESIGN_SECONDS = 7 * 24 * 60 * 60;

let cached: { client: AwsClient; bucket: string; endpoint: string; signature: string } | null = null;

function r2(): { client: AwsClient; bucket: string; endpoint: string } {
  const [, accessKeyId, secretAccessKey, bucket] = requireEnv(...R2_ENV);
  const endpoint = r2Endpoint();
  const signature = `${accessKeyId}|${bucket}|${endpoint}`;
  if (cached?.signature === signature) return cached;
  cached = {
    client: new AwsClient({
      accessKeyId,
      secretAccessKey,
      service: "s3",
      region: "auto",
      // aws4fetch retries 5xx itself; callers here retry on their own terms.
      retries: 2,
    }),
    bucket,
    endpoint,
    signature,
  };
  return cached;
}

/** A failed S3 call, with R2's error code (`NoSuchUpload`, `NoSuchKey`, …). */
export class R2Error extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string | null,
  ) {
    super(message);
    this.name = "R2Error";
  }
}

function objectUrl(key: string, query: Record<string, string> = {}): URL {
  const { endpoint, bucket } = r2();
  const url = new URL(`${endpoint}/${bucket}/${encodeKey(key)}`);
  for (const [name, value] of Object.entries(query)) url.searchParams.set(name, value);
  return url;
}

/** Each segment percent-encoded, the slashes kept. */
function encodeKey(key: string): string {
  return key.split("/").map(encodeURIComponent).join("/");
}

async function call(
  method: string,
  url: URL,
  init: { headers?: Record<string, string>; body?: BodyInit } = {},
): Promise<Response> {
  const { client } = r2();
  return client.fetch(url.toString(), { method, headers: init.headers, body: init.body });
}

async function failure(response: Response, what: string): Promise<R2Error> {
  const text = await response.text().catch(() => "");
  const code = xmlValue(text, "Code");
  return new R2Error(`${what} failed (${response.status}${code ? ` ${code}` : ""})`, response.status, code);
}

async function presign(method: string, url: URL, expiresSeconds: number): Promise<string> {
  const { client } = r2();
  url.searchParams.set("X-Amz-Expires", String(Math.min(Math.max(1, Math.floor(expiresSeconds)), MAX_PRESIGN_SECONDS)));
  const signed = await client.sign(url.toString(), { method, aws: { signQuery: true } });
  return signed.url;
}

/* ------------------------------ presigning ------------------------------ */

/** A URL the browser PUTs one part of a multipart upload to. */
export function presignUploadPart(key: string, uploadId: string, partNumber: number, expiresSeconds: number): Promise<string> {
  return presign("PUT", objectUrl(key, { partNumber: String(partNumber), uploadId }), expiresSeconds);
}

/** A URL a whole object can be PUT to in one request. */
export function presignPut(key: string, expiresSeconds: number): Promise<string> {
  return presign("PUT", objectUrl(key), expiresSeconds);
}

/** A URL anyone holding it can download the object from, until it expires. */
export function presignGet(key: string, expiresSeconds: number): Promise<string> {
  return presign("GET", objectUrl(key), expiresSeconds);
}

/* ------------------------------- multipart ------------------------------- */

export async function createMultipartUpload(key: string, contentType: string): Promise<string> {
  const response = await call("POST", objectUrl(key, { uploads: "" }), {
    headers: { "Content-Type": contentType },
  });
  if (!response.ok) throw await failure(response, "CreateMultipartUpload");
  const uploadId = xmlValue(await response.text(), "UploadId");
  if (!uploadId) throw new R2Error("CreateMultipartUpload returned no UploadId", response.status, null);
  return uploadId;
}

export type StoredPart = { partNumber: number; etag: string; size: number };

/** Every part R2 holds for this upload, in order. */
export async function listParts(key: string, uploadId: string): Promise<StoredPart[]> {
  const parts: StoredPart[] = [];
  let marker: string | null = null;
  for (let page = 0; page < 100; page += 1) {
    const query: Record<string, string> = { uploadId, "max-parts": "1000" };
    if (marker) query["part-number-marker"] = marker;
    const response = await call("GET", objectUrl(key, query));
    if (!response.ok) throw await failure(response, "ListParts");
    const text = await response.text();
    for (const block of xmlBlocks(text, "Part")) {
      parts.push({
        partNumber: Number(xmlValue(block, "PartNumber")),
        etag: xmlValue(block, "ETag") ?? "",
        size: Number(xmlValue(block, "Size") ?? 0),
      });
    }
    if (xmlValue(text, "IsTruncated") !== "true") break;
    marker = xmlValue(text, "NextPartNumberMarker");
    if (!marker) break;
  }
  return parts.sort((a, b) => a.partNumber - b.partNumber);
}

export async function completeMultipartUpload(
  key: string,
  uploadId: string,
  parts: { partNumber: number; etag: string }[],
): Promise<void> {
  const body =
    "<CompleteMultipartUpload>" +
    [...parts]
      .sort((a, b) => a.partNumber - b.partNumber)
      .map((part) => `<Part><PartNumber>${part.partNumber}</PartNumber><ETag>${escapeXml(quoteEtag(part.etag))}</ETag></Part>`)
      .join("") +
    "</CompleteMultipartUpload>";
  const response = await call("POST", objectUrl(key, { uploadId }), {
    headers: { "Content-Type": "application/xml" },
    body,
  });
  // S3 can answer 200 and still have failed, with the error in the body.
  const text = await response.text().catch(() => "");
  if (!response.ok || /<Error>/.test(text)) {
    const code = xmlValue(text, "Code");
    throw new R2Error(`CompleteMultipartUpload failed (${response.status}${code ? ` ${code}` : ""})`, response.status, code);
  }
}

export async function abortMultipartUpload(key: string, uploadId: string): Promise<void> {
  const response = await call("DELETE", objectUrl(key, { uploadId }));
  if (!response.ok && response.status !== 404) throw await failure(response, "AbortMultipartUpload");
}

/* -------------------------------- objects -------------------------------- */

/** The object's size in bytes, or null when there is no such object. */
export async function headObject(key: string): Promise<{ size: number; etag: string | null } | null> {
  const response = await call("HEAD", objectUrl(key));
  if (response.status === 404) return null;
  if (!response.ok) throw new R2Error(`HeadObject failed (${response.status})`, response.status, null);
  return {
    size: Number(response.headers.get("content-length") ?? 0),
    etag: response.headers.get("etag"),
  };
}

export async function getObject(key: string): Promise<Uint8Array> {
  const response = await call("GET", objectUrl(key));
  if (!response.ok) throw await failure(response, "GetObject");
  return new Uint8Array(await response.arrayBuffer());
}

export async function putObject(key: string, bytes: Uint8Array, contentType: string): Promise<void> {
  const response = await call("PUT", objectUrl(key), {
    headers: { "Content-Type": contentType },
    body: bytes as unknown as BodyInit,
  });
  if (!response.ok) throw await failure(response, "PutObject");
}

/** Server-side copy within the bucket (up to 5 GB), replacing `to`. */
export async function copyObject(from: string, to: string): Promise<void> {
  const { bucket } = r2();
  const response = await call("PUT", objectUrl(to), {
    headers: { "x-amz-copy-source": `/${bucket}/${encodeKey(from)}` },
  });
  const text = await response.text().catch(() => "");
  if (!response.ok || /<Error>/.test(text)) {
    const code = xmlValue(text, "Code");
    throw new R2Error(`CopyObject failed (${response.status}${code ? ` ${code}` : ""})`, response.status, code);
  }
}

/** Removing a key that is not there is not an error. */
export async function deleteObject(key: string): Promise<void> {
  const response = await call("DELETE", objectUrl(key));
  if (!response.ok && response.status !== 404) throw await failure(response, "DeleteObject");
}

/** Every key under `prefix`, with sizes. */
export async function listObjects(prefix: string): Promise<{ key: string; size: number }[]> {
  const { endpoint, bucket } = r2();
  const found: { key: string; size: number }[] = [];
  let token: string | null = null;
  for (let page = 0; page < 100; page += 1) {
    const url = new URL(`${endpoint}/${bucket}`);
    url.searchParams.set("list-type", "2");
    url.searchParams.set("prefix", prefix);
    if (token) url.searchParams.set("continuation-token", token);
    const response = await call("GET", url);
    if (!response.ok) throw await failure(response, "ListObjectsV2");
    const text = await response.text();
    for (const block of xmlBlocks(text, "Contents")) {
      found.push({ key: xmlValue(block, "Key") ?? "", size: Number(xmlValue(block, "Size") ?? 0) });
    }
    if (xmlValue(text, "IsTruncated") !== "true") break;
    token = xmlValue(text, "NextContinuationToken");
    if (!token) break;
  }
  return found.filter((entry) => entry.key.length > 0);
}

/* ---------------------------------- XML ---------------------------------- */

/*
 * The handful of S3 responses read here are flat and machine-written, so a
 * full XML parser would be weight for nothing. Values are unescaped.
 */

export function xmlValue(xml: string, tag: string): string | null {
  const match = xml.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`));
  return match ? unescapeXml(match[1]) : null;
}

export function xmlBlocks(xml: string, tag: string): string[] {
  return [...xml.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, "g"))].map((match) => match[1]);
}

function unescapeXml(text: string): string {
  return text
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/&amp;/g, "&");
}

function escapeXml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function quoteEtag(etag: string): string {
  const bare = etag.trim().replace(/^"|"$/g, "");
  return `"${bare}"`;
}

/** ETags compared without their quotes. */
export function sameEtag(a: string, b: string): boolean {
  return a.trim().replace(/^"|"$/g, "") === b.trim().replace(/^"|"$/g, "");
}
