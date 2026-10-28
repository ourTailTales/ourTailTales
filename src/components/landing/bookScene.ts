/**
 * The landing book (`ScrollBook`) as a real 3D model, in WebGL (three.js):
 * boards and spine and a block of pages with thickness, leaves that bend,
 * keepsakes that fly in and land on its pages, and the light that pours out
 * of it. Where every part is comes from `bookModel`; this only builds the
 * meshes and puts them there.
 *
 * Loaded only when the section is close (a dynamic import), never on the
 * server, and drawn only when something has changed.
 */

import {
  AdditiveBlending,
  AmbientLight,
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  ClampToEdgeWrapping,
  Color,
  DirectionalLight,
  DoubleSide,
  Euler,
  ExtrudeGeometry,
  FrontSide,
  Group,
  HemisphereLight,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NoToneMapping,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Points,
  Quaternion,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  Shape,
  ShapeGeometry,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
  type Texture,
} from "three";

import {
  BOARD_SIZE,
  bookPose,
  DIM,
  HALF_TILT,
  layers,
  LEAF_SEGMENTS,
  shutMiddle,
  spineCurves,
  type BookPose,
} from "@/components/landing/bookModel";
import { COLORS, drawEdge, drawFace, drawFlyer, drawGlow, drawRing, type FaceName, type FlyerLook } from "@/components/landing/bookTextures";

const RAD = Math.PI / 180;

/** A keepsake that flies in: where from (a share of the stage from its middle), where it lands (a share of the open book from its middle). */
export type FlyerSpec = {
  look: FlyerLook;
  from: readonly [number, number];
  to: readonly [number, number];
  lift: number;
  spin: readonly [number, number];
  tumble: number;
};

/** Where a keepsake is along its flight (0 to 1, eased `e`) and its ring of light as it lands (0 to 1). */
export type Flight = { t: number; e: number; ring: number; grow: number };

/** The stage, measured: its size, the middle of the book's box in it, the book's width, and the perspective (all px). */
export type Layout = {
  stageW: number;
  stageH: number;
  boxX: number;
  boxY: number;
  bookW: number;
  perspective: number;
};

export type Frame = {
  /** The book's position, in spreads (`TurnEngine`'s: 0 shut, 1 the title spread, on to the back cover). */
  x: number;
  /** How far the printed cover has been uncovered (0 to 1). */
  reveal: number;
  /** How the book is held (degrees, as CSS would turn it: `rotateZ(roll) rotateX(pitch) rotateY(yaw)`). */
  pitch: number;
  yaw: number;
  roll: number;
  /** The lens: the book's box moved (px) and scaled about its middle, after the perspective. */
  lensX: number;
  lensY: number;
  lensScale: number;
  /** The light pouring out of the open book (0 to 1). */
  glow: number;
  flights: readonly Flight[];
  /** For the sparkles' own motion, in ms. */
  time: number;
};

export type BookScene = {
  /** Resolves once every face is drawn and on the GPU. */
  ready: Promise<void>;
  layout(layout: Layout): void;
  /** Draws the frame; true if it should be drawn again next frame anyway (the sparkles are moving). */
  frame(frame: Frame): boolean;
  dispose(): void;
  /** For tests and debugging: the parts, by name. */
  parts: Record<string, Object3D>;
};

/** The paper leaves' faces: the front (lying on the right) and the back (once turned onto the left). */
const LEAF_FACES: readonly (readonly [FaceName, FaceName])[] = [
  ["peek-title", "peek-opener"],
  ["peek-photos", "peek-mornings"],
  ["peek-favorites", "peek-yours"],
];
/** How far apart the lines of the leaves' edges are drawn: a tile of the edge texture, in page widths. */
const EDGE_TILE = 0.012;
/** How far off the page a keepsake lies once landed. */
const ON_PAGE = 0.0025;
/** How wide a page was drawn when the keepsakes were sized, in px: on a wide screen they keep that share of a page. */
const WIDE_PAGE_PX = 440;

/** WebGL2 is there to draw with (three.js needs it). */
export function canDraw(): boolean {
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2"));
  } catch {
    return false;
  }
}

function boardShape(): Shape {
  const w = BOARD_SIZE.width;
  const h = BOARD_SIZE.height / 2;
  const r = 0.028;
  const s = new Shape();
  s.moveTo(0, -h);
  s.lineTo(w - r, -h);
  s.quadraticCurveTo(w, -h, w, -h + r);
  s.lineTo(w, h - r);
  s.quadraticCurveTo(w, h, w - r, h);
  s.lineTo(0, h);
  s.lineTo(0, -h);
  return s;
}

/** A board's face: its outline, with the picture across it (`mirror`: seen from behind, so the picture runs the other way). */
function faceGeometry(shape: Shape, mirror: boolean): ShapeGeometry {
  const geo = new ShapeGeometry(shape, 6);
  const pos = geo.getAttribute("position");
  const uv = geo.getAttribute("uv");
  for (let i = 0; i < pos.count; i += 1) {
    const u = pos.getX(i) / BOARD_SIZE.width;
    uv.setXY(i, mirror ? 1 - u : u, (pos.getY(i) + BOARD_SIZE.height / 2) / BOARD_SIZE.height);
  }
  uv.needsUpdate = true;
  return geo;
}

/** A leaf: a strip of `LEAF_SEGMENTS` quads, gutter to edge, bent each frame. */
function leafGeometry(): BufferGeometry {
  const n = LEAF_SEGMENTS;
  const geo = new BufferGeometry();
  const positions = new Float32Array((n + 1) * 2 * 3);
  const uvs = new Float32Array((n + 1) * 2 * 2);
  const index: number[] = [];
  for (let j = 0; j <= n; j += 1) {
    uvs.set([j / n, 0, j / n, 1], j * 4);
    if (j < n) {
      const a = 2 * j;
      index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  geo.setAttribute("position", new BufferAttribute(positions, 3));
  geo.setAttribute("uv", new BufferAttribute(uvs, 2));
  geo.setIndex(index);
  return geo;
}

/** The spine: its outside and inside across, the board's height, and its head and foot closing them. */
function spineGeometry(n: number): BufferGeometry {
  const geo = new BufferGeometry();
  // Per column: outer foot, outer head, inner foot, inner head.
  geo.setAttribute("position", new BufferAttribute(new Float32Array((n + 1) * 4 * 3), 3));
  const index: number[] = [];
  for (let i = 0; i < n; i += 1) {
    const a = i * 4;
    const b = (i + 1) * 4;
    index.push(a, b, a + 1, a + 1, b, b + 1); // outside
    index.push(a + 2, a + 3, b + 2, a + 3, b + 3, b + 2); // inside
    index.push(a + 1, b + 1, a + 3, a + 3, b + 1, b + 3); // head
    index.push(a, a + 2, b, a + 2, b + 2, b); // foot
  }
  geo.setIndex(index);
  return geo;
}

function texture(canvas: HTMLCanvasElement, anisotropy: number): CanvasTexture {
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = anisotropy;
  return t;
}

export function createBookScene(
  canvas: HTMLCanvasElement,
  options: { count: number; narrow: boolean; flyers: readonly FlyerSpec[] },
): BookScene {
  const { count, narrow, flyers } = options;
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NoToneMapping;
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.1, 100);
  const owned: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(thing: T): T => {
    owned.push(thing);
    return thing;
  };

  // The light: from the upper left and in front, soft all round, warm from below.
  scene.add(new HemisphereLight(0xfff8f0, 0xe9c9cc, 2.1));
  scene.add(new AmbientLight(0xffffff, 0.35));
  const key = new DirectionalLight(0xffffff, 1.5);
  key.position.set(-2.2, 3, 4);
  scene.add(key);
  const rim = new DirectionalLight(0xffe7d0, 0.45);
  rim.position.set(3, -1, -2);
  scene.add(rim);

  /* ------------------------------- the book ------------------------------- */

  const pose = new Group(); // turned round the shut book's middle
  const offset = new Group();
  const book = new Group(); // the book's frame: the gutter at its origin
  const base = new Group(); // the frame of a leaf lying on the right
  base.rotation.y = -HALF_TILT * RAD;
  scene.add(pose);
  pose.add(offset);
  offset.add(book);
  book.add(base);
  const pivot = shutMiddle(count);
  pose.position.set(...pivot);
  offset.position.set(-pivot[0], -pivot[1], -pivot[2]);

  const right = new Group();
  const left = new Group();
  base.add(right, left);

  const invisible = own(new MeshBasicMaterial({ visible: false }));
  const clothEdge = own(
    new MeshStandardMaterial({ color: new Color(COLORS.rose).lerp(new Color("#46081f"), 0.22), roughness: 0.85 }),
  );
  const spineCloth = own(new MeshStandardMaterial({ color: COLORS.rose, roughness: 0.8, side: DoubleSide }));
  const paperFallback = new Color("#fbf8f3");

  const shape = boardShape();
  const boardBody = own(new ExtrudeGeometry(shape, { depth: DIM.board, bevelEnabled: false, curveSegments: 6 }));
  const faceFront = own(faceGeometry(shape, false));
  const faceMirror = own(faceGeometry(shape, true));

  const paper = (side: typeof FrontSide | typeof BackSide): MeshStandardMaterial =>
    own(new MeshStandardMaterial({ color: paperFallback, roughness: 0.92, metalness: 0, side }));

  // The back board, under the right half: its inside up (the back endpaper), its outside down.
  const backBoard = new Group();
  backBoard.add(new Mesh(boardBody, [invisible, clothEdge]));
  const backInsideMat = paper(FrontSide);
  const backOutsideMat = paper(BackSide);
  const backInside = new Mesh(faceFront, backInsideMat);
  const backOutside = new Mesh(faceMirror, backOutsideMat);
  backBoard.add(backInside, backOutside);
  right.add(backBoard);

  // The front board, on the left half: its outside (the cover) away from the pages.
  const frontBoard = new Group();
  frontBoard.add(new Mesh(boardBody, [invisible, clothEdge]));
  const coverMat = paper(FrontSide);
  const frontInsideMat = paper(BackSide);
  const cover = new Mesh(faceFront, coverMat);
  const frontInside = new Mesh(faceMirror, frontInsideMat);
  frontBoard.add(cover, frontInside);
  left.add(frontBoard);

  // The cover becoming the printed one: the plain cloth wiped away from the spine by a wave of light.
  const revealUniform = { value: 0 };
  const printedUniform: { value: Texture | null } = { value: null };
  coverMat.onBeforeCompile = (shader) => {
    shader.uniforms.uReveal = revealUniform;
    shader.uniforms.uPrinted = printedUniform;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uReveal;\nuniform sampler2D uPrinted;")
      .replace(
        "#include <map_fragment>",
        `float revealGlow = 0.0;
#ifdef USE_MAP
        float across = vMapUv.x + (vMapUv.y - 0.5) * 0.22;
        float front = uReveal * 1.6 - 0.3;
        float printed = 1.0 - smoothstep(front - 0.015, front + 0.015, across);
        diffuseColor *= mix(texture2D(map, vMapUv), texture2D(uPrinted, vMapUv), printed);
        revealGlow = exp(-pow((across - front) / 0.11, 2.0)) * sin(3.14159 * clamp(uReveal, 0.0, 1.0));
#endif`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.8, 0.42) * revealGlow * 1.25;",
      );
  };
  coverMat.customProgramCacheKey = () => "book-cover-reveal";

  // The block of pages under each half: its edges only (the leaves lie on top, the board under).
  const edgeCanvas = drawEdge(false);
  const edgeAcross = drawEdge(true);
  const block = (side: "right" | "left") => {
    const geo = own(new BoxGeometry(1, 1, 1));
    geo.translate(0.5, 0, side === "right" ? -0.5 : 0.5);
    const fore = texture(edgeCanvas, anisotropy);
    fore.wrapS = RepeatWrapping;
    const head = texture(edgeAcross, anisotropy);
    head.wrapT = RepeatWrapping;
    own(fore);
    own(head);
    const foreMat = own(new MeshStandardMaterial({ map: fore, roughness: 0.95 }));
    const headMat = own(new MeshStandardMaterial({ map: head, roughness: 0.95 }));
    const gutterMat = own(new MeshStandardMaterial({ color: "#efe6da", roughness: 0.95 }));
    const mesh = new Mesh(geo, [foreMat, gutterMat, headMat, headMat, invisible, invisible]);
    return { mesh, fore, head };
  };
  const rightBlock = block("right");
  const leftBlock = block("left");
  right.add(rightBlock.mesh);
  left.add(leftBlock.mesh);

  // The spine.
  const SPINE_N = 14;
  const spineGeo = own(spineGeometry(SPINE_N));
  const spine = new Mesh(spineGeo, spineCloth);
  book.add(spine);

  // The paper leaves.
  const leaves = LEAF_FACES.map(() => {
    const geo = own(leafGeometry());
    const front = new Mesh(geo, paper(FrontSide));
    const back = new Mesh(geo, paper(BackSide));
    const group = new Group();
    group.add(front, back);
    base.add(group);
    return { geo, group, front, back, key: "" };
  });

  /* ------------------------------ the light ------------------------------ */

  // Warm light from inside the open book, as it pours out.
  const inner = new PointLight(0xffc56b, 0, 3, 1.4);
  inner.position.set(0, 0, 0.45);
  book.add(inner);

  // Sparkles rising out of the pages.
  const SPARKS = narrow ? 34 : 70;
  const seeds = new Float32Array(SPARKS * 4);
  for (let i = 0; i < SPARKS * 4; i += 1) {
    const v = Math.sin((i + 1) * 127.1 + 311.7) * 43758.5453;
    seeds[i] = v - Math.floor(v);
  }
  const sparkGeo = own(new BufferGeometry());
  sparkGeo.setAttribute("position", new BufferAttribute(new Float32Array(SPARKS * 3), 3));
  sparkGeo.setAttribute("aSeed", new BufferAttribute(seeds, 4));
  const sparkTexture = own(texture(drawGlow(true), 1));
  const sparkMat = own(
    new ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 }, uSize: { value: narrow ? 0.05 : 0.04 }, uPx: { value: 1 }, uMap: { value: sparkTexture } },
      vertexShader: `
        uniform float uTime; uniform float uSize; uniform float uPx;
        attribute vec4 aSeed;
        varying float vAlpha; varying float vTint;
        void main() {
          float life = fract(uTime * 0.00022 * (0.6 + aSeed.w) + aSeed.z);
          vec3 p = vec3((aSeed.x - 0.5) * 1.6, (aSeed.y - 0.5) * 0.85, 0.02);
          p.z += life * 0.85;
          p.x += sin(life * 6.0 + aSeed.w * 10.0) * 0.06;
          p.y += life * 0.12;
          vAlpha = smoothstep(0.0, 0.18, life) * (1.0 - smoothstep(0.55, 1.0, life));
          vTint = aSeed.y;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = uSize * (0.45 + aSeed.w) * uPx / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform sampler2D uMap; uniform float uOpacity;
        varying float vAlpha; varying float vTint;
        void main() {
          vec4 c = texture2D(uMap, gl_PointCoord);
          vec3 tint = mix(vec3(1.0, 0.84, 0.42), vec3(1.0, 0.97, 0.86), vTint);
          gl_FragColor = vec4(c.rgb * tint, c.a * vAlpha * uOpacity);
        }`,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    }),
  );
  const sparks = new Points(sparkGeo, sparkMat);
  sparks.frustumCulled = false;
  sparks.renderOrder = 3;
  book.add(sparks);

  /* --------------------------- the flying things --------------------------- */

  const unit = new PlaneGeometry(1, 1);
  own(unit);
  const ringTexture = own(texture(drawRing(), 1));
  const flying = flyers.map((spec) => {
    const mat = own(new MeshStandardMaterial({ transparent: true, roughness: 0.75, side: DoubleSide, depthWrite: false, alphaTest: 0.02 }));
    const mesh = new Mesh(unit, mat);
    mesh.renderOrder = 2;
    mesh.visible = false;
    scene.add(mesh);
    const ringMat = own(new MeshBasicMaterial({ map: ringTexture, transparent: true, depthWrite: false, blending: AdditiveBlending, opacity: 0 }));
    const ring = new Mesh(unit, ringMat);
    ring.renderOrder = 3;
    ring.visible = false;
    // Where it lands: on the page of whichever half it lands on, just off the paper, the right way up.
    const anchor = new Object3D();
    const bx = spec.to[0] * 1.64;
    const by = -spec.to[1] * 0.86;
    if (bx >= 0) {
      anchor.position.set(bx, by, ON_PAGE);
      right.add(anchor);
    } else {
      anchor.position.set(-bx, by, -ON_PAGE);
      anchor.rotation.y = Math.PI;
      left.add(anchor);
    }
    anchor.add(ring);
    ring.position.z = 0.0015;
    return { spec, mesh, mat, ring, ringMat, anchor, size: [1, 1] as [number, number] };
  });

  /* ------------------------------ the faces ------------------------------ */

  const size = narrow ? 768 : 1024;
  const flyerScale = narrow ? 1.6 : 2;
  const ready = (async () => {
    const names: FaceName[] = [
      "cover-plain",
      "cover-printed",
      "front-inside",
      "back-inside",
      "back-outside",
      ...LEAF_FACES.flat(),
    ];
    const drawn = await Promise.all(names.map((name) => drawFace(name, size)));
    const faces = new Map<FaceName, CanvasTexture>();
    names.forEach((name, i) => faces.set(name, own(texture(drawn[i]!, anisotropy))));
    const put = (mat: MeshStandardMaterial, name: FaceName, mirror = false): void => {
      let map = faces.get(name)!;
      if (mirror) {
        map = own(map.clone());
        map.wrapS = ClampToEdgeWrapping;
        map.repeat.x = -1;
        map.offset.x = 1;
      }
      mat.map = map;
      mat.color.set(0xffffff);
      mat.needsUpdate = true;
    };
    put(coverMat, "cover-plain");
    printedUniform.value = faces.get("cover-printed")!;
    put(frontInsideMat, "front-inside");
    put(backInsideMat, "back-inside");
    put(backOutsideMat, "back-outside");
    leaves.forEach((leaf, i) => {
      const [front, back] = LEAF_FACES[i]!;
      put(leaf.front.material as MeshStandardMaterial, front);
      put(leaf.back.material as MeshStandardMaterial, back, true);
    });
    const looks = await Promise.all(flying.map((f) => drawFlyer(f.spec.look, flyerScale)));
    flying.forEach((f, i) => {
      const look = looks[i]!;
      f.mat.map = own(texture(look.canvas, anisotropy));
      f.mat.needsUpdate = true;
      // Lands at a little over half its size in the air (as the flat book's did), in page widths.
      const k = (narrow ? 0.66 : 1) * 0.55;
      f.size = [look.width * k, look.height * k];
    });
    // Everything up to the GPU now, not on the frame it first shows.
    for (const t of faces.values()) renderer.initTexture(t);
    renderer.compile(scene, camera);
  })();

  /* ------------------------------ each frame ------------------------------ */

  let layoutNow: Layout | null = null;
  let unitPx = 1;
  let lastX = 0;
  let lean = 1;
  const lens = new Matrix4();
  const tmpA = new Vector3();
  const tmpB = new Vector3();
  const tmpC = new Vector3();
  const qFree = new Quaternion();
  const qLand = new Quaternion();
  const qSpin = new Quaternion();
  const zAxis = new Vector3(0, 0, 1);
  const euler = new Euler();

  const layout = (next: Layout): void => {
    layoutNow = next;
    renderer.setSize(next.stageW, next.stageH, false);
    unitPx = next.bookW / 2;
    camera.aspect = next.stageW / next.stageH;
    camera.fov = (2 * Math.atan(next.stageH / 2 / next.perspective)) / RAD;
    camera.position.set(0, 0, next.perspective / unitPx);
    camera.near = 0.05;
    camera.far = 60;
  };

  const placeLeaf = (leaf: (typeof leaves)[number], angles: readonly number[], lift: number): void => {
    const pos = leaf.geo.getAttribute("position") as BufferAttribute;
    const n = angles.length;
    const step = DIM.page / n;
    let x = 0;
    let z = 0;
    const h = DIM.page / 2;
    for (let j = 0; j <= n; j += 1) {
      // Lifted along the normal at this point (the mean of the segments either side).
      const a0 = angles[Math.max(0, j - 1)]! * RAD;
      const a1 = angles[Math.min(n - 1, j)]! * RAD;
      const a = (a0 + a1) / 2;
      const px = x - lift * Math.sin(a);
      const pz = z + lift * Math.cos(a);
      pos.setXYZ(2 * j, px, -h, pz);
      pos.setXYZ(2 * j + 1, px, h, pz);
      if (j < n) {
        const s = angles[j]! * RAD;
        x += step * Math.cos(s);
        z += step * Math.sin(s);
      }
    }
    pos.needsUpdate = true;
    leaf.geo.computeVertexNormals();
    leaf.geo.computeBoundingSphere();
  };

  const placeBook = (state: BookPose): void => {
    book.position.x = state.shift;
    right.rotation.y = -state.right * RAD;
    left.rotation.y = -state.left * RAD;
    const lay = layers(state);
    backBoard.position.z = lay.right.boardOutside;
    backInside.position.z = DIM.board + 0.0005;
    backOutside.position.z = -0.0005;
    frontBoard.position.z = lay.left.boardInside;
    cover.position.z = DIM.board + 0.0005;
    frontInside.position.z = -0.0005;
    const sizeBlock = (b: typeof rightBlock, top: number, thick: number): void => {
      b.mesh.visible = thick > 1e-4;
      b.mesh.position.z = top;
      b.mesh.scale.z = Math.max(thick, 1e-4);
      b.fore.repeat.x = Math.max(thick, 1e-4) / EDGE_TILE;
      b.head.repeat.y = Math.max(thick, 1e-4) / EDGE_TILE;
    };
    sizeBlock(rightBlock, lay.right.blockTop, state.rightBlock);
    sizeBlock(leftBlock, lay.left.blockTop, state.leftBlock);

    state.leaves.forEach((pose, i) => {
      const leaf = leaves[i];
      if (!leaf) return;
      leaf.group.visible = pose.shown;
      if (!pose.shown) return;
      const key = `${pose.lift}|${pose.angles.map((a) => a.toFixed(3)).join(",")}`;
      if (key !== leaf.key) {
        leaf.key = key;
        placeLeaf(leaf, pose.angles, pose.lift);
      }
    });

    const { outer, inner: inside } = spineCurves(state, SPINE_N);
    const pos = spineGeo.getAttribute("position") as BufferAttribute;
    const h = BOARD_SIZE.height / 2;
    for (let i = 0; i <= SPINE_N; i += 1) {
      const o = outer[i]!;
      const n = inside[i]!;
      pos.setXYZ(i * 4, o[0], -h, o[2]);
      pos.setXYZ(i * 4 + 1, o[0], h, o[2]);
      pos.setXYZ(i * 4 + 2, n[0], -h, n[2]);
      pos.setXYZ(i * 4 + 3, n[0], h, n[2]);
    }
    pos.needsUpdate = true;
    spineGeo.computeVertexNormals();
    spineGeo.computeBoundingSphere();
  };

  const frame = (f: Frame): boolean => {
    const box = layoutNow;
    if (!box) return false;
    // Which way the leaves are going, for which edge of a bending leaf leads.
    const moved = f.x - lastX;
    lastX = f.x;
    if (Math.abs(moved) > 1e-5) lean += (Math.sign(moved) - lean) * 0.16;
    placeBook(bookPose(f.x, count, lean));
    revealUniform.value = f.reveal;

    // Held as CSS would hold it (y down there, up here).
    pose.rotation.set(-f.pitch * RAD, f.yaw * RAD, -f.roll * RAD, "ZXY");

    // The lens: the picture moved and scaled after the perspective, as the flat book's box was.
    camera.updateProjectionMatrix();
    const ax = (box.boxX + f.lensX - box.stageW / 2) / (box.stageW / 2);
    const ay = -(box.boxY + f.lensY - box.stageH / 2) / (box.stageH / 2);
    lens.set(f.lensScale, 0, 0, ax, 0, f.lensScale, 0, ay, 0, 0, 1, 0, 0, 0, 0, 1);
    camera.projectionMatrix.premultiply(lens);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();

    // The light.
    inner.intensity = f.glow * 2.2;
    const sparkling = f.glow > 0.01;
    sparks.visible = sparkling;
    sparkMat.uniforms.uOpacity!.value = f.glow;
    sparkMat.uniforms.uTime!.value = f.time;
    sparkMat.uniforms.uPx!.value = (renderer.getPixelRatio() * box.stageH * camera.projectionMatrix.elements[5]!) / 2;

    // The keepsakes.
    scene.updateMatrixWorld();
    const camZ = camera.position.z;
    // A keepsake's size: on a phone in screen pixels, on a wide screen a share of the page (however big the book is drawn).
    const perPage = narrow ? unitPx : WIDE_PAGE_PX;
    flying.forEach((fly, i) => {
      const flight = f.flights[i];
      const ringOn = flight ? flight.ring : 0;
      fly.ring.visible = ringOn > 0.001;
      if (fly.ring.visible) {
        fly.ringMat.opacity = ringOn * 0.95;
        const r = (150 / perPage) * (narrow ? 0.66 : 1) * (flight?.grow ?? 1);
        fly.ring.scale.set(r, r, 1);
      }
      if (!flight || flight.t <= 0 || flight.t >= 1) {
        fly.mesh.visible = false;
        return;
      }
      const { t, e } = flight;
      const spec = fly.spec;
      // From off the stage, near the lens, ...
      const nx = spec.from[0] * 2;
      const ny = -spec.from[1] * 2;
      const zStart = camZ * 0.45;
      tmpA.set(nx, ny, -1).unproject(camera);
      tmpB.set(nx, ny, 1).unproject(camera);
      const k = (zStart - tmpA.z) / (tmpB.z - tmpA.z);
      const start = tmpA.lerp(tmpB, k);
      // ... on an arc that rises and drops in, to its place on the page.
      const end = fly.anchor.getWorldPosition(tmpC);
      const liftWorld = (spec.lift * box.stageH) / (unitPx * f.lensScale);
      const cx = (start.x + end.x) / 2 + (end.x - start.x) * 0.1;
      const cy = Math.max(start.y, end.y) + liftWorld;
      const cz = (start.z + end.z) / 2;
      const u = 1 - e;
      fly.mesh.position.set(
        u * u * start.x + 2 * u * e * cx + e * e * end.x,
        u * u * start.y + 2 * u * e * cy + e * e * end.y,
        u * u * start.z + 2 * u * e * cz + e * e * end.z,
      );
      // Tumbling toward the lens, then lying down on the page as it sinks in.
      const turn = (spec.spin[0] + (spec.spin[1] - spec.spin[0]) * e) * RAD;
      const tumble = spec.tumble * (1 - e) * (1 - e) * RAD;
      qFree.setFromEuler(euler.set(tumble * 0.4, tumble, -turn, "XYZ"));
      fly.anchor.getWorldQuaternion(qLand);
      qSpin.setFromAxisAngle(zAxis, -spec.spin[1] * RAD);
      qLand.multiply(qSpin);
      const sink = smooth(0.55, 1, t);
      fly.mesh.quaternion.copy(qFree).slerp(qLand, sink);
      const grow = 1 + 0.1 * Math.sin(Math.PI * t);
      fly.mesh.scale.set((fly.size[0] / perPage) * grow, (fly.size[1] / perPage) * grow, 1);
      fly.mat.opacity = Math.min(1, t / 0.08) * (1 - smooth(0.8, 0.995, t));
      fly.mesh.visible = true;
    });

    renderer.render(scene, camera);
    return sparkling;
  };

  const dispose = (): void => {
    for (const thing of owned) thing.dispose();
    renderer.dispose();
  };

  return {
    ready,
    layout,
    frame,
    dispose,
    parts: { scene, camera, pose, book, base, right, left, frontBoard, backBoard, spine, cover, backOutside, rightBlock: rightBlock.mesh, leftBlock: leftBlock.mesh },
  };
}

function smooth(a: number, b: number, t: number): number {
  const k = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return k * k * (3 - 2 * k);
}
