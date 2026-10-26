import { defineArt, type Paint, type Pen } from "@/lib/book/design/ornaments/art";
import { daisy, forgetMeNot, leaf, leafPath, sprig, wreath } from "@/lib/book/design/ornaments/garden";
import { scallop, starfish } from "@/lib/book/design/ornaments/sea";
import { artRandom, num, rotate, smoothPath, type Point } from "@/lib/book/design/paths";

/**
 * Everything that is not one theme's own: the stickers every theme sticks
 * on (a heart, the pet's polka-dot heart, a star, a sparkle), the season
 * sprigs, and the accents of the places a chapter can happen in that no
 * theme is built round — a city's geraniums, a lake's reeds, snow, the
 * desert, home. Drawn in role colours, so each one comes out in whichever
 * theme's palette the book is in.
 */

const f = num;

/* ------------------------------ stickers ------------------------------ */

const HEART = "M50 86 C18 63 6 44 17 27 C27 12 44 17 50 32 C56 17 73 12 83 27 C94 44 82 63 50 86Z";

export function heart(pen: Pen, color: Paint): void {
  pen.path(HEART, { fill: color });
  pen.path("M26 30 C30 25 36 24 40 27", { stroke: "#ffffff", sop: 0.55, width: 3.4, cap: "round" });
}

/**
 * The pet's own colour as a sticker: a polka-dot heart in the shade of their
 * collar or bandana, which turns up once or twice in every theme.
 */
export function petHeart(pen: Pen): void {
  pen.path("M50 88 C18 65 6 46 17 29 C27 14 44 19 50 34 C56 19 73 14 83 29 C94 46 82 65 50 88Z", { fill: "pet" });
  for (const [x, y] of [[30, 34], [46, 46], [62, 36], [74, 46], [38, 58], [56, 60], [50, 76], [28, 46], [66, 58]] as const) {
    pen.circle(x, y, 3.2, { fill: "#ffffff" });
  }
  pen.path("M26 30 C30 25 36 24 40 27", { stroke: "#ffffff", sop: 0.6, width: 3.4, cap: "round" });
}

export function star(pen: Pen, color: Paint): void {
  const points: Point[] = [];
  for (let i = 0; i < 10; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? 19 : 44;
    points.push([50 + Math.cos(a) * r, 52 + Math.sin(a) * r]);
  }
  pen.path(smoothPath(points, true, 0.25), { fill: color, stroke: color, width: 3, join: "round" });
}

export function sparkle(pen: Pen, color: Paint): void {
  pen.path("M50 6 C53 38 62 47 94 50 C62 53 53 62 50 94 C47 62 38 53 6 50 C38 47 47 38 50 6Z", { fill: color });
}

/** A hand-drawn swash to underline a title, in a 200 × 30 box. */
export function swash(pen: Pen, color: Paint): void {
  pen.path("M4 20 C40 8 120 6 196 14", { stroke: color, width: 4, cap: "round" });
  pen.path("M30 26 C80 18 140 18 176 22", { stroke: color, width: 2.4, cap: "round", sop: 0.7 });
}

/* ------------------------------ seasons ------------------------------ */

/** Spring: a twig of cherry blossom, 120 × 200, growing up and to the right. */
export function blossom(pen: Pen, seed = 2): void {
  const random = artRandom(seed);
  pen.path("M20 196 C30 150 52 120 70 80 C80 56 96 34 108 14", { stroke: "bark", width: 3.4, cap: "round" });
  pen.path("M58 106 C76 100 92 104 108 92", { stroke: "bark", width: 2.4, cap: "round" });
  const flower = (x: number, y: number, r: number) => {
    for (let i = 0; i < 5; i += 1) {
      const a = (i * 72 + random() * 12) * (Math.PI / 180);
      pen.ellipse(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.5, r * 0.42, { fill: "petalLight", op: 0.95, stroke: "petal", sop: 0.6, width: 1.4 }, (a * 180) / Math.PI);
    }
    pen.circle(x, y, r * 0.2, { fill: "petalDeep" });
  };
  flower(70, 80, 18);
  flower(104, 20, 15);
  flower(40, 140, 16);
  flower(108, 92, 13);
  flower(88, 50, 11);
  pen.at(62, 118, -60, () => pen.wash(leafPath(26, 12, 4), "leaf", { op: 0.8, edge: 0.4, edgeWidth: 1.4 }));
}

/** Summer: a sunflower with two leaves, 100 × 160. */
export function sunflower(pen: Pen): void {
  pen.path("M50 156 C48 120 52 90 50 60", { stroke: "leafDeep", width: 4, cap: "round" });
  pen.at(50, 120, -55, () => pen.wash(leafPath(40, 22, 3), "leaf", { op: 0.85, edge: 0.4 }));
  pen.at(50, 104, 60, () => pen.wash(leafPath(34, 18, 5), "leafLight", { op: 0.85, edge: 0.4 }));
  for (let i = 0; i < 18; i += 1) {
    pen.with(rotate(i * 20, 50, 50), () =>
      pen.path("M50 50 C44 36 46 16 50 8 C54 16 56 36 50 50Z", { fill: i % 2 ? "gold" : "center", stroke: "goldDeep", sop: 0.5, width: 1.2 }),
    );
  }
  pen.circle(50, 50, 13, { fill: "bark" });
  pen.circle(50, 50, 13, { stroke: "barkDeep", width: 2 });
}

/** Winter: holly leaves and berries, 120 × 100. */
export function holly(pen: Pen): void {
  const hollyLeaf = "M0 0 C8 -6 12 -14 14 -22 L20 -18 C22 -26 26 -32 32 -36 L34 -30 C40 -36 48 -38 56 -38 C50 -30 50 -22 54 -14 L46 -14 C46 -6 42 0 36 4 L32 -2 C26 4 18 6 10 6 L12 0Z";
  pen.at(60, 62, 200, () => pen.path(hollyLeaf, { fill: "leaf", stroke: "leafDeep", width: 1.8, join: "round" }));
  pen.at(56, 62, -20, () => pen.path(hollyLeaf, { fill: "leafDeep", stroke: "leafDeep", width: 1.8, join: "round" }), 0.9);
  for (const [x, y] of [[56, 60], [66, 66], [52, 70]] as const) {
    pen.circle(x, y, 7, { fill: "berry" });
    pen.circle(x - 2, y - 2.4, 2, { fill: "#ffffff", op: 0.7 });
  }
}

/** A snowflake, in a 100 box. */
export function snowflake(pen: Pen, color: Paint): void {
  for (let i = 0; i < 6; i += 1) {
    pen.with(rotate(i * 60, 50, 50), () => {
      pen.path("M50 50 L50 8", { stroke: color, width: 3.4, cap: "round" });
      pen.path("M50 22 L40 14 M50 22 L60 14 M50 34 L42 28 M50 34 L58 28", { stroke: color, width: 2.6, cap: "round" });
    });
  }
  pen.circle(50, 50, 4, { fill: color });
}

/* ------------------------------ places ------------------------------ */

/** A city's window-box geraniums, 140 × 120. */
export function geraniums(pen: Pen, seed = 5): void {
  const random = artRandom(seed);
  for (const [x, y, a] of [[36, 92, -50], [104, 92, 50], [70, 96, 0], [52, 100, -20], [88, 100, 24]] as const) {
    pen.at(x, y, a, () => {
      pen.path("M0 0 C-12 -6 -20 -18 -14 -30 C-6 -36 6 -34 12 -26 C18 -16 12 -4 0 0Z", { fill: "leaf", op: 0.9, stroke: "leafDeep", sop: 0.5, width: 1.6 });
      pen.path("M0 -4 C-4 -14 -2 -22 2 -28", { stroke: "leafDeep", sop: 0.5, width: 1.4 });
    });
  }
  const cluster = (cx: number, cy: number, r: number) => {
    for (let i = 0; i < 9; i += 1) {
      const a = random() * Math.PI * 2;
      const d = random() * r * 0.75;
      const x = cx + Math.cos(a) * d;
      const y = cy + Math.sin(a) * d;
      for (let p = 0; p < 5; p += 1) {
        const pa = (p * 72 + i * 13) * (Math.PI / 180);
        pen.circle(x + Math.cos(pa) * r * 0.16, y + Math.sin(pa) * r * 0.16, r * 0.15, { fill: p % 2 ? "petal" : "petalDeep", op: 0.92 });
      }
      pen.circle(x, y, r * 0.06, { fill: "center" });
    }
  };
  cluster(46, 44, 30);
  cluster(92, 38, 26);
  pen.path("M10 104 H130 L122 120 H18Z", { fill: "autumn", stroke: "autumnDeep", width: 2, join: "round" });
}

/** A lake's reeds and a lily pad, 140 × 200. */
export function reeds(pen: Pen, seed = 3): void {
  const random = artRandom(seed);
  for (let i = 0; i < 7; i += 1) {
    const x = 30 + i * 14 + random() * 6;
    const h = 120 + random() * 60;
    const lean = (random() - 0.5) * 30;
    pen.path(`M${f(x)} 196 C${f(x)} ${f(196 - h * 0.5)} ${f(x + lean * 0.5)} ${f(196 - h * 0.8)} ${f(x + lean)} ${f(196 - h)}`, {
      stroke: i % 2 ? "leaf" : "leafDeep",
      width: 3,
      cap: "round",
    });
    if (i % 2 === 0) {
      const tx = x + lean * 0.86;
      const ty = 196 - h * 0.82;
      pen.ellipse(tx, ty, 4.5, 16, { fill: "bark" }, lean * 0.6);
    }
  }
  pen.path("M20 186 C20 172 60 168 84 176 L70 184 Z M84 176 C100 182 98 196 60 198 C34 198 20 194 20 186Z", { fill: "leafLight", stroke: "leafDeep", width: 1.6, op: 0.95 });
  pen.circle(98, 184, 9, { fill: "petalLight", stroke: "petal", width: 1.4 });
  pen.circle(98, 184, 3, { fill: "center" });
}

/** The desert: a small saguaro and a sun, 120 × 150. */
export function cactus(pen: Pen): void {
  pen.circle(92, 30, 18, { fill: "sun", op: 0.9 });
  pen.path("M50 146 L50 40 C50 26 70 26 70 40 L70 146Z", { fill: "leaf", stroke: "leafDeep", width: 2 });
  pen.path("M50 96 L36 96 C28 96 26 90 26 84 L26 60 C26 52 36 52 36 60 L36 84 L50 84Z", { fill: "leaf", stroke: "leafDeep", width: 2 });
  pen.path("M70 80 L82 80 L82 62 C82 54 92 54 92 62 L92 86 C92 92 88 94 82 94 L70 94Z", { fill: "leaf", stroke: "leafDeep", width: 2 });
  pen.path("M56 50 V140 M64 50 V140", { stroke: "leafDeep", sop: 0.45, width: 1.4 });
  pen.path("M20 146 H110", { stroke: "sand", width: 4, cap: "round" });
}

/** Home: a heart and two sprigs, 140 × 120. */
export function heartSprig(pen: Pen): void {
  sprig(pen, 40, 116, 100, -30, 6, "leafLight");
  sprig(pen, 100, 116, 96, 30, 7, "leaf");
  pen.at(70, 56, 0, () => heart(pen, "petal"), 0.5);
}

/** A tiny paw, kept rare. */
export function paw(pen: Pen, color: Paint): void {
  pen.ellipse(50, 65, 19, 16, { fill: color });
  pen.ellipse(26, 43, 7, 9, { fill: color }, -15);
  pen.ellipse(41, 28, 7, 9.5, { fill: color }, -5);
  pen.ellipse(59, 28, 7, 9.5, { fill: color }, 5);
  pen.ellipse(74, 43, 7, 9, { fill: color }, 15);
}

/** A map pin, for a quiet place line, in a 20 × 26 box. */
export function pin(pen: Pen, color: Paint): void {
  pen.path("M10 25 C4 17 1 13 1 9 A9 9 0 0 1 19 9 C19 13 16 17 10 25Z", { stroke: color, width: 2 });
  pen.circle(10, 9, 3, { fill: color });
}

/** A trail's elevation, drawn as a line with a flag at the high point, 470 × 120. */
export function elevation(pen: Pen): void {
  pen.path("M0 100 L60 80 L110 88 L170 50 L220 62 L280 18 L330 40 L380 30 L470 70", {
    stroke: "mossDeep",
    width: 3.4,
    join: "round",
    cap: "round",
  });
  pen.circle(280, 18, 7, { fill: "autumn" });
  pen.path("M0 112 H470", { stroke: "leafLight", width: 2.4, cap: "round", dash: [2, 8] });
}

/** Sea level: a line of waves, 470 × 80. */
export function seaLevel(pen: Pen): void {
  pen.path("M0 50 q30 -26 60 0 t60 0 t60 0 t60 0 t60 0 t60 0 t60 0 t60 0", { stroke: "seaDeep", width: 3.4, cap: "round" });
}

/** A curly arrow, in a 100 box. */
export function arrow(pen: Pen, color: Paint): void {
  pen.path("M8 70 C30 20 60 90 88 34", { stroke: color, width: 3, cap: "round" });
  pen.path("M72 30 L89 33 L84 50", { stroke: color, width: 3, cap: "round", join: "round" });
}

export const EXTRAS = {
  heart: defineArt("heart", 100, 100, (pen) => heart(pen, "petal")),
  heartAccent: defineArt("heart-accent", 100, 100, (pen) => heart(pen, "accent")),
  petHeart: defineArt("pet-heart", 100, 100, (pen) => petHeart(pen)),
  star: defineArt("star", 100, 100, (pen) => star(pen, "center")),
  sparkle: defineArt("sparkle", 100, 100, (pen) => sparkle(pen, "center")),
  sparkleLilac: defineArt("sparkle-lilac", 100, 100, (pen) => sparkle(pen, "lilac")),
  swash: defineArt("swash", 200, 30, (pen) => swash(pen, "leafLight")),
  blossom: defineArt("blossom", 120, 200, (pen) => blossom(pen)),
  sunflower: defineArt("sunflower", 100, 160, (pen) => sunflower(pen)),
  holly: defineArt("holly", 120, 100, (pen) => holly(pen)),
  snowflake: defineArt("snowflake", 100, 100, (pen) => snowflake(pen, "sky")),
  snowflakeInk: defineArt("snowflake-ink", 100, 100, (pen) => snowflake(pen, "seaDeep")),
  geraniums: defineArt("geraniums", 140, 120, (pen) => geraniums(pen)),
  reeds: defineArt("reeds", 140, 200, (pen) => reeds(pen)),
  cactus: defineArt("cactus", 120, 150, (pen) => cactus(pen)),
  heartSprig: defineArt("heart-sprig", 140, 120, (pen) => heartSprig(pen)),
  paw: defineArt("paw", 100, 100, (pen) => paw(pen, "accent")),
  pin: defineArt("pin", 20, 26, (pen) => pin(pen, "accent")),
  elevation: defineArt("elevation", 470, 120, (pen) => elevation(pen)),
  seaLevel: defineArt("sea-level", 470, 80, (pen) => seaLevel(pen)),
  arrow: defineArt("arrow", 100, 100, (pen) => arrow(pen, "accent")),
  /** A garden wreath that has been to the beach: shells and a starfish among the flowers. */
  wreathShells: defineArt("wreath-shells", 600, 600, (pen) =>
    wreath(pen, 300, 300, 252, 7, { gap: [22, 70] }, (x, y, a) => {
      if (a % 2 === 0) pen.at(x - 34, y - 34, a - 90, () => scallop(pen, "petalLight", "petal", "petalDeep"), 0.7);
      else pen.at(x - 28, y - 28, a, () => starfish(pen, "petal"), 0.56);
    }),
  ),
  /** Daisies and forget-me-nots tied in a little posy, for small corners. */
  posy: defineArt("posy", 120, 120, (pen) => {
    leaf(pen, 60, 110, 50, 20, -40, "leafLight", 3);
    leaf(pen, 60, 110, 46, 18, 35, "leaf", 4);
    daisy(pen, 46, 52, 26, 8, { tilt: 12 });
    daisy(pen, 80, 64, 20, 9, { tilt: -18 });
    forgetMeNot(pen, 70, 36, 11, 5);
    forgetMeNot(pen, 34, 78, 9, 6);
  }),
};
