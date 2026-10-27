/**
 * Which whole-book renders are running in this tab.
 *
 * A whole-book render decodes every photograph in the book, and two at once
 * is what made an iPhone reload the tab halfway through checkout. The print
 * file is now also made ahead of time, in the background, while the buy
 * sheet is open (`print-files.ts`), and that render must give way to
 * anything the customer is actually waiting for: the teaser, the saved
 * book, a download, the order itself. So every render says here that it has
 * started, and a background one is told to stop the moment a foreground one
 * starts, and does not start while one is running.
 */

let foreground = 0;
const listeners = new Set<() => void>();

/** Records a render starting. Call what it returns when it ends, however it ends. */
export function noteBookRender({ background }: { background: boolean }): () => void {
  if (background) return () => {};
  foreground += 1;
  for (const listener of [...listeners]) listener();
  let ended = false;
  return () => {
    if (ended) return;
    ended = true;
    foreground -= 1;
  };
}

/** Whether a render someone is waiting for is running now. */
export function foregroundRenderRunning(): boolean {
  return foreground > 0;
}

/** Called each time a foreground render starts. Returns the unsubscribe. */
export function onForegroundRender(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
