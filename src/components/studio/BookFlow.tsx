"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type ReactNode,
} from "react";

import { AssemblingBook } from "@/components/create/AssemblingBook";
import { BookReveal } from "@/components/create/BookReveal";
import { StartCard, type StartAction } from "@/components/create/StartCard";
import { possessive } from "@/components/create/labels";
import styles from "@/components/create/warm.module.css";
import { AddPhotosChoice } from "@/components/studio/AddPhotosChoice";
import { BookStudio } from "@/components/studio/BookStudio";
import { MissingChaptersNotice, StoryNotWritten } from "@/components/studio/StoryGaps";
import { UploadMedia } from "@/components/editor/UploadMedia";
import { nextBookStep } from "@/lib/book/progress";
import { filesFromDataTransfer, partitionMedia } from "@/lib/photo/process";
import { BASE_CHAPTERS, MIN_PHOTOS_FOR_BOOK, bookSpec } from "@/lib/pricing";
import { track } from "@/lib/analytics";
import { useVideoMemoriesEnabled } from "@/lib/video-memory/flag-context";
import {
  describeWait,
  photoMapOf,
  secondsRemaining,
  storyProgress,
  summarizeAlbum,
  useOurTailTalesStore,
  type AlbumVideoPreview,
} from "@/store/useOurTailTalesStore";

const NO_ALBUM_VIDEOS: AlbumVideoPreview[] = [];

/**
 * How long everything has to sit still before the book starts by itself:
 * long enough to see "36 lovely photos" land, and for a second folder to be
 * picked if one is coming, short enough not to feel like waiting.
 */
const AUTO_START_MS = 1200;

/**
 * How long "Biscuit's book is ready — 5 chapters, 28 pages" stays on the
 * screen the book was made on before the reveal takes over: long enough to
 * read, and no tap needed to move on.
 */
const READY_HOLD_MS = 1800;

/**
 * Who and the album, then the book making itself, then the book.
 *
 * The flow used to stop four times before there was anything to look at: a
 * dog-or-cat screen with its own Confirm, an upload step that asked for the
 * email address again, a question about how long a book to buy, and a
 * spinner. Now the name, the animal and the photographs are one card, and the
 * book starts by itself as soon as it has all three. It is made at the base
 * length — five chapters, the book the base price covers — and a longer one
 * is offered where it belongs, when buying it (`BuySheet`), next to the book
 * it would be a longer version of.
 *
 * Then the wait is spent watching the book assemble (`AssemblingBook`), the
 * finished book is revealed with the way to buy it underneath
 * (`BookReveal`), and the editor is one tap away from there.
 *
 * The intake still asks for the two things the writer cannot get from the
 * photographs, a name and what kind of animal; everything else stays
 * editable afterwards from the title page.
 */
export function BookFlow({
  onFiles,
  onStartOver,
  onCreateStory,
  onStopStory,
  onRetryStory,
  onKeepBook,
  onRegenerate,
  onUnlock,
  onDownload,
  onCheckout,
  finishing,
  onFinish,
  onKeepEditing,
  unlocked,
  downloading,
  notice,
  prepareDraft,
  onExtend,
  onEmail,
}: {
  /**
   * Photos to read into the album. With a `target` they go on that page;
   * with `rebuild` the whole book is made again once they are in.
   */
  onFiles: (
    files: File[],
    target?: { chapterId: string; pageIndex: number },
    options?: { rebuild?: boolean },
  ) => void;
  onStartOver: () => void;
  onCreateStory: () => void;
  /** Gives up on the chapters still being written and opens what is done. */
  onStopStory: () => void;
  /** Writes again whichever chapters are missing, and only those. */
  onRetryStory: () => void;
  /**
   * The customer would rather have the book as it is than wait for the
   * missing chapters. Only offered while the emailed copy is held back for
   * them; null otherwise.
   */
  onKeepBook: (() => void) | null;
  onRegenerate: (chapterId: string) => void;
  onUnlock: () => void;
  onDownload: () => void;
  onCheckout: () => void;
  /** Done editing, looking at what the book costs — the `/create/finish` route. */
  finishing: boolean;
  onFinish: () => void;
  onKeepEditing: () => void;
  unlocked: boolean;
  downloading: boolean;
  notice?: string | null;
  /** Makes sure the book has a server draft the PDF can be sold against. */
  prepareDraft: () => Promise<{ draftId: string; secret: string } | null>;
  /** The longer book, chosen on the buy sheet. */
  onExtend: (chapters: number) => void;
  /** The address to send the book to, given while it is being made. */
  onEmail: (email: string) => void;
}) {
  const funnelState = useOurTailTalesStore((state) => state.funnelState);
  const petName = useOurTailTalesStore((state) => state.meta.petName);
  const species = useOurTailTalesStore((state) => state.meta.species);
  const revealPending = useOurTailTalesStore((state) => state.revealPending);
  const dismissReveal = useOurTailTalesStore((state) => state.dismissReveal);
  const revealPage = useOurTailTalesStore((state) => state.revealPage);
  const chooseBookSize = useOurTailTalesStore((state) => state.chooseBookSize);
  const photos = useOurTailTalesStore((state) => state.photos);
  const videoMemoriesEnabled = useVideoMemoriesEnabled();
  const storedAlbumVideos = useOurTailTalesStore((state) => state.albumVideos);
  // A draft saved while Video Memories were on can still hold videos. With the
  // feature off they are not shown and not counted towards the album.
  const albumVideos = videoMemoriesEnabled ? storedAlbumVideos : NO_ALBUM_VIDEOS;
  const progress = useOurTailTalesStore((state) => state.progress);
  const processingError = useOurTailTalesStore((state) => state.processingError);
  const chapters = useOurTailTalesStore((state) => state.chapters);
  const chapterCount = useOurTailTalesStore((state) => state.chapterCount);
  const sizeConfirmed = useOurTailTalesStore((state) => state.sizeConfirmed);
  const leadEmail = useOurTailTalesStore((state) => state.leadEmail);
  const confirmBookSize = useOurTailTalesStore((state) => state.confirmBookSize);
  const goToEditing = useOurTailTalesStore((state) => state.goToEditing);
  const removeAlbumPhoto = useOurTailTalesStore((state) => state.removeAlbumPhoto);
  const removeAlbumVideo = useOurTailTalesStore((state) => state.removeAlbumVideo);

  const summary = useMemo(() => summarizeAlbum(photos), [photos]);
  const mediaCount = summary.placeable + albumVideos.length;

  const [dragOver, setDragOver] = useState(false);
  const [dropping, setDropping] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  /**
   * Photos dropped or picked for a book that is already made, waiting for the
   * owner to say whether they join the album or the book is made again.
   */
  const [staged, setStaged] = useState<File[] | null>(null);
  /** The name or the animal field has the cursor: they are still typing it. */
  const [typing, setTyping] = useState(false);
  const photoMap = useMemo(() => photoMapOf(photos), [photos]);

  const processing = funnelState === "processing" || dropping;

  const unwritten = chapters.filter(
    (chapter) => chapter.aiStatus !== "done",
  ).length;
  const story = useMemo(() => storyProgress(chapters), [chapters]);
  // No chapter has a word in it. That is not a book to open, however far the
  // flow got: see `StoryNotWritten`.
  const nothingWritten =
    story.total > 0 && story.written === 0 && story.missing === story.total;
  const gaps =
    story.missing > 0 && !nothingWritten ? (
      <MissingChaptersNotice
        progress={story}
        onRetry={onRetryStory}
        onKeep={onKeepBook ?? undefined}
      />
    ) : null;
  const step = nextBookStep({
    funnelState,
    chapterCount: chapters.length,
    unwritten,
    mediaCount,
    photoCount: summary.placeable,
    sizeConfirmed,
  });
  const shortOfPhotos = step === "needPhotos";

  /**
   * Still on the first card.
   *
   * Nothing to build with yet, whether that is because nothing has arrived,
   * because what arrived wasn't enough, or because it is still being read.
   * Reading happens on their own machine and needs nothing from them, so it
   * is shown on the card — the photographs popping into the mosaic as they
   * are read — and the card stays put. A failed read still goes to the
   * waiting screen, which is the only place that explains it.
   */
  const building = sizeConfirmed || chapters.length > 0;
  const atStart =
    !building &&
    !processingError &&
    (shortOfPhotos ||
      funnelState === "idle" ||
      funnelState === "processing" ||
      funnelState === "album_ready");

  /**
   * The book starts by itself once it has a name, an animal and enough
   * photographs — and nobody is still typing the name or the animal.
   *
   * The length is not asked: every book is made at the base length, the
   * book the base price covers, and a longer one is an add-on at the moment
   * of buying (`BuySheet`). That is what `chooseBookSize` records here, and
   * it is what lets the chapters be written without a question in between.
   * The pause is so the last batch of photographs can be seen landing, and so
   * a name or an animal typed after the photographs is not taken after its
   * first letter.
   */
  const name = petName.trim();
  const intakeReady = Boolean(name) && Boolean(species?.trim());
  const autoStart = step === "chooseSize" && intakeReady && !typing;
  useEffect(() => {
    if (!autoStart) return;
    const timer = window.setTimeout(() => {
      track("book_size_chosen", {
        chapters: BASE_CHAPTERS,
        price: bookSpec(BASE_CHAPTERS).price,
        tier: "keepsake",
        automatic: true,
      });
      chooseBookSize(BASE_CHAPTERS);
    }, AUTO_START_MS);
    return () => window.clearTimeout(timer);
  }, [autoStart, chooseBookSize]);

  const missingPhotos = Math.max(0, MIN_PHOTOS_FOR_BOOK - summary.placeable);
  const startAction: StartAction | null =
    summary.placeable === 0 && !processing
      ? null
      : {
          label: name ? `Make ${possessive(name)} book` : "Make the book",
          hint: processing
            ? "Still reading your photos\u2026"
            : !name
              ? "Add their name above to start."
              : !intakeReady
                ? "Tap Dog, Cat or Other to start."
                : missingPhotos > 0
                  ? `Add ${missingPhotos} more photo${missingPhotos === 1 ? "" : "s"} to start.`
                  : null,
          onClick: () => {
            if (step !== "chooseSize" || !intakeReady) return;
            track("book_size_chosen", {
              chapters: BASE_CHAPTERS,
              price: bookSpec(BASE_CHAPTERS).price,
              tier: "keepsake",
              automatic: false,
            });
            chooseBookSize(BASE_CHAPTERS);
          },
        };

  /**
   * Gets the book from wherever it is to written, in one place.
   *
   * This was two effects, each guarding a single step of the happy path, and
   * between them they left two states that advanced nowhere. A draft restored
   * mid-generation comes back with its chapters already built but its state
   * recorded as `album_ready`, which neither effect would touch — the book sat
   * on the waiting screen forever, with everything it needed already in hand.
   * An album under the minimum sat there too, with no way to add more.
   *
   * So the rule is stated from the book's own condition rather than from the
   * step it last completed: no chapters means build them, chapters with
   * nothing written means write them, everything written means open the book.
   * Any state that is recoverable now recovers on its own, on the next render.
   */
  const writingFor = useRef<string | null>(null);
  useEffect(() => {
    if (step === "build") {
      // New chapters, so new work, even when they carry the ids and count of
      // a book written before — which a book made again always does.
      writingFor.current = null;
      confirmBookSize();
      track("book_size_confirmed", {
        chapters: chapterCount,
        price: bookSpec(chapterCount).price,
      });
      return;
    }

    if (step === "open") {
      // A finished book that was only ever one flag short of being readable.
      goToEditing();
      return;
    }

    if (step !== "write") return;

    // Generation costs a model call per chapter, so this must not fire twice
    // for the same work — which React does on purpose in development.
    //
    // It used to latch on a plain boolean, which stopped it firing twice and
    // also stopped it ever firing again. Adding photos from inside the editor
    // sends the book back through here, and with one earlier chapter left
    // unwritten the latch was already closed: nothing advanced, the book
    // never reopened, and the only way out was Start over, which destroys it.
    // Latching on the work instead means the same work is refused and new
    // work is not.
    const work = `${chapters.length}:${unwritten}`;
    if (writingFor.current === work) return;
    writingFor.current = work;
    onCreateStory();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- driven by the book's condition, not by callback identity
  }, [step, chapterCount, chapters.length, unwritten, confirmBookSize, goToEditing]);

  /**
   * A finished book, sitting still: photos arriving now are asked about
   * (`AddPhotosChoice`) before anything is read. Anywhere else they go
   * straight in — on the first card that is the whole point, and while the
   * book is being made `onFiles` says why it cannot take them yet.
   */
  const bookMade = chapters.length > 0 && funnelState === "editing";
  const stageOrAdd = (files: File[]): void => {
    if (!bookMade) {
      onFiles(files);
      return;
    }
    const media = partitionMedia(files);
    // Nothing usable in them: no question to ask, and `onFiles` says so.
    if (media.images.length === 0 && (!videoMemoriesEnabled || media.videos.length === 0)) {
      onFiles(files);
      return;
    }
    // Another drop while the question is open adds to the same batch.
    setStaged((waiting) => [...(waiting ?? []), ...files]);
  };
  const stagedMedia = useMemo(() => (staged ? partitionMedia(staged) : null), [staged]);
  const stagedCount = stagedMedia
    ? stagedMedia.images.length + (videoMemoriesEnabled ? stagedMedia.videos.length : 0)
    : 0;
  const settleStaged = (choice: "album" | "rebuild" | "cancel"): void => {
    const files = staged;
    setStaged(null);
    track("added_photos_choice", { choice, count: stagedCount });
    if (!files || choice === "cancel") return;
    onFiles(files, undefined, choice === "rebuild" ? { rebuild: true } : undefined);
  };

  const handleDrop = (event: DragEvent<HTMLElement>): void => {
    event.preventDefault();
    event.stopPropagation();
    setDragOver(false);
    // Handled again in `handleFiles`, which is the chokepoint every path
    // goes through; this just avoids reading the files at all.
    if (processing || funnelState === "ai_generating" || funnelState === "organizing") {
      return;
    }
    void (async () => {
      setDropping(true);
      try {
        const files = await filesFromDataTransfer(event.dataTransfer);
        if (files.length > 0) stageOrAdd(files);
      } finally {
        setDropping(false);
      }
    })();
  };

  // Adding photos from inside the editor runs the same `processing` /
  // `album_ready` round trip the initial upload does, and an effect above
  // carries `album_ready` straight back to `editing` once every chapter is
  // still written. Gating the editor on `funnelState` alone unmounted it for
  // that whole round trip — a full-screen "Reading your photos" interstitial
  // over a book that was already open, for what is really just a few more
  // photographs landing in the background. A book whose chapters are already
  // all written is unmistakably mid-edit, not the first upload, so it stays
  // on screen through the round trip; `AddMediaControl` shows the read
  // progress inline instead.
  const chaptersAlreadyWritten = chapters.length > 0 && unwritten === 0;
  const reading =
    funnelState === "editing" ||
    funnelState === "exporting" ||
    ((funnelState === "processing" || funnelState === "album_ready") &&
      chaptersAlreadyWritten);

  // Ordering from the reveal sets `exporting` while the print files render,
  // which can take a minute or two. The reveal stays on screen through that,
  // showing its own "Getting it ready" progress, instead of dropping the
  // customer into the editor with no sign that their order is under way.
  // "asked" from the tap until the export begins (the order is set up after
  // a check or two), "exporting" while it runs, and cleared once it ends,
  // however it ends, so a later order from the editor is not affected.
  const [orderingFromReveal, setOrderingFromReveal] = useState<"asked" | "exporting" | null>(null);
  if (orderingFromReveal === "asked" && funnelState === "exporting") setOrderingFromReveal("exporting");
  if (orderingFromReveal === "exporting" && funnelState !== "exporting") setOrderingFromReveal(null);
  const exportingFromReveal = orderingFromReveal !== null && funnelState === "exporting";
  const revealing =
    reading &&
    (exportingFromReveal ||
      (funnelState !== "exporting" && (finishing || revealPending !== null)));
  const orderFromReveal = (): void => {
    setOrderingFromReveal("asked");
    onCheckout();
  };

  // The book has just been written in front of them. Before the reveal, the
  // screen they watched it on says so — every step ticked, the finished cover
  // — and then moves on by itself. Only for the first reveal of a book that
  // was just made: a book made longer goes straight back to its buy sheet.
  const [readyHeld, setReadyHeld] = useState(false);
  if (readyHeld && funnelState === "ai_generating") setReadyHeld(false);
  const holdingReady =
    revealing && revealPending === "first" && !finishing && !readyHeld && !nothingWritten;
  // Shown off as it was first revealed: just written, or opened again from
  // the library. The finish step and a book made longer get the buy sheet.
  const showingOff = (revealPending === "first" || revealPending === "revisit") && !finishing;
  useEffect(() => {
    if (!holdingReady) return;
    const timer = window.setTimeout(() => setReadyHeld(true), READY_HOLD_MS);
    return () => window.clearTimeout(timer);
  }, [holdingReady]);
  // To the editor from the reveal, turned to the page whose pencil was
  // tapped (or the cover) rather than to the start of the book.
  const closeReveal = (pageKey?: string): void => {
    if (pageKey) revealPage(pageKey);
    dismissReveal();
    if (finishing) onKeepEditing();
  };

  return (
    // `book-editor-field` carries the light theme the whole app area runs on.
    // Without it the studio inherits the dark tokens the hero uses, and every
    // `text-ink` inside it turns the wrong colour against white paper.
    <section
      className={`book-editor-field ${styles.warm} relative w-full ${
        dragOver && !atStart ? "ring-4 ring-inset ring-(--ott-blush)" : ""
      }`}
      onDragEnter={(event) => {
        event.preventDefault();
        setDragOver(true);
      }}
      onDragOver={(event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
        setDragOver(true);
      }}
      onDragLeave={(event) => {
        const next = event.relatedTarget;
        if (next instanceof Node && event.currentTarget.contains(next)) return;
        setDragOver(false);
      }}
      onDrop={handleDrop}
    >
      <div className="mx-auto w-full max-w-[90rem] px-4 py-5 sm:px-8 sm:py-8">
        {atStart ? (
          <StartCard
            onFiles={onFiles}
            processing={processing}
            pageDragOver={dragOver}
            photos={photos}
            videos={albumVideos}
            placeable={summary.placeable}
            onRemovePhoto={removeAlbumPhoto}
            onRemoveVideo={removeAlbumVideo}
            action={startAction}
            starting={autoStart}
            notice={notice}
            onTypingChange={setTyping}
          />
        ) : uploadOpen && !reading ? (
          <div className="flex flex-col justify-center py-10">
            {notice ? <FlowNotice>{notice}</FlowNotice> : null}
            <UploadMedia
              heading="Add more photos"
              onFiles={(files) => {
                setUploadOpen(false);
                onFiles(files);
              }}
              processing={processing}
              email={leadEmail}
              onEmailChange={onEmail}
              onCancel={() => setUploadOpen(false)}
              photoCount={summary.placeable}
              photos={photos}
              videos={albumVideos}
              onRemovePhoto={removeAlbumPhoto}
              onRemoveVideo={removeAlbumVideo}
            />
          </div>
        ) : reading && nothingWritten && funnelState !== "exporting" ? (
          <>
            {notice ? <FlowNotice>{notice}</FlowNotice> : null}
            <StoryNotWritten progress={story} petName={petName} onRetry={onRetryStory} />
            <div className="mt-8 flex justify-center">
              <StartOverButton
                label="Start over with a different album"
                onConfirm={onStartOver}
              />
            </div>
          </>
        ) : holdingReady ? (
          // Shaped exactly like the branch below, so React keeps the same
          // screen on and only its words and pages change.
          <>
            {notice ? <FlowNotice>{notice}</FlowNotice> : null}
            <AssemblingBook
              petName={petName}
              chapters={chapters}
              photos={photoMap}
              writing={false}
              ready
              leadEmail={leadEmail}
              onEmail={onEmail}
              onStop={onStopStory}
            />
          </>
        ) : revealing || (reading && finishing) ? (
          <div className="animate-fade-up">
            {notice ? <FlowNotice>{notice}</FlowNotice> : null}
            {gaps}
            <BookReveal
              mode={showingOff ? "full" : "sheet"}
              revisit={revealPending === "revisit"}
              focusSheet={revealPending === "extended"}
              onOrder={onFinish}
              onBuyHardcover={orderFromReveal}
              prepareDraft={prepareDraft}
              onExtend={onExtend}
              onMakeChanges={closeReveal}
              unlocked={unlocked}
              onUnlock={onUnlock}
            />
          </div>
        ) : reading ? (
          <>
            {gaps}
            <BookStudio
              unlocked={unlocked}
              price={bookSpec(chapterCount).price}
              onUnlock={onUnlock}
              onRegenerate={onRegenerate}
              // Chosen for one page, they go on that page. Chosen for the
              // album at large, the owner is asked what they are for.
              onFiles={(files, target) => (target ? onFiles(files, target) : stageOrAdd(files))}
              processing={processing}
              onDownload={onDownload}
              onFinish={onFinish}
              downloading={downloading}
              notice={notice}
            />
            <div className="mt-8 flex justify-center pb-16 lg:pb-0">
              <StartOverButton
                label="Start over with a different album"
                onConfirm={onStartOver}
              />
            </div>
          </>
        ) : building && !processingError && funnelState !== "processing" ? (
          <>
            {notice ? <FlowNotice>{notice}</FlowNotice> : null}
            <AssemblingBook
              petName={petName}
              chapters={chapters}
              photos={photoMap}
              writing={funnelState === "ai_generating"}
              leadEmail={leadEmail}
              onEmail={onEmail}
              onStop={onStopStory}
            />
          </>
        ) : (
          <>
          {notice ? <FlowNotice>{notice}</FlowNotice> : null}
          <Waiting
            funnelState={funnelState}
            mediaCount={mediaCount}
            remaining={secondsRemaining(progress)}
            processed={progress.processed}
            total={progress.total}
            chaptersDone={chapters.filter((chapter) => chapter.aiStatus === "done").length}
            chapterCount={chapters.length}
            onOpenUpload={() => setUploadOpen(true)}
            onStartOver={onStartOver}
            onStopStory={onStopStory}
            hasMedia={mediaCount > 0}
            petName={petName}
            error={processingError}
          />
          </>
        )}
      </div>
      {staged && stagedCount > 0 ? (
        <AddPhotosChoice
          count={stagedCount}
          petName={petName}
          onAddToAlbum={() => settleStaged("album")}
          onRebuild={() => settleStaged("rebuild")}
          onCancel={() => settleStaged("cancel")}
        />
      ) : null}
    </section>
  );
}
/**
 * Everything between dropping the album and reading the book.
 *
 * Deliberately one screen with a changing line rather than a sequence of
 * steps: from the customer's side this is a single wait, and cutting it into
 * named stages only makes it feel longer than it is.
 */
/**
 * Something the customer needs to be told, on a screen with no book on it.
 *
 * The same words and the same look as the notice above the editor
 * (`BookStudio`), which until now was the only place one could appear.
 */
function FlowNotice({ children }: { children: ReactNode }) {
  return (
    <p
      role="alert"
      className="mx-auto mb-5 w-full max-w-3xl rounded-xl border border-periwinkle/30 bg-periwinkle-wash/40 px-4 py-3 text-sm text-periwinkle-deep"
    >
      {children}
    </p>
  );
}

function Waiting({
  funnelState,
  mediaCount,
  remaining,
  onStartOver,
  onStopStory,
  error,
  processed,
  total,
  chaptersDone,
  chapterCount,
  onOpenUpload,
  hasMedia,
  petName,
}: {
  funnelState: string;
  mediaCount: number;
  /** Seconds of reading left, once enough has been read to say. */
  remaining: number | null;
  onStartOver: () => void;
  onStopStory: () => void;
  /** Reading the album failed. */
  error: string | null;
  processed: number;
  total: number;
  chaptersDone: number;
  chapterCount: number;
  onOpenUpload: () => void;
  hasMedia: boolean;
  petName: string;
}) {
  const writing = funnelState === "ai_generating";
  const readingPhotos = funnelState === "processing";

  const name = petName.trim();
  const line = writing
    ? chapterCount > 0
      ? `Writing chapter ${Math.min(chaptersDone + 1, chapterCount)} of ${chapterCount}`
      : "Writing the chapters"
    : readingPhotos
      ? total > 0
        ? `Reading your photos, ${processed.toLocaleString()} of ${total.toLocaleString()}`
        : "Reading your photos"
      : name
        ? `Sorting ${name}\u2019s life into chapters`
        : "Sorting your album into chapters";

  // An album of four thousand is a few minutes of reading, and a bar creeping
  // across with no numbers on it is the same picture whether it has thirty in
  // it or four thousand. Measured from what has actually been read so far.
  const left = readingPhotos ? remaining : null;
  const under = left === null ? null : describeWait(left);

  const done = writing
    ? chapterCount > 0
      ? chaptersDone / chapterCount
      : 0
    : total > 0
      ? processed / total
      : 0;

  // Reading the album failed. This used to be a line of text printed under a
  // spinner that carried on turning at four percent forever, because the
  // failure left the funnel idle with photos already in, which no branch
  // below claims. A dead end with an explanation is still a dead end.
  if (error) {
    return (
      <div className="flex min-h-[55dvh] flex-col items-center justify-center gap-4 text-center">
        <h1 className="font-display text-2xl text-page-ink">
          Something went wrong reading your photos
        </h1>
        <p role="alert" className="max-w-sm text-sm leading-6 text-page-ink-soft">
          {error}
        </p>
        <div className="mt-1 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onOpenUpload}
            className="inline-flex min-h-12 items-center rounded-xl bg-periwinkle px-6 text-base font-semibold text-white shadow-lift hover:bg-periwinkle-deep"
          >
            Choose photos again
          </button>
          <StartOverButton label="Start over" onConfirm={onStartOver} />
        </div>
        {mediaCount > 0 ? (
          <p className="text-xs text-page-ink-faint">
            The {mediaCount} we did read are still here.
          </p>
        ) : null}
      </div>
    );
  }

  if (funnelState === "idle" && !hasMedia) {
    return (
      <div className="flex min-h-[55dvh] flex-col items-center justify-center gap-4 text-center">
        <h1 className="font-display text-2xl text-page-ink">
          {petName.trim()
            ? `Now ${petName.trim()}\u2019s photos`
            : "Start with their photos"}
        </h1>
        <p className="max-w-sm text-sm leading-6 text-page-ink-soft">
          Drop the album in. We write the whole book, chapters and cover,
          in a couple of minutes.
        </p>
        <button
          type="button"
          onClick={onOpenUpload}
          className="mt-1 inline-flex min-h-12 items-center rounded-xl bg-periwinkle px-6 text-base font-semibold text-white shadow-lift hover:bg-periwinkle-deep"
        >
          Choose photos
        </button>
      </div>
    );
  }

  return (
    <div className="flex min-h-[55dvh] flex-col items-center justify-center gap-5 text-center">
      <span
        className="size-10 animate-spin rounded-full border-[3px] border-periwinkle/25 border-t-periwinkle"
        aria-hidden
      />
      <div>
        <p role="status" className="font-display text-xl text-page-ink">
          {line}
        </p>
        <p className="mt-1.5 text-sm text-page-ink-soft">
          {writing
            ? "Every chapter comes from the photos you gave us. You can change all of it afterwards."
            : under
              ? `About ${under} left. This happens on your own device.`
              : "This happens on your own device."}
        </p>
        {writing ? (
          // A phone that locks its screen suspends the page, and the
          // chapters being written at that moment are lost with it. The
          // screen is asked to stay on where the browser allows it; this is
          // for the browsers that do not.
          <p className="mt-1 text-sm font-medium text-page-ink">
            Keep this screen open while we write.
          </p>
        ) : null}
      </div>

      {writing ? (
        <button
          type="button"
          onClick={onStopStory}
          className="text-xs text-page-ink-faint underline decoration-page-line underline-offset-4 hover:text-periwinkle-deep"
        >
          Stop and open what is written
        </button>
      ) : null}

      <div
        className="h-1.5 w-56 overflow-hidden rounded-full bg-page-line"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(done * 100)}
      >
        <span
          className="block h-full rounded-full bg-periwinkle transition-[width] duration-500"
          style={{ width: `${Math.max(4, Math.round(done * 100))}%` }}
        />
      </div>
    </div>
  );
}

/**
 * Starting over, asked twice.
 *
 * It deletes the album, the written chapters and every edit from this
 * browser, and it used to do that on one tap of a small link under the
 * editor. The second step says what will go and offers the way out first.
 */
function StartOverButton({
  label,
  onConfirm,
}: {
  label: string;
  onConfirm: () => void;
}) {
  const [asking, setAsking] = useState(false);

  if (!asking) {
    return (
      <button
        type="button"
        onClick={() => setAsking(true)}
        className="inline-flex min-h-11 items-center text-xs text-page-ink-faint underline decoration-page-line underline-offset-4 hover:text-periwinkle-deep"
      >
        {label}
      </button>
    );
  }

  return (
    <div
      role="alertdialog"
      aria-label="Start over"
      className="flex flex-col items-center gap-3 rounded-xl border border-page-line bg-white px-5 py-4 text-center"
    >
      <p className="max-w-xs text-sm leading-6 text-page-ink">
        This deletes this book and its photos from this browser. It cannot be
        undone.
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <button
          type="button"
          autoFocus
          onClick={() => setAsking(false)}
          className="inline-flex min-h-11 items-center rounded-xl bg-periwinkle px-5 text-sm font-semibold text-white hover:bg-periwinkle-deep"
        >
          Keep my book
        </button>
        <button
          type="button"
          onClick={() => {
            setAsking(false);
            onConfirm();
          }}
          className="inline-flex min-h-11 items-center rounded-xl border border-page-line bg-white px-5 text-sm font-semibold text-page-ink hover:border-periwinkle"
        >
          Delete and start over
        </button>
      </div>
    </div>
  );
}
