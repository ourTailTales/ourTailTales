import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, Plus } from "lucide-react";

import { Orn } from "@/components/landing/Orn";
import { PaperCard, PaperPage } from "@/components/landing/PaperPage";
import { SavedBookSignIn } from "@/components/auth/SavedBookSignIn";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { createPathForEmail } from "@/components/auth/auth-flow";
import { createAuthServerClient } from "@/lib/supabase/auth-server";

export const metadata: Metadata = {
  title: "Your books | ourTailTales",
  robots: { index: false, follow: false },
};

type LibraryRow = {
  id: string;
  pet_name: string;
  cover_preview_path: string | null;
  updated_at: string;
};

/**
 * Every book saved to the signed-in account.
 *
 * The site said "saved to your library" in the sign-up dialog, the FAQ, the
 * emails and the Privacy Policy, and there was nowhere to go and see one: a
 * saved book could only be reached by a link somebody had kept. This is that
 * place. Reads go through the visitor's own session, so the database's row
 * rules decide what is listed and nobody can be shown another account's book.
 */
export default async function LibraryPage() {
  const supabase = await createAuthServerClient();
  const { data: authData } = await supabase.auth.getUser();

  if (!authData.user) {
    return (
      <PaperPage width="medium">
        <SavedBookSignIn
          eyebrow="Your books"
          title="Sign in to see your books"
          body="Books saved to your account are kept here. Sign in with the email you used."
        />
      </PaperPage>
    );
  }

  const { data, error } = await supabase
    .from("book_projects")
    .select("id, pet_name, cover_preview_path, updated_at")
    .order("updated_at", { ascending: false })
    .limit(100);
  const books = error ? [] : ((data ?? []) as LibraryRow[]);

  // One call for every cover. They are private files, so each needs a
  // short-lived link of its own.
  const coverPaths = books
    .map((book) => book.cover_preview_path)
    .filter((path): path is string => Boolean(path));
  const coverUrls = new Map<string, string>();
  if (coverPaths.length > 0) {
    const { data: signed } = await supabase.storage
      .from("book-previews")
      .createSignedUrls(coverPaths, 600);
    for (const entry of signed ?? []) {
      if (entry.path && entry.signedUrl) coverUrls.set(entry.path, entry.signedUrl);
    }
  }

  const newBookHref = createPathForEmail(authData.user.email);

  return (
    <PaperPage width="wide" right={<SignOutButton />}>

      <div className="mt-10 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="ott-eyebrow">Your library</p>
          <h1 className="mt-1.5 font-display text-3xl font-bold text-ink sm:text-4xl">
            Your books
          </h1>
          <p className="mt-1.5 text-sm text-ink-soft">
            Signed in as {authData.user.email}
          </p>
        </div>
        <Link
          href={newBookHref}
          className="ott-btn"
        >
          <Plus aria-hidden className="size-4" />
          Make a book
        </Link>
      </div>

      {error ? (
        <p
          role="alert"
          className="ott-card mt-8 p-6 text-base text-ink"
        >
          Your books could not be loaded just now. Reload the page to try
          again.
        </p>
      ) : books.length === 0 ? (
        <PaperCard className="mt-8 p-8 text-center">
          <Orn name="posy" className="mx-auto w-28" />
          <h2 className="mt-3 font-display text-xl font-bold text-ink">
            No saved books yet
          </h2>
          <p className="mx-auto mt-2 max-w-md text-pretty text-base leading-7 text-ink-soft">
            A book is saved here when you make it, or open it, while signed
            in on the device that holds its photos.
          </p>
        </PaperCard>
      ) : (
        <ul className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
          {books.map((book, index) => {
            const cover = book.cover_preview_path
              ? coverUrls.get(book.cover_preview_path)
              : undefined;
            const name = book.pet_name.trim();
            return (
              <li key={book.id}>
                <Link
                  href={`/book/${book.id}`}
                  // A print lying on the page, tilted a little either way.
                  className={`ott-print group flex h-full flex-col transition-transform hover:-translate-y-1 hover:rotate-0 ${index % 2 ? "rotate-1" : "-rotate-1"}`}
                >
                  <div className="aspect-square w-full overflow-hidden rounded-[2px] bg-blush-wash">
                    {cover ? (
                      // eslint-disable-next-line @next/next/no-img-element -- short-lived private signed URL
                      <img
                        src={cover}
                        alt=""
                        loading="lazy"
                        className="size-full object-cover"
                      />
                    ) : (
                      <div className="flex size-full items-center justify-center">
                        <BookOpen aria-hidden className="size-10 text-peony" />
                      </div>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col gap-0.5 px-1.5 pt-3">
                    <h2 className="font-display text-lg font-bold text-ink group-hover:text-rose-deep">
                      {name ? `${name}’s story` : "Your pet’s story"}
                    </h2>
                    <p className="text-sm text-ink-faint">
                      Saved{" "}
                      {new Date(book.updated_at).toLocaleDateString("en-US", {
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                      })}
                    </p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </PaperPage>
  );
}
