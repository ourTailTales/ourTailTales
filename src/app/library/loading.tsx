import { PaperPage } from "@/components/landing/PaperPage";

import { LibraryHeading, ShelfSkeleton } from "./shelf";

/** Painted the instant "Your books" is clicked, before the server has answered. */
export default function LibraryLoading() {
  return (
    <PaperPage width="wide">
      <LibraryHeading newBookHref="/create" />
      <ShelfSkeleton />
    </PaperPage>
  );
}
