// Draws the RobiCar logo (Robi as a little car: windshield = his visor,
// cyan eyes, headlights, wheels, mirrors as ears) and writes every icon file.
// Usage (sharp comes from the API): from apps/mobile,
//   node scripts/make-icons.mjs . ../api/node_modules/sharp [preview dir]
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [appDir, sharpPath, previewDir] = process.argv.slice(2);
const sharp = createRequire(import.meta.url)(sharpPath);
const assets = join(appDir, "assets");

const C = {
  bgTop: "#14B3A4",
  bgBottom: "#05665F",
  body: "#FFFFFF",
  bodyShade: "#D5F5F0",
  face: "#0B1F2A",
  eye: "#7CF5E8",
  light: "#FFB547",
  shadow: "#03403B",
};

/** The car-robot on a 100x100 grid (centered around 50,52). */
function robot({ mono = false } = {}) {
  const body = mono ? "#fff" : C.body;
  const shade = mono ? "#fff" : C.bodyShade;
  const face = mono ? "#000" : C.face;
  const eye = mono ? "#fff" : C.eye;
  const light = mono ? "#000" : C.light;
  return `
    ${mono ? "" : `<ellipse cx="50" cy="86" rx="34" ry="3.2" fill="${C.shadow}" opacity="0.35"/>`}
    <!-- wheels -->
    <rect x="17" y="68" width="17" height="17" rx="6" fill="${mono ? "#fff" : C.face}"/>
    <rect x="66" y="68" width="17" height="17" rx="6" fill="${mono ? "#fff" : C.face}"/>
    <!-- antenna -->
    <rect x="48.2" y="9" width="3.6" height="14" rx="1.8" fill="${body}"/>
    ${mono ? "" : `<circle cx="50" cy="9" r="8" fill="${C.eye}" opacity="0.25"/>`}
    <circle cx="50" cy="9" r="5" fill="${eye}"/>
    <!-- mirrors (ears) -->
    <rect x="10.5" y="40" width="10" height="8" rx="4" fill="${body}"/>
    <rect x="79.5" y="40" width="10" height="8" rx="4" fill="${body}"/>
    <!-- cabin -->
    <path d="M35 21 H65 Q72.5 21 75 28.5 L81 50 H19 L25 28.5 Q27.5 21 35 21 Z" fill="${body}"/>
    <!-- lower body -->
    <rect x="11" y="46" width="78" height="28" rx="12" fill="${body}"/>
    ${mono ? "" : `<rect x="11" y="66" width="78" height="8" rx="4" fill="${shade}"/>`}
    <!-- windshield = Robi's visor -->
    <path d="M38 26.5 H62 Q66.8 26.5 68.4 31 L73 46.5 H27 L31.6 31 Q33.2 26.5 38 26.5 Z" fill="${face}"/>
    <!-- eyes and smile -->
    <rect x="37.5" y="32.5" width="9" height="8.5" rx="3.6" fill="${eye}"/>
    <rect x="53.5" y="32.5" width="9" height="8.5" rx="3.6" fill="${eye}"/>
    <path d="M43.5 42.6 Q50 47.2 56.5 42.6" stroke="${eye}" stroke-width="2.6" fill="none" stroke-linecap="round"/>
    <!-- headlights and grille -->
    <circle cx="24" cy="58" r="6" fill="${light}"/>
    <circle cx="76" cy="58" r="6" fill="${light}"/>
    <rect x="37" y="54" width="26" height="9" rx="4.5" fill="${face}"/>
    ${mono ? "" : `<rect x="41" y="57.6" width="18" height="1.8" rx="0.9" fill="${C.eye}" opacity="0.8"/>`}
  `;
}

const gradient = `
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0.35" y2="1">
      <stop offset="0" stop-color="${C.bgTop}"/>
      <stop offset="1" stop-color="${C.bgBottom}"/>
    </linearGradient>
  </defs>`;

/** A square of `size` px with the robot scaled to `scale` of the width, centered. */
function svg({ size = 1024, background = true, scale = 0.7, mono = false } = {}) {
  const s = (size * scale) / 100;
  const off = (size - 100 * s) / 2;
  const art = robot({ mono });
  const drawing = mono
    ? // Themed icons use only the alpha channel: punch the dark parts out of a white mask.
      `<defs><mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
         <rect width="100" height="100" fill="#000"/>${art}</mask></defs>
       <rect width="100" height="100" fill="#fff" mask="url(#m)"/>`
    : art;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    ${background ? `${gradient}<rect width="${size}" height="${size}" fill="url(#bg)"/>` : ""}
    <g transform="translate(${off} ${off - s * 2}) scale(${s})">${drawing}</g>
  </svg>`;
}

const png = (svgText, file, size) =>
  sharp(Buffer.from(svgText)).resize(size, size).png({ compressionLevel: 9 }).toFile(file);

const files = [
  // Store / iOS / legacy icon: full square, the system rounds the corners.
  [svg({ scale: 0.74 }), "icon.png", 1024],
  // Android adaptive icon: the launcher crops to a circle or squircle and
  // only the central ~61% is always visible.
  [svg({ background: false, scale: 0.6 }), "android-icon-foreground.png", 1024],
  [
    `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024">${gradient}<rect width="1024" height="1024" fill="url(#bg)"/></svg>`,
    "android-icon-background.png",
    1024,
  ],
  [svg({ background: false, scale: 0.6, mono: true }), "android-icon-monochrome.png", 1024],
  [svg({ background: false, scale: 0.9 }), "splash-icon.png", 1024],
  [svg({ scale: 0.8 }), "favicon.png", 48],
];
for (const [text, name, size] of files) await png(text, join(assets, name), size);
writeFileSync(join(assets, "logo.svg"), svg({ scale: 0.74 }).replace(/\n\s*/g, "\n"));

if (previewDir) {
  // How launchers show it: circle and rounded square, light and dark wallpaper, plus the themed icon.
  mkdirSync(previewDir, { recursive: true });
  const fg = svg({ background: false, scale: 0.6 });
  const tile = (shape, wall) => `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300">
    <rect width="300" height="300" fill="${wall}"/>
    <defs><clipPath id="c">${shape}</clipPath>${gradient}</defs>
    <g clip-path="url(#c)"><rect x="30" y="30" width="240" height="240" fill="url(#bg)"/>
      <image href="data:image/svg+xml;base64,${Buffer.from(fg).toString("base64")}" x="30" y="30" width="240" height="240"/></g></svg>`;
  const circle = `<circle cx="150" cy="150" r="120"/>`;
  const squircle = `<rect x="30" y="30" width="240" height="240" rx="70"/>`;
  const mono = svg({ background: false, scale: 0.6, mono: true });
  const themed = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="#2B2B2B"/>
    <circle cx="150" cy="150" r="120" fill="#C9E7E2"/>
    <image href="data:image/svg+xml;base64,${Buffer.from(mono.replace(/fill="#fff" mask/, 'fill="#0E4A44" mask')).toString("base64")}" x="30" y="30" width="240" height="240"/></svg>`;
  const tiles = [tile(circle, "#F2F2F2"), tile(squircle, "#1E1E1E"), themed, svg({ size: 300, scale: 0.74 })];
  const bufs = await Promise.all(tiles.map((t) => sharp(Buffer.from(t)).png().toBuffer()));
  await sharp({ create: { width: 1240, height: 320, channels: 4, background: "#FFFFFF" } })
    .composite(bufs.map((input, i) => ({ input, left: 10 + i * 310, top: 10 })))
    .png()
    .toFile(join(previewDir, "preview.png"));
}
console.log("icons written");
