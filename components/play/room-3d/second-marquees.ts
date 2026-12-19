/** Additional frequencies use the same 840 × 420 enamel panels as the opening skyline. */
export function paintSecondMarquee(
  c: CanvasRenderingContext2D, id: string, title: string, format: "sign" | "plate" = "sign",
): void {
  c.save();
  c.lineJoin = c.lineCap = "round";
  c.textAlign = "center";
  const glow = (color = "transparent", blur = 0) => {
    c.shadowColor = color;
    c.shadowBlur = blur;
  };
  const path = (points: number[]) => {
    c.beginPath();
    for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  };
  const fill = (color: string | CanvasGradient) => { c.fillStyle = color; c.fill(); };
  const shape = (color: string, ...points: number[]) => { path(points); fill(color); };
  const stroke = (color: string, width: number) => {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  };
  const line = (color: string, width: number, ...points: number[]) => {
    path(points);
    stroke(color, width);
  };
  const dot = (color: string, x: number, y: number, r: number) => {
    c.beginPath();
    c.arc(x, y, r, 0, 2 * Math.PI);
    fill(color);
  };
  const plate = (color: string, x: number, y: number, w: number, h: number, radius: number) => {
    c.beginPath();
    c.roundRect(x, y, w, h, radius);
    fill(color);
  };
  const sky = (...colors: string[]) => {
    const gradient = c.createLinearGradient(0, 0, 0, 420);
    colors.forEach((color, n) => gradient.addColorStop(n / (colors.length - 1), color));
    c.fillStyle = gradient;
    c.fillRect(0, 0, 840, 420);
  };
  const star = (x: number, y: number, r: number, color: string) => {
    shape(color, x, y - r, x + r * .18, y - r * .2, x + r * .8, y, x + r * .18, y + r * .2,
      x, y + r, x - r * .18, y + r * .2, x - r * .8, y, x - r * .18, y - r * .2);
  };
  const letters = (size: number, paper: string, ink: string, light: string) => {
    c.font = `900 ${size}px "Hanken Grotesk Local", sans-serif`;
    c.lineWidth = 15;
    c.strokeStyle = ink;
    c.strokeText(title, 0, 0, 768);
    glow(light, 24);
    c.fillStyle = paper;
    c.fillText(title, 0, 0, 768);
    glow();
  };

  // The matching 8:5 project plates use the same drawing at 840 × 525, without the sign lettering.
  const print = format === "plate";
  const vignette = (top: string, middle: string, bottom: string) => {
    c.save();
    c.translate(420, print ? 262.5 : 131);
    if (!print) c.scale(.56, .56);
    const wash = c.createLinearGradient(0, -263, 0, 235);
    wash.addColorStop(0, top);
    wash.addColorStop(.62, middle);
    wash.addColorStop(1, bottom);
    c.fillStyle = wash;
    c.fillRect(-760, -270, 1520, 800);
  };
  const caption = (size: number, paper: string, ink: string, light: string) => {
    c.restore();
    if (print) return;
    const fade = c.createLinearGradient(0, 190, 0, 293);
    fade.addColorStop(0, ink + "00");
    fade.addColorStop(1, ink);
    c.fillStyle = fade;
    c.fillRect(0, 190, 840, 230);
    c.translate(420, 365);
    letters(size, paper, ink, light);
  };
  const stars = (paper: string) => {
    for (let i = 1; i <= 87; i++) {
      const x = (i * 337) % 1500 - 750, y = (i * i * 41) % 255 - 257;
      if (i % 11 === 0) star(x, y, 10, paper);
      else dot(paper, x, y, i % 3 + .5);
    }
  };

  if (id === "naviwatch") {
    const ink = "#092338", teal = "#3ce7c2", mint = "#cdffed";
    vignette("#10254f", "#22b9b4", ink);
    stars(mint);
    dot("#ffe6ab", -313, -158, 56);
    for (const x of [-647, -224, 269, 666]) {
      c.save();
      c.translate(x, x === 269 ? -37 : -128);
      shape("#73e6cf", -277, 282, -62, 77, -47, 76, 0, 0, 105, 131, 135, 120, 311, 282);
      shape("#27648c", 0, 0, 105, 131, 135, 120, 311, 282, -46, 282, 28, 119);
      shape(mint, -96, 110, -62, 77, -47, 76, 0, 0, 62, 77, 22, 51, 12, 84, -8, 49, -56, 104, -54, 90);
      c.restore();
    }
    shape("#185073", -760, 70, -625, -46, -381, 119, -254, 1, 22, 145, 370, 53, 522, 80, 760, -38, 760, 530, -760, 530);
    shape(ink, -760, 119, 0, 239, 760, 119, 760, 530, -760, 530);
    for (let i = -22; i <= 22; i++) {
      const y = 165 - Math.abs(i) * 6 + 20 * Math.cos(i * 2);
      const x = i * 35;
      shape(ink, x - 43, y + 142, x - 18, y + 78, x - 26, y + 84, x, y,
        x + 26, y + 84, x + 18, y + 78, x + 43, y + 142);
    }
    // Runner's cuff, with the watch turned in towards the viewer.
    c.save();
    c.translate(0, 16);
    c.rotate(-.35);
    const hand = new Path2D("M-385 -102 L135 -88 L244 -123 Q265 -131 290 -125 L347 -110 " +
      "Q380 -99 378 -72 L371 -39 L382 -18 L369 8 L375 27 L357 52 Q364 82 320 92 " +
      "L240 115 L140 93 L-385 132 Z");
    c.fillStyle = "#ae4943";
    c.fill(hand);
    shape("#f0925d", -385, -102, 135, -88, 244, -123, 277, -126, 346, -109,
      365, -95, 369, -72, 344, -55, 304, -59, 340, -44, 372, -23, 344, -2,
      302, -12, 358, 20, 340, 41, 311, 31, 323, 55, 228, 85, 152, 55, -385, 100);
    line("#ffcf82", 10, 133, -86, 243, -120, 321, -108);
    shape(ink, -840, -146, -187, -147, -157, 182, -840, 221);
    for (const x of [-216, -247]) line(teal, 12, x, -144, x + 25, 175);
    plate(ink, -93, -185, 186, 386, 46);
    plate("#0c968e", -83, -177, 166, 358, 37);
    for (const y of [-158, 156, 173]) line("#095462", 9, -56, y, 56, y);
    plate(ink, 107, -76, 42, 73, 15);
    for (let y = -65; y < -6; y += 11) line("#ff994c", 6, 119, y, 144, y);
    plate(ink, -134, -151, 268, 309, 72);
    plate(teal, -125, -148, 250, 284, 62);
    stroke(mint, 5);
    plate(ink, -113, -136, 226, 260, 52);
    dot("#ff7044", 0, -88, 16);
    const bars = [8, 18, 31, 16, 47, 29, 10, 26, 58, 39, 14, 21, 9];
    bars.forEach((h, i) => line(i < 9 ? mint : teal, 9, i * 14 - 84, 4 - h, i * 14 - 84, 4 + h));
    line(teal, 8, -33, 88, 33, 88);
    c.restore();
    caption(162, mint, ink, teal);
  } else if (id === "pedal-partner") {
    const ink = "#321934", cream = "#ffefbd", orange = "#ff722d";
    vignette("#40163b", "#ac3135", ink);
    const burst = c.createRadialGradient(90, 0, 20, 90, 0, 475);
    burst.addColorStop(0, "#ffb846");
    burst.addColorStop(1, "#ff533000");
    c.fillStyle = burst;
    c.fillRect(-400, -270, 980, 540);
    // Five strings at rest and one pulled sharp by a tortoiseshell pick.
    for (let i = 0; i < 6; i++) {
      const y = i * 42 - 58;
      if (i === 1) continue;
      line("#551938", 11 - i, -760, y + 5, 760, y + 5);
      line("#ffc26b", 8 - i, -760, y, 760, y);
    }
    line(cream, 6, -760, -16, -238, 9, 100, -16, 760, -16);
    for (const x of [-584, -327, 340, 519]) {
      star(x, -119, 26, cream);
      star(x + 37, -139, 10, orange);
    }
    c.save();
    c.translate(-238, 9);
    c.rotate(.22);
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(-29, -16, -108, -146, -44, -161);
    c.bezierCurveTo(139, -205, 27, -4, 0, 0);
    fill("#cc372c");
    stroke(ink, 13);
    c.beginPath();
    c.moveTo(-41, -93);
    c.quadraticCurveTo(-62, -157, 20, -144);
    stroke("#ffd06a", 9);
    star(2, -92, 34, cream);
    c.restore();
    for (const x of [-35, 0, 35]) line(cream, 7, -238 + x * .6, 37, -238 + x, 57 - Math.abs(x) * .3);
    // A die-cast box with a pair of knurled knobs and a chrome latching switch.
    c.save();
    c.translate(70, -6);
    c.rotate(.12);
    for (const x of [-182, 129]) {
      plate(ink, x, -39, 57, 62, 7);
      plate("#ce9d72", x + 6, -33, 45, 34, 4);
      line(cream, 7, x + 9, -22, x + 47, -22);
    }
    plate(ink, -148, -203, 296, 428, 34);
    plate("#b83520", -137, -190, 274, 405, 25);
    plate(orange, -137, -196, 274, 386, 28);
    stroke("#ffbc47", 6);
    for (const x of [-66, 66]) {
      for (let j = -4; j <= 4; j++) {
        const a = j * .57;
        line(cream, 6, x + Math.sin(a) * 48, -113 - Math.cos(a) * 48,
          x + Math.sin(a) * 56, -113 - Math.cos(a) * 56);
      }
      dot("#b52e27", x + 3, -102, 45);
      dot(ink, x, -113, 44);
      dot("#593049", x, -118, 33);
      line(cream, 9, x, -119, x - 30, x < 0 ? -142 : -93);
    }
    plate(ink, -113, -35, 226, 47, 11);
    for (let i = 0; i < 8; i++) {
      plate(i === 4 ? cream : i < 4 ? orange : "#794258", -102 + i * 26, -24, 21, 25, 3);
    }
    dot("#ad2927", 4, 113, 61);
    dot(ink, 0, 103, 61);
    dot("#a79999", 0, 100, 51);
    dot(cream, 0, 91, 47);
    dot(ink, 0, 90, 35);
    dot("#8e7990", 0, 79, 28);
    dot("#ffe7bc", 0, 71, 28);
    line("#ffffff", 7, -14, 66, -3, 55);
    c.restore();
    caption(146, cream, ink, orange);
  } else if (id === "home-pi") {
    const ink = "#211539", paper = "#ffebbb", gold = "#ffbb59";
    vignette("#291b5b", "#b05b98", "#ffb179");
    stars("#ffcdd2");
    dot(paper, -301, -133, 51);
    shape("#673776", -760, 3, -501, 78, -349, -13, 4, 105, 331, -35, 529, 49, 760, -51, 760, 305, -760, 305);
    shape("#43255e", -760, 122, -494, 39, -295, 127, 45, 164, 420, 15, 760, 128, 760, 315, -760, 315);
    for (const x of [-631, -480, -346, -291, 320, 375, 528, 619]) {
      const y = 57 - Math.abs(x) % 101;
      line(ink, 10, x, y, x, 158);
      for (let j = 0; j < 3; j++) dot(ink, x, y + j * 37, 24 + j * 6);
    }
    shape(ink, -760, 118, -351, 141, -91, 111, 369, 152, 760, 111, 760, 530, -760, 530);
    // Eaves in the last light, porch and upstairs lights on.
    plate(ink, -48, -153, 37, 116, 2);
    line("#f59994", 8, -52, -152, -8, -152);
    shape("#502e69", -232, -2, -125, -95, 93, -7, 93, 144, -232, 144);
    shape(ink, -126, -111, 4, -111, 116, 2, -25, 2);
    shape("#8e4b78", -220, -1, -126, -89, -31, -1, -31, 141, -220, 141);
    line(ink, 25, -251, 11, -126, -102, -6, 10);
    line("#ffac8f", 9, -251, 0, -126, -111, 4, -111, 116, -5);
    dot(ink, -126, -10, 26);
    dot(gold, -126, -10, 17);
    for (const x of [-195, -105, -5]) {
      const height = x === -105 ? 104 : 60;
      plate(ink, x - 7, 34, 64, height + 14, 3);
      plate(gold, x, 41, 50, height, 1);
      shape(paper, x, 41, x + 50, 41, x, 88);
      if (height === 60) {
        line(ink, 6, x + 25, 41, x + 25, 101);
        line(ink, 6, x, 69, x + 50, 69);
      } else dot(ink, x + 40, 98, 4);
    }
    const porch = c.createLinearGradient(0, 145, 0, 265);
    porch.addColorStop(0, "#ffb955c9");
    porch.addColorStop(1, "#e9558100");
    path([-105, 145, -55, 145, -113, 265, -258, 265]);
    fill(porch);
    // The little receiver listens across a gap in the pulse train.
    line(ink, 13, 206, 58, 242, -66);
    line("#ef98ae", 5, 202, 58, 238, -66);
    dot(gold, 242, -66, 9);
    for (const r of [53, 86, 152]) {
      c.beginPath();
      c.arc(242, -66, r, Math.PI * 1.03, Math.PI * 1.38);
      stroke(paper, 10);
    }
    plate(ink, 73, 26, 196, 143, 23);
    plate("#ef8086", 84, 37, 174, 111, 13);
    plate(ink, 98, 52, 145, 29, 6);
    line(gold, 5, 109, 66, 176, 66);
    dot(paper, 222, 66, 7);
    for (let i = 0; i < 7; i++) line(ink, 7, 105 + i * 12, 100, 105 + i * 12, 127);
    dot(ink, 220, 113, 22);
    line(paper, 5, 220, 113, 228, 102);
    caption(177, paper, ink, "#ff8b9c");
  } else if (id === "namecode") {
    sky("#0d2149", "#15618f", "#0a1638");
    for (let i = 0; i < 5; i++) {
      const x = 416 + (i - 2) * 138;
      const y = 97 + Math.abs(i - 2) * 22;
      c.save();
      c.translate(x, y);
      c.rotate((i - 2) * .16);
      plate("#062543", -62, -58, 124, 126, 15);
      plate(i === 2 ? "#ffc658" : "#91ecff", -55, -54, 110, 108, 12);
      if (i === 2) star(0, 0, 43, "#b63545");
      else dot("#235595", 0, 0, 23);
      c.restore();
    }
    c.translate(420, 360);
    letters(188, "#fff4cd", "#08243f", "#45dbff");
  } else if (id === "reabd") {
    // A viewfinder and concentric rings from the camera cue study.
    sky("#390f30", "#84163e", "#250a2c");
    for (let i = 0; i < 34; i++) {
      const angle = i * Math.PI / 17;
      const dx = Math.cos(angle), dy = Math.sin(angle);
      line("#fb6b6f", 4, 420 + dx * 99, 150 + dy * 99, 420 + dx * 131, 150 + dy * 131);
    }
    glow("#ff443b", 19);
    for (const radius of [39, 82, 90]) {
      c.beginPath(); c.arc(420, 150, radius, 0, Math.PI * 2); stroke("#ffdda4", 8);
    }
    for (const x of [157, 683]) for (const y of [48, 252]) {
      line("#fff9d5", 11, x, y === 48 ? y + 39 : y - 39, x, y, x === 157 ? x + 64 : x - 64, y);
    }
    c.translate(420, 390);
    letters(143, "#fff3cf", "#331127", "#ff5d76");
  } else if (id === "orbit") {
    sky("#061d35", "#233b68", "#0d102b");
    for (let i = 0; i < 26; i++) star((i * 239 + 27) % 840, (i * 61 + 19) % 390, i % 3 ? 4 : 9, "#c7e6ff");
    c.save();
    c.translate(420, 164);
    c.rotate(-.24);
    glow("#00edff", 16);
    c.beginPath();
    c.ellipse(0, 0, 345, 89, 0, 0, Math.PI * 2);
    stroke("#6df9ee", 8);
    for (let i = 0; i < 41; i++) {
      const angle = .3 + i * Math.PI / 40;
      dot("#ffe9b6", 345 * Math.cos(angle), 89 * Math.sin(angle), i % 10 === 0 ? 12 : 4);
    }
    c.restore();
    dot("#111b3d", 420, 142, 97);
    glow("#40bdff", 15);
    for (const r of [87, 64, 27]) {
      c.beginPath(); c.arc(420, 142, r, 0, Math.PI * 2); stroke("#88fcff", 6);
    }
    dot("#fffce8", 444, 116, 14);
    c.translate(420, 377);
    letters(165, "#fff3ca", "#1c214a", "#3affff");
  } else if (id === "etch") {
    // Sunrise in type. Rows of the sign's own lettering follow the two ridges.
    sky("#471e4c", "#ce514b", "#ffba76", "#502041");
    glow("#ff802b", 35);
    dot("#ffefaa", 441, 129, 112);
    glow();
    for (let i = 0; i < 7; i++) {
      line("#ff9561", 2 + i, 312, 71 + i * 17, 568, 71 + i * 17);
    }
    shape("#b74b53", 0, 161, 126, 94, 211, 147, 355, 91, 507, 168, 747, 59, 840, 140, 840, 255, 0, 255);
    const ridges = [[0, 135], [216, 36], [449, 177], [653, 85], [840, 166]];
    shape("#471b3b", ...ridges.flat(), 840, 420, 0, 420);
    line("#ffd482", 5, ...ridges.flat());
    c.font = '900 17px "Hanken Grotesk Local", sans-serif';
    for (let i = 1; i < ridges.length; i++) {
      const [x, y] = ridges[i - 1], [nextX, nextY] = ridges[i];
      const slope = (nextY - y) / (nextX - x), columns = Math.round((nextX - x) / 36);
      for (let j = 0; j < columns; j++) {
        const dx = (j + .5) * (nextX - x) / columns;
        for (let row = 1; y + dx * slope + row * 24 < 199; row++) {
          c.save();
          c.translate(x + dx, y + dx * slope + row * 24);
          c.rotate(Math.atan(slope));
          c.fillStyle = row % 2 ? "#ffb267" : "#ee7763";
          c.fillText(title, 0, 0, 32);
          c.restore();
        }
      }
    }
    for (const side of [1, -1]) {
      c.save();
      if (side < 0) { c.translate(840, 0); c.scale(-1, 1); }
      for (let i = 0; i < 6; i++) {
        line(i === 1 ? "#ffc984" : "#e77265", 5, 0, 225 + 15 * i, 91, 240 + 15 * i, 164, 229 + 15 * i);
      }
      star(173, 321, 26, "#ffd598");
      c.restore();
    }
    c.translate(420, 365);
    c.transform(1, 0, -.14, 1, 0, 0);
    letters(211, "#fff6c5", "#581c42", "#ff733d");
  } else if (id === "toraneko") {
    // A pink sound wave runs between the cups of the cat's headphones.
    sky("#311341", "#85154e", "#41124a", "#170f36");
    for (let j = 0; j < 16; j++) line("#ff96c521", 2, 0, j * 24 + 5, 840, j * 24 + 5);
    glow("#ff249c", 13);
    for (let k = -26; k <= 26; k++) {
      if (Math.abs(k) < 9) continue;
      const h = 4 + 76 * Math.pow(Math.sin(k * .355), 2) * (.75 + .25 * Math.sin(k * 3.75));
      const x = 420 + k * 15;
      line(k % 3 ? "#ffa0cd" : "#ff518f", 8, x, 130 - h, x, 130 + h);
    }
    c.beginPath();
    c.arc(420, 135, 114, Math.PI, 2 * Math.PI);
    stroke("#ffc3ef", 12);
    for (const x of [282, 515]) {
      plate("#e64b93", x, 114, 43, 84, 18);
      stroke("#ffc2ee", 9);
    }
    glow();
    c.beginPath();
    c.moveTo(325, 135);
    c.lineTo(333, 35);
    c.lineTo(392, 79);
    c.quadraticCurveTo(420, 71, 448, 79);
    c.lineTo(507, 35);
    c.lineTo(515, 135);
    c.bezierCurveTo(530, 246, 310, 246, 325, 135);
    c.closePath();
    fill("#28133c");
    glow("#ff369c", 13);
    stroke("#ffb3d4", 10);
    for (const x of [375, 465]) {
      line("#fff5b7", 13, x - 14, 143, x, 132, x + 14, 143);
      const s = Math.sign(x - 420);
      for (const y of [163, 179]) line("#ffd1ea", 6, x + s * 27, y, x + s * 90, y + (y - 168) * 1.3);
    }
    shape("#ff9dbc", 408, 152, 432, 152, 420, 164);
    glow();
    c.translate(420, 368);
    letters(166, "#ffe6e5", "#411340", "#ff278a");
  } else if (id === "cedar") {
    // A narrow headwater winds out of the saddle under slanting rain.
    sky("#0b224d", "#416fc1", "#82deff", "#093e46", "#062436");
    for (let i = 1; i < 70; i++) {
      const x = (i * 157) % 839, y = (i * i * 61) % 121;
      line("#abcaffaf", 2 + i % 4, x, y, x - 12, y + 23);
    }
    glow("#66ceff", 30);
    dot("#deffff", 529, 99, 70);
    glow();
    shape("#365c98", 0, 110, 112, 89, 190, 121, 299, 69, 388, 121, 424, 105, 489, 143,
      579, 97, 644, 139, 773, 77, 840, 106, 840, 252, 0, 252);
    shape("#1a3867", 0, 136, 116, 95, 146, 103, 218, 35, 280, 92, 306, 93,
      410, 169, 495, 146, 554, 155, 700, 65, 840, 141, 840, 270, 0, 270);
    shape("#8cecd7", 166, 84, 218, 35, 280, 92, 237, 71, 231, 86, 214, 58, 191, 83, 194, 69);
    shape("#5ed4ca", 640, 102, 700, 65, 753, 94, 710, 83, 721, 96, 699, 81, 671, 101, 682, 85);
    for (const side of [1, -1]) {
      c.save();
      if (side < 0) { c.translate(840, 0); c.scale(-1, 1); }
      shape("#27518b", 0, 90, 440, 176, 440, 249, 0, 249);
      for (let tree = 0; tree < 27; tree++) {
        const x = tree * 15, foot = 132 + x * .21;
        const h = (1 - x / 435) * (55 + (tree * 53 + side * 9) % 78);
        for (let k = 0; k < 3; k++) {
          const y = foot - h * k * .23, w = h * (.28 - k * .049);
          shape("#0b224c", x - w, y, x, y - h * .58, x + w, y);
        }
      }
      shape("#0b224c", 0, 120, 430, 213, 430, 420, 0, 420);
      c.restore();
    }
    glow("#18bcff", 11);
    c.beginPath();
    c.moveTo(437, 169);
    c.bezierCurveTo(257, 190, 598, 195, 336, 232);
    c.lineTo(455, 232);
    c.bezierCurveTo(582, 184, 310, 196, 437, 169);
    fill("#a5f4ff");
    line("#83d2ff", 5, 45, 235, 795, 235);
    glow();
    c.translate(420, 369);
    letters(149, "#e6ffff", "#092341", "#41b9ff");
  } else if (id === "commander") {
    // The lantern crest on a hand of three copper-edged cards.
    sky("#4e192d", "#af5828", "#55152a", "#290f26");
    for (let x = -780; x < 1670; x += 174) shape("#ffc05d29", 420, 207, x, 0, x + 73, 0);
    plate("#421228", 18, 183, 804, 220, 42);
    stroke("#fc792f", 8);
    glow("#ff681e", 13);
    for (let x = 64; x <= 776; x += 32) {
      dot("#ffec9d", x, 385, 5);
      if (x < 230 || x > 625) dot("#ffec9d", x, 202, 5);
    }
    for (const x of [87, 193, 647, 753]) star(x, 69, x === 87 || x === 753 ? 23 : 35, "#fff4c6");
    glow();
    for (const side of [-1, 1, 0]) {
      c.save();
      c.translate(420 + 100 * side, side ? 140 : 113);
      c.rotate(side * .37);
      plate("#582433", -79, -102, 158, 204, 15);
      stroke("#571828", 14);
      plate(side ? "#a3402c" : "#5a2534", -76, -99, 152, 198, 12);
      stroke("#ffd875", 8);
      plate("#622237", -63, -86, 126, 172, 6);
      stroke("#f29446", 3);
      if (side) {
        star(0, 0, 51, "#ffcc69");
        star(0, 0, 32, "#fffad3");
      } else {
        dot("#662435", 0, -59, 13);
        stroke("#ffce68", 7);
        shape("#ffbb45", -54, -24, 0, -57, 54, -24);
        line("#ffd576", 9, -39, -11, -31, 46, 31, 46, 39, -11);
        line("#ffd576", 10, -42, 61, 42, 61);
        glow("#ff7900", 24);
        star(0, 8, 37, "#fffed5");
      }
      c.restore();
    }
    c.translate(420, 355);
    letters(155, "#fff1ac", "#55142a", "#ff8b15");
  } else if (id === "myrient") {
    // An optical disc sliding behind a sideways handheld, in two phosphor colors.
    sky("#130e36", "#462075", "#1c1849", "#100f32");
    for (let y = 4; y < 420; y += 10) line("#8d91ff24", 2, 0, y, 840, y);
    for (const side of [1, -1]) {
      c.save();
      if (side < 0) { c.translate(840, 0); c.scale(-1, 1); }
      for (let k = 0; k < 4; k++) {
        const y = 71 + k * 28;
        line(k % 2 ? "#8667d9" : "#70e5ff", 7, 8, y, 93 + k * 20, y, 123 + k * 20, y + 18, 205, y + 18);
      }
      c.restore();
    }
    glow("#af65ff", 24);
    dot("#8066e6", 536, 125, 109);
    stroke("#e5dcff", 7);
    glow();
    for (const angle of [-1.1, 2.04]) {
      c.beginPath();
      c.moveTo(536, 125);
      c.arc(536, 125, 105, angle, angle + .68);
      fill("#83edff");
    }
    for (const r of [36, 87, 94]) { c.beginPath(); c.arc(536, 125, r, 0, 2 * Math.PI); stroke("#dce7ff", 3); }
    dot("#201845", 536, 125, 22);
    stroke("#f4ebff", 6);
    c.save();
    c.translate(348, 127);
    c.rotate(-.122);
    plate("#5244a8", -155, -68, 310, 159, 47);
    plate("#19183d", -155, -80, 310, 151, 44);
    glow("#698fff", 15);
    stroke("#b5e3ff", 8);
    plate("#103158", -66, -60, 132, 108, 5);
    stroke("#7ddaff", 5);
    line("#efe4ff", 15, -131, -5, -87, -5);
    line("#efe4ff", 15, -109, -27, -109, 17);
    dot("#ff8cfa", 95, 9, 13);
    dot("#a4fffe", 126, -17, 13);
    star(0, -7, 44, "#8cfaff");
    c.restore();
    star(688, 44, 26, "#f9dcff");
    star(153, 207, 18, "#b6fcff");
    c.translate(420, 360);
    letters(158, "#dbfbff", "#1c0e44", "#9758ff");
  } else if (id === "eco") {
    // Backlight a bounding stag above the green bridge.
    sky("#063d58", "#6ff7b4", "#e6ff9e", "#092e37", "#06272e");
    glow("#fdffbf", 36);
    dot("#ffffc8", 419, 147, 138);
    glow();
    const dark = "#082b31";
    for (const side of [1, -1]) {
      c.save();
      if (side < 0) { c.translate(840, 0); c.scale(-1, 1); }
      for (let j = 11; j >= 0; j--) {
        const x = j * 26, h = (1 - x / 310) * (154 + (j * 47) % 96);
        for (let i = 0; i < 4; i++) {
          const y = 217 - i * .18 * h, w = h * (.23 - .034 * i);
          shape(j % 2 ? "#148274" : "#104c4c", x - w, y, x, y - h * .45, x + w, y);
        }
      }
      c.restore();
    }
    const deer = new Path2D(
      "M319 90L299 65L311 69L331 79Q354 72 384 84Q443 98 467 57L486 50L510 59L534 61L530 75L494 79" +
      "Q478 94 474 116L511 113L540 154L530 153L505 129L469 137L502 156L548 164L550 171L495 169L442 144" +
      "Q421 131 413 127L372 119L348 137L361 159L319 179L314 175L343 155L320 129L291 152L241 159L235 152" +
      "L285 139L309 110Z",
    );
    c.fillStyle = dark;
    c.fill(deer);
    shape(dark, 472, 65, 439, 44, 464, 46, 480, 57);
    line(dark, 9, 486, 62, 461, 30, 431, 23, 417, 9);
    line(dark, 7, 459, 29, 454, 9);
    line(dark, 7, 473, 44, 486, 28, 487, 12);
    dot("#ffdd85", 496, 62, 3);
    c.beginPath();
    c.moveTo(0, 202);
    c.quadraticCurveTo(420, 171, 840, 202);
    c.lineTo(840, 420);
    c.lineTo(0, 420);
    fill(dark);
    c.beginPath();
    c.moveTo(30, 219);
    c.quadraticCurveTo(420, 179, 810, 219);
    glow("#35ef87", 10);
    stroke("#9dffbf", 7);
    glow();
    c.translate(420, 361);
    letters(154, "#e9ffde", "#073531", "#1eff96");
  } else {
    sky("#22405c", "#101034");
    c.translate(420, 268);
    letters(150, "#eafff6", "#212442", "#87bafc");
  }
  c.restore();
}
