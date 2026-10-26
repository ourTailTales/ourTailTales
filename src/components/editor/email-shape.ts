/**
 * Whether something typed or linked looks like a whole email address.
 *
 * Loose on purpose: this only guards against a typo or a mangled link, and
 * never rejects a real address. Shared by the address field beside the upload
 * and the `?email=` the editor is opened with, which used to be taken as
 * given — `/create?email=garbage` stored "garbage" as the address the book
 * would be sent to and hid the button for giving a real one.
 */
export function isLikelyEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}
