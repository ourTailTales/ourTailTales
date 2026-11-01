import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { ImageResponse } from "next/og";

import { brand } from "@/lib/brand";

/**
 * The picture a link to the site shows when it is shared: a real cover (the
 * Garden Party book about Biscuit) beside the wordmark and the promise, on
 * the site's cream paper in its own faces. Built once, at build time; every
 * page under this one uses it unless it has its own.
 */

export const alt =
  "ourTailTales: a pet memory book made from your photos. The cover of a Garden Party book about a golden dog named Biscuit.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Each path written out in full, so the build traces these four files and
// not the whole project.
const [merienda, cormorantItalic, inter, cover] = await Promise.all([
  readFile(join(process.cwd(), "public/fonts/Merienda-Bold.ttf")),
  readFile(join(process.cwd(), "public/fonts/CormorantGaramond-MediumItalic.ttf")),
  readFile(join(process.cwd(), "public/fonts/Inter-Regular.ttf")),
  // A JPEG copy of the Garden Party cover: the image renderer cannot draw WebP.
  readFile(join(process.cwd(), "public/marketing/book/garden-cover-share.jpg")),
]);
const coverSrc = `data:image/jpeg;base64,${cover.toString("base64")}`;

const { colors } = brand;

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          backgroundColor: colors.cream,
          fontFamily: "Inter",
          color: colors.ink,
        }}
      >
        {/* Soft washes, as on the site. */}
        <div
          style={{
            position: "absolute",
            right: -160,
            top: -200,
            width: 760,
            height: 760,
            borderRadius: 9999,
            backgroundColor: "rgba(244,199,195,0.45)",
          }}
        />
        <div
          style={{
            position: "absolute",
            left: -220,
            bottom: -260,
            width: 640,
            height: 640,
            borderRadius: 9999,
            backgroundColor: "rgba(180,200,166,0.3)",
          }}
        />

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            width: 640,
            paddingLeft: 80,
            paddingRight: 24,
          }}
        >
          <div style={{ display: "flex", fontFamily: "Merienda", fontSize: 44, color: colors.periwinkle }}>
            {brand.name}
          </div>
          <div style={{ display: "flex", fontFamily: "Cormorant", fontStyle: "italic", fontSize: 34, color: colors.inkSoft, marginTop: 4 }}>
            {brand.line}
          </div>
          <div
            style={{
              display: "flex",
              fontFamily: "Merienda",
              fontSize: 54,
              lineHeight: 1.18,
              marginTop: 40,
              color: colors.ink,
            }}
          >
            A pet memory book made from your photos
          </div>
          <div style={{ display: "flex", fontSize: 26, color: colors.inkSoft, marginTop: 28 }}>
            Hardcover, 8.5 × 8.5 in. Free preview first.
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", flex: 1, paddingRight: 40 }}>
          <div
            style={{
              display: "flex",
              padding: 14,
              backgroundColor: colors.white,
              borderRadius: 6,
              transform: "rotate(3deg)",
              boxShadow: "0 24px 48px rgba(59,42,49,0.28)",
            }}
          >
            <img src={coverSrc} width={430} height={430} alt="" style={{ borderRadius: 2 }} />
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Merienda", data: merienda, style: "normal", weight: 700 },
        { name: "Cormorant", data: cormorantItalic, style: "italic", weight: 500 },
        { name: "Inter", data: inter, style: "normal", weight: 400 },
      ],
    },
  );
}
