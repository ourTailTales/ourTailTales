/**
 * A fresh random id, on every browser that can open this site.
 *
 * `crypto.randomUUID` only arrived in Safari 15.4. On an iPad a few versions
 * behind, every photograph, every video and the book itself asked for an id
 * through it, and the very first one threw: the album was chosen, nothing
 * happened, and nothing said why. `getRandomValues` has been there for a
 * decade and makes the same shape of id, so it stands in; `Math.random` is
 * only for an environment with no `crypto` at all, where the id still has to
 * be unique within the tab rather than unguessable.
 */
export function newId(): string {
  const source = globalThis.crypto;
  if (typeof source?.randomUUID === "function") return source.randomUUID();

  const bytes = new Uint8Array(16);
  if (typeof source?.getRandomValues === "function") {
    source.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  // RFC 4122 version 4: the version nibble and the variant bits.
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0"));
  return [
    hex.slice(0, 4).join(""),
    hex.slice(4, 6).join(""),
    hex.slice(6, 8).join(""),
    hex.slice(8, 10).join(""),
    hex.slice(10, 16).join(""),
  ].join("-");
}
