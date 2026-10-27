"use client";

import { useSyncExternalStore } from "react";

import {
  printUploadSnapshot,
  retryPrintUpload,
  subscribePrintUpload,
} from "@/lib/order/print-upload";

/**
 * One line on the checkout steps while the book's print files are still
 * uploading from this tab (`print-upload.ts`): that they are, that the page
 * should stay open, and a way to try again if the upload failed. Nothing
 * once they are stored, or in a tab that is not uploading them. While they
 * go up it says how far along they are, since on a slow connection a big
 * book can take a good while.
 */
export function PrintUploadNote({ orderId }: { orderId: string }) {
  const upload = useSyncExternalStore(subscribePrintUpload, printUploadSnapshot, () => null);
  if (!upload || upload.orderId !== orderId || upload.status === "done") return null;

  if (upload.status === "failed") {
    return (
      <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
        Your book&rsquo;s print files did not finish uploading. Check your connection, then{" "}
        <button
          type="button"
          onClick={() => retryPrintUpload(orderId)}
          className="font-semibold underline underline-offset-2"
        >
          try again
        </button>
        . You have not been charged.
      </div>
    );
  }

  return (
    <p role="status" className="mt-4 flex items-center gap-2 text-sm text-ink-soft">
      <span
        aria-hidden
        className="size-3.5 shrink-0 animate-spin rounded-full border-2 border-periwinkle/25 border-t-periwinkle"
      />
      <span>
        Your book&rsquo;s print files are uploading
        {upload.percent > 0 ? <> ({upload.percent}%)</> : null}. Keep this page open; you can carry on.
      </span>
    </p>
  );
}
