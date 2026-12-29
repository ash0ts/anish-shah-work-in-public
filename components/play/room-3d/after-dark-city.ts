import { linkPocketRoomPrograms, pocketDrawFence } from "./room-program-handoff.ts";
import { paintSecondMarquee } from "./second-marquees.ts";
import { CITY_PITCH, rooftopLayout } from "./rooftop-layout.ts";
import {
  BufferAttribute, BufferGeometry, Color, DoubleSide, Matrix3, Mesh,
  MeshBasicMaterial, OrthographicCamera, PlaneGeometry, Scene, Sphere, Texture, Vector3, WebGLRenderTarget,
  type WebGLRenderer,
} from "three";

type Triple = [number, number, number];
type Paint = number | Triple;

// Keep the windows and enamel flecks in the same places on every mount.
function seededRandom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

/** The room's two picture tubes use crops of the same artwork, without type. */
export function* paintMarquee(texture: Texture, index: number, title = "", artwork?: string) {
  const canvas = document.createElement("canvas");
  const width = canvas.width = 840, height = canvas.height = 420;
  // The finished bitmap is read back into a WebGL texture. Keep these
  // thousands of tiny flecks and shadows off the room's GPU queue.
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Room sign texture unavailable");
  const c = context;
  const random = seededRandom(953);

  function rect(color: string | CanvasGradient, x: number, y: number, w: number, h: number) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  function path(points: number[]) {
    c.beginPath();
    for (let n = 0; n < points.length; n += 2) c.lineTo(points[n], points[n + 1]);
  }
  function line(color: string, weight: number, ...points: number[]) {
    c.strokeStyle = color;
    c.lineWidth = weight;
    path(points);
    c.stroke();
  }
  function dot(color: string, x: number, y: number, radius: number) {
    c.beginPath();
    c.fillStyle = color;
    c.arc(x, y, radius, 0, Math.PI * 2);
    c.fill();
  }
  function neon(color = "transparent", blur = 0) {
    c.shadowBlur = blur;
    c.shadowColor = color;
  }
  function lettering(x: number, y: number, size: number, color: string, glow: string, outline = false) {
    if (!title) return;
    c.font = `900 ${size}px "Hanken Grotesk Local", sans-serif`;
    c.textAlign = "center";
    if (outline) {
      c.lineWidth = 19;
      c.lineJoin = "round";
      c.strokeStyle = "#381b28";
      c.strokeText(title, x, y, 784);
    }
    c.fillStyle = color;
    neon(glow, 24);
    c.fillText(title, x, y, 810);
    neon();
  }

  if (artwork) {
    paintSecondMarquee(c, artwork, title);
  } else if (index === 0) {
    // Last train at sunset, with the lit cinema marquee underneath.
    const sunset = c.createLinearGradient(0, 0, 0, height);
    ["#373279", "#ba5284", "#ffae76", "#3c214a"].forEach((color, i) => sunset.addColorStop(i / 3, color));
    rect(sunset, 0, 0, width, height);
    neon("#ffbe55", 30);
    dot("#ffe7a1", 625, 139, 110);
    neon();
    for (let j = 0; j < 40; j++) {
      rect("#ffcca354", random() * width, 70 + random() * 180, random() * 170, 1 + random() * 5);
    }
    for (let j = 0; j < 35; j++) {
      const x = j * 26, y = 110 + random() * 103;
      rect("#553566", x, y, 16 + 32 * random(), 157);
      for (let k = 0; k < 5; k++) if (random() < .6) rect("#f9ac77", x + 8, y + 10 + k * 15, 7, 4);
    }
    for (const x of [70, 394, 710]) {
      line("#2b173d", 9, x, 41, x, 235);
      line("#45204c", 9, x - 45, 62, x + 41, 62);
    }
    for (const y of [46, 63, 69, 78]) {
      c.beginPath();
      c.moveTo(-20, y - 13);
      for (const x of [70, 394, 710, 980]) c.quadraticCurveTo(x - 135, y + 37, x, y);
      c.strokeStyle = "#34183a";
      c.lineWidth = 3;
      c.stroke();
    }
    rect("#1a152d", 0, 218, width, 202);
    for (let x = -110; x < 860; x += 246) {
      rect("#70284c", x, 149, 237, 66);
      rect("#251532", x + 2, 142, 228, 11);
      rect("#ec643a", x, 194, 238, 7);
      for (let m = 0; m < 8; m++) rect(random() > .28 ? "#ffd88b" : "#d87466", x + 8 + 28 * m, 159, 21, 26);
    }
    rect("#432444", 0, 228, width, 192);
    rect("#210f2c", 0, 247, width, 156);
    neon("#ff3446", 11);
    for (const y of [234, 403]) for (let x = 9; x < 836; x += 22) dot("#ffdf90", x, y, 5);
    lettering(420, 372, 152, "#fff6d0", "#ff5048");
  } else if (index === 1) {
    // Six E notes across the strings in standard tuning.
    c.save();
    c.translate(16, 62);
    c.rotate(-.088);
    c.scale(1, .88);
    neon("#f47626", 14);
    for (let k = 0; k < 6; k++) {
      const y = 26 + k * 27;
      line("#ffc05f", 3, 14, y, 800, y);
    }
    neon();
    for (let j = 0; j <= 12; j++) {
      const x = 51 + j * 62;
      line("#fa7852", 3, x, 18, x, 170);
    }
    neon("#ff682c", 28);
    [33, 330, 578, 144, 454, 33].forEach((x, row) => dot("#fff5b0", x, 26 + row * 27, 13));
    c.restore();
    c.save();
    c.translate(421, 311);
    c.transform(1, -.045, -.15, 1, 0, 0);
    lettering(0, 22, 149, "#ffedb0", "#fe582e", true);
    neon("#ff551e", 15);
    line("#ffb340", 8, -367, 58, 346, 58, 204, 75);
    c.restore();
  } else {
    // Camera, viewfinder and recording lamp.
    rect("#08212e", 0, 0, width, height);
    for (let y = 0; y < height; y += 13) rect("#113042", 0, y, width, 3);
    for (let j = 0; j < 4; j++) {
      c.save();
      c.translate(j % 2 ? 816 : 24, j > 1 ? 395 : 25);
      c.scale(j % 2 ? -1 : 1, j > 1 ? -1 : 1);
      neon("#41ebd4", 20);
      line("#94ffde", 10, 0, 68, 0, 0, 77, 0);
      c.restore();
    }
    neon("#49f4e9", 19);
    line("#abffef", 12, 337, 95, 435, 95, 435, 154, 337, 154, 337, 95);
    dot("#a1fff0", 365, 68, 19);
    dot("#a1fff0", 413, 58, 27);
    c.fillStyle = "#acfced";
    path([450, 114, 492, 91, 492, 160, 450, 136]);
    c.closePath();
    c.fill();
    line("#84ffdb", 7, 343, 189, 387, 151, 429, 189);
    neon();
    dot("#ff6944", 733, 62, 14);
    lettering(420, 327, 140, "#d6fff9", "#09cfc5");
  }

  if (artwork || index !== 1) {
    // Finish the enamel on a separate frame from the type and neon.
    yield;
    neon();
    for (let j = 0; j < 9700; j++) {
      if (j === 4850) yield;
      const x = random() * width, y = random() * height;
      rect(random() > .5 ? "#09052a1f" : "#fff9cf1a", x, y, 2, 3);
    }
  }
  texture.image = canvas;
  texture.needsUpdate = true;
  texture.anisotropy = 4;
  return texture;
}

type RooftopSigns = readonly { id: string; key: string; name: string; light: string }[];
export type SkylineStartup = { current: Generator<void, void> | null };

/**
 * Model the rooftops once per framing change. Fog and lights sample a single
 * texture afterwards, so even a six-face camera never redraws the skyline.
 * The caller owns the returned target.
 */
export function rooftopCity(renderer: WebGLRenderer, mobile: boolean, px: number, py: number,
  signs: RooftopSigns, startup?: SkylineStartup) {
  const layout = rooftopLayout(mobile, px, py);
  const target = new WebGLRenderTarget(
    Math.max(1, Math.min(2360, Math.round(px * 2))),
    Math.max(1, Math.min(2048, Math.round(py * 2))),
    { depthBuffer: false },
  );
  const windows: Matrix3[] = [];
  const bake = bakeCity(renderer, mobile, layout, signs, windows, target, !!startup);
  // Pocket renders the poster until this is complete. A retune needs the
  // outgoing and incoming textures together, so finish that bake immediately.
  if (startup) startup.current = bake;
  else {
    try {
      while (!bake.next().done) { /* Finish before sampling either skyline. */ }
    } catch (error) {
      target.dispose();
      throw error;
    }
  }
  return { ...layout, windows, target };
}

function* bakeCity(renderer: WebGLRenderer, mobile: boolean, layout: ReturnType<typeof rooftopLayout>,
  signs: RooftopSigns, windows: Matrix3[], target: WebGLRenderTarget, staged: boolean) {
  const { W, H, points } = layout;
  const random = seededRandom(76);
  const between = (a: number, b: number) => a + random() * (b - a);

  const town = new Scene();
  const camera = new OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, .01, 5400);
  const pitch = CITY_PITCH, sin = Math.sin(pitch), cos = Math.cos(pitch);
  camera.position.set(0, 2200 * sin, 2200 * cos);
  camera.lookAt(0, 0, 0);

  // The fog pass mixes the painted RGB values in display space.
  const palette = new Map<number, Triple>();
  function tint(paint: Paint): Triple {
    if (typeof paint !== "number") return paint;
    let color = palette.get(paint);
    if (!color) {
      color = [(paint >> 16) / 255, ((paint >> 8) & 255) / 255, (paint & 255) / 255];
      palette.set(paint, color);
    }
    return color;
  }
  function mix(a: Paint, b: Paint, t: number): Triple {
    const from = tint(a), to = tint(b);
    return [
      from[0] * (1 - t) + to[0] * t,
      from[1] * (1 - t) + to[1] * t,
      from[2] * (1 - t) + to[2] * t,
    ];
  }

  // Write directly into the GPU attribute format. Reserve a typical skyline
  // up front, then grow for unusually tall or wide views without clipping.
  const initialQuads = mobile ? 40_960 : 57_344;
  let positions = new Float32Array(initialQuads * 12);
  let colors = new Float32Array(initialQuads * 12);
  let indices = new Uint32Array(initialQuads * 6);
  let components = 0, indexCount = 0;
  function vertex(point: Triple, color: Triple) {
    positions[components] = point[0];
    colors[components++] = color[0];
    positions[components] = point[1];
    colors[components++] = color[1];
    positions[components] = point[2];
    colors[components++] = color[2];
  }
  function quad(a: Triple, b: Triple, c: Triple, d: Triple, top: Triple, bottom = top) {
    if (indexCount === indices.length) {
      const nextPositions = new Float32Array(positions.length * 2);
      const nextColors = new Float32Array(colors.length * 2);
      const nextIndices = new Uint32Array(indices.length * 2);
      nextPositions.set(positions);
      nextColors.set(colors);
      nextIndices.set(indices);
      positions = nextPositions;
      colors = nextColors;
      indices = nextIndices;
    }
    const start = components / 3;
    vertex(a, top);
    vertex(b, top);
    vertex(c, bottom);
    vertex(d, bottom);
    indices[indexCount++] = start;
    indices[indexCount++] = start + 1;
    indices[indexCount++] = start + 2;
    indices[indexCount++] = start;
    indices[indexCount++] = start + 2;
    indices[indexCount++] = start + 3;
  }

  // Each roof starts at its painted screen position. Raise structures from
  // that point in local coordinates so perspective never tilts the uprights.
  function origin(x: number, y: number, depth: number, angle: number, fade: number) {
    const u = Math.cos(angle), v = Math.sin(angle);
    const X = x - W / 2, Y = depth * sin - (y - H / 2) * cos, Z = depth * cos + (y - H / 2) * sin;
    const point = (a: number, b: number, h: number): Triple => [X + a * u - b * v, Y + h, Z + a * v + b * u];
    const shade = (paint: Paint, amount = 1) => mix(paint, 0x303769, fade * amount);
    const dark = shade(0x06091a);

    function block(x: number, z: number, y: number, w: number, l: number, h: number,
      roof = 0x434364, front = 0x211e39, side = 0x0d122b) {
      const a = x - w / 2, b = x + w / 2, m = z - l / 2, n = z + l / 2, k = y + h;
      const left = shade(front), right = shade(side);
      const nearL = point(a, n, k), nearR = point(b, n, k), farR = point(b, m, k);
      const base = point(b, n, y);
      quad(point(a, m, k), farR, nearR, nearL, shade(roof));
      quad(nearL, nearR, base, point(a, n, y), left, mix(left, dark, Math.min(h / 120, .85)));
      quad(nearR, farR, point(b, m, y), base, right, mix(right, dark, Math.min(h / 100, .85)));
    }

    function cylinder(x: number, z: number, y: number, r: number, h: number, topR: number,
      background = 0x0b1024, lit = 0x323253) {
      const segments = 14, step = Math.PI * 2 / segments, center = point(x, z, y + h);
      const edge = (t: number, w: number, dy: number) =>
        point(x + Math.sin(t * step) * w, z + Math.cos(t * step) * w, y + dy);
      for (let j = 0; j < segments; j++) {
        const color = shade(mix(background, lit, Math.max(0, Math.cos(j * step + .8))));
        const top = edge(j, topR, h), next = edge(j + 1, topR, h);
        quad(edge(j, r, 0), edge(j + 1, r, 0), next, top, color);
        quad(top, next, center, center, shade(lit));
      }
    }

    function tank(x: number, z: number, y: number, k: number) {
      for (const e of [-1, 1]) for (const f of [-1, 1]) {
        block(x + e * k * .62, z + f * k * .62, y, k * .15, k * .15, k * 1.33, 0x20244b, 0x171835, 0x080d20);
      }
      cylinder(x, z, y + k, k * 1.09, k * .13, k * 1.09);
      cylinder(x, z, y + k * 1.12, k, k * 1.81, k, 0x121022, 0x644055);
      for (let n = 0; n < 4; n++) {
        cylinder(x, z, y + k * (1.2 + n * .47), k * 1.035, k * .05, k * 1.035, 0x080e23, 0x1c1b34);
      }
      cylinder(x, z, y + k * 2.92, k * 1.18, k * .67, .05 * k, 0x161933, 0x3d4160);
      for (const dx of [-.14, .14]) block(x + k * dx, z + k * 1.08, y, k * .05, k * .06, k * 3.25);
      for (let i = 0; i < 16; i++) block(x, z + k * 1.08, y + k * i * .21, k * .32, k * .08, k * .048);
    }

    function antenna(x: number, z: number, y: number, h: number, detailed = false) {
      block(x, z, y, 1.5, 1.6, h, 0x252b43, 0x464768, 0x101929);
      for (let j = 1; j < (detailed ? 4 : 2); j++) block(x, z, y + h * .95 - j * 5, h * (.23 + j * .08), 1.2, 1.1);
      if (detailed) {
        for (const dx of [-.13, -.09, .13, .09]) block(x + h * dx, z, y + h - 23, 1.2, 1.6, 27);
        block(x, z, y + h, 3, 3, 3, 0xffd4af, 0xf46855, 0xd9384b);
      }
    }

    function tower(w: number, l: number, h: number, detail: 0 | 1 | 2, neon = 0, lit = false, rooftop = false) {
      const body = random() > .62 ? 0x282443 : 0x1c2241;
      block(0, 0, -h, w, l, h, 0x353859, body, 0x121730);
      block(0, 0, -4, w + 2, l + 2, 4, 0x4b4a6a, 0x171730, 0x101025);
      block(0, 0, 0, w - 3, l - 3, 1, 0x282c49);
      if (neon) block(0, 0, -7, w + 1, l + 1, 2, neon, neon, neon);

      const spacing = rooftop ? w / 12 : [6, 9, 14][detail], half = spacing * .27, step = spacing * 1.27;
      if (rooftop) {
        // Invert the same orthographic projection used to draw the front panes.
        // Column 0, row 0 is the center of the top-left window.
        const [a, b, c] = point(-5.5 * spacing, l / 2 + .2, -12 - spacing * .375);
        windows.push(new Matrix3().set(
          u * spacing, 0, W / 2 + a,
          v * spacing * sin, step * cos, H / 2 - b * cos + c * sin,
          0, 0, 1,
        ).invert());
      }
      for (let face = 0; face < 2; face++) {
        const count = rooftop && !face ? 12 : Math.floor((face ? l : w) / spacing);
        const at = (u: number, y: number) => face ? point(w / 2 + .2, u, y) : point(u, l / 2 + .2, y);
        function pane(x: number, top: number, bottom: number, color: Triple) {
          quad(at(x - half, top), at(x + half, top), at(x + half, bottom), at(x - half, bottom), color);
        }
        for (let row = 0; row * step < h - 8; row++) {
          const bank = random() > .91, y = -12 - step * row;
          for (let j = 0; j < count; j++) {
            const x = (j - (count - 1) * .5) * spacing;
            const on = (random() < (lit ? .62 : .23) || bank) && !(row > 6 && random() < .64);
            if (!on && !detail) continue;
            let glass = shade(0x0a1028);
            if (on) {
              const light = random() < .66
                ? (random() < .6 ? 0xe49f60 : 0xffde96)
                : (random() < .4 ? 0x71a4dc : 0xd87a65);
              glass = mix(shade(light, .82), dark, random() * .51 + (face ? .12 : 0));
            }
            pane(x, y, y - spacing * .75, glass);
            if (detail === 2) {
              pane(x, y - 3, y - 4, shade(0x252039));
              if (random() > .48) pane(x, y, y - spacing * .35, shade(0x302642));
            }
          }
        }
      }
      if (!detail) return;
      for (const end of [-1, 1]) {
        block(0, end * (l / 2 - 1), 1, w, 1.9, 3.5, 0x4c4b72, 0x171b33);
        block(end * (w / 2 - 1), 0, 1, 1.9, l, 3.5, 0x4c4b72, 0x171b33);
      }
      block(w * .17, -l * .19, .7, w * .19, l * .25, 8);
      block(w * .17, -l * .19, 8.7, w * .21, l * .27, 1.5);
      for (let k = 0; k < 3; k++) block(-w * .18 + k * 5, l * .21, 0, 3, 4, 9 + k);

      // Iron fire escapes on the nearest blocks.
      if (detail !== 2) return;
      for (let f = 0; f < 5; f++) {
        const y = -26.5 - f * 35.5, x = -w * .14;
        block(x, l / 2 + 6, y, 35, 13, 1.5);
        block(x, l / 2 + 12, y + 8, 35, 1.1, 1.3, 0x704753, 0x0b0b25);
        for (let j = 0; j < 9; j++) block(x - 16 + j * 4, l / 2 + 12, y, .86, .9, 8);
        for (let j = 0; j < 13; j++) block(x - 15 + j * 2.1, l / 2 + 6, y + 2.7 * j, 2.6, 6, .9, 0x24223a, 0x080d1a);
      }
    }
    return { point, block, tower, tank, antenna, cylinder };
  }

  // Extend the distant tiers on unusually tall screens to avoid a gap in the city.
  const farStep = mobile ? 82 : 54;
  const farRows = Math.max(5, Math.ceil((H * .36 - 80) / farStep) + 1);
  for (let row = 0; row < farRows; row++) {
    if (staged && row % 2 === 1) yield;
    for (let x = -20; x < W + 65;) {
      const tier = Math.min(row, 4);
      const w = between(19, 44) + tier * 9, l = w * between(.52, 1);
      const y = between(36, 99) + row * farStep + 19 * Math.sin(x * .026) + (row ? 0 : 18);
      const b = origin(x, y, -1460 + tier * 180 + random() * 60, .49, row ? .85 - tier * .085 : .91);
      b.tower(w, l, Math.min(190, H - y), row > 2 ? 1 : 0, 0, random() > .84);
      if (random() > .8) b.antenna(3, 0, 0, between(18, 46));
      else if (random() > .7) b.block(0, 0, 0, w * .6, l * .6, 8);
      x += w * between(.8, 1.28);
    }
  }

  // Stepped crown and illuminated radio mast.
  const crown = origin(layout.mast.x, layout.mast.roof, -845, .58, .29);
  crown.tower(68, 49, 276, 0, 0xeb8c57, true);
  for (const [y, w, h] of [[0, 54, 28], [28, 42, 25], [53, 32, 21], [74, 21, 15], [89, 14, 8]]) {
    crown.block(0, 0, y, w, w * .65, h, 0x665775, 0x603548, 0x2c2542);
    for (let i = -w / 2 + 3; i < w / 2; i += 5) crown.block(i, w * .33, y, 1.7, 1, h - 2, 0xffac6b, 0xf8a768, 0xe67048);
  }
  crown.cylinder(0, 0, 96, 6, 22, 3, 0x732e3b, 0xffcc7e);
  crown.cylinder(0, 0, 118, 1.6, 35, .7, 0x95658a, 0xffb272);
  crown.block(0, 0, 152, 2, 2, 3, 0xffffd0, 0xff806b);

  for (let row = 0; row < 5; row++) {
    if (staged && row % 2 === 0) yield;
    for (let x = -20; x < W + 60;) {
      const w = between(52, 100) + row * 9, l = between(39, 82);
      const y = between(0, 101) + H * (.36 + row * .155);
      const b = origin(x, y, -490 + row * 208 + random() * 40, .48, Math.max(.07, .42 - row * .085));
      b.tower(w, l, Math.max(260, H * .155 + 130), row < 2 ? 1 : 2);
      if (random() < .24) b.tank(-10, -12, 0, random() * 7 + 8);
      else if (random() < .59) b.antenna(-w * .27, -l * .31, 4, random() * 39 + 32, true);
      x += w * between(1.08, 1.4);
    }
  }

  const west = origin(mobile ? 42 : 31, mobile ? 420 : 361, 110, .34, .1);
  west.tower(92, 90, 420, 2);
  west.tank(1, 0, 2, 21);
  const east = origin(W - (mobile ? 43 : 39), mobile ? 331 : 271, -131, -.23, .1);
  east.tower(100, 70, 330, 1);
  east.tank(10, 0, 1, 18);

  try {
    // The signs have their own transparent geometry, bolted to the actual rooftops.
    for (const [index, [x, y, w]] of points.entries()) {
      if (staged) yield;
      const angle = [.16, .22, -.24][index], h = w / 2;
      const b = origin(x, y + (h / 2 + 16) * cos, 570 + index * 215, angle, .04);
      // Always build the three facades and their window matrices. Empty
      // slots carry scenery only, without a lamp or an input target.
      const project = signs[index];
      b.tower(w * .93, w * .46, 370, 2, project ? parseInt(project.light.slice(1), 16) : 0, false, true);
      if (!project) {
        b.tank(-25, -4, 2, 24);
        b.antenna(42, -14, 4, 70, true);
        continue;
      }
      const { key: id, name } = project;
      const plate = ["quizumi", "tab-to-pitch", "flowblock"].indexOf(id);
      for (const side of [-1, 1]) {
        b.block(side * w * .32, -1, 0, 4, 5, h + 15);
        b.block(side * w * .32, -4, 0, 10, 8, 6);
      }
      for (const y of [22, h + 12]) b.block(0, 0, y, w * .97, 3, 3);
      if (id !== "tab-to-pitch") b.block(0, 0, 16, w + 5, 5, h + 5, 0x6f5c73, 0x342d47, 0x1f1937);
      // The fixed orthographic camera only sees the front of each sign.
      const map = yield* paintMarquee(new Texture(), plate, name, plate < 0 ? id : undefined);
      const sign = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({
        map, transparent: true, alphaTest: .012,
      }));
      sign.rotation.y = -angle;
      sign.position.set(...b.point(0, 3.3, 18 + h / 2));
      town.add(sign);
      b.block(0, 0, h + 18, 2, 1, 9);
      b.cylinder(0, 0, h + 27, 2.8, 4, 2.3, 0xe76143, 0xffd195);
    }

    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(positions.subarray(0, components), 3));
    geometry.setAttribute("color", new BufferAttribute(colors.subarray(0, components), 3));
    geometry.setIndex(new BufferAttribute(indices.subarray(0, indexCount), 1));
    // This single batch fills the bake camera. The whole view volume is
    // a conservative bound, avoiding two vertex scans just to cull it.
    geometry.boundingSphere = new Sphere(new Vector3(), Math.hypot(W, H, camera.far));
    town.add(new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })));

    const pass = new WebGLRenderTarget(target.width, target.height, { samples: 2, resolveDepthBuffer: false });
    try {
      if (staged) {
        yield;
        // Three keys shader programs by output color space. Compile against
        // the same offscreen target as the draw, never the sRGB canvas.
        const prior = renderer.getRenderTarget();
        const face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel();
        let ready: () => boolean;
        try {
          renderer.setRenderTarget(pass);
          ready = linkPocketRoomPrograms(renderer, town, camera);
        } finally {
          renderer.setRenderTarget(prior, face, mip);
        }
        do { yield; } while (!ready());
      }
      drawTown(renderer, town, camera, pass, target);
      if (staged) {
        // Let the offscreen draw and resolve finish before disposing the
        // multisample pass or starting the main scene's texture uploads.
        const fence = pocketDrawFence(renderer.getContext());
        if (fence) {
          try {
            do { yield; } while (!fence.ready());
          } finally {
            fence.dispose();
          }
        }
      }
    } finally {
      pass.dispose();
    }
  } finally {
    for (const mesh of town.children) {
      if (!(mesh instanceof Mesh) || !(mesh.material instanceof MeshBasicMaterial)) continue;
      mesh.geometry.dispose();
      mesh.material.map?.dispose();
      // Leave both shaders linked for the next skyline. Disposing the material
      // would link them again, and that holds the page until the GPU finishes
      // every frame already queued. They go when the room's renderer does.
    }
  }
}

function drawTown(renderer: WebGLRenderer, town: Scene, camera: OrthographicCamera,
  pass: WebGLRenderTarget, target: WebGLRenderTarget) {
  const previous = renderer.getRenderTarget();
  const face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel();
  const clear = renderer.getClearColor(new Color()), alpha = renderer.getClearAlpha();
  try {
    renderer.setRenderTarget(pass);
    renderer.setClearColor(0, 0);
    renderer.clear();
    renderer.render(town, camera);
    // Retain only the resolved color texture while the room is open.
    renderer.setRenderTarget(null);
    renderer.initRenderTarget(target);
    renderer.copyTextureToTexture(pass.texture, target.texture);
  } finally {
    renderer.setRenderTarget(previous, face, mip);
    renderer.setClearColor(clear, alpha);
  }
}
