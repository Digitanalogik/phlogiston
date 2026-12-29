/*!
 * Phlogiston 1.5.0
 * Fire, water, smoke, gold, stars, fireworks, snow and frost that live inside HTML elements. No dependencies.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 *
 *   <script src="phlogiston.js" defer></script>
 *
 *   #navbar { --phlo: fire; }
 *   .hero   { --phlo: plasma; --phlo-palette: titanium; }
 *
 * How it is put together
 *   1  Settings and helpers
 *   2  Palettes          256-step colour ramps, from names, colours or kelvins
 *   3  Shader library    noise, zones and life support shared by every effect
 *   4  Effects           one GLSL function each
 *   5  Simulations       fire (feedback), inferno (fluid), water (waves and tide), smoke and fog (fluid, light, particles),
 *                       gold (a relief made from the page's own shapes), stars and space (single stars, and a nebula lit by one of them),
 *                       fireworks (sparks on their true curves), snow (settles on ledges) and frost (feathers of ice that grow and melt)
 *   6  GPU               one shared WebGL 2 context for the whole page
 *   7  Masks             fuel, firebreaks, solids and etched text, read from the DOM
 *   8  Vitals            breath, wandering hotspots, touch
 *   9  Burner            one per element: reads its CSS, simulates, draws
 *  10  Loop              sleeps off screen, keeps the frame rate
 *  11  Finding elements  classes, data-phlo, and any CSS rule that sets --phlo
 *  12  Public API        window.Phlogiston
 */
(function (root) {
  "use strict";
  if (typeof window === "undefined" || root.Phlogiston) return;

  /* ───────────────────────── 1  Settings and helpers ───────────────────────── */

  const cfg = {
    quality: "auto", // 'auto' lets the frame rate decide, or a fixed number from 0.25 to 1.5
    maxDpr: 2, // never render denser than this
    maxPixels: 1.9e6, // per element
    observe: true, // watch the DOM for new or changed elements
  };

  // name: [default, min, max]. Each becomes a typed CSS property, so CSS can transition it.
  const NUMS = {
    heat: [1, 0, 2], // how much energy
    speed: [1, 0, 8], // how fast time runs
    scale: [1, 0.1, 12], // size of the features
    spread: [1, 0, 1], // 1: alive everywhere, 0: only around hotspots and touch
    fill: [1, 0, 1], // progress, from the left; for water and fog, how far they reach; gold ends in torn leaf; words written in stars or sparks gather; how much snow lies, and how far frost has grown
    glass: [0, 0, 1], // thick glass in front
    touch: [1, 0, 3], // response to the pointer; on gold, 0 fixes the lamp; in space, the size of the black hole; on frost, the warmth of the finger
    calm: [1, 0, 1], // strength of firebreaks
    sparks: [1, 0, 4], // sparks above flames, raindrops on water, dust in smoke, glints on gold, snow and ice, shooting stars, glitter in fireworks
    pixel: [1, 1, 64], // size of one rendered pixel, in CSS px
    colors: [0, 0, 32768], // limit the palette, 0 for no limit
    resolution: [1, 0.1, 3], // render density multiplier
    seed: [0, -1e6, 1e6], // pick a different, repeatable variation
    bevel: [0, 0, 120], // gold: width of the slopes in px, 0 to choose by size
    depth: [1, -3, 3], // gold: how high things stand, below 0 they sink in; how deep snow lies; fireworks: how high the water stands
  };
  const WORDS = ["palette", "from", "bleed", "layer", "finish"];
  const FROM = {
    bottom: 0,
    top: 1,
    left: 2,
    right: 3,
    edges: 4,
    center: 5,
    all: 6,
    text: 7,
  };

  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const lerp = (a, b, k) => a + (b - a) * k;
  const VOID =
      /^(INPUT|IMG|VIDEO|TEXTAREA|SELECT|PROGRESS|METER|IFRAME|CANVAS|EMBED|OBJECT|BR)$/,
    PICTURE = /^(IMG|VIDEO|CANVAS|IFRAME|EMBED|OBJECT)$/;

  function rng(seed) {
    // small repeatable random generator
    let s = (seed * 2654435761) >>> 0 || 1;
    return () => {
      s ^= s << 13;
      s >>>= 0;
      s ^= s >>> 17;
      s ^= s << 5;
      s >>>= 0;
      return s / 4294967296;
    };
  }

  /* ───────────────────────── 2  Palettes ───────────────────────── */
  // Cold end first. Named after what burns or glows in that colour.

  const PALETTES = {
    wood: "#120100 0%, #4a0a00 18%, #a81c00 36%, #f04a00 54%, #ff8f0a 70%, #ffd34a 85%, #fff6d0 100%",
    coal: "#050102 0%, #2a0503 22%, #7a1000 42%, #d43300 62%, #ff7a14 80%, #ffd98a 100%",
    lithium:
      "#140005 0%, #5a0018 20%, #b8002c 42%, #ff1f46 64%, #ff7d86 84%, #ffe6e2 100%",
    strontium:
      "#160002 0%, #6e0506 24%, #d8160a 48%, #ff4a1c 68%, #ff9a5c 86%, #fff0dc 100%",
    sodium:
      "#160800 0%, #5c2600 22%, #c46200 44%, #ffa400 64%, #ffcf3d 82%, #fff8cf 100%",
    boron:
      "#001207 0%, #004a22 24%, #0a9a3c 48%, #5ce65a 70%, #c2ff9a 88%, #f8ffe8 100%",
    copper:
      "#00100f 0%, #00453f 22%, #008f78 44%, #1fd6a6 64%, #7df0ff 84%, #effffb 100%",
    indium:
      "#02031a 0%, #0c1466 24%, #1f38d6 48%, #4a86ff 68%, #a6d4ff 86%, #f2fbff 100%",
    cesium:
      "#0a0320 0%, #2b0c78 24%, #5a2bdc 48%, #8d78ff 70%, #ccc6ff 88%, #faf8ff 100%",
    potassium:
      "#10041a 0%, #471464 24%, #9436bc 48%, #d47be8 70%, #f4c4f4 88%, #fff6fd 100%",
    neon: "#140204 0%, #6a0610 22%, #e4201a 48%, #ff5a2a 66%, #ffa27a 84%, #fff1e6 100%",
    argon:
      "#05021a 0%, #2a1080 24%, #5b3cf0 46%, #8f8bff 66%, #c9d2ff 86%, #ffffff 100%",
    krypton:
      "#04100c 0%, #1c4a3e 24%, #5b9c8a 48%, #aee0cc 70%, #e4fbe9 88%, #ffffff 100%",
    xenon:
      "#01081c 0%, #083a80 24%, #2a86d8 46%, #7fc8ff 66%, #d2efff 86%, #ffffff 100%",
    radon:
      "#0a0010 0%, #3c0052 20%, #a0006e 42%, #ff2a5e 62%, #ff9a50 82%, #fff2b8 100%",
    hydrogen:
      "#12010f 0%, #5e0a4a 24%, #c81f86 48%, #ff5aa8 68%, #ffb0c8 86%, #fff2f4 100%",
    // oxide colours on heated titanium: straw, bronze, violet, blue, ice
    titanium:
      "#0d0410 0%, #3a0b3c 14%, #8a1f52 28%, #e0563a 42%, #ffb347 54%, #f7e6a6 63%, #6fd0c8 75%, #1f7fd0 87%, #14186a 100%",
    // the four colours of the Amiga Workbench 1.3 screen
    workbench:
      "#000022 0%, #0055aa 34%, #0055aa 52%, #ffffff 68%, #ff8800 84%, #000022 100%",
    vga: "#000000 0%, #5500aa 14%, #ff00aa 28%, #ff5500 42%, #ffff00 57%, #00ff55 71%, #00aaff 86%, #ffffff 100%",
    aurora:
      "#00060c 0%, #003a34 20%, #00a86b 40%, #5dffa0 58%, #8f8cff 78%, #ff8ad8 100%",
    solar:
      "#1a0300 0%, #6b1500 20%, #d94a00 42%, #ff8a12 60%, #ffc24a 78%, #ffe9b0 91%, #fffaf0 100%",
    // for water: deep, body, shallow, then foam at 86% and the sun's glint at the very end
    sea: "#000a30 0%, #00307c 20%, #0055aa 40%, #1c86dc 56%, #7fd0ff 72%, #ffffff 86%, #ffe2a0 94%, #ffc35a 100%",
    sunset:
      "#07091c 0%, #1b2342 18%, #3d4468 34%, #8a5a4e 50%, #d98a3c 64%, #ffc46a 76%, #fff1e2 86%, #ffe9a8 94%, #fff6cf 100%",
    lagoon:
      "#00151f 0%, #00495e 20%, #0093a0 42%, #35d3c0 60%, #a6f5dc 76%, #ffffff 86%, #fff6c8 100%",
    mercury:
      "#07080c 0%, #2a2f3a 24%, #6d7688 46%, #b9c2d0 66%, #eef2f8 86%, #ffffff 100%",
    // for smoke and fog: from the deepest shade to full light
    ash: "#07080b 0%, #20232a 20%, #4e535d 42%, #8f949c 64%, #d2d1cb 86%, #fffaf0 100%",
    mist: "#020a16 0%, #0b2a4c 20%, #2c5f92 42%, #7eacd0 64%, #dfe9e6 86%, #fff5dc 100%",
    iodine:
      "#14021f 0%, #3d0a66 20%, #7a22c0 42%, #b660f2 64%, #e8bcff 86%, #fdf4ff 100%",
    bromine:
      "#1c0300 0%, #5c1000 20%, #b03208 42%, #e8702a 64%, #ffc08a 86%, #fff3e4 100%",
    chlorine:
      "#0b1401 0%, #2c4a06 20%, #6d9612 42%, #b5d23c 64%, #e4f39a 86%, #fbffe6 100%",
    ink: "#000000 0%, #08080d 25%, #1a1a22 50%, #3a3a46 75%, #82828f 100%",
    // metals: from what lies in shadow to what throws the lamp back
    gold: "#0c0500 0%, #351801 13%, #7c4305 29%, #ba7c0c 45%, #e2ab27 60%, #ffd862 74%, #fff0b4 87%, #fffef4 100%",
    rose: "#110403 0%, #421811 13%, #84412c 29%, #bb7152 45%, #e29f7c 60%, #fbcaab 74%, #ffe7d6 87%, #fffaf5 100%",
    silver:
      "#04060a 0%, #1d242d 15%, #4a5562 31%, #7f8c99 47%, #b3bfca 62%, #dbe3e9 75%, #f3f7f9 88%, #ffffff 100%",
    // for stars and space: from red dwarfs to blue giants, then gas as it glows in real nebulae
    starlight:
      "#010207 0%, #3a0a04 12%, #b0300c 26%, #ff7a2a 38%, #ffc27a 50%, #fff0d8 62%, #ffffff 74%, #cfe0ff 86%, #8fb4ff 100%",
    orion:
      "#04030b 0%, #170a2b 13%, #470f40 27%, #a3215a 42%, #ee5a74 56%, #ffae84 67%, #ffe2b8 76%, #7fc4ff 88%, #e6f5ff 100%",
    hubble:
      "#04060a 0%, #1a1109 13%, #4b2609 27%, #a4570f 42%, #e6a23a 56%, #ffe0a0 67%, #aee9d6 77%, #35b9cc 88%, #dcffff 100%",
    // for a winter night: many metals at once, then steel, lamplight, ice and the first sun of the year
    gala: "#020308 0%, #3a0f3c 16%, #b8202c 30%, #ff7a2a 44%, #ffd24a 56%, #5fe08a 67%, #3fc4ff 78%, #c3b6ff 89%, #ffffff 100%",
    moonlight:
      "#05090f 0%, #11202f 14%, #2b4a67 30%, #5d86a9 46%, #9cbfd9 62%, #d2e5f1 78%, #f2f8fc 90%, #ffffff 100%",
    dawn: "#060a13 0%, #15233b 14%, #33486c 30%, #67769a 46%, #a9a2b8 60%, #ecc3ae 74%, #ffe3c4 88%, #fffaf2 100%",
    glacier:
      "#02060b 0%, #0a1c28 13%, #174158 28%, #2f7a96 43%, #66b4cc 57%, #a9dcea 70%, #dcf3f9 84%, #ffffff 100%",
    zen: "#030608 0%, #0c151b 12%, #1d3340 27%, #3a6175 43%, #1fa9c1 58%, #81e0ed 72%, #dfe8ef 87%, #ffffff 100%",
    mono: "#000000 0%, #ffffff 100%",
  };

  const paint = document.createElement("canvas");
  paint.width = paint.height = 1;
  const paintCtx = paint.getContext("2d", { willReadFrequently: true });
  function rgb(css) {
    // any CSS colour to 0..1 sRGB
    paintCtx.clearRect(0, 0, 1, 1);
    paintCtx.fillStyle = "#000";
    paintCtx.fillStyle = css;
    paintCtx.fillRect(0, 0, 1, 1);
    const d = paintCtx.getImageData(0, 0, 1, 1).data;
    return [d[0] / 255, d[1] / 255, d[2] / 255];
  }
  const toLin = (c) =>
    c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  const toSrgb = (c) =>
    c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  function oklab([r, g, b]) {
    r = toLin(r);
    g = toLin(g);
    b = toLin(b);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b),
      m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
      s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
  }
  function unlab([L, a, b]) {
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3,
      m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3,
      s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ].map((c) => clamp(toSrgb(Math.max(c, 0)), 0, 1));
  }

  // A glowing solid at a given temperature, from Planck's law through the CIE 1931 observer.
  function kelvin(T) {
    const lobe = (x, a, m, s1, s2) =>
      a * Math.exp(-0.5 * ((x - m) / (x < m ? s1 : s2)) ** 2);
    let X = 0,
      Y = 0,
      Z = 0;
    for (let n = 380; n <= 780; n += 10) {
      const w = n * 1e-9,
        B = (1 / (w ** 5 * (Math.exp(0.014387769 / (w * T)) - 1))) * 1e-30;
      X +=
        B *
        (lobe(n, 1.056, 599.8, 37.9, 31) +
          lobe(n, 0.362, 442, 16, 26.7) +
          lobe(n, -0.065, 501.1, 20.4, 26.2));
      Y +=
        B *
        (lobe(n, 0.821, 568.8, 46.9, 40.5) + lobe(n, 0.286, 530.9, 16.3, 31.1));
      Z += B * (lobe(n, 1.217, 437, 11.8, 36) + lobe(n, 0.681, 459, 26, 13.8));
    }
    const c = [
      3.2406 * X - 1.5372 * Y - 0.4986 * Z,
      -0.9689 * X + 1.8758 * Y + 0.0415 * Z,
      0.0557 * X - 0.204 * Y + 1.057 * Z,
    ];
    const low = Math.min(0, ...c),
      top = Math.max(...c.map((v) => v - low));
    return c.map((v) => (v - low) / top); // linear light, brightest channel at 1
  }

  function splitTop(s) {
    // split on commas that are not inside brackets
    const out = [];
    let depth = 0,
      cur = "";
    for (const ch of s) {
      if (ch === "(") depth++;
      else if (ch === ")") depth--;
      if (ch === "," && !depth) {
        out.push(cur);
        cur = "";
      } else cur += ch;
    }
    out.push(cur);
    return out.map((x) => x.trim()).filter(Boolean);
  }

  function ramp(spec) {
    // palette text to 256 RGBA steps
    const out = new Uint8Array(1024);
    const k = /^(\d+(?:\.\d+)?)k$/i.exec(spec);
    if (k) {
      const T = clamp(+k[1], 700, 40000),
        cold = Math.max(620, T * 0.34);
      for (let i = 0; i < 256; i++) {
        const x = i / 255,
          t = cold + (T - cold) * Math.pow(x, 0.85),
          c = kelvin(t),
          gain = 5.2 * Math.pow(x, 2.1);
        for (let j = 0; j < 3; j++)
          out[i * 4 + j] = 255 * toSrgb(1 - Math.exp(-c[j] * gain));
        out[i * 4 + 3] = 255;
      }
      return out;
    }
    const first = PALETTES[spec] ? "" : splitTop(spec)[0];
    if (PALETTES[first]) spec = first; // a list of names, for fireworks
    let stops = splitTop(PALETTES[spec] || spec).map((part) => {
      const m = /\s([\d.]+)%$/.exec(part);
      return {
        at: m ? +m[1] / 100 : null,
        lab: oklab(rgb(m ? part.slice(0, m.index) : part)),
      };
    });
    if (stops.length < 2)
      stops = [
        { at: 0, lab: oklab([0, 0, 0]) },
        { at: 1, lab: (stops[0] || { lab: [1, 0, 0] }).lab },
      ];
    stops.forEach((s, i) => {
      if (s.at === null) s.at = i / (stops.length - 1);
    });
    for (let i = 0, j = 0; i < 256; i++) {
      const x = i / 255;
      while (j < stops.length - 2 && x > stops[j + 1].at) j++;
      const a = stops[j],
        b = stops[j + 1],
        f = clamp((x - a.at) / (b.at - a.at || 1), 0, 1);
      const c = unlab([0, 1, 2].map((n) => lerp(a.lab[n], b.lab[n], f)));
      out[i * 4] = c[0] * 255;
      out[i * 4 + 1] = c[1] * 255;
      out[i * 4 + 2] = c[2] * 255;
      out[i * 4 + 3] = 255;
    }
    return out;
  }

  /* ───────────────────────── 3  Shader library ───────────────────────── */

  const VERT = `#version 300 es
out vec2 vUv;
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vUv = p; gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

  const NOISE = `
#define PI 3.14159265
#define TAU 6.28318531
uint hu(ivec2 c){
  uint h = uint(c.x) * 0x9E3779B1u ^ (uint(c.y) * 0x85EBCA77u + (uint(c.x) << 7u));
  h ^= h >> 15u; h *= 0x2C1B3C6Du; h ^= h >> 12u; h *= 0x297A2D39u; return h ^ (h >> 15u);
}
float h21(vec2 c){ return float(hu(ivec2(floor(c))) >> 8u) / 16777215.; }
vec2  h22(vec2 c){ uint h = hu(ivec2(floor(c))); return vec2(h & 0xffffu, h >> 16u) / 65535.; }
vec2 turn(ivec2 c, float w){                       // a gradient that slowly rotates, so noise boils in place
  uint h = hu(c); float a = float(h & 0xffffu) * 9.58738e-5 + w * (.55 + .9 * float(h >> 16u) / 65535.);
  return vec2(cos(a), sin(a));
}
vec3 noised(vec2 p, float w){                      // value in x (about -1..1), exact slope in yz
  vec2 i = floor(p), f = p - i; ivec2 c = ivec2(i);
  vec2 u = f*f*f*(f*(f*6. - 15.) + 10.), du = 30.*f*f*(f*(f - 2.) + 1.);
  vec2 ga = turn(c, w), gb = turn(c + ivec2(1,0), w), gc = turn(c + ivec2(0,1), w), gd = turn(c + ivec2(1,1), w);
  float a = dot(ga, f), b = dot(gb, f - vec2(1,0)), d = dot(gc, f - vec2(0,1)), e = dot(gd, f - vec2(1,1));
  float k = a - b - d + e;
  return 1.45 * vec3(a + u.x*(b - a) + u.y*(d - a) + u.x*u.y*k,
    ga + u.x*(gb - ga) + u.y*(gc - ga) + u.x*u.y*(ga - gb - gc + gd) + du*(u.yx*k + vec2(b, d) - a));
}
float noise(vec2 p, float w){ return noised(p, w).x; }
const mat2 ROT = mat2(.8, .6, -.6, .8);
float fbm(vec2 p, float w){
  float s = 0., a = .54;
  for (int i = 0; i < 4; i++){ s += a * noise(p, w); p = ROT * p * 2.03 + 11.7; a *= .5; w *= 1.35; }
  return s;
}
`;

  // Everything a drawn effect can rely on. An effect supplies: vec4 phlo(vec2 p, float life)
  // p is in CSS px from the bottom left of the canvas. It returns linear light and coverage.
  const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
in vec2 vUv; out vec4 phloOut;
uniform vec2 uSize; uniform vec4 uBox;
uniform float uPx, uRadius, uT, uHeat, uScale, uSpread, uBreath, uGlass, uFill, uCalm, uSeed, uColors, uSparks, uPixel;
uniform int uFrom;
uniform vec4 uHot[4], uPtr;
uniform sampler2D uPal; uniform vec3 uRow;
uniform sampler2D uMask, uSoft; uniform float uHasMask;
${NOISE}
vec3 lin(vec3 c){ return c*c*(c*.305306 + .682171) + c*.012523; }
vec3 pal(float x){
  x = clamp(x, 0., 1.) * .99609375 + .001953125;
  vec3 c = texture(uPal, vec2(x, uRow.x)).rgb;
  if (uRow.z > .001) c = mix(c, texture(uPal, vec2(x, uRow.y)).rgb, uRow.z);
  return lin(c);
}
float sdBox(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
float edge(vec2 p){ return sdBox(p - uBox.xy - uBox.zw*.5, uBox.zw*.5, uRadius); }   // below 0 inside the element
vec2 edgeN(vec2 p){ vec2 e = vec2(.75, 0.), g = vec2(edge(p+e.xy)-edge(p-e.xy), edge(p+e.yx)-edge(p-e.yx)); return g/max(length(g), .001); }
vec3 mask(vec2 p){ return uHasMask > .5 ? texture(uMask, p/uSize).rgb : vec3(0.); }
vec3 soft(vec2 p){ return uHasMask > .5 ? texture(uSoft, p/uSize).rgb : vec3(0.); }

// Where the element is alive right now: a base level, wandering hotspots and the pointer.
float lifeAt(vec2 p){
  float a = 0.;
  for (int i = 0; i < 4; i++){ vec2 d = (p - uHot[i].xy)/max(uHot[i].z, 1.); a += uHot[i].w * exp(-dot(d, d)); }
  vec2 d = (p - uPtr.xy)/max(uPtr.z, 1.);
  return (uSpread + a * mix(1., .45, uSpread)) * uBreath + uPtr.w * exp(-dot(d, d));
}
// Which part of the element is fed: --phlo-from
float zone(vec2 p){
  vec2 q = (p - uBox.xy)/uBox.zw;
  if (uFrom == 0) return smoothstep(1.05, .0, q.y);
  if (uFrom == 1) return smoothstep(-.05, 1., q.y);
  if (uFrom == 2) return smoothstep(1.05, .0, q.x);
  if (uFrom == 3) return smoothstep(-.05, 1., q.x);
  if (uFrom == 4) return exp(-abs(edge(p))/(.16*min(uBox.z, uBox.w)*uScale + 5.));
  if (uFrom == 5){ vec2 c = (q - .5)*2.; return smoothstep(1.15, .0, length(c)); }
  if (uFrom == 7) return mask(p).r;
  return 1.;
}
`;

  const MAIN = `
void main(){
  vec2 p = vUv * uSize, q = p;
  float sd = edge(p), rim = 0., band = 1.; vec2 n = vec2(0.);
  if (uGlass > 0.){                                // bend the light like a thick glass wall
    band = clamp(min(uBox.z, uBox.w)*.5, 4., 44.);
    rim = clamp(1. + sd/band, 0., 1.); n = edgeN(p);
    q = p - n * uGlass * band * .33 * rim*rim*rim;
  }
  float calm = uHasMask > .5 ? soft(p).g * uCalm : 0.;
  vec4 c = phlo(q, lifeAt(q) * (1. - .8*calm));
#ifndef OWN_CALM
  c.rgb *= 1. - .72*calm;
#endif
#ifndef OWN_FILL
  if (uFill < 1. && uFrom != 0){ float x = uBox.x + uBox.z*uFill; c.a *= smoothstep(.6, -.6, (p.x - x)/max(uPx, .5)); }
#endif
  c.a = clamp(c.a, 0., 1.);
  vec3 v = max(c.rgb, 0.);
  v = v / (1. + max(max(v.r, v.g), v.b) * .12) * 1.12;           // hold colour in the brightest parts
  v = mix(v*12.92, 1.055*pow(max(v, 1e-5), vec3(1./2.4)) - .055, step(.0031308, v));
  v = min(v, 1.);
  if (uGlass > 0. && sd < 0.){                     // rim, a window reflected near the top, light gathered at the foot
    float inset = -sd, up = n.y*.5 + .5;
    float wall = smoothstep(.45, 1., rim);
    vec3 lit = v*(1. - uGlass*wall*(.62 - .30*up));
    float hair = smoothstep(2.2, .4, abs(inset - 1.3))*(.10 + .62*up*up + .16*(1. - up));
    float ga = (inset - band*.30)/(band*.10 + .6), fa = (inset - band*.26)/(band*.14 + .6);
    float gleam = exp(-ga*ga)*pow(max(dot(n, normalize(vec2(-.45, 1.))), 0.), 5.)*.55;
    float foot = exp(-fa*fa)*pow(max(-n.y, 0.), 4.);
    lit += v*foot*uGlass*.55;
    float k = clamp(uGlass*(hair + gleam), 0., 1.);
    v = min(mix(lit, vec3(1.), k), 1.); c.a = max(c.a, k);
  }
  if (uColors > 1.){                               // ordered dither down to a few steps, like the old days
    ivec2 g = ivec2(vUv*uSize/uPx); int x = g.x ^ g.y;
    float b = float(((x & 1) << 3) | ((g.y & 1) << 2) | (x & 2) | ((g.y & 2) >> 1)) / 16.;
    float s = max(floor(pow(uColors, 1./3.) + .5), 2.) - 1.;
    v = floor(v*s + .06 + .88*b) / s;
  } else v += (h21(gl_FragCoord.xy) + h21(gl_FragCoord.xy + 71.) - 1.) / 255.;   // hide banding
  phloOut = vec4(clamp(v, 0., 1.) * c.a, c.a);
}`;

  /* ───────────────────────── 4  Effects ───────────────────────── */
  // res: rendered pixels per CSS px (before device density), so soft effects cost less than sharp ones.

  const EFFECTS = Object.create(null);

  EFFECTS.plasma = {
    palette: "titanium",
    from: "all",
    res: 0.8,
    glsl: `
float swirl(vec2 p, float t){                      // the 1993 sum of sines, folded through itself four times
  vec2 q = p;
  q += .95 * sin(q.yx * vec2(.62, .71) + vec2(t*.23, -t*.19) + uSeed);
  q += .62 * sin(q.yx * vec2(1.31, 1.43) + vec2(-t*.31, t*.27) + 2.1);
  q += .36 * sin(q.yx * vec2(2.57, 2.39) + vec2(t*.41, t*.37) + 4.7);
  q += .17 * sin(q.yx * vec2(4.7, 5.1) + vec2(-t*.53, t*.47) + 1.3);
  vec2 c = vec2(1.9*sin(t*.11), 1.4*cos(t*.13));
  return .30*sin(q.x*.92 + t*.13) + .28*sin(q.y*.84 - t*.11) + .22*sin((q.x + q.y)*.55 + t*.17) + .30*sin(length(q - c)*.95 - t*.29);
}
float idx(vec2 q, float t, float add){              // run the palette there and back, so it never jumps
  float x = fract((.5 + .5*swirl(q, t))*(.95 + .25*uHeat) + t*.017 + add); return 1. - abs(2.*x - 1.);
}
vec3 light(vec2 q, float t, out vec3 n){            // treat the field as a wet surface and light it
  float e = .012, a = swirl(q, t);
  n = normalize(vec3(-vec2(swirl(q + vec2(e, 0.), t) - a, swirl(q + vec2(0., e), t) - a)/e*.85, 1.));
  vec3 L = normalize(vec3(.45*sin(t*.19) - .35, .75, .72));
  return vec3(.42 + .82*clamp(dot(n, L), 0., 1.), pow(clamp(dot(reflect(-L, n), vec3(0., 0., 1.)), 0., 1.), 26.), a);
}
vec4 phlo(vec2 p, float life){
  float u = 104. * uScale, t = uT;
  vec2 q = (p - uSize*.5)/u, hp = (p - uPtr.xy)/max(uPtr.z, 1.); float touch = uPtr.w * exp(-dot(hp, hp));
  q += hp * touch * -.55;
  vec3 n, l = light(q, t, n), c = pal(.04 + .94*pow(idx(q, t, touch*.22), 1.12));
  c = (c*l.x + (.20 + .5*c)*l.y*.75) * (.74 + .30*uHeat);
  if (uHasMask > .5){                               // etched text: thick glass letters standing in the plasma
    float ink = mask(p).b, s = soft(p).b;
    c *= 1. - .66*smoothstep(.0, .62, s)*(1. - ink);  // the shadow they cast
    if (ink > .002){
      vec2 e = vec2(2.5, 0.);
      vec2 g = vec2(soft(p+e.xy).b - soft(p-e.xy).b, soft(p+e.yx).b - soft(p-e.yx).b);
      float slope = clamp(length(g)*3.2, 0., 1.), up = dot(g*3.2, normalize(vec2(.35, -1.)));
      vec2 qi = q*.60 + 3.7 + g*1.35, dq = g*.24;
      vec3 k = vec3(idx(qi - dq, t, .3), idx(qi, t, .3), idx(qi + dq, t, .3)), m;   // red, green and blue bend apart
      vec3 b = vec3(pal(.40 + .42*k.x).r, pal(.40 + .42*k.y).g, pal(.40 + .42*k.z).b), li = light(qi, t, m);
      b = b*(.72 + .46*li.x) + li.y*.38 + .03;
      b += max(up, 0.)*1.15 + slope*slope*slope*.22*pal(.62);
      b *= 1. - .62*max(-up, 0.);
      c = mix(c, b, ink);
    }
  }
  return vec4(c * (.72 + .28*min(life, 1.6)), zone(p) * smoothstep(.04, .62, life));
}`,
  };

  // Fire is drawn from a heat field that section 5 keeps moving.
  const FLAME = `
uniform sampler2D uState; uniform float uHf; uniform vec2 uDir;
float heatAt(vec2 p){ return textureLod(uState, p/uSize, 0.).r / ENC; }
vec3 bloom(vec2 p){                                // light the flames throw on the air around them
  vec2 u = p/uSize; float g = (textureLod(uState, u, 2.).r + textureLod(uState, u, 3.).r + textureLod(uState, u, 4.).r + textureLod(uState, u, 5.).r)*.25 / ENC;
  if (uSize.x > uBox.z + 1. || uSize.y > uBox.w + 1.) g *= smoothstep(0., 22., min(min(p.x, uSize.x - p.x), min(p.y, uSize.y - p.y)));
  return pal(.30 + .22*g)*g;
}
vec3 sparks(vec2 p, float t, float rise){
  vec3 s = vec3(0.);
  vec2 side = vec2(uDir.y, -uDir.x);
  vec2 q = vec2(dot(p, side), dot(p, uDir));
  for (int i = 0; i < 3; i++){
    float fi = float(i), sz = (34. + 17.*fi) * clamp(uHf/90., .55, 1.8);
    vec2 w = vec2(q.x + 7.*sin(q.y*.021 + t*(1.1 + .3*fi) + fi*2.), q.y - t*rise*(.55 + .16*fi));
    vec2 c = floor(w/sz), r = h22(c + 37.*fi);
    if (r.x > .30*uSparks) continue;
    vec2 o = (fract(w/sz) - .5)*sz - (h22(c + 9.) - .5)*sz*.7;
    float age = q.y / (uHf*(1.1 + 1.5*r.y));
    float b = exp(-dot(o, o)/(.55 + .75*r.y)) * smoothstep(1., .25, age) * smoothstep(0., .12, age);
    s += b * pal(.92 - .35*age) * (1.2 + .8*sin(t*17. + r.y*40.));
  }
  return s;
}
`;
  EFFECTS.fire = {
    palette: "wood",
    from: "bottom",
    res: 1,
    sim: "fire",
    glsl:
      FLAME +
      `
vec4 phlo(vec2 p, float life){
  float t = uT, rise = 14.*sqrt(uHf), s = clamp(uHf*.11, 4.5, 26.);
  vec2 up = uDir*rise*t;
  vec2 w = noised((p - up*.8)/s, t*2.1).yz * s*.20;
  float h = heatAt(p + w);
  float grain = noise((p - up*.95)/(s*.7), t*3.);
  h *= 1. + .20*grain*smoothstep(.05, .5, h)*smoothstep(1.3, .5, h);
  if (uFrom == 7){ float m = mask(p).r; h = mix(h*.92, max(h, .98 + .10*grain), m); }
  vec3 c = pal(h*.84);
  c += pal(.55)*.10*smoothstep(.45, 1., h);
  float a = smoothstep(.012, .34, h);
  vec3 sp = sparks(p, t, rise) * min(uHeat, 1.) + bloom(p)*.60*(1. - a);
  float sa = clamp(max(sp.r, max(sp.g, sp.b)), 0., 1.);
  c = (c*a + sp)/max(max(a, sa), .001);
  return vec4(c, max(a, sa));
}`,
  };

  EFFECTS.inferno = {
    palette: "wood",
    from: "bottom",
    res: 1,
    sim: "inferno",
    glsl:
      FLAME +
      `
vec4 phlo(vec2 p, float life){
  float t = uT, rise = 14.*sqrt(uHf), s = clamp(uHf*.05, 5., 18.);
  vec2 up = uDir*rise*t;
  vec2 w = noised((p - up*.8)*vec2(1., .5)/s, t*2.1).yz * s*.10;
  float h = heatAt(p + w), grain = noise((p - up*.95)*vec2(1., .38)/(s*1.3), t*2.4);
  h *= 1. + .13*grain*smoothstep(.05, .5, h);
  h = h*(.72 + .30*h);
  vec3 c = pal(h*.90); float a = smoothstep(.012, .34, h);
  vec3 sp = sparks(p, t, rise) * min(uHeat, 1.) + bloom(p)*.75*(1. - a);
  float sa = clamp(max(sp.r, max(sp.g, sp.b)), 0., 1.);
  c = (c*a + sp)/max(max(a, sa), .001); a = max(a, sa);
  float solid = uHasMask > .5 ? mask(p).b : 0.;
  if (solid > .002){                                // iron that remembers how hot it is
    vec2 e = vec2(3., 0.); float k = soft(p).b;
    vec2 g = vec2(soft(p+e.xy).b - soft(p-e.xy).b, soft(p+e.yx).b - soft(p-e.yx).b);
    float slope = clamp(length(g)*2.2, 0., 1.); vec2 n = -g/max(length(g), 1e-4);
    float T = textureLod(uState, p/uSize, 0.).g / ENC, near = heatAt(p + n*9.);
    vec3 m = vec3(.018, .019, .024) * (1. + .5*noise(p/3., 0.)) + vec3(.10, .11, .14)*slope*max(n.y, 0.);
    m += pal(.60)*near*slope*.55;                   // light from the flames beside it
    float hot = smoothstep(.10, 1., T);
    m = mix(m, pal(.16 + .80*hot)*(.55 + .75*hot), smoothstep(.06, .34, T));
    c = mix(c*a, m, solid)/max(mix(a, 1., solid), .001); a = mix(a, 1., solid);
  }
  return vec4(c, a);
}`,
  };

  EFFECTS.lava = {
    palette: "radon",
    from: "all",
    res: 1,
    glsl: `
vec4 phlo(vec2 p, float life){                      // wax blobs that warm up, rise, cool and sink
  vec2 o = p - uBox.xy; float H = uBox.w, t = uT*.62;
  float cw = clamp(H*.62, 58., 300.)*uScale, k = 10.5/cw, ix = floor(o.x/cw);
  float w1 = noise(vec2(o.x/cw*1.1, t*.09), t*.22), w2 = noise(vec2(o.x/cw*1.3 + 9., t*.08), t*.2);
  float a = exp(-k*(o.y - cw*(.13 + .10*w1))), b = exp(-k*(H - o.y - cw*(.05 + .09*w2)));
  float sum = a + b; vec2 g = vec2(0., a - b);
  for (int i = -1; i <= 1; i++) for (int j = 0; j < 4; j++){
    vec2 id = vec2(ix + float(i), float(j)*7. + floor(uSeed)), r = h22(id), s = h22(id + 57.);
    float ph = t/(11. + 13.*r.x) + r.y, y = .5 - .5*cos(TAU*ph), v = abs(sin(TAU*ph));
    float R = cw*mix(.10, .27, r.x)*(1. + .10*sin(t*.7 + r.y*20.));
    vec2 c = vec2((id.x + .5 + (s.x - .5)*.8 + .17*sin(TAU*(ph*.73 + s.y)))*cw, mix(-R*.2, H + R*.1, y));
    vec2 d = o - c; d.y /= 1. + .42*v; d.x *= 1. + .17*v;
    float l = length(d), e = exp(-k*(l - R)); sum += e; g += e*d/max(l, .01);
  }
  float f = -log(sum)/k, in_ = smoothstep(uPx*.8, -uPx*.8, f);
  vec2 n2 = g/sum; float dep = clamp(-f/(cw*.17), 0., 1.), z = sqrt(max(1. - (1. - dep)*(1. - dep), 0.));
  vec3 n = normalize(vec3(n2*(1. - dep), z + .12));
  float hy = clamp(o.y/H, 0., 1.), warm = clamp(1. - hy*.72 + (life - 1.)*.45, 0., 1.4)*(.45 + .55*uHeat);
  vec3 under = normalize(vec3(.12, -.78, .55));
  float lit = clamp(dot(n, under)*.5 + .5, 0., 1.), fres = pow(1. - n.z, 2.2);
  vec3 wax = pal(.30 + .42*warm + .20*lit*lit)*(.42 + .78*lit) + pal(.80)*fres*.40*warm;
  wax += vec3(1.)*pow(clamp(dot(reflect(vec3(-.35, -.72, -.6), n), vec3(0., 0., 1.)), 0., 1.), 22.)*.42;
  float halo = exp(-max(f, 0.)*5.5/cw);
  vec3 liq = pal(.10 + .16*warm*(1. - hy*.6))*(.55 + .7*(1. - hy)) + pal(.42)*halo*halo*.34*warm;
  return vec4(mix(liq, wax, in_), zone(p)*smoothstep(.04, .5, life));
}`,
  };

  EFFECTS.magma = {
    palette: "coal",
    from: "all",
    res: 0.85,
    glsl: `
vec3 cells(vec2 x, float t){                        // distance to the nearest crack, and an id per plate
  vec2 c = floor(x), f = x - c, near = vec2(0.), at = vec2(0.); float best = 9.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){
    vec2 o = vec2(i, j), r = h22(c + o); r = .5 + .40*sin(t*(.5 + r.yx) + TAU*r);
    vec2 d = o + r - f; float l = dot(d, d); if (l < best){ best = l; near = d; at = o; }
  }
  float e = 9.;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++){
    vec2 o = at + vec2(i, j), r = h22(c + o); r = .5 + .40*sin(t*(.5 + r.yx) + TAU*r);
    vec2 d = o + r - f; if (dot(d - near, d - near) > 1e-4) e = min(e, dot(.5*(near + d), normalize(d - near)));
  }
  return vec3(e, h22(c + at));
}
vec4 phlo(vec2 p, float life){
  float u = clamp(min(uBox.z, uBox.w)*.40, 24., 96.)*uScale, t = uT;
  vec2 q = p/u + vec2(t*.030, t*.011), warp = vec2(fbm(q*1.6 + 3., t*.10), fbm(q*1.6 + 21., t*.10));
  vec3 v = cells(q + .24*warp, t*.16);
  float grit = fbm(q*8.7, 0.), rock = fbm(q*3.1 + 40., 0.);
  float pulse = .62 + .50*noise(p/(u*1.9) - vec2(t*.22, t*.07), t*.7) + .14*noise(p/(u*.6), t*1.3);
  float hot = clamp(pulse*uHeat*(.30 + .70*life), 0., 1.8);
  float d = v.x + .020*grit;
  float w = .016 + .060*hot*hot;                     // hotter seams open wider
  float melt = smoothstep(.0, .34, hot*life - .86 - d*1.5 - .20*grit - .25*v.y);   // and in the end the plate goes under
  float core = smoothstep(w, w*.10, d), lip = smoothstep(w*3.4, w*.6, d), glow = exp(-max(d, 0.)/(.055 + .10*hot));
  float relief = smoothstep(.0, .26, d);
  vec3 crust = vec3(.0105, .0085, .0095)*(.55 + 1.1*v.y + .9*rock + .8*grit)*(.25 + .75*relief);
  crust += pal(.36)*max(.0, rock*.5 + .2)*.05*hot;
  vec3 c = max(crust, 0.) + pal(.40 + .10*hot)*glow*glow*.62*hot + pal(.60)*lip*.34*hot + pal(.70 + .26*hot)*core*(.75 + .85*hot);
  vec2 s = q*1.7 + warp*1.3 + vec2(0., t*.10);
  float flow = .5 + .5*fbm(s, t*.5), skin = 1. - abs(noise(s*2.3 + warp*2., t*.35));
  c = mix(c, pal(.42 + .40*flow + .20*skin*skin)*(.70 + .80*flow), melt);
  return vec4(c, zone(p)*smoothstep(.04, .4, life));
}`,
  };

  EFFECTS.arc = {
    palette: "argon",
    from: "edges",
    res: 1.35,
    glsl: `
vec4 phlo(vec2 p, float life){                      // jagged filaments that cling to an edge, or span the element
  float t = uT, m = min(uBox.z, uBox.w), d0, amp, room = max(uBox.x, uBox.y);
  if (uFrom == 4){ d0 = edge(p) + 4. ; amp = clamp(m*.055, 3., 9.) + room*.38; }
  else if (uBox.w > uBox.z*1.4) { d0 = p.x - uBox.x - uBox.z*.5; amp = uBox.z*.34; }      // tall elements get a standing bolt
  else { d0 = p.y - uBox.y - uBox.w*.5; amp = uBox.w*.36; }
  amp *= (.45 + .75*uHeat);
  vec3 c = vec3(0.); float on = smoothstep(0., .3, uHeat), L = 46.*uScale*max(1., amp/34.);      // a wider swing gets larger bends, or the line would break up
  for (int i = 0; i < 4; i++){
    float fi = float(i); vec2 q = p/L*(1. + .35*fi) + vec2(fi*13.7, t*(.25 + .2*fi));
    float n = noise(q + vec2(t*.9, 0.), t*2.2) + .55*noise(q*2.6 + 5., t*5.1) + .32*noise(q*6.1 - 9., t*8.3) + .16*noise(q*14., t*11.);
    float d = abs(d0 - n*amp*(.55 + .25*fi));
    float seg = smoothstep(-.35, .55, noise(p/(L*2.2) + vec2(-t*.7, fi*5.), t*1.4) + .25*(life - 1.) + (fi < .5 ? .45 : -.05));
    float k = seg*(1. - .17*fi)*on;
    c += pal(.97)*k*1.6*exp(-d*d/.55) + pal(.68)*k*.85/(1. + d*d*.28) + pal(.42)*k*.11/(1. + d*.12);
  }
  c *= .55 + .55*life;
  if (uFrom != 4){ vec2 b = min(p - uBox.xy, uBox.xy + uBox.zw - p); c *= smoothstep(0., 14., uBox.w > uBox.z*1.4 ? b.y : b.x); }
  if (room > 0.) c *= smoothstep(0., max(room*.9, 4.), min(min(p.x, p.y), min(uSize.x - p.x, uSize.y - p.y)));   // die out before the canvas ends
  c = max(c - .014, 0.); float a = clamp(max(c.r, max(c.g, c.b)), 0., 1.);
  return vec4(c/max(a, .001), a);
}`,
  };

  EFFECTS.aurora = {
    palette: "aurora",
    from: "all",
    res: 0.7,
    glsl: `
vec4 phlo(vec2 p, float life){                      // curtains of light, hung from a slow wave
  vec2 o = p - uBox.xy; float H = uBox.w, t = uT*.55, u = clamp(H, 90., 620.)*uScale; vec3 c = vec3(0.);
  for (int i = 0; i < 4; i++){
    float fi = float(i), x = o.x + u*.16*noise(vec2(o.x/(u*.55) + fi*7., o.y/(u*1.6) - t*.10), t*.32);
    float base = H*(.13 + .15*fi) + u*.15*noise(vec2(x/(u*.95) + fi*3.1 + t*.05, fi), t*.26) + u*.045*noise(vec2(x/(u*.24) - t*.1, fi*9.), t*.5);
    float y = o.y - base, len = u*(.30 + .24*noise(vec2(x/(u*.42) + fi*5., 3.), t*.45));
    float ray = .55 + .45*noise(vec2(x/(u*.030) + fi*31., y/(u*2.8) - t*.2), t*.9) + .30*noise(vec2(x/(u*.011), y/(u*3.) + fi), t*1.5);
    float fold = .55 + .60*noise(vec2(x/(u*.7) - t*.13, fi*17.), t*.4);
    float b = y > 0. ? exp(-y/max(len, 2.)) : exp(y/(u*.016 + 1.));
    c += pal(clamp(.50 + .46*y/(u*.62) - .03*fi, .3, 1.)) * b * max(ray, 0.) * max(fold, 0.) * (1. - .17*fi);
  }
  c *= (.35 + .75*life)*uHeat*1.15;
  vec3 sky = pal(.05 + .11*(1. - o.y/H))*.7;
  vec2 sc = p/9.; vec2 so = fract(sc) - .2 - .6*h22(sc + 5.); float star = step(.955, h21(sc))*(.25 + .6*h21(sc + 9.))*exp(-dot(so, so)*260.);
  return vec4(sky + c + star*exp(-4.*dot(c, vec3(1.))), zone(p));
}`,
  };

  EFFECTS.corona = {
    palette: "solar",
    from: "edges",
    res: 1,
    glsl: `
vec4 phlo(vec2 p, float life){                      // a small star the size of the element
  vec2 c0 = uBox.xy + uBox.zw*.5, d = p - c0; float t = uT, r = length(d), room = min(uBox.x, uBox.y);
  float R = min(uBox.z, uBox.w)*.5*(room > 4. ? 1. : .66), gap = max(room, R*.5); vec2 dir = d/max(r, .5);
  float x = (r - R)/gap;                            // 0 on the surface, 1 where the light ends
  float a = noise(dir*2.3 + uSeed, x*1.6 - t*.75), b = noise(dir*5.5, x*2.6 - t*1.35), f = noise(dir*17., x*1.8 - t*.9);
  float reach = clamp(.34 + .30*a + .17*b + .22*(life - 1.), .10, .95)*(.35 + .65*uHeat);
  float glow = exp(-max(x, 0.)/reach*1.35)*(.72 + .30*f + .22*b) * smoothstep(1., .72, x);
  vec3 c = pal(clamp(.90*glow, 0., 1.))*glow*1.25;
  float ra = (x - .02)/.05, ring = exp(-ra*ra); c += pal(.95)*ring*.9*uHeat;
  float al = clamp(max(c.r, max(c.g, c.b)), 0., 1.); c /= max(al, .001);
  float in_ = smoothstep(uPx, -uPx, r - R);
  if (in_ > 0.){
    float z = sqrt(max(1. - r*r/(R*R), 0.)); vec2 s = d/R/(.62 + .38*z)*2.6 + vec2(t*.05, 0.);
    float g = fbm(s*1.5, t*.8)*.5 + .30*noise(s*4.6, t*1.7), spot = smoothstep(.34, .75, noise(s*.55 + 4., t*.12));
    vec3 k = pal(clamp(.60 + .30*z + .26*g - .50*spot, 0., 1.))*(.50 + .72*z)*(.35 + .75*uHeat);
    c = mix(c, k + pal(.9)*pow(max(1. - z, 0.), 3.)*.5, in_); al = mix(al, 1., in_);
  }
  return vec4(c, al);
}`,
  };

  /* ── Water ──
   Seen from above. A few travelling waves give the swell, a wave simulation adds everything that touches it,
   and a tide decides how much of the element is under water. Where rays of light cross, the floor lights up:
   the brightness is one over the area that a patch of light is squeezed into, worked out from the curve of the surface. */

  const WAVES = [
    [196, 0, 2.1],
    [131, 0.95, 1.45],
    [97, -1.15, 1.05],
    [79, 2.2, 0.78],
    [66, -2.4, 0.6],
    [43, 0.55, 0.3],
    [27, -1.7, 0.1],
  ]; // length px, angle off the flow, height px
  const TIDE = `
uniform vec4 uWave[7]; uniform vec4 uTide; uniform vec2 uFlow;   // tide: level, reach, waves per second, 1 if there is a shore
float span(){ return uFrom == 2 || uFrom == 3 || uFrom == 6 ? uBox.z : uFrom == 4 || uFrom == 5 ? min(uBox.z, uBox.w)*.5 : uBox.w; }
float beach(vec2 p){                               // height of the ground: 0 where the water comes from, 1 at the far side
  vec2 q = (p - uBox.xy)/uBox.zw; float s = q.x;
  if (uFrom == 0) s = q.y; else if (uFrom == 1) s = 1. - q.y; else if (uFrom == 3) s = 1. - q.x;
  else if (uFrom == 4) s = clamp(-edge(p)/span(), 0., 1.); else if (uFrom == 5) s = length(p - uBox.xy - uBox.zw*.5)/span();
  return s;
}
float front(vec2 p, int i, float t){               // how far wave i has run up right now: quick in, slow back
  float fi = float(i), ph = t*uTide.z + (i == 2 ? .23 : fi*.5) + 40., k = floor(ph), f = ph - k, px = max(uTide.y*span(), 4.);
  float up = f < .36 ? 1. - pow(1. - f/.36, 2.2) : 1. - smoothstep(0., 1., (f - .36)/.64);
  vec2 q = p/(px*2.6 + 14.) + vec2(k*7.31 + fi*3.17, k*2.77);
  return uTide.x + uTide.y*((i == 2 ? -.62 : 0.) + up*(.45 + .95*h21(vec2(k, fi + 3.))) - .55 + .42*noise(q, t*.16) + .13*noise(q*2.9, t*.3));
}
float bank(vec2 p){                                // text stands on a sandbank, high enough for any wave, however small the text is
  if (uHasMask < .5) return 0.;
  float g = soft(p + 9.*vec2(noise(p/47., 0.), noise(p/47. + 7., 0.))).g;
  return min(1., 2.4*g)*uCalm*max(.8, 1.35*(uTide.x + uTide.y))*(1. + .3*noise(p/70., 0.));
}
float ground(vec2 p){ return beach(p) + bank(p); }
`;

  EFFECTS.water = {
    palette: "sea",
    from: "all",
    res: 1,
    sim: "water",
    glsl:
      TIDE +
      `
#define OWN_FILL
uniform sampler2D uState, uSlope; uniform vec2 uSun; uniform float uCell;
float lace(vec2 p, float t){                        // foam breaks up into a net: distance to the nearest thread
  vec2 c = floor(p), f = p - c; float a = 9., b = 9.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){
    vec2 o = vec2(i, j), r = h22(c + o); r = .5 + .42*sin(t*(.4 + r.yx*.6) + TAU*r); r += o - f;
    float d = dot(r, r); if (d < a){ b = a; a = d; } else if (d < b) b = d;
  }
  return sqrt(b) - sqrt(a);
}
vec4 phlo(vec2 p, float life){
  float t = uT, S = span(), z = uScale;
  vec2 uv = p/uSize; vec4 st = texture(uState, uv), sl = texture(uSlope, uv);
  float calm = uHasMask > .5 ? soft(p).g*uCalm : 0.;

  // the tide
  float depth = 400., cover = 1., line = 0.;
  if (uTide.w > .5){
    float g = ground(p), L = -9.;
    for (int i = 0; i < 3; i++){ float l = front(p, i, t); L = max(L, l); float d = (l - g)*S; line = max(line, smoothstep(7., 1.5, abs(d - 1.5))); }
    depth = (L - g)*S; cover = smoothstep(-.8, .8, depth);
  }
  float deep = 1. - exp(-max(depth, 0.)/(95.*z + S*.10));

  // slope and curve of the surface: travelling waves plus the simulation
  vec3 n1 = noised(p/(165.*z) + uFlow*t*.0016, t*.24), n2 = noised(p/(71.*z) + 5.1 - uFlow*t*.0022, t*.42), n3 = noised(p/(29.*z) + 11.7, t*.8);
  vec2 G = sl.xy; vec3 H = vec3(sl.z*.5, 0., sl.z*.5); float h = clamp(st.r*4., -2.6, 2.6), live = (1. - .55*calm)*(.45 + .55*uHeat);
  for (int i = 0; i < 7; i++){
    vec4 k = uWave[i]; float fi = float(i), a = dot(k.xy, p) - k.z*t + fi*1.9 + n1.x*(2.6 + fi*.9) + n2.x*(.5 + fi*.35), s = sin(a), c = cos(a);
    float m = k.w*live*(.62 + .55*sin(fi*2.4 + n1.x*5. + n2.x*2.)), e = exp(s*.9 - .9);      // waves come in groups, with crests sharper than the troughs
    h += m*(e*2. - 1.); G += 1.8*m*e*c*k.xy; H += 1.8*m*e*(.9*c*c - s)*vec3(k.x*k.x, k.x*k.y, k.y*k.y);
  }
  vec2 G0 = G; float chop = live*z; G += chop*(n2.yz*1.15/71. + n3.yz*.62/29.)*2.2; h += chop*(n2.x*1.6 + n3.x*.6);
  // light gathered on the floor, split a little by colour
  vec3 D = vec3(145.*.92, 145., 145.*1.10)*z*(.45 + .55*deep), det = (1. - D*H.x)*(1. - D*H.z) - D*D*H.y*H.y;
  vec3 net = clamp(.30/(abs(det) + .12) - .24, 0., 2.1);

  // letters lying on the floor, seen through the moving surface
  vec2 r = p + G0*24.*z + sl.xy*10.; float ink = 0., shade = 0.;
  if (uHasMask > .5){ ink = mask(r).b; shade = max(soft(r + vec2(-5., 9.)).b*(1. - ink), 1.25*soft(r + vec2(-11., 17.)).r); }     // and the shadows of things afloat

  float lam = dot(normalize(vec3(-G*2.6, 1.)), normalize(vec3(-.35, .62, .70)));
  float x = mix(.60, .30, deep) + .030*h + .10*(lam - .70) - .05*calm + .06*(life - 1.);
  vec3 c = pal(clamp(x, .02, .74))*(.66 + .52*lam);
  c += pal(.72)*net*(.78 - .20*deep)*(.35 + .65*life)*(1. - .7*calm);
  c *= 1. - .55*shade;
  if (ink > .002) c = mix(c, pal(.84)*(.46 + .34*lam) + net*pal(.80)*.42, ink*.94);

  // sky on the slopes that tilt towards it
  float tilt = clamp(length(G)*2.1, 0., 1.), sky = tilt*tilt*max(dot(normalize(G + 1e-4), normalize(vec2(.3, -1.))), 0.);
  c += pal(.74)*sky*.50;

  // the sun: thousands of small facets that flash when they face you, thickest around one point
  float sheen = max(cover, st.a*.85); vec2 q = (p - uSun)*vec2(1., .52); float mn = min(uBox.z, uBox.w), fine = clamp(mn/640., .70, 1.), R = clamp(min(max(uBox.z, uBox.w)*.23, mn*.36), 30., 300.);
  float beam = exp(-dot(q, q)/(R*R))*(.45 + .75*life)*uHeat; vec3 glint = vec3(0.);
  if (beam*sheen > .01){
    vec2 bent = p + G*30.;
    for (int i = 0; i < 2; i++){
      float cs = (i == 0 ? 3.4 : 6.2)*fine; vec2 g = bent/cs + float(i)*31.7, id = floor(g), rn = h22(id), o = fract(g) - .5 - (h22(id + 5.) - .5)*.5;
      float flash = pow(.5 + .5*sin(t*(2.2 + 5.*rn.y) + rn.x*TAU*3. + h*.9), 7.);
      glint += step(1. - .54*beam, rn.x)*flash*exp(-dot(o, o)*(i == 0 ? 7. : 11.))*(i == 0 ? 1.1 : 1.9);
    }
    float cs = 64.*fine; vec2 g = p/cs + 3.3, id = floor(g), rn = h22(id + 71.), o = (fract(g) - .5 - (h22(id + 9.) - .5)*.55)*cs;       // now and then, a star
    float on = pow(max(sin(t*(.7 + rn.y) + rn.x*TAU), 0.), 18.)*step(.80 - .45*beam, rn.x)*beam;
    glint += on*1.7*(exp(-abs(o.x)*.13 - abs(o.y)*1.5) + exp(-abs(o.y)*.13 - abs(o.x)*1.5) + 1.4*exp(-dot(o, o)*.22));
    glint += beam*beam*.09;
  }
  glint *= mix(pal(1.), vec3(1.), .30)*(1. - .8*calm);

  // foam: a net that thins out as it dies
  float f = st.b + line*.55; vec3 foam = vec3(0.); float fa = 0.;
  if (f > .02){
    vec2 fp = (p + G*9.)/(17.*z); float n = lace(fp, t), n2 = lace(fp*2.35 + 4., t*1.3);
    fa = max(smoothstep(.02 + 1.05*f, .55*f*f, n), .75*smoothstep(.02 + .75*f, .3*f*f, n2)*smoothstep(.25, .7, f));
    fa = clamp(max(fa, smoothstep(.98, 1.25, f)), 0., 1.)*smoothstep(.02, .22, f);
    foam = pal(.86)*(.80 + .22*lam);
  }
  c = mix(c, foam, fa*cover*.95);

  // wet ground keeps a dark shine after the water has gone
  float al = cover*mix(.70, .985, smoothstep(0., .55, deep)); al = max(al, fa*cover);
  float wet = st.a*(1. - cover); vec3 v = c*al + pal(.70)*wet*.05; al = max(al, wet*.30);
  float ga = clamp(max(glint.r, max(glint.g, glint.b))*sheen, 0., 1.); v += glint*sheen; al = max(al, ga);
  float drift = fa*wet; v = mix(v, pal(.86)*.95, drift*.8); al = max(al, drift*.8);
  return vec4(v/max(al, .001), al*smoothstep(.02, .35, life));
}`,
  };

  /* ── Smoke and fog ──
   One gas, two habits: smoke rises from where it is fed, fog lies in a bank and closes again after it is stirred.
   A fluid simulation carries it (section 5) and one lamp lights it. The light is followed from the lamp through the gas,
   so thick parts shade what lies behind them, and solid things throw shafts. */

  const GAS = `
uniform vec4 uGas, uLamp; uniform vec2 uWind, uPhase;       // gas: 1 for fog, level, speed, size of a puff. lamp: place, reach, power
float along(vec2 p){                               // 0 at the side the gas comes from, 1 at the far side
  vec2 q = (p - uBox.xy)/uBox.zw;
  if (uFrom == 0) return q.y;
  if (uFrom == 1) return 1. - q.y;
  if (uFrom == 2) return q.x;
  if (uFrom == 3) return 1. - q.x;
  if (uFrom == 4) return clamp(-edge(p)/(.5*min(uBox.z, uBox.w)), 0., 1.);
  if (uFrom == 5) return length((q - .5)*2.)*.8;
  return 0.;
}
float bank(vec2 p, float t){                       // how thick the fog wants to be at this spot
  vec2 w = p - uWind*t; float L = uGas.w, s = along(p), n = noise(w/(L*1.7), t*.11), m = noise(w/(L*.62) + 9., t*.23);
  float top = uGas.y*1.35 + .16*n + .06*m, d = uFrom > 5 ? 1. : smoothstep(top, top - .5*uGas.y - .08, s);     // half as thick where --phlo-fill says
  return d*(.30 + .70*uHeat)*clamp(.70 + .42*n + .26*m, .10 + .60*clamp(uHeat - 1., 0., 1.), 1.3);
}
`;

  const CLOUD = `
#define OWN_FILL
#define OWN_CALM
uniform sampler2D uState, uFlow, uLight; uniform float uLayer, uWipe;
vec3 wisps(vec2 p, float s, vec4 d){                // fine threads that travel with the gas: value and slope
  vec3 a = noised((p - d.xy)/s + uPhase.x*7.3, uT*.35), b = noised((p - d.zw)/s + uPhase.y*7.3 + 3.7, uT*.35);
  vec3 a2 = noised((p - d.xy)*2.3/s + a.yz*.32 + 5., uT*.6), b2 = noised((p - d.zw)*2.3/s + b.yz*.32 + 9., uT*.6);
  float k = fract(uPhase.x), u = 1. - abs(2.*k - 1.), w = 1. - u;
  return (u*(a + vec3(.5, 1.15, 1.15)*a2) + w*(b + vec3(.5, 1.15, 1.15)*b2))/sqrt(u*u + w*w)*vec3(1., 1./s, 1./s);
}
vec4 phlo(vec2 p, float life){
  vec2 uv = p/uSize, e = 3./uSize; bool fog = uGas.x > .5;
  float calm = uHasMask > .5 ? soft(p).g*uCalm : 0.;
  vec4 g = texture(uState, uv), f = texture(uFlow, uv); vec3 l = texture(uLight, uv).rgb;
  float s = clamp(uGas.w*(fog ? .62 : .34), 9., fog ? 90. : 46.), r = g.r; vec3 n = wisps(p, s, f);
  // threads show most where the gas is thin
  float cut = fog ? .34 : .72; r = max(r + cut*n.x*r*exp(-r*(fog ? .6 : .7)) - .012, 0.);
  vec2 slope = vec2(texture(uState, uv + vec2(e.x, 0.)).r - texture(uState, uv - vec2(e.x, 0.)).r, texture(uState, uv + vec2(0., e.y)).r - texture(uState, uv - vec2(0., e.y)).r)/6. + n.yz*r*.35;
  // from the lamp
  vec2 to = uLamp.xy - p; float far = length(to); to /= max(far, 1.);
  float fall = 1./(1. + far*far/(uLamp.z*uLamp.z)), shade = l.r, lit = shade*fall*uLamp.w;
  float relief = clamp(dot(slope, to)*-13., -.6, 1.);
  float front = 1.;
  if (uLayer > .5){                                 // the part in front of the content, and the part behind it
    float low = uFrom < 4 ? 1. - along(p) : .5; front = clamp(.16 + .55*low*low + .34*n.x*.5 + .22*noise((p - f.xy)/(s*3.1) + 40., uT*.2), .04, .86);
    front = uLayer > 1.5 ? front : 1. - front*.72;
  }
  float x = (fog ? .07 + .13*fall : .14) + .15*l.g + (fog ? 0. : .20*g.g) + .98*(1. - exp(-1.45*lit*(1. + .5*relief))) + .08*relief*(.4 + shade);
  float body = 1. - exp(-r*front*(uWipe > 0. ? 2.6 + 3.*clamp(uHeat - 1., 0., 1.) : 1.8));
  vec3 c = pal(clamp(x, .02, 1.));
  float a = body*(1. - .66*calm)*smoothstep(.0, .5, life), halo = fog ? exp(-far/(uLamp.z*.16))*uLamp.w*shade*(uLayer > 1.5 ? .35 : 1.)*(.06 + .94*min(r*1.4, 1.)) : 0.;
  c = mix(c, pal(.97), halo*.75); a = max(a, halo*.8);
  if (uSize.x > uBox.z + 1. || uSize.y > uBox.w + 1.){       // thin out before the canvas ends
    vec4 m = vec4(p, uSize - p), room = vec4(uBox.xy, uSize - uBox.xy - uBox.zw); m = mix(vec4(1.), smoothstep(vec4(0.), max(room*.75, 1.), m), step(.5, room)); a *= m.x*m.y*m.z*m.w;
  }
  return vec4(c, a);
}`;
  EFFECTS.smoke = {
    palette: "ash",
    from: "bottom",
    res: 0.8,
    sim: "gas",
    gas: 1,
    glsl: GAS + CLOUD,
  };
  EFFECTS.fog = {
    palette: "mist",
    from: "bottom",
    res: 0.7,
    sim: "gas",
    gas: 2,
    same: "smoke",
    glsl: GAS + CLOUD,
  };

  /* ── Gold ──
   Metal that does not move. The shapes come from the page: letters and boxes become a landscape (section 5), and this lights it.
   What you see is what the metal reflects: a studio with a horizon and lamps, itself, the page around it, and your pointer. */

  const FINISH = {
    satin: 0,
    mirror: 1,
    brushed: 2,
    spun: 3,
    hammered: 4,
    leaf: 5,
  };
  const METAL = `
#define OWN_FILL
#define OWN_CALM
uniform sampler2D uRelief, uDeep; uniform vec4 uLamp, uForm, uEye; uniform vec3 uAround; uniform float uGleam; uniform int uFinish;     // form: bevel, rim, depth, plate
vec3 dents(vec2 p){                                 // hammer blows: slope of the nearest dent, and how close its edge is
  vec2 c = floor(p), f = p - c, best = vec2(0.); float a = 9., b = 9.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){
    vec2 o = vec2(i, j), h = h22(c + o + floor(uSeed)), d = o + .5 + (h - .5)*.80 - f; float l = dot(d, d);
    if (l < a){ b = a; a = l; best = -d; } else if (l < b) b = l;
  }
  return vec3(best, sqrt(b) - sqrt(a));
}
float hairs(float y, float x, float cut){           // fine scratches of random length along x
  float a = 0.; for (int i = 0; i < 3; i++){ float f = float(i), row = floor(y*(1. + f*.7) + f*31.), h = h21(vec2(row, 5. + f)); a += h21(vec2(row, floor(x/cut*(1. + f*.4) + h*37.))) - .5; } return a*.5;
}
struct Skin { vec2 s; float rough, wear, line; vec2 along; };      // small slopes, blur of the reflection, brightness, and the direction of a grain
Skin skin(vec2 p, float top, float calm){
  Skin k; k.s = noised(p/(210.*uScale) + uSeed, 0.).yz*.045; k.wear = 0.; k.line = 0.; k.along = vec2(1., 0.);
  float field = (1. - .94*top)*(1. - calm);
  if (uFinish == 1){ k.s += noised(p/(83.*uScale) + 9., 0.).yz*.022; k.rough = .02; }
  else if (uFinish == 2){ float h = hairs(p.y/(1.15*uScale), p.x, 150.*uScale); k.s.y += h*.20*field; k.wear = h*.34*field; k.line = field; k.rough = mix(.045, .20, field); }
  else if (uFinish == 3){                           // turned on a lathe: rings around the middle
    vec2 o = p - uBox.xy - uBox.zw*.5; float r = length(o); vec2 n = o/max(r, .5); float a = atan(o.y, o.x), h = hairs(r/(1.15*uScale), a*max(r, 20.), 130.*uScale);
    k.s += n*h*.18*field; k.wear = h*.30*field; k.along = vec2(-n.y, n.x); k.line = field; k.rough = mix(.045, .20, field); }
  else if (uFinish == 4){ vec3 d = dents(p/(33.*uScale)); float e = smoothstep(.0, .22, d.z); k.s += d.xy*.62*(.45 + .55*e)*field; k.rough = mix(.03, .06, field); k.wear = .22*(1. - e)*field; }
  else if (uFinish == 5){                           // beaten thin, laid on by hand, never quite flat
    vec2 q = p/uScale; vec3 a = noised(q/37. + 4., 0.), b = noised(q/9. + a.yz*.30, 0.), t = vec3(turn(ivec2(3, floor(uSeed) + 5.), 0.), 0.); vec2 u = vec2(dot(q, t.xy), dot(q, vec2(-t.y, t.x)))/92. + a.yz*.018 + b.yz*.006;
    vec2 c = floor(u + vec2(0., .37*mod(floor(u.x), 2.))), f = fract(u + vec2(0., .37*mod(floor(u.x), 2.))), h = h22(c + 71.); float seam = min(min(f.x, 1. - f.x), min(f.y, 1. - f.y))*92., w = .30 + .70*field;
    k.s += ((h - .5)*.13 + a.yz*.070 + b.yz*.040)*w; k.rough = .11 + .08*h.y; k.wear = ((h.x - .5)*.24 + .10*b.x + .34*exp(-seam*seam*.5) - .16*exp(-(seam - 3.4)*(seam - 3.4)*.25))*w; }
  else { k.rough = mix(.045, .34, field); k.s += (h22(gl_FragCoord.xy) + h22(gl_FragCoord.xy + 57.) - 1.)*.055*field; k.wear = (h21(gl_FragCoord.xy + 13.) - .5)*.10*field; }      // sand-blasted field, polished tops
  k.rough = mix(k.rough, .40, calm*.85);
  return k;
}
float lobe(vec3 r, vec3 d, float s, float a, float k){ float q = s/(1. + s*k*k*2.4); return a*(.25 + .75*q/s)*exp(q*(dot(r, d) - 1.)); }
float room(vec3 r, float k){                        // the photo studio around the metal, blurred by k
  float w = .010 + k*.9, y = r.y + .050*sin(r.x*4.3 + .8) + .018*sin(r.x*11.);
  float e = max(.46 + .54*r.y - .30*r.x, .025);     // walls: light from the upper left
  float line = smoothstep(-w, w, y), near = exp(-abs(y)*3.4)*r.z*r.z*(1. - min(k*1.7, .8)); e = mix(e*mix(1., mix(.16, 1.55, line), near), .66, min(k*1.15, .45));     // a dark floor meets a bright sky, and dull metal blends them
  vec2 b = abs(vec2(r.x + .33, r.y - .57)) - vec2(.30, .115); e += 2.6*smoothstep(w*.7 + .012, -w*.7 - .012, max(b.x, b.y))/(1. + k*5.);      // a soft box
  b = abs(vec2(r.x - .66, r.y - .16)) - vec2(.035, .40); e += 1.9*smoothstep(w*.6 + .015, -w*.6 - .015, max(b.x, b.y))/(1. + k*7.);            // a strip light
  e += lobe(r, vec3(.05, .96, .27), 16., 1.1, k) + lobe(r, vec3(-.93, -.18, .32), 30., .75, k) + lobe(r, vec3(.42, -.82, .39), 26., .50, k) + lobe(r, vec3(-.55, -.62, .56), 60., .35, k);
  float s = dot(r.xy, vec2(.79, .61)) + .012*sin(r.y*9.), v = w*.45 + .006; e += (.95*(smoothstep(-v, v, s - .035) - smoothstep(-v, v, s - .150)) + .75*(smoothstep(-v, v, s - .185) - smoothstep(-v, v, s - .210)) + .60*(smoothstep(-v, v, s + .235) - smoothstep(-v, v, s + .150)))*smoothstep(.62, .20, length(r.xy))/(1. + k*7.);      // tall windows behind you
  float g = dot(r.xy, vec2(.82, -.57)) - uGleam; e += 3.*exp(-g*g/(.0022 + k*.05))*step(uGleam, 2.5)/(1. + k*3.);      // now and then a gleam runs across
  return e;
}
float shade(vec2 p, vec3 l, float h){               // does something stand between here and the lamp
  vec2 d = normalize(l.xy + 1e-4); float up = max(l.z/max(length(l.xy), .05), .62), s = 1.;
  for (int i = 1; i < 11; i++){ float x = float(i)*uForm.x*.32; s = min(s, 1. - smoothstep(0., .26, (textureLod(uRelief, (p + d*x)/uSize, 0.).z*uForm.z - h - x*up)/(uForm.x*.55 + x*.12))); }
  return s;
}
float light(vec2 p, out float dive, out float deep){ // how much light this spot sends to the eye
  vec2 uv = p/uSize, e = vec2(3., 0.); vec4 g = texture(uRelief, uv); vec3 d = texture(uDeep, uv).rgb;
  vec3 near = soft(p); float calm = max(near.g*uCalm, .90*smoothstep(.03, .22, near.b)*(1. - near.r)),      // an engraver polishes the ground around small words
    top = g.w, cut = uHasMask > .5 ? mask(p).b : 0.; Skin k = skin(p, top, calm);
  vec2 drape = vec2(texture(uDeep, (p + e.xy)/uSize).b - texture(uDeep, (p - e.xy)/uSize).b, texture(uDeep, (p + e.yx)/uSize).b - texture(uDeep, (p - e.yx)/uSize).b)/6.*uForm.x*.42*(1. - top);     // foil sags around what stands under it
  vec2 s = (g.xy + drape)*uForm.z; float flat_ = exp(-dot(s, s)*30.); s.y -= .13*top*flat_;           // polished tops lean towards the sky
  vec3 N = normalize(vec3(-(s + k.s), 1.)), V = normalize(vec3(uEye.xy - p, uEye.z)), R = reflect(-V, N);
  float hollow = clamp((d.g - g.z)*uForm.z/(uForm.x*.62 + 1.), -1., 1.), proud = clamp((g.z - d.r)*uForm.z/(uForm.x*.16 + .5), 0., 1.);
  float L = room(R, k.rough); deep = clamp(max(hollow, 0.) + cut*.75, 0., 1.); L *= mix(.80, 1.12, top);
  dive = smoothstep(.10, -.32, R.z);                // the reflected ray hits the metal beside it
  L = mix(L, .10 + .50*room(vec3(R.xy, abs(R.z)), .25), dive*.8);
  vec3 to = vec3(uLamp.xy - p, uLamp.z - g.z*uForm.z); float far = length(to); to /= far; float fall = uLamp.w/(1. + far*far/(uEye.w*uEye.w));
  vec3 h = normalize(to + V); float a = max(k.rough*k.rough, .0006) + .0016, nh = max(dot(N, h), 0.), q = nh*nh*(a*a - 1.) + 1., key = min(a*a/(PI*q*q)*.050, 7.);
  if (k.line > .01){                                // a grain spreads every lamp into a band across it
    vec3 T = vec3(k.along, 0.); float th = dot(T, h), w = 0.; key = mix(key, 1.9*pow(max(1. - th*th, 0.), 60.) + .30*pow(max(1. - th*th, 0.), 7.), k.line);
    th = dot(T, normalize(vec3(-.42, .60, .68) + V)); w += 1.5*pow(max(1. - th*th, 0.), 34.); th = dot(T, normalize(vec3(.86, .18, .47) + V)); w += .8*pow(max(1. - th*th, 0.), 70.);
    L = mix(L, L*.42 + w*.62, k.line); }
  key = key*step(0., dot(N, to)) + .26*pow(max(dot(N, to), 0.), 3.);
  L = mix(L, max(L, .80), calm*.75*(1. - top));      // dark lettering always finds light ground
  L *= 1. - .70*deep; L += (key*fall*1.25 + .06)*mix(shade(p, to, g.z*uForm.z), 1., .22);
  return max(L*(1. + k.wear) + proud*(.22 + .5*fall), 0.);
}
vec4 phlo(vec2 p, float life){
  float dive, deep, L = light(p, dive, deep), sd = edge(p), px = max(uPx, .5)*.75;
  float x = 1. - exp(-L*(.55 + .55*uHeat)); x *= 1. - .22*deep;
  vec3 c = pal(x) + pal(.99)*max(L - 1.7, 0.)*.22, R0 = pal(.70);
  float a = uForm.w > .5 ? smoothstep(px, -px, sd) : mask(p).r;
  c = mix(c, uAround*R0*1.15, dive*.60*smoothstep(-uForm.x*1.2, 0., uForm.w > .5 ? sd : -9.));                       // the outer edge picks up the page
  float laid = 1.;
  if (uFill < 1.){                                  // gold leaf torn at the end
    float n = noise(p/19., 0.)*10. + noise(p/6. + 4., 0.)*4. + noise(p/2.2, 0.)*1.4, e = p.x - uBox.x - (uBox.z + 34.)*uFill + 17. + n; a *= smoothstep(.7, -.7, e/max(uPx, .5)); laid = smoothstep(9., -9., e); c *= 1. + .5*smoothstep(4., 0., abs(e));
  }
  if (uSize.x > uBox.z + 1. || uSize.y > uBox.w + 1. || uForm.w < .5){          // the shadow it throws on the page
    vec2 off = normalize(uBox.xy + uBox.zw*.5 - uLamp.xy + vec2(.01, -uBox.w*.6))*uForm.x*.8; float s = uForm.w > .5 ? smoothstep(uForm.x*2.2, -uForm.x*2.2, edge(p - off)) : texture(uDeep, (p - off)/uSize).b;
    vec4 m = vec4(p, uSize - p), rm = vec4(uBox.xy, uSize - uBox.xy - uBox.zw); m = smoothstep(vec4(0.), max(rm, 1.), m); s *= .48*laid*m.x*m.y*m.z*m.w; float t = a + s*(1. - a); c = c*a/max(t, .001); a = t;
  }
  return vec4(c, a);
}`;
  EFFECTS.gold = {
    palette: "gold",
    from: "all",
    res: 1,
    sim: "relief",
    metal: true,
    glsl: METAL,
  };

  /* ── Stars and space ──
   stars: a flight through single stars. Each one is its own small quad, so its trail can be as long as the speed asks for.
   space: a nebula, worked out once and then only lit. Dust and gas come from noise, and a star shines through them. Its light
   is followed through the dust, so the clouds get bright rims on its side and throw shadows on the other. */

  const SKY = `
#define OWN_FILL
uniform vec4 uLens, uNova[4], uSun; uniform float uWarp, uOwn, uCut; uniform vec4 uBody[4]; uniform float uRound[4], uGlyph;      // lens: place, Einstein radius, strength. nova: place, age, power. sun: place, light, reach
vec2 bend(vec2 p){                                 // where the light that arrives here set out from: the pointer is a small black hole
  if (uLens.w < .003) return p;
  vec2 d = p - uLens.xy; float e = uLens.z*uLens.z; return p - d*e*uLens.w/max(dot(d, d), e*.10);
}
float inside(vec2 p){                              // in the element, up to --phlo-fill, and fading out in the room around it
  vec2 o = max(max(uBox.xy - p, p - uBox.xy - uBox.zw), 0.)/max(max(uBox.xy, uSize - uBox.xy - uBox.zw), 1.);      // letters may stick out
  return (uFrom == 7 ? 1. : max(1. - length(o), 0.))*(uCut < 1. ? smoothstep(.6, -.6, (p.x - uBox.x - uBox.z*uCut)/max(uPx, .5)) : 1.);
}
vec3 rimOf(vec2 p){                                // what stands in front of the stars gets an edge of light on the sunny side: letters from the mask, round things as planets with an atmosphere
  vec3 c = vec3(0.); vec2 l = uSun.xy - p; l /= max(length(l), 1.);
  for (int i = 0; i < 4; i++) if (uBody[i].z > 0.){
    vec2 o = p - uBody[i].xy; float R = min(uBody[i].z, uBody[i].w), d = max(sdBox(o, uBody[i].zw, uRound[i]), 0.), w = clamp(R*.075, 1.5, 14.), s = max(dot(o/max(length(o), 1.), l)*.55 + .45, 0.);
    c += (pal(.96)*exp(-d/max(w*.22, 1.))*1.1 + pal(.86)*exp(-d/w)*.55)*s*s*s;
  }
  float k = soft(p).b*(1. - mask(p).b); if (k < .004) return c;
  vec2 e = vec2(2.5, 0.), g = vec2(soft(p + e.xy).b - soft(p - e.xy).b, soft(p + e.yx).b - soft(p - e.yx).b), n = -g/max(length(g), 1e-4);
  float s = max(dot(n, l)*.62 + .38, 0.); return c + pal(.80)*k*k*s*s*5.5*uGlyph;
}
vec3 dustOf(vec2 p){                               // a haze of stars too small to see, in words that are written in stars
  float w = soft(p).r; return w < .01 ? vec3(0.) : pal(.90)*w*w*(.030 + .105*pow(.5 + .5*fbm(p/38. + uSeed, uT*.05), 2.))*uHeat*smoothstep(.55, 1., uFill);
}
`;
  EFFECTS.stars = {
    palette: "starlight",
    from: "center",
    res: 1,
    sim: "sky",
    glsl:
      SKY +
      `
vec4 phlo(vec2 p, float life){                      // only the sky itself: the stars are drawn over it
  float a = (1. - uOwn)*(uSize.x > uBox.z || uSize.y > uBox.w ? smoothstep(uPx, -uPx, edge(p)) : 1.), r = length(p - uSun.xy)/uSun.w; vec3 c = pal(0.);
  vec3 g = pal(.94)*uWarp*uWarp*(.30*exp(-r*7.) + .05*exp(-r*1.6))*uSun.z*step(uPixel, 1.5);                  // light piles up ahead when you go fast
  if (uHasMask > .5) g += dustOf(p) + rimOf(p);
  float ga = clamp(max(g.r, max(g.g, g.b))*1.6, 0., 1.), k = max(a, ga);
  return vec4((c*a + g)/max(k, .001), k*inside(p)*smoothstep(.04, .5, life));
}`,
  };

  EFFECTS.space = {
    palette: "orion",
    from: "all",
    res: 1,
    sim: "sky",
    deep: true,
    glsl:
      SKY +
      `
uniform sampler2D uCloud, uWas, uShine; uniform vec4 uMap, uLean; uniform vec2 uWide; uniform float uFade;      // map: middle of the picture, its size. lean: how far the back and the front have moved
uniform vec3 uDisc;                                // a galaxy is a tilted disc that turns: direction of the tilt, how much, how far it has turned
vec4 cloud(vec2 q){ vec4 a = texture(uCloud, q); return uFade < 1. ? mix(texture(uWas, q), a, uFade) : a; }
vec2 spot(vec2 x, vec2 lean){                      // the place in the picture that shows here
  vec2 d = x - uMap.xy - lean; if (uDisc.y >= 1.) return d/uMap.zw + .5;
  float a = cos(uDisc.x), b = sin(uDisc.x), c = cos(uDisc.z), s = sin(uDisc.z); d = mat2(a, -b, b, a)*d; d.y /= uDisc.y; return mat2(c, -s, s, c)*d/uMap.zw + .5;
}
vec4 phlo(vec2 p, float life){
  vec2 x = bend(p), q = spot(x, uLean.xy); float r = length((x - uSun.xy)/uWide)/uSun.w;
  vec4 a = cloud(q), l = texture(uShine, q); float front = uDisc.y < 1. ? a.b : cloud(spot(x, uLean.zw)).b;
  float skin = a.r*l.r, gas = a.g*(.16 + .84*l.g), ion = uDisc.y < 1. ? a.a : clamp(1.25*exp(-r*r*2.6)*l.g + .75*(a.a - .5), 0., 1.);     // dust that faces the star, gas in its light, and gas hot enough to change colour
  vec3 c = pal(.045)*.6 + mix(pal(clamp(.16 + .50*gas, 0., .70)), pal(clamp(.875 + .10*gas*gas, 0., 1.)), smoothstep(.25, .85, ion))*gas*1.25;
  c *= exp(-a.r*2.3); c += pal(clamp(.36 + .40*skin, 0., .76))*skin*2.3;
  c *= exp(-front*(1.7 - .9*exp(-r*r*4.))) * (.12 + .88*uHeat);
  for (int i = 0; i < 4; i++) if (uNova[i].w > .001){                                    // the light of a nova rolls out through the clouds, and lights them again as it passes
    float t = uNova[i].z, d = length(x - uNova[i].xy)/uSun.w, o = d - t*.60, w = (o > 0. ? .025 : .06) + .06*t, e = exp(-o*o/(w*w))*uNova[i].w*exp(-t*.72);
    c += mix(pal(.60), pal(.93), smoothstep(-.8, .4, o/w))*e*(a.g*1.1 + a.r*1.5 + .025)*1.15*exp(-front*1.2);
  }
  if (uLens.w > .003){                              // its shadow, and the ring of light that has been all the way around it
    vec2 d = p - uLens.xy; float l = max(length(d), .5), s = l/(uLens.z*sqrt(uLens.w)), k = (s - .482)/.018, h = (s - .53)/.075, side = .5 + .5*dot(d/l, vec2(cos(uT*.7), sin(uT*.7)));
    c = c*smoothstep(.42, .50, s) + (pal(.97)*exp(-k*k)*(.35 + .85*side) + pal(.76)*exp(-h*h)*.42*side*side*side*step(.47, s))*uLens.w;
  }
  float al = 1.;
  if (uHasMask > .5){ vec3 s = soft(p); if (uFrom == 7){ al = mask(p).r; c += pal(.94)*smoothstep(.80, .5, s.r)*.30; } else c = c*(1. - .78*s.r*smoothstep(.55, 1., uFill)) + dustOf(p); c += rimOf(p); }
  return vec4(c, al*inside(p)*smoothstep(.04, .62, life));
}`,
  };

  /* ── Fireworks ──
   Every spark is worked out from its number and the age of its shell, with drag and gravity, so its trail is the true curve it
   has flown. This part draws what the sparks light up: smoke from earlier shells, still water, and the edges of letters and boxes. */

  const SHOW = `
#define OWN_FILL
uniform vec4 uLamp[6], uPuff[8], uWords[8]; uniform vec3 uTint[6], uWordInk[8]; uniform float uOwn, uShore, uWind, uFlat;      // lamps: place, reach, light. puffs: place, size, density. shore: height of the waterline, or -1
float open(vec2 p){                                // sparks may fly out into the room around the element, and fade at its very edge
  vec2 o = max(max(uBox.xy - p, p - uBox.xy - uBox.zw), 0.)/max(max(uBox.xy, uSize - uBox.xy - uBox.zw), 1.); return smoothstep(1., .62, length(o));
}
vec3 air(vec2 p, float w){                         // smoke that hangs where shells have opened, lit by the ones that open now
  float d = 0.; vec3 l = vec3(0.), far = vec3(0.); float unit = min(uBox.z, uBox.w)*.5 + 40.;
  for (int i = 0; i < 8; i++) if (uPuff[i].w > .003){ vec2 o = (p - uPuff[i].xy)/uPuff[i].z; d += uPuff[i].w*exp(-dot(o, o)*1.5); }
  for (int i = 0; i < 6; i++) if (uLamp[i].w > .003){ vec2 o = p - uLamp[i].xy; float r = dot(o, o)/(uLamp[i].z*uLamp[i].z); l += uTint[i]*uLamp[i].w/(1. + r*1.6); far += uTint[i]*uLamp[i].w*exp(-r*.55); }
  d = 1. - exp(-d*.95); if (d > .006){ vec2 q = (p - vec2(uWind, 0.))/(unit*.42*uScale); float a = fbm(q*vec2(1., 1.25) + uSeed, uT*.10), b = noise(q*2.6 + a*1.4 + 7., uT*.16); d *= smoothstep(-.35, .75, a*1.15 + b*.45); }
  return l*d*.46 + far*.015 + pal(.30)*d*.030;
}
vec3 rimOf(vec2 p){                                // letters and boxes catch the light of every shell on the side that faces it
  float k = soft(p).b*(1. - mask(p).b); if (k < .004) return vec3(0.);
  vec2 e = vec2(2.5, 0.), g = vec2(soft(p + e.xy).b - soft(p - e.xy).b, soft(p + e.yx).b - soft(p - e.yx).b), n = -g/max(length(g), 1e-4); vec3 c = vec3(0.);
  for (int i = 0; i < 6; i++) if (uLamp[i].w > .003){ vec2 o = uLamp[i].xy - p; float r = length(o), s = max(dot(n, o/max(r, 1.))*.7 + .3, 0.); c += uTint[i]*uLamp[i].w*s*s/(1. + r*r/(uLamp[i].z*uLamp[i].z*2.2)); }
  return c*k*k*3.4;
}
vec3 haze(vec2 p){                                 // the glow of many small flames inside a word
  float w = soft(p).r; if (w < .01) return vec3(0.); vec3 c = vec3(0.);
  float best = -9.; for (int i = 0; i < 8; i++) if (uWords[i].z > 0.){ vec2 a = p - uWords[i].xy, b = uWords[i].zw - a; float d = min(min(a.x, b.x), min(a.y, b.y)); if (d > best){ best = d; c = uWordInk[i]; } }
  return c*w*w*(.10 + .09*noise(p/9. + uSeed, uT*3.))*smoothstep(.45, 1., uFill)*min(uHeat, 1.);
}
`;
  EFFECTS.fireworks = {
    palette: "gala",
    from: "bottom",
    res: 1,
    sim: "show",
    over: true,
    glsl:
      SHOW +
      `
vec4 phlo(vec2 p, float life){
  float a = (1. - uOwn)*(uSize.x > uBox.z || uSize.y > uBox.w ? smoothstep(uPx, -uPx, edge(p)) : 1.), dive = uShore - p.y; vec3 c, base = pal(0.);
  if (uShore > 0. && dive > 0.){                   // still water: the same air upside down, drawn out by small waves that grow towards the shore
    float far = dive/max(uShore - uBox.y, 1.), w = noise(vec2(p.x/(26. + dive*.9), dive/(1.6 + dive*.055)), uT*.9), v = noise(vec2(p.x/(90. + dive*2.) + 9., dive/(5. + dive*.12)), uT*.5);
    vec2 q = vec2(p.x + (w*3. + v*7.)*(.3 + far*2.2), uShore + dive/uFlat + (w + v)*(2. + far*14.)); c = air(q, 1.)*(.80 - .30*far);
    for (int i = 0; i < 6; i++) if (uLamp[i].w > .003){ float x = (q.x - uLamp[i].x)/(uLamp[i].z*(.16 + .20*far)), y = (q.y - uLamp[i].y)/(uLamp[i].z*.8); c += uTint[i]*uLamp[i].w*exp(-x*x - y*y)*smoothstep(-.25, .8, w + v*.6)*.22; }
    c += pal(.42)*.010*smoothstep(.45, .9, w + v*.4)*(1. - far*.6); c += (pal(.80)*.05 + c*1.4)*exp(-dive/1.4);
  } else c = air(p, 0.);
  if (uHasMask > .5) c += haze(p) + rimOf(p);
  c *= .15 + .85*min(uHeat, 1.); float ga = clamp(max(c.r, max(c.g, c.b))*2.2, 0., 1.), k = max(a, ga);
  return vec4((base*a + c)/max(k, .001), k*open(p)*smoothstep(.0, .3, uBreath));
}`,
  };

  /* ── Snow ──
   Flakes fall at every distance and drift with a wind that the pointer stirs. Letters, boxes, the element's own top edge and its
   floor are ledges: snow settles on them, slides where it is too steep, and falls off when it is shaken. */

  const SNOW = `
#define OWN_FILL
#define OWN_CALM
uniform float uOwn, uGround, uLayer; uniform vec3 uMoon;   // ground: height of the far drift in px. moon: where the light comes from
float glint(vec2 p, float share){                  // single crystals that flash as the light moves
  vec2 c = floor(p/2.6), h = h22(c + 31.), o = fract(p/2.6) - .25 - .5*h; float t = sin(h.x*90. + uT*(.5 + h.y) + dot(p, uMoon.xy)*.035); return step(1. - share, h21(c + 7.))*pow(max(t, 0.), 26.)*exp(-dot(o, o)*16.);
}
vec3 white(vec3 n, float shade){                   // snow is lit from all around, and blue where the lamp does not reach
  float d = clamp(dot(n, normalize(uMoon))*.55 + .45, 0., 1.); return pal(mix(.42, 1., d*d*(3. - 2.*d))*(1. - .30*shade));
}
`;
  EFFECTS.snow = {
    palette: "moonlight",
    from: "all",
    res: 1,
    sim: "snow",
    both: true,
    glsl:
      SNOW +
      `
vec4 phlo(vec2 p, float life){                      // the night behind it, a far drift, and words made of snow
  float up = clamp((p.y - uBox.y)/uBox.w, 0., 1.), a = uLayer > 1.5 ? 0. : (1. - uOwn)*(uSize.x > uBox.z || uSize.y > uBox.w ? smoothstep(uPx, -uPx, edge(p)) : 1.);
  vec3 c = mix(pal(.12), pal(0.), smoothstep(0., .8, up))*a; float k = a;
  if (uLayer < 1.5 && uGround > 0. && edge(p) < 0.){
    float y = p.y - uBox.y, h = uGround*(1.15 + .55*noise(vec2(p.x/(uGround*4.2) + uSeed, 3.), 0.) + .20*noise(vec2(p.x/(uGround*1.3), 8.), 0.)), m = smoothstep(-1.2, 1.2, (h - y)/max(uPx, .8)); float d = h - y; c = mix(c, mix(pal(.31 + .05*noise(vec2(p.x/60., d/14.), 0.)), pal(.17), smoothstep(0., h*.9, d)) + pal(.60)*.35*exp(-max(d, 0.)/5.), m); k = max(k, m);
  }
  if (uHasMask > .5 && uLayer < 1.5){ float w = mask(p).r; if (w > .01){
    vec2 e = vec2(2., 0.); vec3 n = normalize(vec3(soft(p - e.xy).r - soft(p + e.xy).r, soft(p - e.yx).r - soft(p + e.yx).r, .42)) + vec3(0., 0., .25); vec3 s = white(n, .10 + .12*noise(p/1.8, 0.) + .10*noise(p/13., 1.)) + glint(p, .05*uSparks)*2.; c = mix(c, s, w); k = max(k, w); } }
  return vec4(c/max(k, .001), k*smoothstep(.0, .3, uBreath));
}`,
  };

  /* ── Frost ──
   Feathers of ice, grown once: a curved stem, branches, and twigs on the branches. What is kept is the moment the ice reaches each
   place, so it can grow, melt under a warm finger, and freeze again crystal by crystal. */

  const FROST = `
#define OWN_FILL
#define OWN_CALM
uniform sampler2D uIce, uMelt; uniform float uOwn, uFront, uGrows; uniform vec4 uCrack[3], uDrop[12]; uniform vec3 uSun;      // front: how far the ice has come. crack: place, reach, strength. drop: place, size, speed. sun: place, reach of the light behind the glass
vec2 crack(vec2 p, vec4 k, out float line){        // a star of breaks. Returns how far the splinter here has moved
  vec2 o = p - k.xy; float r = length(o), a = atan(o.y, o.x), n = 11., s = floor(k.x + k.y); float x = (a/TAU + .5)*n + .55*noise(vec2(a*2.2 + s, r/46.), 0.) + .16*noise(vec2(a*7., r/13. + s), 0.), i = floor(x), f = x - i; i = mod(i, n);
  vec2 h = h22(vec2(i, s)), g = h22(vec2(mod(i + 1., n), s)); float w = TAU/n*r, d0 = f*w, d1 = (1. - f)*w, len = uCrackLen();
  float y = pow(r/(20. + 13.*h.x), .82) + h.y, j = floor(y), fy = y - j, ring = min(fy, 1. - fy)*(24. + 13.*h.x), on = step(r, k.z);
  float ray = max(smoothstep(1.5, .3, d0)*step(r, len*(.35 + .65*h.y)), smoothstep(1.5, .3, d1)*step(r, len*(.35 + .65*g.y))), arc = smoothstep(1.3, .3, ring)*step(.38, h21(vec2(i*7. + j, s)))*step(r, len*(.18 + .34*h.x))*step(6., r);
  line = max(ray, arc)*on*k.w; return (h22(vec2(i*3. + j*17., s + 5.)) - .5)*7.*on*k.w*smoothstep(len*.8, 0., r);
}
`.replace("uCrackLen()", "(.30*min(uBox.z, uBox.w) + 60.)");
  EFFECTS.frost = {
    palette: "glacier",
    from: "edges",
    res: 1,
    sim: "frost",
    over: true,
    glsl:
      FROST +
      `
vec4 cell_(vec2 p, float s){ vec2 c = floor(p/s), h = h22(c + 19.); return vec4(fract(p/s) - .5 - .5*(h - .5), h21(c + 3.), h.x); }
vec4 phlo(vec2 p, float life){
  float inside_ = smoothstep(uPx*.7, -uPx*.7, edge(p)), px = max(uPx, .6), line = 0.; vec2 q = p, m = texture(uMelt, p/uSize).rg;
  for (int i = 0; i < 3; i++) if (uCrack[i].w > .004){ float l; q += crack(p, uCrack[i], l); line = max(line, l); }
  vec2 to = uSun.xy - p; float far = length(to), lamp = exp(-far*far/(uSun.z*uSun.z)), wide = exp(-far/(uSun.z*1.5)); vec2 l = to/max(far, 1.);
  // the ice that is here by now, and has not been melted: first the tips of the twigs go, and the stems come back first
  vec4 ice = texture(uIce, q/uSize); float solid = step(ice.r, 1.4), h = ice.g*solid, fine = ice.a, dir = ice.b*PI, thr = .20 + .60*(1. - fine), dry = 1. - smoothstep(thr - .13, thr + .13, m.r + .10*noise(p/5., 2.)*step(.02, m.r));
  float on = smoothstep(0., .010, uFront*1.03 - ice.r)*solid*dry, tip = exp(-max(uFront*1.03 - ice.r, 0.)*46.)*on*uGrows;
  float facet = abs(dot(vec2(cos(dir), sin(dir)), l)); float sway = .5 + .5*sin(dir*2. + ice.r*9. + uT*.13); facet = pow(facet, 4.)*(.35 + .9*sway); float cut = texture(uIce, (q + l*px*1.3)/uSize).g - texture(uIce, (q - l*px*1.3)/uSize).g;
  float rime = exp(edge(p)/(.055*min(uBox.z, uBox.w) + 7.))*smoothstep(.0, .35, uFront)*dry*(uFrom == 4 || uFrom == 6 ? 1. : 0.), grain = .5 + .5*noise(p/1.5, 1.), dust = smoothstep(.55, 1., grain)*(.10 + .55*rime) + rime*.18;      // fine hoar near the frame
  float body = on*(.055 + .36*facet + .07*noise(p/23. + uSeed, 3.)), ridge = on*(h*h*(.40 + .75*facet + .25*sway) + max(cut, 0.)*.75), shade = on*max(-cut, 0.);
  float lit = (.13 + .95*wide + .75*lamp)*(.35 + .65*uHeat), a = clamp(body*.80 + ridge*.95 + dust*.55 + tip*.5, 0., 1.); vec3 c = pal(clamp(.17 + .83*pow((ridge*1.15 + body*1.1 + dust*.30)*lit + tip*.45, .64), 0., 1.));      // in the shade ice is blue, and in the light it has the colour of the light
  // single facets that flash
  vec4 g = cell_(p, 4.2); float s = pow(max(sin(g.w*80. + uT*(.4 + g.z) + dot(p, vec2(.02, .013)) + uSun.x*.02), 0.), 30.)*step(1. - .16*min(uSparks, 4.)*.5, g.z)*exp(-dot(g.xy, g.xy)*60.)*(on*h + dust*.6); c += pal(1.)*s*3.; a = max(a, min(s*2., 1.));
  // letters cut from ice: thicker, with a rim that bends the light
  if (uHasMask > .5){
    float w = mask(p).r; if (w > .01){ vec2 e = vec2(2.2, 0.), n = vec2(soft(p - e.xy).r - soft(p + e.xy).r, soft(p - e.yx).r - soft(p + e.yx).r); float rim = clamp(length(n)*1.6, 0., 1.), up = dot(n, normalize(vec2(-.4, 1.)))*2.2, k = smoothstep(0., .16, uFront); vec4 i2 = texture(uIce, (p + n*26.)/uSize); float r2_ = step(i2.r, 1.4)*i2.g;
      vec3 b = pal(clamp((.60 + .20*wide + .08*lamp + .22*r2_ + .10*noise(p/17. + n*3., 4.) + .34*max(up, 0.) - .42*max(-up, 0.))*(.70 + .30*uHeat), 0., 1.)) + pal(1.)*(pow(max(up, 0.), 3.)*.9 + s*2.); float wa = w*k*min(.80 + .30*rim + .2*r2_, 1.); wa *= 1. - .8*smoothstep(.5, 1.1, m.r); c = mix(c, b, w); a = mix(a, wa, w); }
    float body_ = soft(p).b; a *= 1. - .35*smoothstep(.75, 1., body_);
  }
  // cracks catch the light, and are dark beside it
  if (line > .003){ c = mix(c, pal(.98)*(.5 + .7*wide), line*.9); a = max(a, line*.95); }
  // where it melted the glass is wet: small beads, and drops that run
  float wet = m.g*(1. - on*.8); vec4 bd = cell_(p + 6.*vec2(noise(p/31., 0.), noise(p/27. + 9., 0.)), 10.5), b2 = cell_(p + 50., 5.); float br = (.5 + 2.7*bd.w*bd.w*bd.w)*step(.42, bd.z)*smoothstep(.25, .8, wet); vec2 bo = bd.xy*10.5; if (length(bo) > br && b2.z > .5){ bo = b2.xy*5.; br = (.35 + .6*b2.w)*smoothstep(.3, .8, wet); }
  for (int i = 0; i < 12; i++) if (uDrop[i].z > .1){ vec2 o = p - uDrop[i].xy; o.y *= o.y > 0. ? .62 : 1.; if (dot(o, o) < uDrop[i].z*uDrop[i].z){ bo = o; br = uDrop[i].z; } }
  if (br > .3){ float d = length(bo)/br, k = smoothstep(1. + px/br, 1. - px/br, d); vec2 n = bo/br; vec3 w = pal(clamp(.30 - .42*n.y + .25*wide, .05, 1.))*(.35 + .6*wide) + pal(1.)*smoothstep(.42, .1, length(n - vec2(-.32, .42)))*.9; c = mix(c, w, k); a = mix(a, .30 + .55*smoothstep(.45, 1., d) + .4*smoothstep(.42, .1, length(n - vec2(-.32, .42))), k); }
  if (uHasMask > .5) a *= 1. - .90*smoothstep(.03, .45, soft(p).g)*uCalm;                              // and it stays thin behind words that must be read
  a *= uFrom == 7 ? mask(p).r : inside_;
  // icicles under the lower edge, when there is room for them
  if (uBox.y > 7.){
    float y = uBox.y + 3. - p.y, cw = clamp(uBox.y*.36, 8., 24.), best = -9., u = 0., i0 = floor((p.x - uBox.x)/cw), tipy = 1.; for (float j = -1.; j < 2.; j++){ float i = i0 + j; vec2 r = h22(vec2(i, 41. + floor(uSeed))); float x = uBox.x + (i + .5 + .5*(r.x - .5))*cw; if (x < uBox.x + uRadius*.6 + 2. || x > uBox.x + uBox.z - uRadius*.6 - 2.) continue;
      float len = uBox.y*(.18 + .78*r.y*r.y)*smoothstep(0., 1., uFront*1.4 - .4*r.x), v = y/max(len, .5), w0 = cw*(.20 + .20*r.x), w = w0*pow(clamp(1. - v, 0., 1.), .72)*(1. + .10*sin(y*.55 + r.x*30.)) + step(v, 1.)*.35, d = w - abs(p.x - x); if (d > best && v < 1. && y > 0.){ best = d; u = (p.x - x)/max(w, .3); tipy = v; } }
    float band = smoothstep(-.8, .8, (3.2 + 1.4*noise(vec2(p.x/9., 1.), 0.) - abs(y - 2.))/px)*smoothstep(0., .4, uFront)*step(uBox.x + uRadius*.5, p.x)*step(p.x, uBox.x + uBox.z - uRadius*.5), k = max(smoothstep(-.6, .6, best/px), band); u = best < 0. ? .25*noise(vec2(p.x/7., 3.), 0.) : clamp(u, -1., 1.);
    if (k > .003){ float e = u*u; vec3 b = pal(clamp((.30 + .42*e + .14*noise(vec2(u*2., y/6.), 2.) + .20*wide)*(.70 + .30*uHeat), 0., 1.)) + pal(1.)*exp(-pow((u + .42)/.16, 2.))*.45; c = mix(c, b, k); a = max(a, k*(.55 + .40*e)); }
  }
  // the pane itself, when nothing else is behind: a dark night and a low light
  float o = (1. - uOwn)*inside_; if (o > .003){ vec3 back = pal(.015) + pal(.13)*wide*.7 + (pal(.55)*lamp*lamp*.32 + pal(.90)*exp(-far*far/(uSun.z*uSun.z*.016))*.85)*uHeat*(1. - .5*a); back *= 1. - .25*shade; float k = max(a, o); c = mix(back, c, a); a = k; }
  return vec4(c, a*smoothstep(0., .3, uBreath)*smoothstep(.02, .5, life));
}`,
  };

  /* ───────────────────────── 5  Simulations ───────────────────────── */
  // The 1993 fire effect copied each pixel upwards, blurred it and cooled it a little.
  // This is the same loop on the GPU, carried by a swirling wind instead of a straight one.

  const FIRE_STEP = `
uniform sampler2D uPrev; uniform float uDt, uHf, uCell; uniform vec2 uDir;
float H(vec2 p){ return texture(uPrev, p/uSize).r / ENC; }
float source(vec2 p){                              // distance from the burning edge, in px
  vec2 q = p - uBox.xy;
  if (uFrom == 1) return uBox.w - q.y;
  if (uFrom == 2) return q.x;
  if (uFrom == 3) return uBox.z - q.x;
  if (uFrom == 4) return abs(edge(p) + uCell);
  if (uFrom == 5) return max(length(q - uBox.zw*vec2(.5, .28)) - .10*uBox.w, 0.);
  if (uFrom == 7) return 1e4;
  return q.y;
}
void main(){
  vec2 p = vUv*uSize; float t = uT, rise = 14.*sqrt(uHf), tau = uHf/rise, l = lifeAt(p);
  float L = clamp(min(uHf*.40, uBox.z*.7), 13., 170.)*uScale, wl = min(uHf*.45, uBox.z*.42) + 9.;
  vec2 up = uDir*rise*t, side = vec2(uDir.y, -uDir.x), st = abs(uDir)*.52 + abs(side);   // noise stretched along the flow
  float h = H(p);
  vec3 a = noised((p - up*.55)*st/L, t*1.1), b = noised((p - up*.78)*st/(L*.40) + 17., t*2.4);
  vec2 v = uDir*rise*(.60 + .70*min(h, 1.2)) + rise*(.62*vec2(a.z, -a.y)*st.yx + .40*vec2(b.z, -b.y)*st.yx);
  float c = uCell*1.4;
  vec2 g = vec2(H(p + vec2(c, 0.)) - H(p - vec2(c, 0.)), H(p + vec2(0., c)) - H(p - vec2(0., c)));
  v += side*dot(g, side)*rise*.60;                 // air rushes in from the sides and pinches the tongues
  float n = noise((p - up*.85)*st/(L*.5) + 41., t*2.);
  h = H(p - v*uDt);
  float calm = uHasMask > .5 ? soft(p).g*uCalm : 0.;
  h -= uDt/tau * max(.92 + 1.05*n, .10) * mix(1., .50, clamp(uHf/uBox.z*.28 - .28, 0., 1.)) * (1. + 3.2*calm);      // a narrow flue draws the flame up
  float flick = .60 + .46*noise(p/wl + vec2(t*.33, 0.), t*.8) + .30*noise(p/(wl*.28 + 3.) - vec2(t*1.3, 0.), t*2.8)
              + .34*noise(p/(7. + uHf*.03) + vec2(t*2.1, 0.), t*4.);
  float on = smoothstep(0., .22, uHeat);
  float band = max(uCell*2., uHf*.055);
  float f = smoothstep(band*1.7, band*.3, source(p)) * clamp(flick, 0., 1.35);
  if (uFrom == 4) f *= .9;
  if (uHasMask > .5) f = max(f, mask(p).r*(.42 + .62*flick));
  f *= on * clamp(.25 + .75*l, 0., 1.5) * (1. - .75*calm);
  vec2 hp = (p - uPtr.xy)/max(uPtr.z*.42, 1.);
  f = max(f, uPtr.w*1.1*exp(-dot(hp, hp))*(.6 + .5*flick));
  if (uFill < 1.){                                 // a progress bar burns up to its value, hottest at the front
    float x = p.x - uBox.x - uBox.z*uFill;
    f = max(f*smoothstep(2., -2., x), on*1.3*exp(-x*x/30.)*smoothstep(uBox.w*.75, 0., p.y - uBox.y)*step(.002, uFill));
    h -= uDt*9.*smoothstep(-2., 10., x);
  }
  h = max(h, f);
  phloOut = vec4(clamp(h, 0., 1.6)*ENC, 0., 0., 1.);
}`;

  const plain = () =>
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  function mips(t) {
    // smaller copies of the heat field, used as light bloom
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      gl.LINEAR_MIPMAP_NEAREST,
    );
  }
  class FireSim {
    constructor() {
      this.a = this.b = null;
      this.warm = true;
    }
    fit(b) {
      const cell = clamp(Math.sqrt((b.W * b.H) / 46000), 1.5, 7),
        w = Math.max(8, Math.ceil(b.W / cell)),
        h = Math.max(8, Math.ceil(b.H / cell));
      this.cell = b.W / w;
      if (this.a && this.a.w === w && this.a.h === h) return;
      const old = this.a;
      drop(this.b);
      this.a = target(w, h, "r");
      this.b = target(w, h, "r");
      if (old) {
        use("copy");
        tex(0, "uPrev", old.tex);
        into(this.a);
        drop(old);
      }
    }
    flame(b) {
      // flame height in px
      const room = b.from === FROM.left || b.from === FROM.right ? b.w : b.h;
      const h =
        b.from === FROM.edges || b.from === FROM.text
          ? Math.max(b.bleed[0] * 0.85, Math.min(room * 0.42, 90))
          : room * 0.92 + b.bleed[0] * 0.5;
      return Math.max(14, h * (0.22 + 0.78 * b.P.heat));
    }
    step(b, dt) {
      if (!use("fire-step")) return false;
      this.fit(b);
      if (this.warm) {
        this.warm = false;
        dt = b.still ? 2.2 : 0.9;
      } // start already burning
      const n = clamp(Math.ceil(dt / 0.02), 0, dt > 0.5 ? 110 : 3),
        d = n ? Math.min(dt / n, 0.022) : 0;
      const hf = (b.hf = this.flame(b)),
        t0 = b.t - d * n;
      use("fire-step");
      for (let i = 0; i < n; i++) {
        b.uniforms(t0 + d * (i + 1));
        f1("uDt", d);
        f1("uHf", hf);
        f1("uCell", this.cell);
        f2("uDir", b.dir[0], b.dir[1]);
        tex(4, "uPrev", this.a.tex);
        plain();
        into(this.b);
        [this.a, this.b] = [this.b, this.a];
      }
      return true;
    }
    bind(b) {
      mips(this.a.tex);
      tex(4, "uState", this.a.tex);
      f1("uHf", b.hf);
      f2("uDir", b.dir[0], b.dir[1]);
    }
    free() {
      drop(this.a);
      drop(this.b);
      this.a = this.b = null;
    }
  }

  // A small fluid solver: heat lifts air, pressure pushes back, and solids stand in the way.
  // Solids also store heat, and carry it with them when they move.

  const BURNERS = `
float burner(vec2 p, float t, float hf){            // separate jets along the floor, each with its own mood
  float x = p.x/(min(hf*.17, uBox.z*.20) + 22.);
  float a = smoothstep(.02, .50, noise(vec2(x + t*.045, 3.), t*.35) + .17);
  float c = (p.x - uBox.x - uBox.z*.5)/(uBox.z*.26);           // narrow elements keep a pilot flame in the middle
  float slim = smoothstep(1.1, .5, uBox.z/uBox.w);
  a = max(a*mix(1., smoothstep(1.9, 1.0, abs(c)), slim), exp(-c*c*1.6)*slim*(1.05 + .35*noise(vec2(t*.6, 5.), 0.)));
  float b = .74 + .46*noise(vec2(x*3.1 - t*.5, 9.), t*1.7) + .30*noise(vec2(x*8. + t*1.3, 21.), t*3.6);
  return a * clamp(b, 0., 1.5);
}`;
  const WALLS = `
uniform sampler2D uPrs; uniform vec2 uTexel; uniform vec4 uShut; uniform float uHard;     // closed sides: left, right, bottom, top
float at(vec2 o, float c){
  vec2 q = vUv + o*uTexel; vec4 past = vec4(step(q.x, 0.), step(1., q.x), step(q.y, 0.), step(1., q.y));
  if (dot(past, vec4(1.)) > .5) return dot(past, uShut) > .5 ? c : 0.;                    // a wall, or open air
  float s = uHasMask > .5 ? texture(uMask, q).b*uHard : 0.;
  return mix(texture(uPrs, q).x, c, step(.5, s));
}`;
  const INF = {
    curl: `
uniform sampler2D uVel; uniform vec2 uTexel;
void main(){
  float l = texture(uVel, vUv - vec2(uTexel.x, 0.)).y, r = texture(uVel, vUv + vec2(uTexel.x, 0.)).y;
  float b = texture(uVel, vUv - vec2(0., uTexel.y)).x, t = texture(uVel, vUv + vec2(0., uTexel.y)).x;
  phloOut = vec4(.5*((r - l) - (t - b)), 0., 0., 1.);
}`,
    move:
      BURNERS +
      `
uniform sampler2D uVel, uCurl, uState; uniform vec2 uTexel; uniform float uDt, uHf, uCell; uniform vec4 uMvBox[6]; uniform vec2 uMvBy[6];
void main(){
  vec2 p = vUv*uSize; float t = uT, U = 14.*sqrt(uHf);
  vec2 v = texture(uVel, vUv - uDt*texture(uVel, vUv).xy/uSize).xy * exp(-uDt*.35);
  float T = texture(uState, vUv).r;
  v.y += uDt * 6.4*U*U/uHf * T;
  v.x -= v.x*uDt*1.3; v.y += (U*.45 - v.y)*uDt*.7;       // forced draught: air is blown up through the grate
  float c = texture(uCurl, vUv).x;
  vec2 g = vec2(abs(texture(uCurl, vUv + vec2(uTexel.x, 0.)).x) - abs(texture(uCurl, vUv - vec2(uTexel.x, 0.)).x),
                abs(texture(uCurl, vUv + vec2(0., uTexel.y)).x) - abs(texture(uCurl, vUv - vec2(0., uTexel.y)).x));
  g /= length(g) + 1e-3; v += uDt * 7. * vec2(g.y, -g.x) * c * (.35 + min(T, 1.));   // keep the small whirls alive
  float L = clamp(uHf*.11, 22., 90.);
  vec3 n = noised((p - vec2(0., U*.6*t))/L, t*2.); v += uDt * U * 2.6 * vec2(n.z, -n.y) * smoothstep(0., .5, T);
  vec2 hp = (p - uPtr.xy)/max(uPtr.z*.6, 1.); v += uDt * U * 4. * uPtr.w * vec2(hp.x, .8) * exp(-dot(hp, hp));
  float s = uHasMask > .5 ? texture(uMask, vUv).b : 0.;
  if (s > .01){ vec2 m = vec2(0.); for (int i = 0; i < 6; i++) if (p.x > uMvBox[i].x && p.y > uMvBox[i].y && p.x < uMvBox[i].z && p.y < uMvBox[i].w) m = uMvBy[i]; v = mix(v, m/max(uDt, .004), smoothstep(.2, .6, s)); }
  phloOut = vec4(clamp(v, -2600., 2600.), 0., 1.);
}`,
    div:
      BURNERS +
      `
uniform sampler2D uVel; uniform vec2 uTexel; uniform float uHf;
void main(){
  float l = texture(uVel, vUv - vec2(uTexel.x, 0.)).x, r = texture(uVel, vUv + vec2(uTexel.x, 0.)).x;
  float b = texture(uVel, vUv - vec2(0., uTexel.y)).y, t = texture(uVel, vUv + vec2(0., uTexel.y)).y;
  if (vUv.y < uTexel.y) b = 14.*sqrt(uHf)*.45;
  // burning gas expands, so the burners push new volume into the chamber
  vec2 p = vUv*uSize; float hb = uHf*.07, y = p.y - uBox.y;
  float puff = burner(p, uT, uHf) * smoothstep(hb, 0., y) * smoothstep(0., .22, uHeat) * uSize.x*uTexel.x * 1.8*14.*sqrt(uHf)/hb;
  phloOut = vec4(.5*(r - l + t - b) - puff, 0., 0., 1.);
}`,
    press:
      WALLS +
      `
uniform sampler2D uDiv;
void main(){
  float c = texture(uPrs, vUv).x;
  phloOut = vec4(.25*(at(vec2(-1., 0.), c) + at(vec2(1., 0.), c) + at(vec2(0., -1.), c) + at(vec2(0., 1.), c) - texture(uDiv, vUv).x), 0., 0., 1.);
}`,
    project:
      WALLS +
      `
uniform sampler2D uVel; uniform float uHf;
void main(){
  float c = texture(uPrs, vUv).x; vec2 v = texture(uVel, vUv).xy;
  float s = uHasMask > .5 ? texture(uMask, vUv).b*uHard : 0.;
  if (s < .5) v -= .5*vec2(at(vec2(1., 0.), c) - at(vec2(-1., 0.), c), at(vec2(0., 1.), c) - at(vec2(0., -1.), c));
  vec4 rim = step(vec4(vUv, 1. - vUv).xzyw, uTexel.xxyy*1.5)*uShut;      // nothing leaves through a closed side, but a draught may come in
  float air = 14.*sqrt(uHf)*.45; if (rim.x > .5) v.x = max(v.x, air); if (rim.y > .5) v.x = min(v.x, -air); if (rim.z > .5) v.y = max(v.y, air); if (rim.w > .5) v.y = min(v.y, -air);
  phloOut = vec4(v, 0., 1.);
}`,
    heat:
      BURNERS +
      `
uniform sampler2D uPrev, uVel; uniform vec2 uTexel; uniform float uDt, uHf, uCell; uniform vec4 uMvBox[6]; uniform vec2 uMvBy[6];
void main(){
  vec2 p = vUv*uSize; float t = uT, U = 14.*sqrt(uHf), tau = uHf/U;
  float s = uHasMask > .5 ? texture(uMask, vUv).b : 0.;
  vec2 v = texture(uVel, vUv).xy, q = vUv - uDt*v/uSize;
  float qs = uHasMask > .5 ? texture(uMask, q).b : 0.;
  vec4 here = texture(uPrev, vUv);
  float h = qs > .5 ? here.r : texture(uPrev, q).r;
  vec2 up = vec2(0., U*t*.8); float L = clamp(uHf*.13, 20., 110.);
  float n = noise((p - up)*vec2(1., .55)/L + 41., t*2.);
  h -= uDt/tau * .66 * max(1. + 1.15*n, .10) * (1. + 10.*(uHasMask > .5 ? soft(p).g*uCalm : 0.));
  float flick = burner(p, t, uHf);
  float y = p.y - uBox.y, on = smoothstep(0., .22, uHeat);
  float f = smoothstep(uCell*4. + uHf*.05, uCell*1.5, y) * flick * on * clamp(.25 + .75*lifeAt(p), 0., 1.5);
  if (uHasMask > .5) f = max(f, mask(p).r*(.7 + .5*noise(p/14., t*3.)));
  vec2 hp = (p - uPtr.xy)/max(uPtr.z*.34, 1.); f = max(f, uPtr.w*1.15*exp(-dot(hp, hp)));
  if (uHasMask > .5 && s < .5 && texture(uSoft, vUv).b > .02){
    float m = 0., w = .001; for (int i = 0; i < 12; i++){ float a = float(i)*.523599; vec2 r = vUv + vec2(cos(a), sin(a))*uTexel*(i % 2 == 0 ? 1.6 : 3.4); float k = 1. - step(.4, texture(uMask, r).b); m += k*texture(uPrev, r).r; w += k; }
    h = max(h, m/w*(1. - uDt*2.));
  }
  h = max(h, f) * (1. - smoothstep(.35, .65, s));
  float T = 0.;
  if (s > .02){
    vec2 m = vec2(0.); for (int i = 0; i < 6; i++) if (p.x > uMvBox[i].x && p.y > uMvBox[i].y && p.x < uMvBox[i].z && p.y < uMvBox[i].w) m = uMvBy[i];
    vec2 c = vUv - m/uSize; T = texture(uPrev, c).g;
    float cond = 0., air = 0., touch = 0.;
    for (int i = 0; i < 8; i++){
      float a = float(i)*.785398; vec2 o = vec2(cos(a), sin(a))*uTexel*1.5, r = vUv + o;
      float k = texture(uMask, r).b; vec2 z = texture(uPrev, c + o).rg;
      cond += (z.g - T)*step(.5, k); vec2 far = vUv + o*3.2; float w = 1. - texture(uMask, far).b; air += w*texture(uPrev, far).r; touch += w;
    }
    T += min(uDt*9., .24)*cond*.5;
    if (touch > .3) T += uDt*3.2*max(air/touch*1.25 - T, 0.);
    T -= uDt*(.012 + .085*T*T*T + .035*T);
  }
  phloOut = vec4(clamp(h, 0., 1.6), clamp(T, 0., 1.5), 0., 1.);
}`,
  };

  class InfernoSim {
    constructor() {
      this.t = {};
      this.warm = true;
    }
    fit(b) {
      const c1 = clamp(Math.sqrt((b.W * b.H) / 21000), 3, 14),
        c2 = clamp(Math.sqrt((b.W * b.H) / 92000), 1.6, 7),
        T = this.t;
      const w = Math.ceil(b.W / c1),
        h = Math.ceil(b.H / c1),
        hw = Math.ceil(b.W / c2),
        hh = Math.ceil(b.H / c2);
      this.cell = b.W / hw;
      if (
        T.vel &&
        T.vel.w === w &&
        T.vel.h === h &&
        T.heat.w === hw &&
        T.heat.h === hh
      )
        return;
      const old = T.heat;
      T.heat = null;
      this.free();
      for (const [n, k] of [
        ["vel", "rg"],
        ["vel2", "rg"],
        ["prs", "r"],
        ["prs2", "r"],
        ["div", "r"],
        ["curl", "r"],
      ])
        T[n] = target(w, h, k);
      T.heat = target(hw, hh, "rg");
      T.heat2 = target(hw, hh, "rg");
      if (old) {
        use("copy");
        tex(0, "uPrev", old.tex);
        into(T.heat);
        drop(old);
      }
    }
    pass(b, key, t, out, inputs, more) {
      use("inf-" + key);
      b.uniforms(t);
      f2("uTexel", 1 / out.w, 1 / out.h);
      f1("uDt", this.dt);
      f1("uHf", b.hf);
      f1("uCell", this.cell);
      f4("uShut", 0, 0, 1, 0);
      f1("uHard", 1);
      let u = 4;
      for (const n in inputs) {
        tex(u++, n, inputs[n].tex);
        plain();
      }
      if (more) more();
      into(out);
    }
    step(b, dt) {
      for (const k in INF) if (!use("inf-" + k)) return false;
      this.fit(b);
      if (this.warm) {
        this.warm = false;
        this.lead = 40;
        if (b.still) dt = 3;
      }
      if (this.lead > 0 && !b.still && dt) {
        this.lead--;
        dt = Math.max(dt, 0.06);
      } // catch up over the first frames
      const n = clamp(Math.ceil(dt / 0.021), 0, b.still ? 130 : 3),
        d = (this.dt = n ? Math.min(dt / n, 0.022) : 0),
        T = this.t;
      b.hf = Math.max(
        40,
        Math.min(b.h * 0.74, b.w * 1.7) * (0.3 + 0.7 * b.P.heat),
      );
      // where each solid is, and how far it moved since the last step
      const box = new Float32Array(24),
        by = new Float32Array(12);
      if (b.mask)
        b.mask.items
          .filter((i) => i.role === "solid")
          .slice(0, 6)
          .forEach((it, i) => {
            const [x, y, w, h] = it.at,
              m = 3;
            box.set([x - m, b.H - y - h - m, x + w + m, b.H - y + m], i * 4);
            by.set([it.dx / (n || 1), -it.dy / (n || 1)], i * 2);
          });
      const solids = () => {
        gl.uniform4fv(at("uMvBox[0]"), box);
        gl.uniform2fv(at("uMvBy[0]"), by);
      };
      for (let i = 0; i < n; i++) {
        const t = b.t - d * (n - 1 - i);
        this.pass(b, "curl", t, T.curl, { uVel: T.vel });
        this.pass(
          b,
          "move",
          t,
          T.vel2,
          { uVel: T.vel, uCurl: T.curl, uState: T.heat },
          solids,
        );
        [T.vel, T.vel2] = [T.vel2, T.vel];
        this.pass(b, "div", t, T.div, { uVel: T.vel });
        use("inf-press");
        b.uniforms(t);
        f2("uTexel", 1 / T.prs.w, 1 / T.prs.h);
        f4("uShut", 0, 0, 1, 0);
        f1("uHard", 1);
        for (let j = 0; j < 18; j++) {
          tex(4, "uPrs", T.prs.tex);
          tex(5, "uDiv", T.div.tex);
          into(T.prs2);
          [T.prs, T.prs2] = [T.prs2, T.prs];
        }
        this.pass(b, "project", t, T.vel2, { uPrs: T.prs, uVel: T.vel });
        [T.vel, T.vel2] = [T.vel2, T.vel];
        this.pass(
          b,
          "heat",
          t,
          T.heat2,
          { uPrev: T.heat, uVel: T.vel },
          solids,
        );
        [T.heat, T.heat2] = [T.heat2, T.heat];
      }
      return true;
    }
    bind(b) {
      mips(this.t.heat.tex);
      tex(4, "uState", this.t.heat.tex);
      f1("uHf", b.hf);
      f2("uDir", 0, 1);
    }
    free() {
      for (const k in this.t) {
        drop(this.t[k]);
        delete this.t[k];
      }
    }
  }

  const SIMS = { fire: FireSim, inferno: InfernoSim };

  /* ───────────────────────── 6  GPU ───────────────────────── */
  // Browsers allow about 16 WebGL contexts per page, so the whole page shares one.
  // Every element is drawn into a corner of one hidden canvas, then copied to its own.

  const gpu = {
    canvas: null,
    failed: false,
    lost: false,
    float: false,
    as: {},
    progs: {},
    rows: new Map(),
    tick: 0,
  };
  let gl = null,
    prog = null;

  const enc = () => `#define ENC ${gpu.float ? "1." : ".6"}\n`;
  const SOURCES = {
    copy: () => `#version 300 es
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uPrev; void main(){ o = texture(uPrev, vUv); }`,
    // blurs each mask channel by its own radius
    blur: () => `#version 300 es
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uPrev; uniform vec2 uStep; uniform vec3 uSigma;
void main(){
  vec3 s = vec3(0.), w = vec3(0.);
  for (int i = -10; i <= 10; i++){ float x = float(i); vec3 k = exp(-.5*x*x/(uSigma*uSigma)); s += k*texture(uPrev, vUv + uStep*x).rgb; w += k; }
  o = vec4(s/w, 1.);
}`,
    "fire-step": () => HEAD + enc() + FIRE_STEP,
  };
  for (const k in INF) SOURCES["inf-" + k] = () => HEAD + enc() + INF[k];

  function boot() {
    if (gl) return !gpu.lost;
    if (gpu.failed) return false;
    const c = (gpu.canvas = document.createElement("canvas"));
    c.width = c.height = 256;
    gl = c.getContext("webgl2", {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "high-performance",
    });
    if (!gl) {
      gpu.failed = true;
      return false;
    }
    c.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      gpu.lost = true;
    });
    c.addEventListener("webglcontextrestored", () => {
      gpu.lost = false;
      prepare();
      for (const b of burners.values()) b.forget();
    });
    prepare();
    return true;
  }

  function prepare() {
    gpu.progs = {};
    gpu.rows.clear();
    prog = null;
    gpu.par = gl.getExtension("KHR_parallel_shader_compile");
    gl.getExtension("EXT_color_buffer_float");
    gl.getExtension("EXT_color_buffer_half_float");
    gl.bindVertexArray(gl.createVertexArray());
    gl.disable(gl.BLEND);
    gl.disable(gl.DITHER);
    // some phones can only draw into four-channel float textures, a few into none at all
    gpu.float = true;
    gpu.as = {};
    const works = (kind) => {
      const t = target(4, 4, kind);
      let ok =
        gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      if (ok) {
        gl.bindTexture(gl.TEXTURE_2D, t.tex);
        gl.generateMipmap(gl.TEXTURE_2D);
      }
      if (gl.getError() !== gl.NO_ERROR) ok = false;
      drop(t);
      return ok;
    };
    gpu.float = works("rgba");
    for (const k of ["r", "rg"]) if (gpu.float && !works(k)) gpu.as[k] = "rgba";
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gpu.pal = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, gpu.pal);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA8,
      256,
      64,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null,
    );
    filter(gl.LINEAR);
    gpu.none = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, gpu.none);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA8,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array(4),
    );
    filter(gl.NEAREST);
  }

  function filter(f) {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  function target(w, h, kind) {
    // a texture that can be drawn into
    const half = gpu.float && kind !== "byte";
    kind = gpu.as[kind] || kind;
    const [inner, fmt] = !half
      ? [gl.RGBA8, gl.RGBA]
      : kind === "r"
        ? [gl.R16F, gl.RED]
        : kind === "rg"
          ? [gl.RG16F, gl.RG]
          : [gl.RGBA16F, gl.RGBA];
    const t = { w, h, tex: gl.createTexture(), fbo: gl.createFramebuffer() };
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      inner,
      w,
      h,
      0,
      fmt,
      half ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE,
      null,
    );
    filter(gl.LINEAR);
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      t.tex,
      0,
    );
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return t;
  }
  function drop(t) {
    if (t && gl) {
      gl.deleteTexture(t.tex);
      gl.deleteFramebuffer(t.fbo);
    }
  }

  function into(t, x = 0, y = 0, w = t.w, h = t.h) {
    // run the current program over a target
    gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fbo : null);
    gl.viewport(x, y, w, h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function use(key) {
    // compile on first use, without blocking where the browser allows it
    let p = gpu.progs[key];
    if (!p) {
      p = gpu.progs[key] = {
        h: gl.createProgram(),
        u: {},
        ok: false,
        bad: false,
      };
      const add = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        gl.attachShader(p.h, s);
        return s;
      };
      const src = SOURCES[key]
        ? SOURCES[key]()
        : HEAD + enc() + EFFECTS[key].glsl + MAIN;
      p.sh = [
        add(gl.VERTEX_SHADER, VERTS[key] ? VERTS[key]() : VERT),
        add(gl.FRAGMENT_SHADER, src),
      ];
      gl.linkProgram(p.h);
    }
    if (!p.ok) {
      if (
        p.bad ||
        (gpu.par &&
          !cfg.sync &&
          !gl.getProgramParameter(p.h, gpu.par.COMPLETION_STATUS_KHR))
      )
        return null;
      if (!gl.getProgramParameter(p.h, gl.LINK_STATUS)) {
        p.bad = true;
        console.error(
          'Phlogiston: the "' +
            key +
            '" shader did not compile\n' +
            (gl.getShaderInfoLog(p.sh[1]) ||
              gl.getShaderInfoLog(p.sh[0]) ||
              gl.getProgramInfoLog(p.h)),
        );
        return null;
      }
      p.ok = true;
    }
    if (prog !== p) {
      gl.useProgram(p.h);
      prog = p;
    }
    return p;
  }
  const at = (n) =>
    n in prog.u ? prog.u[n] : (prog.u[n] = gl.getUniformLocation(prog.h, n));
  const i1 = (n, a) => gl.uniform1i(at(n), a),
    f1 = (n, a) => gl.uniform1f(at(n), a),
    f2 = (n, a, b) => gl.uniform2f(at(n), a, b),
    f3 = (n, a, b, c) => gl.uniform3f(at(n), a, b, c),
    f4 = (n, a, b, c, d) => gl.uniform4f(at(n), a, b, c, d);
  function tex(unit, name, t) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    i1(name, unit);
  }

  function rowFor(spec) {
    // each palette gets one row of a small shared texture
    let r = gpu.rows.get(spec);
    if (!r) {
      let n = gpu.rows.size;
      if (n >= 64) {
        // full: reuse the row that has rested longest
        let old, key;
        for (const [k, v] of gpu.rows)
          if (!old || v.used < old.used) {
            old = v;
            key = k;
          }
        gpu.rows.delete(key);
        n = old.n;
      }
      gpu.rows.set(spec, (r = { n, used: 0 }));
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, gpu.pal);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        n,
        256,
        1,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        ramp(spec),
      );
    }
    r.used = ++gpu.tick;
    return (r.n + 0.5) / 64;
  }

  /* ── Water simulation ──
   Red is the height of the surface, green its motion, blue the foam, alpha how wet the ground still is. */

  SOURCES["water-step"] = () =>
    HEAD +
    enc() +
    TIDE +
    `
uniform sampler2D uPrev; uniform vec2 uTexel; uniform float uDt, uCell; uniform vec4 uMvBox[6], uDrop[8]; uniform vec2 uMvBy[6];
float block(vec2 q){ return uHasMask > .5 ? step(.45, texture(uMask, q).r) : 0.; }
void main(){
  vec2 p = vUv*uSize; float t = uT, S = span(), calm = uHasMask > .5 ? soft(p).g*uCalm : 0.;
  float depth = 400., cover = 1., run = 0., surf = 0.; vec2 dir = vec2(0.);
  if (uTide.w > .5){
    float g = ground(p), L = -9., was = -9.;
    for (int i = 0; i < 3; i++){
      float a = front(p, i, t), b = front(p, i, t - .05), d = (a - g)*S; L = max(L, a); was = max(was, b);
      surf = max(surf, smoothstep(6., 60., (a - b)*S*20.)*smoothstep(3. + uTide.y*S*.15, 1., abs(d - 2. - uTide.y*S*.05)));
    }
    depth = (L - g)*S; cover = smoothstep(-1., 1., depth); run = clamp((L - was)*S*20., -420., 420.);
    vec2 e = vec2(1.5, 0.); dir = vec2(beach(p + e.xy) - beach(p - e.xy), beach(p + e.yx) - beach(p - e.yx)); dir /= max(length(dir), 1e-4);
  }
  vec2 q = vUv - (uFlow*cover + dir*run*.85*exp(-max(depth, 0.)/(S*uTide.y*1.2 + 12.)))*uDt/uSize;   // the wash carries foam up and back
  vec4 c = texture(uPrev, q); vec2 x = vec2(uTexel.x, 0.), y = vec2(0., uTexel.y);
  vec2 l = mix(texture(uPrev, q - x).rg, c.rg, block(vUv - x)), r = mix(texture(uPrev, q + x).rg, c.rg, block(vUv + x));
  vec2 b = mix(texture(uPrev, q - y).rg, c.rg, block(vUv - y)), a = mix(texture(uPrev, q + y).rg, c.rg, block(vUv + y)), lap = l + r + a + b - 4.*c.rg;
  float u = (c.g + lap.r*.235 + lap.g*.032 - c.r*.0040)*(.9945 - .05*calm), h = (c.r + u)*.9982;          // stiffness, a little syrup, and a pull back to level
  for (int i = 0; i < 8; i++) if (uDrop[i].w != 0.){ vec2 d = (p - uDrop[i].xy)/uDrop[i].z; u -= uDrop[i].w*exp(-dot(d, d)); }
  vec2 d = (p - uPtr.xy)/max(uPtr.z*.17, 7.); h = mix(h, -1.05*uPtr.w, .30*exp(-dot(d, d))*step(.01, uPtr.w));        // a finger pressed into the surface
  float hull = 0.;
  if (uHasMask > .5){                              // things that move push the water ahead of them and leave a hollow behind
    vec2 e = vec2(4., 0.), n = vec2(soft(p + e.xy).r - soft(p - e.xy).r, soft(p + e.yx).r - soft(p - e.yx).r);
    for (int i = 0; i < 6; i++) if (p.x > uMvBox[i].x && p.y > uMvBox[i].y && p.x < uMvBox[i].z && p.y < uMvBox[i].w) u -= clamp(dot(n, uMvBy[i])*.042*smoothstep(.2, 1.4, length(uMvBy[i])), -.30, .30);
    hull = soft(p).r*(1. - block(vUv));
  }
  float hold = mix(.72, 1., cover);                // the beach swallows ripples, and so does the open sea at the edges
  if (uTide.w > .5 || length(uFlow) > 12.) hold *= mix(.88, 1., smoothstep(0., 26., min(min(p.x, uSize.x - p.x), min(p.y, uSize.y - p.y))));
  h *= hold; u *= hold;
  float f = c.b*exp(-uDt*(.42 + .55*(1. - cover)));
  f = max(f, surf*(.70 + .62*noise(p/vec2(61., 47.), t*.35) + .24*noise(p/17., t*.9)));
  f += uDt*(2.4*uPtr.w*exp(-dot(d, d)*.5) + hull*(.10 + min(length(uFlow + dir*run)*.007, .8)))*cover;
  if (uTide.w < .5 && length(uFlow) > 12.){         // a stream carries long ribbons of foam
    vec2 k = normalize(uFlow), z = vec2(dot(p, k) - length(uFlow)*t, dot(p, vec2(-k.y, k.x)));
    f += uDt*.50*smoothstep(.25, .85, noise(z/vec2(260., 44.), t*.10) + .4*noise(z/vec2(90., 20.), t*.2));
  }
  phloOut = vec4(clamp(h, -4., 4.), clamp(u, -2., 2.), clamp(f, 0., 1.25), max(c.a - uDt*.15, cover));
}`;
  SOURCES["water-slope"] = () =>
    HEAD +
    enc() +
    `
uniform sampler2D uPrev; uniform vec2 uTexel; uniform float uCell;
float at(vec2 o){ return texture(uPrev, vUv + o*uTexel).r; }
void main(){
  float l = at(vec2(-1., 0.)), r = at(vec2(1., 0.)), b = at(vec2(0., -1.)), a = at(vec2(0., 1.)), c = at(vec2(0.)), d = at(vec2(-1.)) + at(vec2(1.)) + at(vec2(-1., 1.)) + at(vec2(1., -1.));
  phloOut = vec4(4.6*vec2(r - l, a - b)/(2.*uCell), 2.2*((l + r + a + b)*.5 + d*.25 - 3.*c)/(uCell*uCell), 1.);
}`;

  // The same noise as in the shaders, so the script knows where the waterline is.
  const hash = (x, y) => {
    let h =
      Math.imul(x, 0x9e3779b1) ^ ((Math.imul(y, 0x85ebca77) + (x << 7)) | 0);
    h ^= h >>> 15;
    h = Math.imul(h, 0x2c1b3c6d);
    h ^= h >>> 12;
    h = Math.imul(h, 0x297a2d39);
    return (h ^ (h >>> 15)) >>> 0;
  };
  const h21 = (x, y) => (hash(Math.floor(x), Math.floor(y)) >>> 8) / 16777215;
  function noise2(x, y, w) {
    const i = Math.floor(x),
      j = Math.floor(y),
      f = x - i,
      g = y - j,
      s = (t) => t * t * t * (t * (t * 6 - 15) + 10),
      u = s(f),
      v = s(g);
    const dot = (a, b, dx, dy) => {
      const h = hash(a, b),
        t = (h & 0xffff) * 9.58738e-5 + w * (0.55 + (0.9 * (h >>> 16)) / 65535);
      return Math.cos(t) * dx + Math.sin(t) * dy;
    };
    return (
      1.45 *
      lerp(
        lerp(dot(i, j, f, g), dot(i + 1, j, f - 1, g), u),
        lerp(dot(i, j + 1, f, g - 1), dot(i + 1, j + 1, f - 1, g - 1), u),
        v,
      )
    );
  }

  class WaterSim {
    constructor() {
      this.a = this.b = this.slope = null;
      this.owed = 0;
      this.rain = 0;
      this.drops = [];
      this.rings = [];
      this.done = new WeakSet();
      this.r = rng(91);
      this.warm = true;
    }
    fit(b) {
      const cell = clamp(Math.sqrt((b.W * b.H) / 62000), 1.8, 6),
        w = Math.max(8, Math.ceil(b.W / cell)),
        h = Math.max(8, Math.ceil(b.H / cell));
      this.cell = b.W / w;
      if (this.a && this.a.w === w && this.a.h === h) return;
      const old = this.a;
      drop(this.b);
      drop(this.slope);
      this.a = target(w, h, "rgba");
      this.b = target(w, h, "rgba");
      this.slope = target(w, h, "rgba");
      if (old) {
        use("copy");
        tex(0, "uPrev", old.tex);
        into(this.a);
        drop(old);
      }
    }
    plan(b) {
      // the swell, the current and the tide, from the element's CSS
      const P = b.P,
        f = b.from,
        side = f < 4,
        dir = side ? b.dir : [0.8, 0.6],
        base = Math.atan2(dir[1], dir[0]);
      if (!this.wave) this.wave = new Float32Array(28);
      WAVES.forEach(([len, off, m], i) => {
        const k = 6.28319 / (len * P.scale),
          a = base + off * (side ? 0.36 : 1);
        this.wave.set(
          [
            Math.cos(a) * k,
            Math.sin(a) * k,
            5.2 * Math.sqrt(len * P.scale) * k,
            m * P.scale,
          ],
          i * 4,
        );
      });
      const S = (this.span =
          f === 2 || f === 3 || f === 6
            ? b.w
            : f > 3
              ? Math.min(b.w, b.h) / 2
              : b.h),
        side2 = f === 2 || f === 3 || f === 6 ? b.h : b.w,
        px = clamp(Math.min(S * 0.24, side2 * 0.45), 4, 170);
      const shore = P.fill < 0.999 || f === 5;
      this.tide = [
        P.fill * (f === 5 ? 0.82 : 1),
        px / S,
        1 / clamp(2.9 + px * 0.046, 3, 8.8),
        shore ? 1 : 0,
      ];
      const v = (side ? 30 : 7) * P.heat;
      this.flow = [dir[0] * v, dir[1] * v];
    }
    inputs() {
      gl.uniform4fv(at("uWave[0]"), this.wave);
      f4("uTide", ...this.tide);
      f2("uFlow", ...this.flow);
    }
    splash(x, y, r, s) {
      [1, -0.85, 0.6, -0.35].forEach((k, i) =>
        this.drops.push([i * 6, x, y, Math.max(r, this.cell * 1.7), s * k]),
      );
      this.rings.push({ x, y, s: (s * r * r) / 60, age: 0 });
      if (this.rings.length > 14) this.rings.shift();
    }
    step(b, dt) {
      if (!use("water-step") || !use("water-slope")) return false;
      this.fit(b);
      this.plan(b);
      if (this.warm) {
        this.warm = false;
        dt = b.still ? 2.4 : 1.2;
      }
      // rain, and splashes asked for by script
      this.rain +=
        Math.min(dt, 0.1) *
        b.P.sparks *
        clamp((b.W * b.H) / 300000, 0.25, 3.2) *
        0.75;
      while (this.rain > 1) {
        this.rain--;
        const big = this.r() < 0.28;
        this.splash(
          this.r() * b.W,
          this.r() * b.H,
          big ? 13 : 6,
          big ? 1 : 0.55,
        );
      }
      for (const f of b.vit.flares)
        if (!this.done.has(f)) {
          this.done.add(f);
          this.splash(
            f.x * b.w + b.bleed[3],
            (1 - f.y) * b.h + b.bleed[2],
            f.r * 0.22,
            1.1 * f.power,
          );
        }
      this.owed += dt * 60;
      let n = Math.floor(this.owed);
      this.owed -= n;
      n = Math.min(n, dt > 0.5 ? 150 : 4);
      const box = new Float32Array(24),
        by = new Float32Array(12),
        drops = new Float32Array(32),
        d = 1 / 60;
      if (b.mask)
        b.mask.items
          .filter((i) => i.role === "solid" || i.role === "float")
          .slice(0, 6)
          .forEach((it, i) => {
            const [x, y, w, h] = it.at,
              m = 16;
            box.set([x - m, b.H - y - h - m, x + w + m, b.H - y + m], i * 4);
            by.set([it.dx / (n || 1), -it.dy / (n || 1)], i * 2);
          });
      for (let i = 0; i < n; i++) {
        use("water-step");
        b.uniforms(b.t - d * b.P.speed * (n - 1 - i));
        this.inputs();
        drops.fill(0);
        let j = 0;
        this.drops = this.drops.filter((q) => {
          if (q[0]-- > 0 || j > 7) return true;
          drops.set(q.slice(1), j++ * 4);
          return false;
        });
        gl.uniform4fv(at("uDrop[0]"), drops);
        gl.uniform4fv(at("uMvBox[0]"), box);
        gl.uniform2fv(at("uMvBy[0]"), by);
        f2("uTexel", 1 / this.a.w, 1 / this.a.h);
        f1("uDt", d);
        f1("uCell", this.cell);
        tex(4, "uPrev", this.a.tex);
        into(this.b);
        [this.a, this.b] = [this.b, this.a];
      }
      use("water-slope");
      b.uniforms(b.t);
      f2("uTexel", 1 / this.a.w, 1 / this.a.h);
      f1("uCell", this.cell);
      tex(4, "uPrev", this.a.tex);
      into(this.slope);
      // the sun drifts by itself and follows the pointer
      const v = b.vit.ptr,
        t = b.t * 0.05,
        home = [
          b.W * (0.38 + 0.16 * Math.sin(t)),
          b.H * (0.56 + 0.12 * Math.cos(t * 1.3)),
        ],
        s = this.sun || (this.sun = home.slice());
      const to = v.power > 0.08 ? [v.x, v.y] : home,
        k = 1 - Math.exp(-Math.min(dt, 0.1) * (v.power > 0.08 ? 3.2 : 0.7));
      s[0] = lerp(s[0], to[0], k);
      s[1] = lerp(s[1], to[1], k);
      this.float(b, Math.min(dt, 0.05));
      return true;
    }
    level(b, x, y, t) {
      // how deep the water is at a point, in px, and how fast the waterline moves there
      if (!this.tide[3]) return [400, 0];
      const [lv, reach, rate] = this.tide,
        S = this.span,
        bx = (x - b.bleed[3]) / b.w,
        by = (y - b.bleed[2]) / b.h,
        f = b.from;
      const g =
        f === 0
          ? by
          : f === 1
            ? 1 - by
            : f === 3
              ? 1 - bx
              : f === 5
                ? Math.hypot((bx - 0.5) * b.w, (by - 0.5) * b.h) / S
                : f === 4
                  ? clamp(
                      Math.min(
                        bx * b.w,
                        (1 - bx) * b.w,
                        by * b.h,
                        (1 - by) * b.h,
                      ) / S,
                      0,
                      1,
                    )
                  : bx;
      const px = Math.max(reach * S, 4),
        high = (t) => {
          let L = -9;
          for (let i = 0; i < 3; i++) {
            const ph = t * rate + (i === 2 ? 0.23 : i * 0.5) + 40,
              k = Math.floor(ph),
              u = ph - k,
              z = clamp((u - 0.36) / 0.64, 0, 1),
              up =
                u < 0.36
                  ? 1 - Math.pow(1 - u / 0.36, 2.2)
                  : 1 - z * z * (3 - 2 * z);
            const qx = x / (px * 2.6 + 14) + k * 7.31 + i * 3.17,
              qy = y / (px * 2.6 + 14) + k * 2.77;
            L = Math.max(
              L,
              lv +
                reach *
                  ((i === 2 ? -0.62 : 0) +
                    up * (0.45 + 0.95 * h21(k, i + 3)) -
                    0.55 +
                    0.42 * noise2(qx, qy, t * 0.16) +
                    0.13 * noise2(qx * 2.9, qy * 2.9, t * 0.3)),
            );
          }
          return L;
        };
      const L = high(t);
      return [(L - g) * S, clamp((L - high(t - 0.05)) * S * 20, -420, 420)];
    }
    float(b, dt) {
      // children marked .phlo-float ride the waves and strand on the beach
      if (b.still) return b.moor();
      const items = b.mask
        ? b.mask.items.filter((i) => i.role === "float" && i.at)
        : [];
      for (const r of this.rings) r.age += dt;
      this.rings = this.rings.filter((r) => r.age < 4);
      const dir = b.from < 4 ? b.dir : [0, 0],
        c = 29 * this.cell;
      for (let i = 0; i < items.length; i++)
        for (let j = 0; j < i; j++) {
          // afloat, they bump into each other
          const a = items[i],
            z = items[j];
          if (!a.swim || !z.swim) continue;
          const [ax, ay, aw, ah] = a.at,
            [zx, zy, zw, zh] = z.at,
            dx = ax + aw / 2 - zx - zw / 2,
            dy = ay + ah / 2 - zy - zh / 2;
          const ox = (aw + zw) / 2 + 5 - Math.abs(dx),
            oy = (ah + zh) / 2 + 5 - Math.abs(dy);
          if (ox <= 0 || oy <= 0) continue;
          const f = Math.min(ox, oy, 30) * 46 * dt,
            sx = ox < oy ? Math.sign(dx || 1) * f : 0,
            sy = ox < oy ? 0 : -Math.sign(dy || 1) * f;
          a.swim.vx += sx;
          a.swim.vy += sy;
          z.swim.vx -= sx;
          z.swim.vy -= sy;
        }
      for (const it of items) {
        const s =
            it.swim ||
            (it.swim = { x: 0, y: 0, vx: 0, vy: 0, r: 0, vr: 0, up: 0 }),
          held = it.el.matches(":active, .phlo-held");
        const px = it.at[0] + it.at[2] / 2,
          py = b.H - it.at[1] - it.at[3] / 2,
          [depth, run] = this.level(b, px, py, b.t),
          wet = this.tide[3] ? clamp((depth - 4) / 24, 0, 1) : 1;
        let gx = 0,
          gy = 0,
          h = 0;
        for (let i = 0; i < 5; i++) {
          const [kx, ky, w, m] = this.wave.subarray(i * 4, i * 4 + 4),
            a = kx * px + ky * py - w * b.t + i * 1.9,
            q = m * Math.cos(a);
          gx += q * kx;
          gy += q * ky;
          h += m * Math.sin(a);
        }
        for (const r of this.rings) {
          const X = px - r.x,
            Y = py - r.y,
            d = Math.hypot(X, Y) || 1,
            z = (d - c * r.age) / 26,
            m =
              ((r.s * Math.exp(-z * z) * Math.exp(-r.age)) /
                Math.sqrt(1 + d / 60)) *
              0.09 *
              z;
          gx -= (m * X) / d;
          gy -= (m * Y) / d;
        }
        const drift = [
            this.flow[0] * 0.5 + dir[0] * run * 0.8,
            this.flow[1] * 0.5 + dir[1] * run * 0.8,
          ],
          grip = wet * 2.4 + (1 - wet) * 9;
        s.vx +=
          ((drift[0] * wet - s.vx) * grip - gx * 1500 * wet - s.x * 1.5 * wet) *
          dt;
        s.vy +=
          ((drift[1] * wet - s.vy) * grip - gy * 1500 * wet - s.y * 1.5 * wet) *
          dt;
        s.vr +=
          ((gx * 60 - gy * 34 + s.vx * 0.05) * wet -
            s.r * 5 * wet -
            s.vr * (wet * 1.7 + (1 - wet) * 9)) *
          dt *
          3;
        if (held) s.vx = s.vy = 0;
        s.x = clamp(s.x + s.vx * dt, -160, 160);
        s.y = clamp(s.y + s.vy * dt, -160, 160);
        s.r = clamp(s.r + s.vr * dt, -24, 24);
        s.up = lerp(s.up, wet, 1 - Math.exp(-dt * 5));
        const st = it.el.style;
        st.translate = `${s.x.toFixed(2)}px ${(-s.y - s.up * (3 + h * 0.5)).toFixed(2)}px`;
        st.rotate = s.r.toFixed(2) + "deg";
        st.scale = (1 + s.up * (0.025 + h * 0.006)).toFixed(4);
      }
    }
    bind(b) {
      tex(4, "uState", this.a.tex);
      tex(5, "uSlope", this.slope.tex);
      f2("uSun", ...(this.sun || [0, 0]));
      f1("uCell", this.cell);
      this.inputs();
    }
    free() {
      drop(this.a);
      drop(this.b);
      drop(this.slope);
      this.a = this.b = this.slope = null;
    }
  }
  SIMS.water = WaterSim;

  /* ── Gas simulation ──
   Air on a coarse grid, gas on a fine one. Red is how much gas there is, green how warm it still is. */

  const GASES = {
    move: `
uniform sampler2D uVel, uState; uniform vec2 uTexel, uPtrV; uniform float uDt, uHard; uniform vec4 uMvBox[6]; uniform vec2 uMvBy[6];
float curl(vec2 u){
  vec2 x = vec2(uTexel.x, 0.), y = vec2(0., uTexel.y);
  return .5*(texture(uVel, u + x).y - texture(uVel, u - x).y - texture(uVel, u + y).x + texture(uVel, u - y).x);
}
void main(){
  vec2 p = vUv*uSize, x = vec2(uTexel.x, 0.), y = vec2(0., uTexel.y); float t = uT, U = uGas.z, L = uGas.w; bool fog = uGas.x > .5;
  vec2 o = vUv - uDt*texture(uVel, vUv).xy/uSize, cell = uTexel*uSize;
  vec2 h = uTexel*.5, v = .25*(texture(uVel, o + h).xy + texture(uVel, o - h).xy + texture(uVel, o + vec2(h.x, -h.y)).xy + texture(uVel, o + vec2(-h.x, h.y)).xy);
  v = mix(texture(uVel, o).xy, v, 1. - exp(-uDt*24.))*exp(-uDt*(fog ? .25 : .12));                 // a little syrup, which also stops the grid from ringing
  vec4 g = texture(uState, vUv); float r = min(g.r, 1.4), out_ = smoothstep(-22., 4., edge(p));
  v += uDt*uDir*U*(fog ? r*(.12 + 5.*out_) : 2.6*g.g + .5*r);                       // warm smoke climbs, cold fog spills over the edge
  v += uDt*(uWind*(.7 + .6*noise(p/(L*2.6), t*.12)) - v)*(fog ? .55 : .30);
  float c = curl(vUv); vec2 k = vec2(abs(curl(vUv + x)) - abs(curl(vUv - x)), abs(curl(vUv + y)) - abs(curl(vUv - y)));
  v += uDt*(fog ? 1.4 : 3.2)*vec2(k.y, -k.x)/(length(k) + 1e-3)*c;                     // keep the small whirls alive
  vec3 a = noised((p - uWind*t)/(L*1.15), t*.45), b = noised((p - uDir*U*.5*t)/max(L*.46, cell.x*6.) + 17., t*.9);
  v += uDt*U*(fog ? .95 : 1.5)*(vec2(a.z, -a.y) + .55*vec2(b.z, -b.y))*(fog ? 1. : smoothstep(0., .25, r)*.85 + .15);
  if (!fog){ vec2 j = vent(p, t); float e = max(j.x, j.y); v += (uDir*U*1.25 - v)*min(uDt*7., 1.)*e; }
  vec2 d = p - uPtr.xy; float w = exp(-dot(d, d)/(uPtr.z*uPtr.z*.16));                // the pointer drags the air along
  v += (uPtrV - v)*w*min(uDt*11.*min(uPtr.w, 1.), .8)*smoothstep(8., 90., length(uPtrV));
  v += uDt*uPtr.w*U*(fog ? 3. : 2.)*w*d/(uPtr.z*.4);
  for (int i = 0; i < 4; i++) if (uPuff[i].w > .001){ d = (p - uPuff[i].xy)/max(uPuff[i].z, 1.); v += uDt*uPuff[i].w*(420. + 5.*U)*(d*1.6 + uDir*.55)*exp(-dot(d, d)*2.6); }
  float s = uHasMask > .5 ? texture(uMask, vUv).b : 0.;
  if (s > .01){ vec2 m = vec2(0.); for (int i = 0; i < 6; i++) if (p.x > uMvBox[i].x && p.y > uMvBox[i].y && p.x < uMvBox[i].z && p.y < uMvBox[i].w) m = uMvBy[i];
    m /= max(uDt, .004); v = mix(v, m, smoothstep(.2, .6, s)*mix(clamp(uDt*(3.5 + length(m)*.2), 0., 1.), 1., uHard)); }
  phloOut = vec4(clamp(v, -1500., 1500.), 0., 1.);
}`,
    div: `
uniform sampler2D uVel; uniform vec2 uTexel; uniform vec4 uShut; uniform float uHf;
void main(){
  vec4 n = vec4(texture(uVel, vUv - vec2(uTexel.x, 0.)).x, texture(uVel, vUv + vec2(uTexel.x, 0.)).x, texture(uVel, vUv - vec2(0., uTexel.y)).y, texture(uVel, vUv + vec2(0., uTexel.y)).y);
  n = mix(n, 14.*sqrt(uHf)*.45*vec4(1., -1., 1., -1.), step(vec4(vUv, 1. - vUv).xzyw, uTexel.xxyy)*uShut);
  phloOut = vec4(.5*(n.y - n.x + n.w - n.z), 0., 0., 1.);
}`,
    flow: `
uniform sampler2D uVel, uPrev; uniform float uDt; uniform vec2 uReset;
void main(){                                       // where each bit of gas came from, so detail can travel with it
  vec2 v = texture(uVel, vUv).xy; vec4 d = texture(uPrev, vUv - uDt*v/uSize) + uDt*v.xyxy;
  phloOut = d*vec4(uReset.xx, uReset.yy);
}`,
    step: `
uniform sampler2D uVel, uPrev; uniform vec2 uTexel; uniform float uDt, uFirst, uLife, uWipe;
vec4 cubic(vec2 uv){                               // sharp enough to keep thin threads thin
  vec2 x = uv/uTexel, c = floor(x - .5) + .5, f = x - c;
  vec2 w0 = f*(-.5 + f*(1. - .5*f)), w1 = 1. + f*f*(-2.5 + 1.5*f), w2 = f*(.5 + f*(2. - 1.5*f)), w3 = f*f*(-.5 + .5*f), w = w1 + w2;
  vec2 a = (c - 1.)*uTexel, b = (c + w2/w)*uTexel, d = (c + 2.)*uTexel;
  vec4 m = texture(uPrev, b), l = texture(uPrev, vec2(a.x, b.y)), r = texture(uPrev, vec2(d.x, b.y)), o = texture(uPrev, vec2(b.x, a.y)), u = texture(uPrev, vec2(b.x, d.y));
  vec4 s = (m*w.x*w.y + l*w0.x*w.y + r*w3.x*w.y + o*w.x*w0.y + u*w.x*w3.y)/(w.x*w.y + w0.x*w.y + w3.x*w.y + w.x*w0.y + w.x*w3.y);
  return mix(clamp(s, min(m, min(min(l, r), min(o, u)))*.96, max(m, max(max(l, r), max(o, u)))), (l + r + o + u)*.25, 1. - exp(-uDt*(1.1 + 2.6*uGas.x)));
}
void main(){
  vec2 p = vUv*uSize; float t = uT; bool fog = uGas.x > .5;
  vec2 v = texture(uVel, vUv).xy; v = texture(uVel, vUv - .5*uDt*v/uSize).xy; vec2 q = vUv - uDt*v/uSize;
  vec4 c = cubic(q); float calm = uHasMask > .5 ? soft(p).g*uCalm : 0., l = lifeAt(p), on = smoothstep(0., .3, uHeat);
  bool away = q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1.;
  vec2 d = p - uPtr.xy; float w = exp(-dot(d, d)/(uPtr.z*uPtr.z*.16))*uPtr.w;
  if (fog){
    if (away) c = vec4(bank(q*uSize, t), 0., 0., 0.);
    float b = bank(p, t)*on*smoothstep(.0, .5, l)*(1. - .86*calm)*smoothstep(8., -2., edge(p));
    if (uFirst > .5) c = vec4(b, 0., 0., 0.);
    c.r += (b - c.r)*(1. - exp(-uDt*(b > c.r ? .42*clamp(170./min(uBox.z, uBox.w), 1., 3.) : mix(.20, .62/uLife, smoothstep(0., 6., edge(p))) + 2.2*(1. - on))));
    c.r *= 1. - min(uDt*uWipe*min(uPtr.w, 1.)*exp(-dot(d, d)/(uPtr.z*uPtr.z*1.5)), .9);      // in front of the content, the pointer wipes it clear
  } else {
    if (away) c = vec4(vent(clamp(q, .0005, .9995)*uSize, t).x*on*vec2(.46 + .50*uHeat, 1.), 0., 0.);
    c.r = max(c.r*exp(-uDt/uLife*(.55 + .9*c.r*0. + .5*(1. - c.g))) - uDt*.012, 0.); c.g *= exp(-uDt*2.2/uLife);
    vec2 j = .5*(vent(p, t) + vent(q*uSize, t - uDt))*on*clamp(.15 + .85*l, 0., 1.3)*(1. - calm);                // fed along the way it came, not at one instant
    float e = max(j.x, j.y), k = 1. - exp(-uDt*uGas.z*(j.x*3.4/(9. + uGas.w*.13) + j.y*2.1/uGas.w));
    c.rg = mix(c.rg, max(c.rg, vec2((.46 + .50*uHeat)*(.45 + .55*e), 1.)), k);
    c.r += uDt*w*.9; c.g = max(c.g, w*.35);
  }
  c.r *= exp(-uDt*(fog ? 2.4 : 6.)*calm);
  for (int i = 0; i < 4; i++) if (uPuff[i].w > .001){ d = (p - uPuff[i].xy)/max(uPuff[i].z*.55, 1.); float k = uPuff[i].w*exp(-dot(d, d)*(1.4 + .8*noise(p/17., t*3.))); c.r += uDt*k*7.; c.g = max(c.g, k*.7); }
  phloOut = vec4(clamp(c.r, 0., 3.), clamp(c.g, 0., 1.2), 0., 1.);
}`,
    gather: `
uniform sampler2D uPrev; uniform vec2 uTexel;
void main(){                                       // what stands in the way of light: gas in red, solid things in green
  vec2 o = uTexel*.27; float r = 0.; for (int i = 0; i < 4; i++) r += texture(uPrev, vUv + o*vec2(i % 2 == 0 ? -1. : 1., i < 2 ? -1. : 1.)).r;
  phloOut = vec4(r*.25, uHasMask > .5 ? texture(uSoft, vUv).b : 0., 0., 1.);
}`,
    march: `
uniform sampler2D uPrev, uVel; uniform vec2 uStep;
void main(){                                       // the way from here to the lamp, in two strides: 8 short steps, then 8 long ones
  vec2 p = vUv*uSize, d = uLamp.xy - p; float far = length(d); d /= max(far, 1.); vec2 s = vec2(0.);
  for (int i = 0; i < 8; i++){
    float x = (float(i) + (uStep.y > 0. ? 0. : .5))*uStep.x; if (x > far) break;
    vec4 c = texture(uPrev, (p + d*x)/uSize);
    if (uStep.y > 0.) s += c.rg; else s += vec2(c.r*mix(.0095, .0034, uGas.x), c.g*.30*smoothstep(8., 46., far - x))*uStep.x;
  }
  if (uStep.y > 0.){ float a = s.x + s.y, soft_ = .62*exp(-s.x*1.5) + .38*exp(-s.x*.38); vec4 h = texture(uVel, vUv); phloOut = vec4(soft_*exp(-s.y), exp(-h.r*.9), 0., 1.); }
  else phloOut = vec4(s, 0., 1.);
}`,
  };
  const VENT = `
vec2 vent(vec2 p, float t){                        // where smoke comes out: separate plumes, each with its own mood
  float L = uGas.w, d, x = uFrom == 2 || uFrom == 3 ? p.y : p.x, b = 9. + L*.13; vec2 q = p - uBox.xy;
  if (uFrom == 7) d = 1e3; else if (uFrom == 4) d = abs(edge(p) + 2.); else if (uFrom == 5) d = max(length(q - uBox.zw*.5) - .10*min(uBox.z, uBox.w), 0.);
  else if (uFrom == 1) d = uBox.w - q.y; else if (uFrom == 2) d = q.x; else if (uFrom == 3) d = uBox.z - q.x; else if (uFrom == 6) d = 0.; else d = q.y;
  if (d > b && uHasMask < .5) return vec2(0.);
  float n = noise(vec2(x/L + uSeed*3.1, t*.05), t*.21), m = noise(p/max(L*.36, 9.) - vec2(t*.21, t*.13), t*.8);
  float jet = uFrom > 3 ? .62 + .45*noise(p/(L*.8) + 5., t*.35) + .25*m : smoothstep(-.12 - .30*(uHeat - 1.), .55, n + .30*m + .42*smoothstep(1.2, .4, uFrom == 2 || uFrom == 3 ? uBox.w/uBox.z : uBox.z/uBox.w));
  float e = smoothstep(b, b*.45, d)*jet; if (uFrom != 4) e *= smoothstep(1., -4., edge(p)); if (uFrom == 6) e = smoothstep(.05, .7, n + .7*m)*.8*smoothstep(4., -6., edge(p));
  if (uFill < 1.) e *= smoothstep(3., -3., q.x - uBox.z*uFill);
  float f = uHasMask > .5 ? mask(p).r*smoothstep(-.15, .75, .22 + .55*noise(p/(L*1.1) + 3., t*.4) + .45*m) : 0.;      // and the children that smoke
  return clamp(vec2(e, f), 0., 1.);
}`;
  for (const k in GASES)
    SOURCES["gas-" + k] = () =>
      HEAD +
      enc() +
      "uniform vec2 uDir; uniform vec4 uPuff[4];\n" +
      GAS +
      VENT +
      GASES[k];

  // The particles: each one is a texel that holds its place in 16-bit steps. They ride the same air as the gas.
  const MOTE = `
vec2 open(vec4 c){ c = floor(c*255. + .5); return vec2(c.x*256. + c.y, c.z*256. + c.w)/65535.; }
vec4 life(ivec2 c, float t){ vec2 a = h22(vec2(c)), b = h22(vec2(c) + 500.); float n = t/(5. + 9.*a.x) + a.y; return vec4(fract(n), floor(n), b); }
`;
  SOURCES["gas-motes"] = () =>
    HEAD +
    MOTE +
    `
uniform sampler2D uPrev, uVel, uState; uniform float uDt, uFirst;
void main(){
  ivec2 c = ivec2(gl_FragCoord.xy); vec4 m = life(c, uT); vec2 q = open(texelFetch(uPrev, c, 0));
  q += uDt*texture(uVel, q).xy/uSize*(.85 + .3*m.z);
  if (uFirst > .5 || floor((uT - uDt)/(5. + 9.*h22(vec2(c)).x) + h22(vec2(c)).y) != m.y){          // born again where there is gas
    float best = -1.; for (int i = 0; i < 5; i++){ vec2 r = h22(vec2(c) + vec2(m.y*31. + float(i)*77., float(i)*13.)); float d = min(texture(uState, r).r, .8) + .05*r.x; if (d > best){ best = d; q = r; } }
  }
  vec2 u = floor(clamp(q, 0., 1.)*65535. + h22(gl_FragCoord.xy + fract(uT)*999.)), h = floor(min(u, 65535.)/256.);
  phloOut = vec4(h.x, min(u.x, 65535.) - h.x*256., h.y, min(u.y, 65535.) - h.y*256.)/255.;
}`;
  const VERTS = {
    "gas-dots": () => `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform vec2 uSize; uniform vec4 uLamp, uBox; uniform float uPx, uT, uSparks, uHasMask, uCalm; uniform int uCols; uniform sampler2D uPrev, uState, uLight, uSoft; out vec2 vA;
${NOISE}${MOTE}
void main(){
  ivec2 c = ivec2(gl_VertexID % uCols, gl_VertexID / uCols); vec2 q = open(texelFetch(uPrev, c, 0)); vec4 m = life(c, uT);
  float g = textureLod(uState, q, 0.).r, l = textureLod(uLight, q, 0.).r, far = length(uLamp.xy - q*uSize)/uLamp.z, near = m.w*m.w*m.w;
  float a = smoothstep(0., .16, m.x)*smoothstep(1., .7, m.x)*smoothstep(.02, .5, g)*(.10 + 1.15*l*uLamp.w/(1. + far*far))*(.65 + .35*sin(uT*(1.5 + 3.*m.z) + m.w*40.));
  if (uHasMask > .5) a *= 1. - .9*textureLod(uSoft, q, 0.).g*uCalm;
  vec4 b = vec4(q, 1. - q)*uSize.xyxy, room = vec4(uBox.xy, uSize - uBox.xy - uBox.zw), k = smoothstep(vec4(0.), max(room*.75, 3.), b); a *= k.x*k.y*k.z*k.w;
  float s = mix(1.2, 4.6, near); a *= 1.15*min(s/uPx, 1.)*min(s/uPx, 1.);                    // a speck smaller than a pixel is a fainter one
  vA = vec2(a*mix(1., .34, near), near); gl_PointSize = max(s/uPx, 1.);
  gl_Position = a < .02 ? vec4(2., 2., 0., 1.) : vec4(q*2. - 1., 0., 1.);
}`,
  };
  SOURCES["gas-dots"] = () => `#version 300 es
precision highp float; in vec2 vA; out vec4 o; uniform vec3 uTint;
void main(){ vec2 d = gl_PointCoord*2. - 1.; float r = dot(d, d), a = vA.x*mix(exp(-r*2.2), smoothstep(1., .55, r), vA.y); o = vec4(uTint*a, a); }`;

  class GasSim {
    constructor() {
      this.t = {};
      this.warm = true;
      this.air = [0, 0];
    }
    fit(b) {
      if (quality < 0.62) this.coarse = true;
      else if (quality > 0.85) this.coarse = false; // on a slow device the simulation gets lighter too
      const A = b.W * b.H,
        k = this.coarse ? 1.5 : 1,
        c1 = (clamp(Math.sqrt(A / 16000), 3.5, 14) * (k + 1)) / 2,
        c2 = clamp(Math.sqrt(A / 190000), 1.4, 5) * k,
        c3 = clamp(c2 * 2.4, 3, 11),
        T = this.t,
        up = (n, c) => Math.max(8, Math.ceil(n / c));
      const w = up(b.W, c1),
        h = up(b.H, c1),
        gw = up(b.W, c2),
        gh = up(b.H, c2);
      if (
        T.vel &&
        T.vel.w === w &&
        T.vel.h === h &&
        T.gas.w === gw &&
        T.gas.h === gh
      )
        return;
      const old = { gas: T.gas, vel: T.vel, flow: T.flow };
      T.gas = T.vel = T.flow = null;
      this.free();
      for (const [n, k] of [
        ["vel", "rg"],
        ["vel2", "rg"],
        ["prs", "r"],
        ["prs2", "r"],
        ["div", "r"],
        ["flow", "rgba"],
        ["flow2", "rgba"],
      ])
        T[n] = target(w, h, k);
      for (const n of ["gas", "gas2"]) T[n] = target(gw, gh, "rg");
      for (const n of ["in", "half", "light"])
        T[n] = target(up(b.W, c3), up(b.H, c3), "rg");
      this.rounds = clamp(Math.round(Math.max(w, h) / 9), 9, 17);
      this.cols = 96;
      T.dots = target(96, 96, "byte");
      T.dots2 = target(96, 96, "byte");
      this.fresh = true;
      if (old.gas)
        for (const n in old) {
          use("copy");
          tex(0, "uPrev", old[n].tex);
          into(T[n]);
          drop(old[n]);
        }
      else this.first = true;
    }
    plan(b) {
      const P = b.P,
        fog = (this.fog = b.def.gas === 2),
        f = b.from,
        side = f === 2 || f === 3,
        len = side ? b.W : b.H,
        h = Math.sqrt(P.heat);
      this.U =
        (fog ? 1.75 : 4.4) *
        Math.sqrt(fog ? len : Math.min(len, (side ? b.H : b.W) * 2.4)) *
        (fog ? 0.45 + 0.55 * h : 0.7 + 0.3 * h);
      this.L =
        clamp(
          f === 7
            ? Math.min(b.h * 0.55, 90)
            : Math.min(
                (side ? b.h : b.w) * (fog ? 0.36 : 0.24),
                (side ? b.w : b.h) * 0.5,
              ),
          fog ? 28 : 16,
          190,
        ) * P.scale;
      this.level = P.fill * (f < 4 && b.bleed[[0, 2, 1, 3][f]] > 0 ? 1.45 : 1); // fog that spills over the far edge has to reach it first
      const puffs = (this.puffs = new Float32Array(16));
      b.vit.flares
        .slice(-4)
        .forEach((q, i) =>
          puffs.set(
            [
              q.x * b.w + b.bleed[3],
              (1 - q.y) * b.h + b.bleed[2],
              q.r,
              Math.sin(Math.PI * Math.pow(q.age / q.life, 0.45)) * q.power,
            ],
            i * 4,
          ),
        );
      const g = Math.sin(b.t * 0.043) * 0.5 + Math.sin(b.t * 0.017 + 2) * 0.5,
        drift = this.U * (fog ? 0.55 : 0.16);
      this.wind = side
        ? [b.dir[0] * drift, 0]
        : [
            drift * (fog ? 0.85 + 0.3 * g : g),
            fog ? 0 : b.dir[1] * this.U * 0.35,
          ];
      this.life = (len / this.U) * (fog ? 0.8 : 0.95);
    }
    inputs(b) {
      const l = this.lamp;
      f1("uWipe", b.layer === "front" ? 15 : 0);
      f4("uGas", this.fog ? 1 : 0, this.level, this.U, this.L);
      const u = at("uPuff[0]");
      if (u) gl.uniform4fv(u, this.puffs);
      f2("uWind", ...this.wind);
      f4("uLamp", l[0], l[1], l[2], l[3]);
      f2("uPhase", this.phase, this.phase + 0.5);
      f2("uDir", b.dir[0], b.dir[1]);
    }
    pass(b, key, t, out, inputs, more) {
      use(key);
      b.uniforms(t);
      this.inputs(b);
      f2("uTexel", 1 / out.w, 1 / out.h);
      f1("uDt", this.dt);
      let u = 4;
      for (const n in inputs) {
        tex(u++, n, inputs[n].tex);
        plain();
      }
      if (more) more();
      into(out);
    }
    step(b, dt) {
      for (const k of [
        ...Object.keys(GASES).map((k) => "gas-" + k),
        "inf-press",
        "inf-project",
        "gas-motes",
        "gas-dots",
      ])
        if (!use(k)) return false;
      this.fit(b);
      this.plan(b);
      const T = this.t,
        swap = (a, b) => {
          [T[a], T[b]] = [T[b], T[a]];
        };
      // nothing smokes, nobody blows: draw the empty air once, then rest
      if (
        b.P.heat > 0.01 ||
        b.vit.flares.length ||
        b.vit.ptr.power > 0 ||
        b.still
      )
        this.rest = 0;
      else if ((this.rest = (this.rest || 0) + dt) > this.life * 2.6 + 1) {
        if (this.slept) return false;
        this.slept = true;
        for (const n of ["gas", "gas2"]) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, T[n].fbo);
          gl.clear(gl.COLOR_BUFFER_BIT);
        }
        return true;
      }
      this.slept = false;
      if (this.warm) {
        this.warm = false;
        dt = b.still
          ? this.fog
            ? 3
            : this.life * 1.4
          : this.fog
            ? 0.6
            : this.life * 0.8;
      }
      // steps of 12 to 35 ms, whatever the screen's refresh rate, so the gas looks the same everywhere
      this.owed = (this.owed || 0) + dt;
      const due = this.owed >= 0.0115 ? this.owed : 0;
      if (due) this.owed = 0;
      const n = clamp(Math.ceil(due / 0.035), 0, due > 0.5 ? 150 : 3),
        d = (this.dt = n ? Math.min(due / n, 0.035) : 0);
      // the lamp drifts by itself and follows the pointer, and the pointer drags the air along
      const v = b.vit.ptr,
        held =
          b.mask &&
          b.mask.items.some((i) => i.el.matches(".phlo-held, :active")),
        on = v.power > 0.08,
        z = b.t * 0.13,
        deep =
          b.from === 0
            ? b.P.fill * 0.7
            : b.from === 1
              ? 1 - b.P.fill * 0.7
              : 0.5,
        home = this.fog
          ? [
              b.W * (0.5 + 0.34 * Math.sin(z)),
              b.H * (deep + 0.13 * Math.sin(z * 0.71 + 1)),
            ]
          : [
              b.W * (0.3 + 0.18 * Math.sin(z)),
              b.H * (0.92 + 0.08 * Math.cos(z * 1.3)),
            ];
      const l = this.lamp || (this.lamp = [...home, 0, 1]),
        to = held ? [l[0], l[1]] : on ? [v.x, v.y] : home,
        k = 1 - Math.exp(-Math.min(dt, 0.1) * (on ? 5 : 0.8));
      l[0] = lerp(l[0], to[0], k);
      l[1] = lerp(l[1], to[1], k);
      l[2] = clamp(Math.hypot(b.W, b.H) * 0.36, 60, 620);
      const go =
          on && this.was && dt
            ? [(v.x - this.was[0]) / dt, (v.y - this.was[1]) / dt].map((x) =>
                clamp(x, -900, 900),
              )
            : [0, 0],
        q = 1 - Math.exp(-Math.min(dt, 0.1) * 14);
      this.air = this.air.map((a, i) => lerp(a, go[i], q));
      this.was = on ? [v.x, v.y] : null;
      const box = new Float32Array(24),
        by = new Float32Array(12),
        hard = b.layer === "both" ? 0 : 1;
      if (b.mask)
        b.mask.items
          .filter(
            (i) =>
              i.role === "solid" || i.role === "etch" || i.role === "float",
          )
          .slice(0, 6)
          .forEach((it, i) => {
            const [x, y, w, h] = it.at,
              m = 3;
            box.set([x - m, b.H - y - h - m, x + w + m, b.H - y + m], i * 4);
            by.set([it.dx / (n || 1), -it.dy / (n || 1)], i * 2);
          });
      const air = this.fog ? 0 : ((this.U * 0.4) / 6.3) ** 2,
        shut =
          b.from === 0 || (!this.fog && b.from > 3)
            ? [0, 0, 1, 0]
            : b.from === 1
              ? [0, 0, 0, 1]
              : b.from === 2
                ? [1, 0, 0, 0]
                : b.from === 3
                  ? [0, 1, 0, 0]
                  : [0, 0, 0, 0],
        SPAN = this.fog ? 4.2 : 2.6;
      if (!this.fog && b.from !== 7) {
        const r = b.bleed;
        if (b.from < 2 || b.from > 3) {
          if (!r[3]) shut[0] = 1;
          if (!r[1]) shut[1] = 1;
        } else {
          if (!r[2]) shut[2] = 1;
          if (!r[0]) shut[3] = 1;
        }
      } // without room beside it, smoke stays between the walls
      for (let i = 0; i < n; i++) {
        const t = b.t - d * (n - 1 - i),
          was = this.phase || 0;
        this.phase = (was + d / SPAN) % 1000;
        this.pass(
          b,
          "gas-move",
          t,
          T.vel2,
          { uVel: T.vel, uState: T.gas },
          () => {
            f2("uPtrV", ...this.air);
            f1("uHard", hard);
            gl.uniform4fv(at("uMvBox[0]"), box);
            gl.uniform2fv(at("uMvBy[0]"), by);
          },
        );
        swap("vel", "vel2");
        this.pass(b, "gas-div", t, T.div, { uVel: T.vel }, () => {
          f4("uShut", ...shut);
          f1("uHf", air);
        });
        use("inf-press");
        b.uniforms(t);
        f2("uTexel", 1 / T.prs.w, 1 / T.prs.h);
        f4("uShut", ...shut);
        f1("uHard", hard);
        for (let j = 0; j < this.rounds; j++) {
          tex(4, "uPrs", T.prs.tex);
          tex(5, "uDiv", T.div.tex);
          into(T.prs2);
          swap("prs", "prs2");
        }
        this.pass(
          b,
          "inf-project",
          t,
          T.vel2,
          { uPrs: T.prs, uVel: T.vel },
          () => {
            f4("uShut", ...shut);
            f1("uHard", hard);
            f1("uHf", air);
          },
        );
        swap("vel", "vel2");
        this.pass(
          b,
          "gas-flow",
          t,
          T.flow2,
          { uVel: T.vel, uPrev: T.flow },
          () =>
            f2(
              "uReset",
              Math.floor(this.phase) === Math.floor(was) ? 1 : 0,
              Math.floor(this.phase + 0.5) === Math.floor(was + 0.5) ? 1 : 0,
            ),
        );
        swap("flow", "flow2");
        this.pass(
          b,
          "gas-step",
          t,
          T.gas2,
          { uVel: T.vel, uPrev: T.gas },
          () => {
            f1("uFirst", this.first ? 1 : 0);
            f1("uLife", this.life);
          },
        );
        swap("gas", "gas2");
        this.first = false;
      }
      if (n || !dt) {
        const stride = clamp(Math.hypot(b.W, b.H) * 0.75, 60, 860) / 64;
        this.pass(b, "gas-gather", b.t, T.in, { uPrev: T.gas });
        this.pass(b, "gas-march", b.t, T.half, { uPrev: T.in }, () =>
          f2("uStep", stride, 0),
        );
        this.pass(
          b,
          "gas-march",
          b.t,
          T.light,
          { uPrev: T.half, uVel: T.in },
          () => f2("uStep", stride * 8, 1),
        );
      }
      this.motes = clamp(Math.round(((b.W * b.H) / 130) * b.P.sparks), 0, 9216);
      if (this.motes) {
        this.dt = Math.min(dt, 0.1);
        this.pass(
          b,
          "gas-motes",
          b.t,
          T.dots2,
          { uPrev: T.dots, uVel: T.vel, uState: T.gas },
          () => f1("uFirst", this.fresh ? 1 : 0),
        );
        swap("dots", "dots2");
        this.fresh = false;
      }
      return true;
    }
    bind(b) {
      const T = this.t;
      this.inputs(b);
      tex(4, "uState", T.gas.tex);
      tex(5, "uFlow", T.flow.tex);
      tex(6, "uLight", T.light.tex);
    }
    over(b, x, y, layer) {
      // the particles go on top of the finished picture
      if (!this.motes || layer === 1 || !use("gas-dots")) return;
      const T = this.t,
        l = this.lamp,
        r = ramp(b.palText),
        i = 243 * 4;
      f2("uSize", b.W, b.H);
      f4("uLamp", l[0], l[1], l[2], l[3]);
      f4("uBox", b.bleed[3], b.bleed[2], b.w, b.h);
      f1("uPx", b.W / b.pw);
      f1("uT", b.t);
      f1("uCalm", b.P.calm);
      i1("uCols", this.cols);
      f3("uTint", r[i] / 255, r[i + 1] / 255, r[i + 2] / 255);
      tex(4, "uPrev", T.dots.tex);
      tex(5, "uState", T.gas.tex);
      tex(6, "uLight", T.light.tex);
      const m = b.mask && b.mask.soft;
      tex(2, "uSoft", m ? b.mask.soft.tex : gpu.none);
      f1("uHasMask", m ? 1 : 0);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(x, y, b.pw, b.ph);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(x, y, b.pw, b.ph);
      gl.drawArrays(gl.POINTS, 0, this.motes);
      gl.disable(gl.BLEND);
      gl.disable(gl.SCISSOR_TEST);
    }
    free() {
      for (const k in this.t) {
        drop(this.t[k]);
        delete this.t[k];
      }
    }
  }
  SIMS.gas = GasSim;

  /* ── Relief ──
   From shapes to a landscape. Every texel learns the way to the nearest outline (jump flooding, with the outline placed
   inside the texel by its coverage), so slopes keep their width and meet in clean ridges. This runs only when a shape changes. */

  const WAY = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; in vec2 vUv; out vec4 o; uniform sampler2D uPrev, uMask;
vec4 at(sampler2D s, ivec2 p){ return texelFetch(s, clamp(p, ivec2(0), textureSize(s, 0) - 1), 0); }
`;
  const BEYOND = `
float beyond(vec2 n, float a){                      // from coverage to distance, for an outline at any angle
  n = abs(n); float x = max(n.x, n.y), y = min(n.x, n.y), c = .5*y/max(x, 1e-4);
  return y < .01 ? a - .5 : a < c ? sqrt(2.*x*y*a) - .5*(x + y) : a < 1. - c ? (a - .5)*x : .5*(x + y) - sqrt(2.*x*y*(1. - a));
}
`;
  SOURCES["way-seed"] = () =>
    WAY +
    BEYOND +
    `
uniform float uNormals;
vec2 seed(int k){
  ivec2 p = ivec2(gl_FragCoord.xy); float a[9]; for (int j = 0; j < 3; j++) for (int i = 0; i < 3; i++) a[j*3 + i] = at(uMask, p + ivec2(i - 1, j - 1))[k];
  vec2 g = vec2(a[5] - a[3] + .5*(a[2] + a[8] - a[0] - a[6]), a[7] - a[1] + .5*(a[6] + a[8] - a[0] - a[2])), n = -g/max(length(g), 1e-4);
  if (uNormals > .5){ g = vec2(0.); for (int j = -3; j <= 3; j++) for (int i = -3; i <= 3; i++) g -= vec2(i, j)*exp(-float(i*i + j*j)*.16)*at(uMask, p + ivec2(i, j))[k]; return g/max(length(g), 1e-4); }
  float c = a[4]; bool rim = c > .02 && c < .98; for (int i = 1; i < 9; i += 2) rim = rim || (c > .5) != (a[i] > .5);
  return rim ? n*beyond(n, clamp(c, 0., 1.)) : vec2(900.);
}
void main(){ o = vec4(seed(0), seed(2)); }`;
  SOURCES["way-jump"] = () =>
    WAY +
    `
uniform int uStep;
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy), m = textureSize(uPrev, 0); o = texelFetch(uPrev, p, 0); float a = dot(o.xy, o.xy), b = dot(o.zw, o.zw);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){
    ivec2 s = ivec2(i, j)*uStep, q = p + s; if (q.x < 0 || q.y < 0 || q.x >= m.x || q.y >= m.y) continue;
    vec4 c = texelFetch(uPrev, q, 0) + vec4(s, s); float e = dot(c.xy, c.xy), f = dot(c.zw, c.zw); if (e < a){ a = e; o.xy = c.xy; } if (f < b){ b = f; o.zw = c.zw; }
  }
}`;
  SOURCES["way-length"] = () =>
    WAY +
    BEYOND +
    `
uniform sampler2D uNormal; uniform float uUnit, uReach;
float far(vec2 w, int k, bool in_){                 // measured to a line through the nearest bit of outline, so slopes stay flat, or to a corner
  float l = length(w); if (l > uReach) return (in_ ? 1. : -1.)*(l > 400. ? 999. : l/uUnit);
  vec2 p = floor(gl_FragCoord.xy), e = p + w, n = vec2(0.), at_ = vec2(0.); vec4 m = at(uNormal, ivec2(floor(e + .5))); vec2 n0 = k == 0 ? m.xy : m.zw, t = vec2(-n0.y, n0.x); float sum = 0., d = abs(dot(w, n0));
  for (int i = -3; i <= 3; i++) for (int j = -1; j <= 1; j++){
    ivec2 q = ivec2(floor(e + t*float(i)*2. + n0*float(j) + .5)); vec4 v = at(uNormal, q); vec2 o_ = k == 0 ? v.xy : v.zw; float c = at(uMask, q)[k], g = c*(1. - c)*exp(-float(i*i)*.14)*smoothstep(.90, .985, dot(o_, n0));
    sum += g; n += o_*g; at_ += (vec2(q) + o_*beyond(o_, c))*g;
  }
  if (sum > .02) d = abs(dot(at_/sum - p, normalize(n)));
  return mix(d, l, smoothstep(.65, 1.25, abs(dot(w, t))))*(in_ ? 1. : -1.)/uUnit;
}
void main(){ ivec2 p = ivec2(gl_FragCoord.xy); vec4 w = texelFetch(uPrev, p, 0), m = texelFetch(uMask, p, 0); o = vec4(far(w.xy, 0, m.r > .5), far(w.zw, 1, m.b > .5), 0., 1.); }`;
  SOURCES["relief-x"] = () =>
    HEAD +
    `
uniform sampler2D uPrev; uniform vec4 uForm; uniform vec2 uStep; uniform float uSoftness, uEdge; uniform int uBorder;     // blur in texels, slope of the plate's edge, border-style
float slope(float d, float b){ float u = 1. - clamp(d/b, 0., 1.); u = u > .2 ? u : u*u/.4 + .1; return b*(1. - u)/.9; }
vec3 beat(vec2 p, float m, float gap){             // a rhythm along the outline: place within one beat, distance from the middle of the border, and from the beat itself
  float R = max(uRadius - m*.5, 0.); vec2 b = uBox.zw*.5 - m*.5, q = p - uBox.xy - uBox.zw*.5, a = abs(q), c = b - R, k = a - c;
  float side = c.x + c.y + R*PI*.5, s = k.x > 0. && k.y > 0. ? c.y + R*atan(k.y, k.x) : k.x > k.y ? a.y : side - a.x, d = side/max(floor(side/gap + .5), 1.);
  float o = d*floor(s/d + .5), w = (o - c.y)/max(R, .01); vec2 at = o <= c.y ? vec2(b.x, o) : w < PI*.5 ? c + R*vec2(cos(w), sin(w)) : vec2(side - o, b.y);
  return vec3(s - o, sdBox(q, b, R), length(a - at));
}
vec2 plate(vec2 p){                                 // the element's own border-style is the profile of its edge. Height, and what is polished
  float d = -edge(p), m = uForm.y, e = uEdge, h, v; if (m < .5) return vec2(slope(d, e)*.85, 0.);
  e = min(e, m*(uBorder == 0 ? 1. : .3)); h = slope(d, e)*.85; v = smoothstep(m + 1., m - 1., d);
  if (uBorder == 0) h -= slope(d - m, e*.8)*.62;                                                                        // solid: a raised rim
  else if (uBorder == 1){ float w = m/3., k = min(uEdge, w*.62); h = slope(d, k) - slope(d - w, k) + slope(d - 2.*w, k) - slope(d - m, k)*.9; }      // double
  else if (uBorder == 2){ float r = beat(p, m, m*1.04).z/(m*.44); r *= r; h += m*.40*pow(max(1. - r, 0.), .62); v = smoothstep(1.1, .9, r); }      // dotted: a row of beads
  else if (uBorder == 3){ float gap = max(m*.46, 3.5); vec2 c = beat(p, m, gap).xy; h += gap*.52*pow(max(1. - 4.4*c.x*c.x/(gap*gap), 0.), .55)*smoothstep(m*.46, m*.34, abs(c.y)); }      // dashed: reeds, like the edge of a coin
  else if (uBorder == 4){ float w = m*.30; h -= slope(w - abs(d - m*.5), w)*.95; }                                       // groove
  else if (uBorder == 5){ float w = m*.40, x = (d - m*.5)/w; h += w*.95*pow(max(1. - x*x, 0.), .6); }                    // ridge
  else if (uBorder == 6) h -= slope(d - e, m - e)*.72;                                                                  // inset: a tray
  else { h = slope(d, m); v = 0.; }                                                                                     // outset: a wide slope up
  return vec2(h, v);
}
vec2 height(ivec2 q){
  q = clamp(q, ivec2(0), textureSize(uPrev, 0) - 1); vec2 h = uForm.w > .5 ? plate((vec2(q) + .5)/vec2(textureSize(uPrev, 0))*uSize) : vec2(0.);
  if (uHasMask > .5){ vec2 w = texelFetch(uPrev, q, 0).xy; h.x += slope(w.x, uForm.x) - .8*slope(w.y, uForm.x*.72); }
  return h;
}
void main(){                                       // blurred and differentiated in one go: height in y, slope along x in x
  ivec2 p = ivec2(gl_FragCoord.xy); float n = 0., a = 0., b = 0.; int s = uSoftness > 2.6 ? 2 : 1;
  for (int i = -7; i <= 7; i++){ float x = float(i*s), g = exp(-.5*x*x/(uSoftness*uSoftness)), h = height(p + ivec2(i*s, 0)).x; n += g; a += g*h; b += g*x*h; }
  phloOut = vec4(b/(n*uSoftness*uSoftness), a/n, height(p).y, 1.);
}`;
  SOURCES["relief-y"] = () =>
    WAY +
    `
uniform float uSoftness, uUnit, uHasMask;
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy); float n = 0., a = 0., b = 0., c = 0.; int s = uSoftness > 2.6 ? 2 : 1;
  for (int i = -7; i <= 7; i++){ float y = float(i*s), g = exp(-.5*y*y/(uSoftness*uSoftness)); vec2 h = at(uPrev, p + ivec2(0, i*s)).xy; n += g; a += g*h.x; b += g*y*h.y; c += g*h.y; }
  o = vec4(a/n*uUnit, b/(n*uSoftness*uSoftness)*uUnit, c/n, max(at(uPrev, p).z, uHasMask > .5 ? at(uMask, p).r : 0.));
}`;
  SOURCES["relief-low"] = () =>
    WAY +
    `
void main(){ vec2 e = .9/vec2(textureSize(uPrev, 0)); float h = 0.; for (int i = 0; i < 4; i++) h += texture(uPrev, vUv + e*vec2(i % 2 == 0 ? -1. : 1., i < 2 ? -1. : 1.)).z; o = vec4(h*.25, h*.25, texture(uMask, vUv).r, 1.); }`;

  // Star glints: find the brightest spot in every small square, keep it if no neighbour is brighter, and draw a star there.
  SOURCES["gold-hot"] = () =>
    HEAD +
    enc() +
    METAL +
    `
void main(){ vec2 p = vUv*uSize; float a, b, L = light(p, a, b); L *= uForm.w > .5 ? step(edge(p), -.5) : step(.6, mask(p).r); phloOut = vec4(L, 0., 0., 1.); }`;
  SOURCES["gold-pick"] = () =>
    WAY +
    `
uniform int uCell;
void main(){ ivec2 c = ivec2(gl_FragCoord.xy)*uCell; o = vec4(0.); for (int j = 0; j < uCell; j++) for (int i = 0; i < uCell; i++){ ivec2 q = c + ivec2(i, j); float v = at(uPrev, q).r; if (v > o.x) o = vec4(v, (vec2(q) + .5)/vec2(textureSize(uPrev, 0)), 1.); } }`;
  VERTS["gold-star"] = () => `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; uniform sampler2D uPrev; uniform vec2 uSize; uniform float uPx, uSparks, uBig; out float vA;
void main(){
  ivec2 m = textureSize(uPrev, 0), c = ivec2(gl_VertexID % m.x, gl_VertexID / m.x); vec4 v = texelFetch(uPrev, c, 0); float best = 1.;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++){ ivec2 q = c + ivec2(i, j); if (q.x < 0 || q.y < 0 || q.x >= m.x || q.y >= m.y || q == c) continue; float w = texelFetch(uPrev, q, 0).x; if (w > v.x || w == v.x && gl_VertexID > q.y*m.x + q.x) best = 0.; }
  vA = smoothstep(2.6, 6.5, v.x)*best*min(uSparks, 1.); gl_PointSize = min(uBig*(.45 + .55*vA)*(.6 + .4*uSparks)/uPx, 512.); gl_Position = vA < .02 ? vec4(2., 2., 0., 1.) : vec4(v.yz*2. - 1., 0., 1.);
}`;
  SOURCES["gold-star"] = () => `#version 300 es
precision highp float; in float vA; out vec4 o; uniform vec3 uTint;
float ray(vec2 d, float thin, float len){ return exp(-abs(d.x)*thin)*pow(max(1. - abs(d.y)/len, 0.), 2.6); }
void main(){ vec2 d = gl_PointCoord*2. - 1., e = vec2(d.x + d.y, d.x - d.y)*.7071; float r = dot(d, d), a = ray(d, 34., 1.) + ray(d.yx, 34., .82) + .45*(ray(e, 46., .42) + ray(e.yx, 46., .42)) + exp(-r*90.)*1.2 + exp(-r*14.)*.16; a = min(a*vA, 1.)*smoothstep(1., .7, r); o = vec4(uTint*a, a); }`;

  const BORDERS = [
    "solid",
    "double",
    "dotted",
    "dashed",
    "groove",
    "ridge",
    "inset",
    "outset",
  ];
  const RELIEF = [
    "way-seed",
    "way-jump",
    "way-length",
    "relief-x",
    "relief-y",
    "relief-low",
    "blur",
    "gold-hot",
    "gold-pick",
    "gold-star",
  ];
  class ReliefSim {
    constructor() {
      this.t = {};
      this.key = "";
      this.last = "";
      this.next = 2.4;
    }
    form(b) {
      // widths of the slopes, in CSS px
      const P = b.P,
        plate = b.from !== FROM.text,
        big = b.mask ? b.mask.big || 0 : 0;
      const box = b.mask
        ? Math.min(
            ...b.mask.items
              .filter((i) => !i.glyphs && i.role !== "break")
              .map((i) => Math.min(i.at[2], i.at[3])),
            1e4,
          )
        : 1e4;
      this.edge = P.bevel || clamp(Math.min(b.w, b.h) * 0.075, 2, 16);
      this.border = Math.max(0, BORDERS.indexOf(b.cs.borderLeftStyle));
      return [
        P.bevel ||
          (big
            ? clamp(big * (plate ? 0.074 : 0.088), 1.6, 30)
            : box < 1e4
              ? clamp(box * 0.16, 2.5, 18)
              : this.edge),
        plate ? b.host.clientLeft : 0,
        P.depth,
        plate ? 1 : 0,
      ];
    }
    build(b) {
      const T = this.t,
        raw = b.mask && b.mask.raw,
        k = raw ? 0 : Math.min(2, 2048 / Math.max(b.W, b.H)),
        swap = () => {
          [T.a, T.b] = [T.b, T.a];
        };
      const w = raw ? b.mask.cv.width : Math.max(2, Math.round(b.W * k)),
        h = raw ? b.mask.cv.height : Math.max(2, Math.round(b.H * k)),
        unit = w / b.W,
        up = (n) => Math.max(2, Math.round(n));
      if (!T.a || T.a.w !== w || T.a.h !== h) {
        this.free();
        for (const n of ["a", "b"]) T[n] = target(w, h, "rgba");
        for (const n of ["deep", "deep2"])
          T[n] = target(up(b.W / 3), up(b.H / 3), "rgba");
        T.hot = target(up(b.W / 2), up(b.H / 2), "r");
        T.pick = target(
          Math.ceil(T.hot.w / 12),
          Math.ceil(T.hot.h / 12),
          "rgba",
        );
      }
      if (raw) {
        const n = target(w, h, "rgba");
        use("way-seed");
        tex(1, "uMask", raw);
        f1("uNormals", 1);
        into(n);
        f1("uNormals", 0);
        into(T.a);
        use("way-jump");
        let s = 1;
        while (s < clamp(this.shape[0] * unit * 1.25, 4, 160)) s *= 2;
        for (; s >= 1; s /= 2) {
          i1("uStep", s);
          tex(4, "uPrev", T.a.tex);
          into(T.b);
          swap();
        }
        i1("uStep", 1);
        tex(4, "uPrev", T.a.tex);
        into(T.b);
        swap();
        use("way-length");
        tex(1, "uMask", raw);
        tex(5, "uNormal", n.tex);
        f1("uUnit", unit);
        f1("uReach", this.shape[0] * unit * 1.2 + 3);
        tex(4, "uPrev", T.a.tex);
        into(T.b);
        swap();
        drop(n);
      }
      const softness = Math.max(
        clamp(this.shape[0] * 0.078, 0.5, 1.75) * unit,
        0.7,
      );
      use("relief-x");
      b.uniforms(0);
      f4("uForm", ...this.shape);
      f1("uSoftness", softness);
      f1("uEdge", this.edge);
      i1("uBorder", this.border);
      tex(4, "uPrev", T.a.tex);
      into(T.b);
      swap();
      use("relief-y");
      tex(1, "uMask", raw || gpu.none);
      f1("uHasMask", raw ? 1 : 0);
      f1("uSoftness", softness);
      f1("uUnit", unit);
      tex(4, "uPrev", T.a.tex);
      into(T.b);
      swap();
      use("relief-low");
      tex(4, "uPrev", T.a.tex);
      tex(1, "uMask", raw || gpu.none);
      into(T.deep);
      use("blur");
      const r = this.shape[0] / 3;
      f3(
        "uSigma",
        clamp(r * 0.35, 0.7, 4),
        clamp(r * 1.5, 1, 6),
        clamp(r * 1.1, 1, 6),
      );
      for (let i = 0; i < 2; i++) {
        f2("uStep", 1 / T.deep.w, 0);
        tex(4, "uPrev", T.deep.tex);
        into(T.deep2);
        f2("uStep", 0, 1 / T.deep.h);
        tex(4, "uPrev", T.deep2.tex);
        into(T.deep);
      }
    }
    step(b, dt) {
      for (const k of [b.name, ...RELIEF]) if (!use(k)) return false;
      const P = b.P,
        r = b.rect,
        hold = !dt,
        kx = r ? b.w / (r.width || 1) : 1,
        T = this.t;
      this.shape = this.form(b);
      const key = [
        b.W,
        b.H,
        b.radius,
        b.from,
        this.edge,
        this.border,
        this.shape[0],
        this.shape[1],
        b.mask && b.mask.v,
      ].join();
      if (key !== this.key) {
        this.key = key;
        this.build(b);
        this.around = behind(b.host).map(toLin);
      }
      // the lamp: the pointer, wherever it is on the page, or a place above the metal
      const reach = clamp(Math.hypot(b.w, b.h) * 0.55, 90, 620),
        on =
          !hold &&
          P.touch > 0 &&
          r &&
          pointer.when > 0 &&
          (pointer.type === "mouse" || pointer.down);
      const lean = !hold && tilt.on,
        to =
          hold && !b.still && this.lamp
            ? this.lamp
            : on
              ? [
                  (pointer.x - r.left) * kx + b.bleed[3],
                  (r.bottom - pointer.y) * kx + b.bleed[2],
                ]
              : lean
                ? [
                    b.W / 2 + tilt.x * reach * 1.5,
                    b.H / 2 + (0.25 + tilt.y * 1.5) * reach,
                  ]
                : [b.bleed[3] + b.w * 0.27, b.bleed[2] + b.h * 1.06],
        k = hold || !this.lamp ? 1 : 1 - Math.exp(-dt * 9);
      this.lamp = this.lamp
        ? this.lamp.map((v, i) =>
            Math.abs(to[i] - v) < 0.3 ? to[i] : lerp(v, to[i], k),
          )
        : to;
      this.high = clamp(reach * 0.42, 34, 210);
      this.reach = reach;
      // the eye: in front of the middle of the window, so scrolling moves the reflections
      this.eye =
        r && !b.still
          ? [
              clamp((innerWidth / 2 - r.left) * kx, -2400, b.w + 2400) +
                b.bleed[3],
              clamp((r.bottom - innerHeight / 2) * kx, -2400, b.h + 2400) +
                b.bleed[2],
            ]
          : [b.W / 2, b.H * 0.5];
      if (lean) {
        this.eye[0] += tilt.x * 1500;
        this.eye[1] += tilt.y * 1500;
      }
      // now and then a gleam
      if (!hold && P.sparks > 0 && P.speed > 0) {
        this.next -= dt;
        if (this.next < -1.5) this.next = 5 + 6 * b.vit.r();
      }
      this.gleam =
        !hold && this.next < 0 ? lerp(-1.5, 1.5, -this.next / 1.5) : 9;
      const sig = [
        key,
        b.palText,
        b.palMix,
        b.finish,
        ...Object.values(P),
        ...this.lamp.map((v) => v.toFixed(1)),
        ...this.eye.map((v) => v.toFixed(1)),
        this.gleam,
      ].join();
      const same = sig === this.last,
        size = b.pw + "x" + b.ph;
      this.quiet = same ? (this.quiet || 0) + dt : 0;
      b.rest = this.quiet > 0.16 + (b.id % 9) * 0.04;
      if (same && size === this.size) return false; // nothing changed: the picture on the page is still right
      this.last = sig;
      this.size = size;
      if (P.sparks > 0) {
        use("gold-hot");
        b.uniforms(b.t);
        this.bind(b);
        into(T.hot);
        use("gold-pick");
        i1("uCell", 12);
        tex(4, "uPrev", T.hot.tex);
        into(T.pick);
      }
      return true;
    }
    bind(b) {
      const T = this.t;
      f4("uForm", ...this.shape);
      f4("uLamp", ...this.lamp, this.high, 1);
      f4("uEye", ...this.eye, 1250, this.reach);
      f3("uAround", ...this.around);
      f1("uGleam", this.gleam);
      i1("uFinish", b.finish);
      tex(4, "uRelief", T.a.tex);
      tex(5, "uDeep", T.deep.tex);
    }
    over(b, x, y) {
      if (!b.P.sparks || !use("gold-star")) return;
      const T = this.t,
        r = ramp(b.palText),
        i = 250 * 4;
      f2("uSize", b.W, b.H);
      f1("uPx", b.W / b.pw);
      f1("uSparks", b.P.sparks);
      f1("uBig", clamp(Math.min(b.w, b.h) * 0.8, 26, 150));
      f3("uTint", r[i] / 255, r[i + 1] / 255, r[i + 2] / 255);
      tex(4, "uPrev", T.pick.tex);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(x, y, b.pw, b.ph);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(x, y, b.pw, b.ph);
      gl.drawArrays(gl.POINTS, 0, T.pick.w * T.pick.h);
      gl.disable(gl.BLEND);
      gl.disable(gl.SCISSOR_TEST);
    }
    free() {
      for (const k in this.t) {
        drop(this.t[k]);
        delete this.t[k];
      }
    }
  }
  SIMS.relief = ReliefSim;

  // A tilted phone moves the light. The way it is held becomes level after a while, so any grip works.
  const tilt = { on: false, x: 0, y: 0, base: null, first: null };
  function leaned(e) {
    if (e.gamma === null || e.beta === null) return;
    const a =
        ((screen.orientation ? screen.orientation.angle : 0) * Math.PI) / 180,
      x = clamp(e.gamma, -80, 80),
      y = clamp(e.beta, -80, 80),
      v = [
        x * Math.cos(a) + y * Math.sin(a),
        y * Math.cos(a) - x * Math.sin(a),
      ];
    const B = (tilt.base = tilt.base || v.slice());
    for (const i of [0, 1]) B[i] = lerp(B[i], v[i], 0.006);
    tilt.x = lerp(tilt.x, clamp((v[0] - B[0]) / 28, -1, 1), 0.25);
    tilt.y = lerp(tilt.y, clamp((v[1] - B[1]) / -28, -1, 1), 0.25);
    tilt.on = true;
    if (tilt.first) {
      tilt.first(true);
      tilt.first = null;
    }
    wake();
  }
  function behind(el) {
    // the colour of the page around an element
    for (let p = el.parentElement; p; p = p.parentElement) {
      const c = getComputedStyle(p).backgroundColor;
      if (!CLEAR.test(c)) return rgb(c);
    }
    return [1, 1, 1];
  }

  /* ── The sky ── */

  // The nebula: R dust that catches the light, G glowing gas, B dust in front, A which of its colours the gas has.
  SOURCES["sky-cloud"] = () =>
    HEAD +
    `
uniform vec4 uPlan; uniform vec2 uWide;            // size of the picture and place of its star, in units, and how far things reach in long elements
float bil(vec2 p, float w, int n){ float s = 0., a = .5; for (int i = 0; i < n; i++){ s += a*abs(noise(p, w)); p = ROT*p*2.04 + 5.1; a *= .55; w += 1.7; } return s; }
float rid(vec2 p, float w, int n){ float s = 0., a = .5, k = 1.; for (int i = 0; i < n; i++){ float r = 1. - abs(noise(p, w)); r *= r; s += a*r*k; k = clamp(r*1.7, 0., 1.); p = ROT*p*2.08 + 3.3; a *= .52; w += 1.3; } return s; }
uniform float uDisc;
vec4 galaxy(vec2 q, vec2 s){                       // two arms wound around a bright middle, with dust along their inner side, seen from above
  float r = length(q), th = atan(q.y, q.x), wind = 3.1*log(r + .03);
  float cw = cos(wind), sw = sin(wind); vec2 u = mat2(cw, -sw, sw, cw)*q;                            // unwound again, so the noise follows the arms
  float n = fbm(u*2.6 + s, 3.), m = fbm(u*7. + s + 20., 4.), ph = 2.*(th + wind) + 1.3*n + .5*m, arm = pow(.5 + .5*cos(ph), 2.4), lane = pow(.5 + .5*cos(ph + 1.05), 4.);
  float disc = exp(-r*2.3)*smoothstep(1.18, .5, r)*smoothstep(.02, .16, r), old = exp(-r*8.5)*1.15 + exp(-r*r*150.)*1.6;            // young stars in the arms, old ones in the middle
  float grain = (.35 + 1.0*rid(u*3.4 + s + 40., 5., 7))*(1. + .35*noise(q*46. + s, 9.)), knots = smoothstep(.40, 1.05, noise(q*19. + s, 6.) + .40*noise(q*8. + s, 8.))*arm*smoothstep(.12, .3, r);
  float gas = disc*(.13 + 2.0*arm*grain + .16*n) + knots*(disc*3. + .25*exp(-r*1.4)*smoothstep(1.05, .55, r)) + old;
  float dust = clamp(lane*smoothstep(.05, .16, r)*exp(-r*1.1)*(.15 + 1.5*rid(u*4.6 + s + 9., 7., 7)), 0., 1.);
  return vec4(0., gas, dust, clamp(smoothstep(.10, .34, r)*(.62 + .6*arm) - 1.4*knots*smoothstep(1.05, .55, r), 0., 1.));
}
void main(){
  vec2 q = (vUv - .5)*uPlan.xy, s = vec2(mod(uSeed*7.31, 211.) + 7.31, mod(uSeed*3.17, 173.));
  if (uDisc > .5){ phloOut = galaxy(q, s); return; }
  vec2 v = q + .42*vec2(fbm(q*.8 + s, 1.), fbm(q*.8 + s + 31., 2.)), d = q - uPlan.zw; float r = length(d), far = length(d/uWide);
  vec2 x = mix(v*1.25, d/max(r, 1e-3)*pow(r + .04, .46)*2.3, .45) + .15*vec2(noise(v*3.1 + s, 3.), noise(v*3.1 + s + 9., 4.));       // clouds are drawn out away from the star
  float big = .5 + .66*fbm(x*.95 + s*1.3, 5.), puff = bil(x*2.3 + s, 6., 7), hole = smoothstep(.04, .80, r + .25*noise(q*2.3 + s, 7.));
  float dust = smoothstep(.50, .86, big*.90 + puff*.62 - .06)*hole;
  float room = .5 + .8*fbm(q*.62 + s*1.7 + 70., 13.);          // space needs darkness too
  float gas = pow(clamp(.50 + .95*fbm(v*1.35 + s*2.1 + 40., 8.), 0., 1.7), 1.8)*(.10 + 1.25*rid(v*1.5 + s + 60., 9., 7));
  gas *= (exp(-far*far*.42)*1.1 + .16)*smoothstep(-.1, .75, room + .35*exp(-far*far*2.));
  float front = smoothstep(.56, .90, .5 + .60*fbm(x*.8 + s*3.1 + 90., 10.) + .60*bil(x*2.6 + s + 70., 11., 7) - .13);
  phloOut = vec4(dust, gas, front, .5 + .7*fbm(v*.9 + s*1.9 + 12., 12.));
}`;
  // How much of the star's light gets to each place: a walk from there to the star, counting the dust on the way.
  SOURCES["sky-shine"] = () =>
    HEAD +
    `
uniform sampler2D uCloud; uniform vec4 uPlan; uniform vec2 uWide;
void main(){
  vec2 q = (vUv - .5)*uPlan.xy, to = uPlan.zw - q; float r = length(to), t = 0., j = h21(gl_FragCoord.xy), len = min(r, 1.3); vec2 st = to/max(r, 1e-3)*len/24.;
  for (int i = 0; i < 24; i++) t += textureLod(uCloud, (q + st*(float(i) + .3 + .7*j))/uPlan.xy + .5, 0.).r;
  t *= len/24.; to /= uWide; phloOut = vec4(exp(-t*7.)/(1. + dot(to, to)*2.2), exp(-t*3.), 0., 1.);
}`;

  // Every star is worked out from its number alone: where it is now, and where it was when the shutter opened. The line between the two is drawn.
  const STAR = `
uniform int uKind, uWay; uniform float uBits; uniform vec4 uFly, uAim, uSpecA[8], uSpecB[8], uWords[8]; uniform float uUpto[8]; uniform vec4 uMap, uLean; uniform vec3 uDisc; uniform sampler2D uCloud;
float r1(int i, int k){ return h21(vec2(i, k*131 + 17) + floor(uSeed)*vec2(7., 3.)); }
vec2 r2(int i, int k){ return h22(vec2(i, k*131 + 71) + floor(uSeed)*vec2(7., 3.)); }
mat2 spin(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
`;
  VERTS["sky-stars"] = () =>
    HEAD.replace("in vec2 vUv; out vec4 phloOut;", "") +
    SKY +
    STAR +
    `
out vec2 vD; flat out vec4 vS, vC; out vec2 vP;     // vS: half the trail, radius of the core, halo, spikes
void main(){
  int i = gl_InstanceID; vec2 a = vec2(0.), b, mid = uBox.xy + uBox.zw*.5; float I = 1., R = .7, x = .7, halo = 0., spikes = 0.;
  vec2 k1 = r2(i, 1), k2 = r2(i, 2); float lum = .30 + 1.7*k1.x*k1.x*k1.x; vec3 arc = vec3(0.); x = mix(.30, 1., k1.y);
  if (uKind == 1){                                 // the few that are placed by hand: suns, novas and shooting stars
    vec4 A = uSpecA[i], B = uSpecB[i]; a = A.xy; b = A.zw; R = B.x; I = B.y; x = B.z; spikes = B.w; halo = 1.;
  } else if (uKind == 2){                          // words written in stars: every star has a place in a letter
    int j = 0; for (int k = 0; k < 7; k++) if (float(i) >= uUpto[k]) j = k + 1;
    vec4 w = uWords[j]; float best = -1.; vec2 home = vec2(-1e4);
    for (int k = 0; k < 7; k++){ vec2 h = w.xy + w.zw*r2(i, 20 + k); if (textureLod(uMask, h/uSize, 0.).r < .5) continue; float e = 1. - abs(textureLod(uSoft, h/uSize, 0.).r - .62) + .6*r1(i, 40 + k); if (e > best){ best = e; home = h; } }
    float t = clamp(uFill*1.4 - .4*k2.x, 0., 1.); t = 1. - pow(1. - t, 3.);
    vec2 far = uBox.xy + uBox.zw*r2(i, 9); a = mix(far, home, t) + (1. - t)*t*vec2(-1., 1.)*(home - far).yx*.6 + .7*vec2(sin(uT*(.7 + k2.y) + k2.x*40.), cos(uT*(.9 + k2.x) + k2.y*40.));
    vec2 d = a - uPtr.xy; float l = length(d), z = max(uPtr.z*.62, 1.); a += d/max(l, 1.)*uPtr.w*z*.45*exp(-l*l/(z*z));
    for (int k = 0; k < 4; k++) if (uNova[k].w > .001){ vec2 e = home - uNova[k].xy; float m = length(e), q = uNova[k].z*1.9; a += (e/max(m, 1.) + (k1 - .5))*uNova[k].w*uSun.w*.8*exp(-m/(uSun.w*1.1))*q*exp(1. - q)*(.5 + k2.y); }
    b = a; float s = uFly.w; float q = pow(k1.x, 7.), g = step(1. - uFly.z, k1.x); I = (.34 + .9*q + 1.6*g)*(best < 0. ? 0. : 1.)*(.8 + .2*sin(uT*(2. + 5.*k2.y) + k2.x*50.)); R = s*(.52 + .26*q + .30*g); halo = .8*g; spikes = g*s*(9. + 12.*k2.x); x = mix(.44, 1., k1.y);
  } else if (uWay == 0){                           // straight ahead: stars come up from the vanishing point and pass by
    float z = k2.y - uFly.x, id = mod(floor(z), 256.); z -= floor(z); vec2 h = r2(i, 3 + int(id))*2. - 1.; float w = z + uFly.y, Z = mix(.045, 1., z);
    vec2 s = spin(uAim.z)*(h*uBox.zw*.75); a = mid + uAim.xy + s/Z; b = mid + uAim.xy + s/mix(.045, 1., w);
    I = lum*.19/(Z*Z)*smoothstep(1., .70, z)*smoothstep(1.04, .9, w); R = .50 + .26*min(.30/Z, 4.)*(.6 + .5*lum); halo = .5*smoothstep(.8, 3.5, I);
  } else if (uWay == 1){                           // sideways: near ones pass quickly, far ones slowly
    float Z = mix(.22, 1., sqrt(k2.x)), go = floor(32./Z + .5)/64.; vec2 m = vec2(40.), span = uBox.zw + 2.*m, f = vec2(uFrom == 2 ? 1. : uFrom == 3 ? -1. : 0., uFrom == 0 ? 1. : uFrom == 1 ? -1. : 0.);
    float along = uFly.x*go + k2.y, id = mod(floor(along), 4.); vec2 h = r2(i, 3 + int(id)); float u = fract(along); if (f.x + f.y < 0.) u = 1. - u;
    a = uBox.xy - m + (f.x != 0. ? vec2(u, h.y) : vec2(h.x, u))*span + uAim.xy*.10/Z; b = a - f*uFly.y*go*span;
    I = lum*.22/(Z*Z); R = .50 + .26*min(.30/Z, 1.5)*(.6 + .5*lum); halo = .5*smoothstep(.8, 3.5, I);
  } else if (uWay == 4){                           // the galaxy's own stars, strewn along its arms
    vec2 h = r2(i, 3); float q = pow(h.x, .6)*1.10, t = -3.1*log(q + .03) + PI*step(.5, k1.x) + (h.y + k2.x + r1(i, 5) - 1.5)*.62 + uDisc.z; vec2 v = vec2(cos(t), sin(t)*uDisc.y)*q*uSun.w; float ca = cos(uDisc.x), sa = sin(uDisc.x);
    a = b = uSun.xy + vec2(ca*v.x - sa*v.y, sa*v.x + ca*v.y); I = (.10 + .75*pow(k2.y, 7.))*smoothstep(1.12, .5, q)*(1. + .25*sin(uT*(1. + 3.*k1.y) + k2.x*60.)); R = .50 + .22*pow(k2.y, 7.); x = mix(.72, 1., k1.y); if (k1.y > .88) x = .56;
  } else {                                         // the night sky: it only turns, or stands still behind a nebula
    vec2 h = r2(i, 3), o = mid + uBox.zw*vec2(.0, -.12); float big = pow(k2.x, 48.); I = (.10 + .80*pow(k2.y, 6.) + 2.4*big)*(1. + .30*sin(uT*(1.5 + 4.*k1.x) + k1.y*60.)*step(.3, k1.x)); R = .46 + .30*pow(k2.y, 6.) + .80*big; halo = smoothstep(.5, 1.6, I); spikes = big > .45 ? 34.*big*big*(.5 + .7*k1.x) : 0.;
    if (uWay == 2){ float L = length(uBox.zw)*.62, t = TAU*h.y + uFly.x; arc = vec3(o, sqrt(h.x)*L); I *= 1.5; a = o + arc.z*vec2(cos(t), sin(t)); b = o + arc.z*vec2(cos(t - uFly.y), sin(t - uFly.y)); if (uFly.y > .05) spikes = 0.; }
    else {
      float Z = .35 + .65*k2.y; a = mix(uBox.xy - 30., uBox.xy + uBox.zw + 30., h) + uAim.xy*Z;
      vec4 c = textureLod(uCloud, (a - uMap.xy - uLean.xy)/uMap.zw + .5, 0.); I *= exp(-c.r*2.6 - c.b*2.2)*(1. + .5*c.g);
      if (uLens.w > .003){                         // a point behind a gravity lens is seen twice, on either side of it
        vec2 d = a - uLens.xy; float l = max(length(d), .5), e = uLens.z*uLens.z*uLens.w, q = sqrt(l*l + 4.*e), th = uFly.z > .5 ? .5*(l - q) : .5*(l + q), u = l/sqrt(e), m = (u*u + 2.)/(2.*u*sqrt(u*u + 4.)) + (uFly.z > .5 ? -.5 : .5);
        a = uLens.xy + d/l*th; I *= min(m, 7.)*smoothstep(.42, .56, abs(th)/sqrt(e)); if (uFly.z > .5 && u > 2.2) I = 0.;
      }
      b = a;
    }
  }
  vec2 d = a - b; float len = length(d); d = len > .01 ? d/len : vec2(1., 0.); if (arc.z > 0.) len = arc.z*uFly.y;
  if (uKind == 0){ float k = len/(R*(arc.z > 0. ? 90. : 14.)); I = min(I, 5.)/(1. + k); R /= 1. + .35*min(k, 1.5); halo /= 1. + 2.*k; }      // the same light, spread along the trail
  if (uHasMask > .5) I *= 1. - .85*textureLod(uSoft, a/uSize, 0.).g*uCalm;
  I *= smoothstep(.04, .62, lifeAt(a))*(.25 + .75*uHeat)*(1. + uWarp);
  float r = max(R, .62*uPx); I *= R*R/(r*r); if (uPixel > 1.5){ a = (floor(a/uPx) + .5)*uPx; b = (floor(b/uPx) + .5)*uPx; halo = spikes = 0.; r = uPx; }
  float W = r*(halo > .01 ? 7.4 : 2.7) + spikes, L = len*.5, s = float(gl_VertexID >> 1)/uBits, cap = s < .001 ? W : s > .999 ? -W : 0.;      // a strip from the head to the tail, with room around both
  vD = vec2(L - s*len + cap, float(gl_VertexID & 1)*2.*W - W); vS = vec4(L, r, halo, spikes); if (uPixel > 1.5) I *= 2.2;
  vec3 hue = pal(clamp(x + uWarp*(.42 - .55*length((a - mid - uAim.xy)/uBox.zw)), .26, 1.)); vC = vec4(hue/max(max(hue.r, max(hue.g, hue.b)), .02), I);
  if (arc.z > 0. && len > 2.){ float t = atan(a.y - arc.y, a.x - arc.x) - s*uFly.y; vec2 n = vec2(cos(t), sin(t)); vP = arc.xy + n*(arc.z - vD.y) + vec2(-n.y, n.x)*cap; }
  else vP = mix(a, b, s) + d*cap + vec2(-d.y, d.x)*vD.y;
  gl_Position = I < .004 || arc.z == 0. && (any(lessThan(max(a, b) + W, vec2(0.))) || any(greaterThan(min(a, b) - W, uSize))) ? vec4(2., 2., 0., 1.) : vec4(vP/uSize*2. - 1., 0., 1.);
}`;
  SOURCES["sky-stars"] = () =>
    HEAD.replace("in vec2 vUv;", "in vec2 vD, vP; flat in vec4 vS, vC;") +
    SKY +
    `
uniform int uKind;
void main(){
  float u = max(abs(vD.x) - vS.x, 0.), d = (u*u + vD.y*vD.y)/(vS.y*vS.y), head = vS.x > .5 ? smoothstep(-1.1, .7, vD.x/vS.x) : 1.;
  float core = exp(-d*.9)*head, halo = vS.z*.34*exp(-.92*sqrt(d))*smoothstep(1., .5, d/54.), s = 0.;
  if (uPixel > 1.5) core = step(d, .26)*head;
  if (vS.w > .5){ vec2 q = abs(vD)/vS.w, m = max(1. - q, 0.); s = (exp(-q.y*vS.w*1.1/(.6 + .4*vS.y))*m.x*m.x*m.x + exp(-q.x*vS.w*1.1/(.6 + .4*vS.y))*m.y*m.y*m.y)*.55 + .10*exp(-dot(q, q)*26.)*m.x*m.y; }
  vec3 c = (mix(vC.rgb, vec3(1.), uPixel > 1.5 ? 0. : .40)*core + vC.rgb*(halo + s))*vC.a;
  if (uFrom == 7 && uKind != 2) c *= mask(vP).r;
  c *= inside(vP);
  c = 1. - exp(-c*1.5); c = mix(c*12.92, 1.055*pow(max(c, 1e-5), vec3(1./2.4)) - .055, step(.0031308, c));
  if (uColors > 1.){ float k = max(floor(pow(uColors, 1./3.) + .5), 2.) - 1.; c = floor(c*k + .5)/k; }
  phloOut = vec4(c, max(c.r, max(c.g, c.b)));
}`;

  const LINES = 14; // the nebula is worked out in this many strips, one per frame, so nothing stutters
  class SkySim {
    constructor() {
      this.t = {};
      this.D = 3;
      this.v = 0;
      this.aim = [0, 0];
      this.roll = 0;
      this.lens = 0;
      this.novas = [];
      this.seen = new WeakSet();
      this.line = 0;
      this.fade = 1;
      this.beat = 0;
      this.spin = 0;
      this.tap = pointer.tap;
    }
    plan(b) {
      // the picture: a little larger than the element, so it can lean. A galaxy is painted from above, then tilted and turned
      const P = b.P,
        f = b.from,
        disc = f === 5,
        U =
          (disc
            ? clamp(Math.min(b.w, b.h) * 0.62, 20, 640)
            : clamp(Math.sqrt(b.w * b.h) * 0.62, 34, 640)) * P.scale,
        W = disc ? U * 2.5 : b.W * 1.16,
        H = disc ? W : b.H * 1.16;
      const s = rng(Math.floor(P.seed) + 5),
        a = [0.3, 0.12].map((k) => (s() < 0.5 ? -1 : 1) * (k + 0.1 * s())),
        k = clamp(
          Math.sqrt(7e5 / (W * H)),
          0.25,
          Math.min(window.devicePixelRatio || 1, 1.5) * 0.85,
        );
      return {
        key: [
          Math.round(b.W / 12),
          Math.round(b.H / 12),
          P.scale.toFixed(2),
          P.seed,
          f,
        ].join(),
        U,
        W,
        H,
        area: b.W * b.H,
        w: Math.max(8, Math.round(W * k)),
        h: Math.max(8, Math.round(H * k)),
        home: disc
          ? [0, 0]
          : f < 4
            ? [
                [a[0] * 0.6, -0.4],
                [a[0] * 0.6, 0.4],
                [-0.4, a[1]],
                [0.4, a[1]],
              ][f]
            : f === 7
              ? [a[0] * 0.3, a[1] * 0.5]
              : a,
        disc: disc
          ? [
              (b.W < b.H * 0.8 ? 1.571 : 0) +
                (s() < 0.5 ? -1 : 1) * (0.28 + 0.4 * s()),
              0.4 + 0.22 * s(),
            ]
          : [0, 1],
        wide: disc
          ? [1, 1]
          : [W, H].map((l) => Math.max(1, l / U / (f === 7 ? 1.7 : 2.3))),
      };
    }
    cloud(b) {
      // returns false until there is a picture to show
      const T = this.t,
        p = this.plan(b);
      if (!this.job && p.key !== this.key && this.fade >= 1) {
        this.job = p;
        this.line = 0;
        T.next = target(p.w, p.h, "rgba");
      }
      if (this.job) {
        const q = this.job,
          all = b.still || forced || cfg.sync;
        use("sky-cloud");
        b.uniforms(0);
        f4(
          "uPlan",
          q.W / q.U,
          q.H / q.U,
          (q.home[0] * q.W) / 1.16 / q.U,
          (q.home[1] * q.H) / 1.16 / q.U,
        );
        f2("uWide", ...q.wide);
        f1("uDisc", q.disc[1] < 1 ? 1 : 0);
        gl.enable(gl.SCISSOR_TEST);
        do {
          const y0 = Math.floor((q.h * this.line) / LINES),
            y1 = Math.floor((q.h * (this.line + 1)) / LINES);
          gl.scissor(0, y0, q.w, y1 - y0);
          into(T.next);
          this.line++;
        } while (all && this.line < LINES);
        gl.disable(gl.SCISSOR_TEST);
        if (this.line >= LINES) {
          drop(T.was);
          T.was = T.now;
          T.now = T.next;
          T.next = null;
          if (T.was && this.map.disc[1] !== q.disc[1]) {
            drop(T.was);
            T.was = null;
          }
          this.fade = T.was && !b.still ? 0 : 1; // the old picture fades into the new one, but a nebula cannot turn into a galaxy
          this.key = q.key;
          this.map = q;
          this.job = null;
          this.lit = false;
          const w = Math.round(q.w * 0.5),
            h = Math.round(q.h * 0.5);
          if (!T.shine || T.shine.w !== w || T.shine.h !== h) {
            drop(T.shine);
            T.shine = target(w, h, "rg");
          }
        }
      }
      return !!T.now;
    }
    step(b, dt) {
      const deep = (this.deep = b.def.deep),
        P = b.P;
      if (!deep && this.key) {
        this.free();
        this.key = this.job = null;
      }
      for (const k of deep
        ? ["sky-stars", "sky-cloud", "sky-shine"]
        : ["sky-stars"])
        if (!use(k)) return false;
      if (deep && !this.cloud(b)) return false;
      b.plain =
        !b.under &&
        b.layer !== "front" &&
        b.from !== FROM.text &&
        /^(transparent|rgba\(0, 0, 0, 0\))$/.test(b.cs.backgroundColor) &&
        b.cs.backgroundImage === "none"; // stars shine in front of the element's own background
      const real = Math.min(b.dt || 0, 0.1),
        hold = b.still || (paused && !forced),
        v = b.vit.ptr,
        ease = (t) => 1 - Math.exp(-real / t),
        on = v.power > 0.05,
        t = b.t,
        f = b.from;
      this.words =
        b.mask && !(deep && f === FROM.text)
          ? b.mask.items.filter((i) => i.role === "fuel" && (i.glyphs || i.art))
          : [];
      this.way = deep ? 3 : f < 4 ? 1 : f === 6 ? 2 : 0;
      // a burst is a leap ahead when flying, and a nova in a sky that stands still
      this.tapped(b);
      for (const q of b.vit.flares)
        if (!this.seen.has(q)) {
          this.seen.add(q);
          this.novas.push({
            x: q.x,
            y: q.y,
            power: q.power,
            age: 0,
            life: Math.max(4.5, q.life * 2.5),
          });
        }
      this.novas = this.novas.filter((q) => (q.age += real) < q.life).slice(-4);
      let boost = 0;
      for (const q of b.vit.flares)
        boost +=
          q.power *
          5 *
          Math.sin(Math.PI * Math.min(1, Math.pow(q.age / q.life, 0.6)));
      // how fast, and how long the shutter stays open
      const want = P.speed + (this.way < 2 ? boost : 0);
      if (b.still || !this.on) {
        this.v = want;
        this.on = true;
      }
      this.v = lerp(this.v, want, ease(0.28));
      const lap = this.way === 2 ? Math.PI * 80 : 256;
      this.D =
        (this.D +
          this.v *
            real *
            (f === 4
              ? -0.055
              : this.way === 1
                ? 0.04
                : this.way === 2
                  ? 0.012
                  : 0.055) +
          lap) %
        lap;
      this.warp = this.way < 2 ? clamp((this.v - 2.2) / 5.8, 0, 1) : 0;
      // the pointer steers the flight, and bends the light in deep space
      const cx = b.bleed[3] + b.w / 2,
        cy = b.bleed[2] + b.h / 2,
        g = deep ? -0.05 : 0.45,
        to = on
          ? [(v.x - cx) * g, (v.y - cy) * g]
          : tilt.on && P.touch
            ? [tilt.x * b.w * g * 0.8, tilt.y * b.h * g * 0.8]
            : [
                b.w * (deep ? 0.018 : 0.07) * Math.sin(t * 0.11),
                b.h * (deep ? 0.018 : 0.07) * Math.sin(t * 0.083 + 1),
              ],
        was = this.aim[0],
        k = b.still ? 1 : ease(on ? 0.45 : 1.6);
      this.aim = this.aim.map((a, i) => lerp(a, to[i], k));
      this.roll = lerp(
        this.roll,
        real
          ? clamp(((this.aim[0] - was) / real / b.w) * -0.55, -0.35, 0.35)
          : 0,
        ease(0.5),
      );
      this.lens = lerp(
        this.lens,
        deep && on ? Math.min(v.power, 1) : 0,
        ease(on ? 0.16 : 0.35),
      );
      if (this.lens < 0.004 || !P.touch) this.lens = 0;
      if (on) this.at = [v.x, v.y];
      if (hold) this.still = "";
      else if (
        !P.speed &&
        this.v < 0.003 &&
        !on &&
        !this.novas.length &&
        this.fade >= 1 &&
        !this.job &&
        P.spread > 0.98 &&
        b.palMix >= 1
      ) {
        // time stands still and nobody is here: one picture is enough
        const sig = [
          b.name,
          b.W,
          b.H,
          b.pw,
          b.ph,
          b.palText,
          b.radius,
          b.bleedText,
          b.plain,
          b.mask && b.mask.v,
          this.key,
          ...Object.values(P),
          ...this.aim.map((a) => a.toFixed(1)),
        ].join();
        if (sig === this.still) return false;
        this.still = sig;
      } else this.still = "";
      if (deep) {
        this.fade = Math.min(1, this.fade + real * 1.8);
        if (this.fade >= 1 && this.t.was) {
          drop(this.t.was);
          this.t.was = null;
        }
        this.spin = (this.spin + this.v * real * 0.045) % (Math.PI * 2);
        const m = this.map,
          x = m.U * 0.05 * Math.sin(t * 0.13),
          y = m.U * 0.05 * Math.cos(t * 0.101),
          grown = Math.sqrt((b.W * b.H) / m.area);
        this.unit = m.U * grown;
        this.sun = [m.home[0] * b.W + x * grown, m.home[1] * b.H + y * grown];
        this.span =
          m.disc[1] < 1 ? [m.W * grown, m.H * grown] : [b.W * 1.16, b.H * 1.16];
        if (!this.lit || this.beat++ % 3 === 0) {
          this.lit = true;
          use("sky-shine");
          b.uniforms(0);
          tex(4, "uCloud", this.t.now.tex);
          f4(
            "uPlan",
            m.W / m.U,
            m.H / m.U,
            ((m.home[0] * m.W) / 1.16 + x) / m.U,
            ((m.home[1] * m.H) / 1.16 + y) / m.U,
          );
          f2("uWide", ...m.wide);
          into(this.t.shine);
        }
      }
      return true;
    }
    tapped(b) {
      // a tap or a click sets one off, and so does Enter on a button
      const p = pointer.tap;
      if (p === this.tap) return;
      this.tap = p;
      if (!(b.P.touch > 0) || b.still) return;
      const r = b.host.getBoundingClientRect(),
        x = (p.x - r.left) / (r.width || 1),
        y = (p.y - r.top) / (r.height || 1);
      if (p.keys ? b.host.contains(p.on) : x > 0 && y > 0 && x < 1 && y < 1)
        b.vit.flares.push({
          x: p.keys ? 0.5 : x,
          y: p.keys ? 0.5 : y,
          power: 1.2 * Math.min(b.P.touch, 1.5),
          life: 1.2,
          age: 0,
          r: clamp(Math.max(b.w, b.h) * 0.22, 24, 320),
        });
    }
    inputs(b) {
      const cx = b.bleed[3] + b.w / 2,
        cy = b.bleed[2] + b.h / 2,
        m = this.map,
        a = this.aim,
        l = this.at || [0, 0],
        E =
          clamp(Math.min(b.w, b.h) * 0.16, 14, 64) *
          Math.sqrt(Math.max(b.P.touch, 0.01));
      f1("uWarp", this.warp);
      f1("uOwn", b.plain ? 0 : 1);
      f1("uCut", this.words.length ? 1 : b.P.fill);
      f4("uLens", l[0], l[1], E, this.lens);
      const n = new Float32Array(16);
      this.novas.forEach((q, i) =>
        n.set(
          [
            q.x * b.w + b.bleed[3],
            (1 - q.y) * b.h + b.bleed[2],
            q.age,
            q.power * clamp((q.life - q.age) / 0.8, 0, 1),
          ],
          i * 4,
        ),
      );
      const u = at("uNova[0]");
      if (u) gl.uniform4fv(u, n);
      if (this.deep) {
        f4(
          "uSun",
          cx + this.sun[0] + a[0] * 0.55,
          cy + this.sun[1] + a[1] * 0.55,
          1,
          this.unit,
        );
        f4("uMap", b.W / 2, b.H / 2, ...this.span);
        f4("uLean", a[0] * 0.55, a[1] * 0.55, a[0] * 1.5, a[1] * 1.5);
        tex(4, "uCloud", this.t.now.tex);
        tex(5, "uShine", this.t.shine.tex);
        tex(6, "uWas", (this.t.was || this.t.now).tex);
        f1("uFade", this.fade);
        f2("uWide", ...m.wide);
        f3("uDisc", ...m.disc, this.spin);
      } else
        f4(
          "uSun",
          cx + a[0],
          cy + a[1],
          this.way ? 0 : 1,
          Math.min(b.w, b.h) * 0.5 + 40,
        );
    }
    bind(b) {
      this.inputs(b);
      const solid = b.mask
          ? b.mask.items.filter((i) => i.role === "solid")
          : [],
        round = solid.filter((i) => !i.glyphs && !i.art).slice(0, 4),
        a = new Float32Array(16),
        r = new Float32Array(4);
      round.forEach((i, j) => {
        const [x, y, w, h] = i.at;
        a.set([x + w / 2, b.H - y - h / 2, w / 2, h / 2], j * 4);
        r[j] = Math.min(i.radius, w / 2, h / 2);
      });
      const u = at("uBody[0]");
      if (u) {
        gl.uniform4fv(u, a);
        gl.uniform1fv(at("uRound[0]"), r);
      }
      f1("uGlyph", solid.length > round.length ? 1 : 0);
    }
    over(b, x, y) {
      if (!use("sky-stars")) return;
      const P = b.P,
        A = b.w * b.h,
        gap =
          (this.deep ? 17 : lerp(12, 23, clamp(Math.sqrt(A) / 900, 0, 1))) *
          P.scale,
        way = this.way,
        words = this.words;
      b.uniforms(b.t);
      this.inputs(b);
      i1("uWay", way);
      f4("uAim", this.aim[0], this.aim[1], this.roll, 0);
      if (!this.deep || this.map.disc[1] < 1) tex(4, "uCloud", gpu.none);
      const open = clamp(this.v * 0.019, 0.016, 0.2),
        trail =
          way === 2
            ? Math.max(this.v - 1.2, 0) * 0.085
            : this.v *
              (way === 1 ? 0.04 : 0.055) *
              open *
              (b.from === 4 ? -1 : 1);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(
        gl.ONE,
        gl.ONE_MINUS_SRC_COLOR,
        gl.ONE,
        gl.ONE_MINUS_SRC_ALPHA,
      );
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(x, y, b.pw, b.ph);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(x, y, b.pw, b.ph);
      const draw = (kind, n) => {
        const k = way === 2 && !kind && trail > 0.01 ? 10 : 1;
        i1("uKind", kind);
        f1("uBits", k);
        if (n > 0) gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 2 * k + 2, n);
      };
      if (this.deep || b.from !== FROM.text) {
        f4("uFly", this.D, trail, 0, 0);
        const n = clamp(
          Math.round(
            (A / (gap * gap)) *
              (way ? 1.3 : 6.75 * Math.min((b.W * b.H) / A, 3)),
          ),
          way ? 40 : 260,
          14000,
        );
        draw(0, way === 2 ? Math.min(n * 2, 9000) : n);
        if (this.deep && this.lens) {
          f4("uFly", this.D, trail, 1, 0);
          draw(0, n);
        }
        if (this.deep && this.map.disc[1] < 1) {
          i1("uWay", 4);
          draw(0, clamp(Math.round(A / 110), 60, 7000));
          i1("uWay", way);
        }
      }
      for (let g = 0; g < words.length; g += 8) {
        const r = new Float32Array(32),
          upto = new Float32Array(8).fill(1e9),
          big = b.mask.big || 40,
          s = clamp(big * 0.021, 1.45, 3.9),
          group = words.slice(g, g + 8),
          area = group.map((i) => (i.at[2] * i.at[3] * 0.34) / (s * s)),
          less = Math.min(1, 16000 / (area.reduce((a, b) => a + b, 0) || 1));
        let n = 0;
        group.forEach((i, j) => {
          const [wx, wy, ww, wh] = i.at;
          r.set([wx, b.H - wy - wh, ww, wh], j * 4);
          upto[j] = n += Math.round(area[j] * less);
        });
        gl.uniform4fv(at("uWords[0]"), r);
        gl.uniform1fv(at("uUpto[0]"), upto);
        f4(
          "uFly",
          g,
          0,
          clamp((26 * group.length) / (n || 1), 0.002, 0.011),
          clamp(big / 110, 0.82, 1.35),
        );
        draw(2, n);
      }
      const S = this.special(b);
      if (S.length) {
        const p = new Float32Array(32),
          q = new Float32Array(32);
        S.slice(0, 8).forEach((e, i) => {
          p.set(e.slice(0, 4), i * 4);
          q.set(e.slice(4), i * 4);
        });
        gl.uniform4fv(at("uSpecA[0]"), p);
        gl.uniform4fv(at("uSpecB[0]"), q);
        draw(1, Math.min(S.length, 8));
      }
      gl.disable(gl.BLEND);
      gl.disable(gl.SCISSOR_TEST);
    }
    special(b) {
      // the sun in the nebula, novas, and now and then a shooting star
      const out = [],
        P = b.P,
        cx = b.bleed[3] + b.w / 2,
        cy = b.bleed[2] + b.h / 2,
        size = Math.min(b.w, b.h);
      if (this.deep) {
        const s = this.sun,
          a = this.aim,
          x = cx + s[0] + a[0] * 0.55,
          y = cy + s[1] + a[1] * 0.55,
          k = clamp(size / 420, 0.35, 1.6) * Math.sqrt(P.scale);
        if (this.map.disc[1] === 1)
          out.push([
            x,
            y,
            x,
            y,
            1.9 * k,
            3.4 + 0.25 * Math.sin(b.t * 1.7),
            0.94,
            92 * k,
          ]);
      }
      if (this.way > 1 || this.deep)
        for (const q of this.novas) {
          const x = q.x * b.w + b.bleed[3],
            y = (1 - q.y) * b.h + b.bleed[2],
            l =
              q.power *
              Math.min(q.age / 0.1, 1) *
              Math.exp(-Math.max(q.age - 0.1, 0) * 2.6);
          if (l > 0.01)
            out.push([
              x,
              y,
              x,
              y,
              1.2 + 2.6 * l,
              5 * l,
              0.92,
              40 + 130 * Math.min(l, 1.5),
            ]);
        }
      if (this.way && P.sparks > 0 && !b.still)
        for (let j = 0; j < Math.ceil(P.sparks); j++) {
          const T = 7.3 + j * 1.9,
            n = Math.floor((b.t + j * 3.7) / T),
            t = b.t + j * 3.7 - n * T,
            r = rng(n * 7 + j * 131 + 11);
          r();
          if (r() > P.sparks * 0.7) continue;
          const at0 = r() * (T - 1.4),
            q = (t - at0) / (0.55 + 0.5 * r());
          if (q < 0 || q > 1) continue;
          const side = r() < 0.5 ? -1 : 1,
            ang = -0.25 - 0.5 * r(),
            go = Math.max(size * 0.9, 90) * (0.7 + 0.5 * r()),
            x0 = b.bleed[3] + b.w * (0.12 + 0.76 * r()),
            y0 = b.bleed[2] + b.h * (0.45 + 0.5 * r()),
            ux = side * Math.cos(ang),
            uy = Math.sin(ang),
            e = q * go,
            tail =
              Math.min(e, go * 0.34) * Math.sin(Math.PI * Math.min(q * 1.1, 1));
          out.push([
            x0 + ux * e,
            y0 + uy * e,
            x0 + ux * (e - tail),
            y0 + uy * (e - tail),
            0.95,
            1.5 * Math.sin(Math.PI * q),
            0.9,
            0,
          ]);
        }
      return out;
    }
    free() {
      for (const k in this.t) {
        drop(this.t[k]);
        delete this.t[k];
      }
    }
  }
  SIMS.sky = SkySim;

  function plainSky(b) {
    // without WebGL: a still sky, a glow where the nebula would be, and a handful of stars
    const c = b.canvas,
      x = b.ctx,
      W = b.W,
      H = b.H,
      deep = b.def.deep,
      fill = b.host.querySelector(".phlo-fuel") ? 1 : b.P.fill,
      key = [b.name, b.palText, W, H, b.from, fill, b.P.seed].join();
    if (b.from === FROM.text) {
      c.style.opacity = "0";
      return;
    }
    if (key === b.drawn) return;
    b.drawn = key;
    c.width = Math.max(1, Math.round(W));
    c.height = Math.max(1, Math.round(H));
    const p = ramp(b.palText),
      col = (i, a = 1) =>
        `rgba(${p[i * 4]},${p[i * 4 + 1]},${p[i * 4 + 2]},${a})`,
      r = rng(Math.floor(b.P.seed) + 5),
      l = b.bleed[3],
      t = b.bleed[0];
    x.beginPath();
    if (x.roundRect)
      x.roundRect(l, t, b.w * fill, b.h, Math.min(b.radius, b.w / 2, b.h / 2));
    else x.rect(l, t, b.w * fill, b.h);
    x.clip();
    if (
      deep ||
      (/^(transparent|rgba\(0, 0, 0, 0\))$/.test(b.cs.backgroundColor) &&
        b.cs.backgroundImage === "none" &&
        b.layer !== "front")
    ) {
      x.fillStyle = col(deep ? 14 : 0);
      x.fillRect(l, t, b.w, b.h);
    }
    if (deep)
      for (const [u, v, s, i, a] of [
        [0.68, 0.34, 0.62, 104, 0.85],
        [0.66, 0.36, 0.3, 225, 0.55],
        [0.24, 0.72, 0.55, 66, 0.7],
      ]) {
        const g = x.createRadialGradient(
          l + b.w * u,
          t + b.h * v,
          0,
          l + b.w * u,
          t + b.h * v,
          Math.max(b.w, b.h) * s,
        );
        g.addColorStop(0, col(i, a));
        g.addColorStop(1, col(i, 0));
        x.fillStyle = g;
        x.fillRect(l, t, b.w, b.h);
      }
    for (let i = 0, n = clamp((b.w * b.h) / 700, 30, 1600); i < n; i++) {
      const s = 0.5 + 1.3 * Math.pow(r(), 5);
      x.fillStyle = col(150 + Math.floor(r() * 105), 0.35 + 0.65 * r());
      x.beginPath();
      x.arc(l + r() * b.w, t + r() * b.h, s, 0, 7);
      x.fill();
    }
    c.style.opacity = "1";
  }

  /* ── The show ── */

  // kind 0: a ball of sparks. 1: a ring around a small ball. 2: a palm with thick arms. 3: sparks that split in four.
  // 4: words. 5: sparks that drip from words. 6: a rocket on its way up. 7: a sparkler that follows the pointer.
  VERTS["show-sparks"] = () =>
    HEAD.replace("in vec2 vUv; out vec4 phloOut;", "") +
    `
uniform int uKind, uCount, uStep; uniform float uBits, uShore, uFlip, uGust, uUpto[8];
uniform vec4 uShell, uForm, uMore, uStart;         // shell: place, age, reach. form: time to rise, drag, weight, life. more: trail in s, radius, glitter, seed. start: where it set out, new colour, crackle
uniform vec4 uWords[8], uPath[16], uCycle, uPart; uniform vec3 uInk, uInk2, uWordInk[8];      // cycle: time, length, delay from part to part, stands still. part: left end, width, how many
out vec2 vD, vP; flat out vec4 vS; out vec4 vC;    // vD: across and along the trail in px. vS: radius of the core, length of the trail, halo, glitter
vec2 mid, home, born, k1, k2; vec3 aim; float K, G, late = 1e3;
float r1(int i, int k){ return h21(vec2(i, k*131 + 17) + uMore.w*vec2(7., 3.)); }
vec2 r2(int i, int k){ return h22(vec2(i, k*131 + 71) + uMore.w*vec2(7., 3.)); }
vec3 ball(float i, float n){ float y = 1. - 2.*(i + .5)/n, a = i*2.39996 + uMore.w*5.1, r = sqrt(max(1. - y*y, 0.)); return vec3(cos(a)*r, y, sin(a)*r); }
vec2 path(float ago){ float x = clamp(ago*32., 0., 14.99); int j = int(x); return mix(uPath[j].xy, uPath[j + 1].xy, x - float(j)); }
vec2 climb(float u){ return vec2(mix(uStart.x, mid.x, u) + sin(u*9. + uMore.w)*uShell.w*.012, mix(uStart.y, mid.y, 1. - (1. - u)*(1. - u))); }
vec2 place(float t){                               // where the spark is, t seconds after it set out
  float go = 1. - exp(-K*t); vec2 fall = vec2(uGust*t*.5, -G*(t - go/K)/K);
  if (uKind == 3){ float s = .52, a = min(t, s), b = max(t - s, 0.); return mid + aim.xy*uShell.w*(1. - exp(-K*a) + .10*b) + born*uShell.w*.42*(1. - exp(-K*1.3*b)) + fall; }
  if (uKind == 4){ float q = 1. - pow(1. - clamp(t/(.42 + .22*k1.y), 0., 1.), 3.), f = max(t - late, 0.); return mix(mid, home, q) + (1. - q)*q*vec2(-1., 1.)*(home - mid).yx*.35*(k2.x - .5) + vec2(uGust*f*.4 + (k1.x - .5)*30.*f, -G*.5*f*f); }
  if (uKind == 5) return home + vec2((k1.x - .5)*26.*t, -G*.5*t*t - 6.*t);
  if (uKind == 6) return aim.z < 0. ? climb(clamp(t/uForm.x, 0., 1.)) : born + aim.xy*t + vec2(0., -60.*t*t);
  if (uKind == 7) return born + aim.xy*(1. - exp(-9.*t)) + vec2(0., -90.*t*t);
  return mid + aim.xy*uShell.w*go + fall;
}
float crackle(int i, float x){ float k = floor(x), a = h21(vec2(k, i)), b = h21(vec2(k + 1., i)), u = x - k; a = mix(a, b, u*u*(3. - 2.*u)); return .10 + 2.4*a*a; }      // it glows up and down and does not blink
bool letter(int i, vec4 w){                        // a place in a letter, rather at its edge than in its middle
  float best = -1.; for (int k = 0; k < 7; k++){ vec2 h = w.xy + w.zw*r2(i, 20 + k); if (textureLod(uMask, h/uSize, 0.).r < .5) continue; float e = 1. - abs(textureLod(uSoft, h/uSize, 0.).r - .62) + .6*r1(i, 40 + k); if (e > best){ best = e; home = h; } } return best > 0.;
}
void main(){
  int i = gl_InstanceID*uStep; float n = float(uCount), t = uShell.z, tail = uMore.x, L = uForm.w, R = uMore.y, I = 1., halo = 0., glit = uMore.z, hot = .1; vec3 ink = uInk;
  mid = uShell.xy; k1 = r2(i, 1); k2 = r2(i, 2); K = uForm.y; G = uForm.z;
  if (uKind < 2){
    if (uKind == 1 && i % 4 == 0){ aim = ball(float(i/4), n*.25 + 1.)*.34; ink = uInk2; }
    else {
      if (uKind == 1){ float a = TAU*float(i)/n, s = sin(uMore.w*2.3), q = cos(uMore.w*2.3); vec2 e = vec2(cos(a), sin(a)*.34); aim = vec3(e.x*q - e.y*s, e.x*s + e.y*q, sin(a)*.94)*1.04; }
      else aim = ball(float(i), n)*(.90 + .20*k1.x)*(k2.y > .86 ? .55 + .4*k1.x : 1.);
      ink = mix(uInk, uInk2, uStart.z*smoothstep(.42, .56, t/L + .10*k1.y));
    }
    aim.xy *= 1. + .16*aim.z; I = 1. + .35*aim.z;
  } else if (uKind == 2){
    aim = ball(float(i % 11), 11.); aim.y = aim.y*.75 + .30; aim.xy += (k1 - .5)*.10; aim *= .55 + .50*k2.x; aim.xy *= 1. + .2*aim.z; I = .8 + .6*k2.x; R *= .8 + .5*k2.x;
  } else if (uKind == 3){
    int m = i/4; float a = PI*.5*float(i % 4) + r1(m, 5)*TAU; aim = ball(float(m), n*.25); born = vec2(cos(a), sin(a))*(.8 + .4*r1(m, 6)); I = t < .52 ? .42 : 1.15; if (t > .52) ink = uInk2;
  } else if (uKind < 6){                           // words are filled part by part, and half of the sparks stay while the other half is renewed
    int j = 0; for (int k = 0; k < 7; k++) if (float(i) >= uUpto[k]) j = k + 1;
    bool ok = letter(i, uWords[j]), still = uCycle.w > .5; ink = uWordInk[j]; float part = floor(clamp((home.x - uPart.x)/uPart.y + (k2.y - .5)*.45, 0., uPart.z - 1.)), T = uCycle.y, now = uCycle.x - part*uCycle.z;
    if (uKind == 4){
      bool odd = (i & 1) == 1, early = odd && now < T*.5; float set = odd && !early ? T*.5 : 0., cyc = floor((now - set)/T), gather = clamp(uFill*1.4 - .4*k2.x, 0., 1.);
      t = now - set - cyc*T; L = early ? T*.5 : T; late = L - 1.05 + .55*k1.x; ok = ok && now >= 0.; if (still){ ok = letter(i, uWords[j]) && k1.y < .55; t = 2.; late = L = 1e3; }
      mid = vec2(uPart.x + uPart.y*(part + .5), uWords[j].y + uWords[j].w*(.5 + .25*sin(cyc*2.4 + part*1.7)));
      vec2 d = home - uPtr.xy; float l = length(d), z = max(uPtr.z*.5, 1.); home += d/max(l, 1.)*uPtr.w*z*.35*exp(-l*l/(z*z)); home = mix(mid, home, 1. - pow(1. - gather, 3.));
      float q = pow(k1.x, 7.), g = step(.985, k1.x); R *= .45 + .34*q + .42*g; I = gather*(.40 + 1.5*q + 1.4*g)*(still ? .72 : .74 + .20*sin(uT*(3.5 + 6.*k2.y) + k2.x*50.))*smoothstep(L, L - .5, t); halo = .7*g*(still ? 1. : smoothstep(.1, .6, t)); hot = mix(.02, .06 + .55*q + .5*g, still ? 1. : smoothstep(.12, .6, t)); tail = t < .7 ? .10 : t > late ? .16 : 0.;
    } else {
      float x = uT*(.55 + .5*k2.y) + k2.x; k1 = r2(i + int(mod(floor(x), 512.))*977, 1); t = fract(x)*1.15; ok = ok && !still && k1.y < uMore.z && now > .6; I = .9*(1. - t/1.15)*smoothstep(.7, 1., uFill); tail = .06; glit = 0.;
    }
    if (uKind == 4){ float q = 1. - pow(1. - clamp(t/.53, 0., 1.), 3.); I *= mix(.02, 1., q*q*q*q); }      // close together they are faint, so a word never opens as a white patch
    if (!ok) I = 0.;
  } else if (uKind == 6){                          // the rocket, and what falls out of its tail
    if (i == 0){ aim = vec3(0., 0., -1.); I = 1.5*smoothstep(1., .86, t/uForm.x); halo = .9; tail = .20; hot = .6; }
    else { float e = uForm.x*pow(float(i)/n, .85), life = .30 + .55*k2.x; t -= e; born = climb(e/uForm.x); aim = vec3((k1 - .5)*46., 1.); I = t < 0. || t > life ? 0. : .8*(1. - t/life); R *= .72; tail = .05; }
  } else {                                         // the sparkler: straight needles that shoot out, some with a fork at the end
    float life = .16 + .20*k2.x, x = uT*(1.6 + 1.2*k2.y) + k1.x*7.; int id = i + int(mod(floor(x), 512.))*977; k1 = r2(id, 1); vec2 k3 = r2(id, 3); t = fract(x)*life*1.25;
    float a = TAU*k1.x, far = uShell.w*(.35 + .9*k1.y*k1.y), on = uPath[int(clamp(t*32., 0., 15.))].w; born = path(t) + (k3 - .5)*3.; aim = vec3(vec2(cos(a), sin(a))*far, 0.); I = t > life ? 0. : on*uPtr.w*1.5*(1. - t/life);
    if (i % 3 == 0 && t > life*.45){ a += (k3.x - .5)*1.7; born = place(life*.45); aim.xy = vec2(cos(a), sin(a))*far*.45; t -= life*.45; }
    tail = .05; hot = .30; halo = i % 7 == 0 ? .6 : 0.;
  }
  if (uKind < 4){                                  // a shell opens softly, burns in its colour, and goes out spark by spark
    float x = t/(L*(.72 + .42*k2.x)); hot = mix(.60, .03, smoothstep(0., .18, t)); halo = .26*smoothstep(.30, .02, t) + (i % 7 == 0 ? .25 : 0.);
    I *= x > 1. ? 0. : mix(.10, 1., smoothstep(0., .52, 1. - exp(-K*t)))*(1. - smoothstep(.55, 1., x))*mix(1., crackle(i, uT*6. + k1.y*9.), smoothstep(.50, .78, x)*uStart.w);      // some crackle at the end
  }
  float s = float(gl_VertexID >> 1)/uBits, now = max(t - tail*s, 0.); vec2 A = place(t), B = place(max(t - tail, 0.)), P = s < .001 ? A : place(now), q = place(now + .004) - place(max(now - .004, 0.));
  if (dot(q, q) < 1e-6) q = A - B; float l = length(q), len = length(A - B), r = max(R, .62*uPx); vec2 d = l > 1e-4 ? q/l : vec2(0., 1.);
  I *= R*R/(r*r)/(1. + .0135*len/r)*smoothstep(0., .3, uBreath)*(.25 + .75*min(uHeat, 1.));
  if (uPixel > 1.5){ P = (floor(P/uPx) + .5)*uPx; halo = 0.; r = uPx; I *= 2.; }
  bool dead = I < .004; float W = r*(halo > .01 ? 7.4 : 2.7), side = float(gl_VertexID & 1)*2. - 1., cap = s < .001 ? W : s > .999 ? -W : 0.;
  if (uHasMask > .5) I *= 1. - .85*textureLod(uSoft, clamp(P/uSize, 0., 1.), 0.).g*uCalm;
  if (uFlip > 0.){ float deep = P.y - uShore; if (deep < 0.) I = 0.; if (uStep > 1) I *= 2.2; float k = uFlip; P.y = uShore - max(deep, 0.)*k; d = normalize(vec2(d.x, -d.y*k) + vec2(0., 1e-4)); I *= .62*exp(-deep/max(uBox.w, 1.)*.5); }
  else if (uShore > 0.) I *= smoothstep(uShore - 2., uShore + 2., P.y);
  vP = P + d*cap + vec2(-d.y, d.x)*side*W; vD = vec2(side*W, s*len - cap); vS = vec4(r, len, halo, glit); vC = vec4(mix(ink, vec3(1.), hot), I);
  gl_Position = dead ? vec4(2., 2., 0., 1.) : vec4(vP/uSize*2. - 1., 0., 1.);
}`;
  SOURCES["show-sparks"] = () =>
    HEAD.replace(
      "in vec2 vUv;",
      "in vec2 vD, vP; flat in vec4 vS; in vec4 vC;",
    ) +
    SHOW +
    `
uniform float uFlip;
void main(){
  float u = vD.y < 0. ? -vD.y : max(vD.y - vS.y, 0.), d = (u*u + vD.x*vD.x)/(vS.x*vS.x), x = vS.y > vS.x ? clamp(vD.y/vS.y, 0., 1.) : 0., tail = pow(1. - x, 1.5);
  if (vS.w > .01 && vS.y > 9.) { float g = h21(vec2(floor(vD.y/1.5) + floor(uT*11.)*7., floor(vD.x/1.2) + floor(vS.y*3.))); tail *= mix(1., .12 + 2.6*g*g*g, vS.w*smoothstep(.02, .22, x)); }      // trails of burning charcoal glitter
  float core = uPixel > 1.5 ? step(d, .26)*step(.3, tail) : exp(-d*.9)*tail, halo = vS.z*.30*exp(-.92*sqrt(d))*smoothstep(1., .5, d/54.)*(1. - x);
  vec3 c = (mix(vC.rgb, vec3(1.), uPixel > 1.5 ? 0. : .30*(1. - x)*(1. - x)*exp(-d*2.))*core*1.7 + vC.rgb*halo)*vC.a*open(vP);
  if (uFlip > 0.){ float far = uShore - vP.y; c *= smoothstep(-.35, .55, noise(vec2(vP.x/(26. + far*.9), far/(1.6 + far*.055)), uT*.9) + .3*noise(vec2(vP.x/7., far*.5), uT*1.4)); }
  c = 1. - exp(-c*1.6); c = mix(c*12.92, 1.055*pow(max(c, 1e-5), vec3(1./2.4)) - .055, step(.0031308, c));
  if (uColors > 1.){ float k = max(floor(pow(uColors, 1./3.) + .5), 2.) - 1.; c = floor(c*k + .5)/k; }
  phloOut = vec4(c, max(c.r, max(c.g, c.b)));
}`;

  const SHOWS = {
    gala: [
      "gold",
      "strontium",
      "silver",
      "copper",
      "sodium",
      "boron",
      "indium",
      "potassium",
    ],
    zen: ["#e6eff5", "#ff231d", "#35d6ea"],
  }; // what real shells are coloured with, and silver, seal red and cold light
  const hues = (t) => {
    if (SHOWS[t]) return SHOWS[t];
    const l = splitTop(t);
    return l.length > 1 && !/%/.test(t) ? l : null;
  }; // a list of palettes or colours: every shell takes one
  const SHELLS = [
    // odds, kind, how many sparks, drag, weight, trail in s, life in s, glitter
    [5, 0, 1, 3, 0.3, 0.13, 1.75, 0],
    [4, 0, 0.85, 2.5, 0.34, 0.5, 2.2, 0.5],
    [2.4, 0, 0.5, 2, 0.44, 1.3, 3.5, 1],
    [2, 1, 0.8, 3, 0.3, 0.16, 1.8, 0],
    [1.6, 2, 0.7, 2, 0.5, 0.75, 2.4, 0.8],
    [1.8, 3, 0.8, 2.7, 0.36, 0.22, 1.9, 0],
  ];
  const WILLOW = 2;
  function tapped(sim, b) {
    // where a new tap or click landed, 0..1 from the top left. Enter on a button counts as its middle
    const p = pointer.tap;
    if (p === sim.tap) return null;
    sim.tap = p;
    if (!p || !(b.P.touch > 0) || b.still) return null;
    if (p.keys) return b.host.contains(p.on) ? [0.5, 0.5] : null;
    const r = b.host.getBoundingClientRect(),
      x = (p.x - r.left) / (r.width || 1),
      y = (p.y - r.top) / (r.height || 1);
    return x > 0 && y > 0 && x < 1 && y < 1 ? [x, y] : null;
  }
  const bare = (b) =>
    !b.under &&
    b.layer !== "front" &&
    b.from !== FROM.text &&
    CLEAR.test(b.cs.backgroundColor) &&
    b.cs.backgroundImage === "none"; // nothing behind the effect, so it brings its own

  class ShowSim {
    constructor() {
      this.shells = [];
      this.puffs = [];
      this.lamps = [];
      this.wait = 0.15;
      this.wt = -0.95;
      this.wind = 0;
      this.gust = 0;
      this.tap = pointer.tap;
      this.seen = new WeakSet();
      this.path = new Float32Array(64);
      this.beat = 0;
      this.ramps = new Map();
    }
    ink(spec, x) {
      // a colour from a palette at full strength
      let r = this.ramps.get(spec);
      if (!r)
        this.ramps.set(
          spec,
          (r =
            PALETTES[spec] || /%|,|\dk$/i.test(spec) ? ramp(spec) : rgb(spec)),
        );
      const i = Math.round(clamp(x, 0, 1) * 255) * 4,
        c = [0, 1, 2].map((k) => toLin(r.length === 3 ? r[k] : r[i + k] / 255)),
        top = Math.max(...c, 0.02);
      return c.map((v) => v / top);
    }
    pure(n) {
      return this.ink(n, n === "silver" ? 0.8 : 0.66);
    }
    inks(b, r) {
      const m = hues(b.palText),
        one = (q, u) =>
          m
            ? this.pure(m[Math.floor(q * m.length)])
            : this.ink(b.palText, [0.46, 0.62, 0.74, 0.86][Math.floor(u * 4)]);
      return [one(r(), r()), one(r(), r())];
    }
    tail(b) {
      const m = hues(b.palText);
      return m ? this.pure(m[0]) : this.ink(b.palText, 0.8);
    } // rockets and the sparkler
    launch(b, x, y, o = {}) {
      // x and y: where it opens, in px from the bottom left of the canvas
      const r = o.r || this.r,
        P = b.P,
        [bt, , bb, bl] = b.bleed,
        f = b.from;
      let pick = r() * SHELLS.reduce((a, s) => a + s[0], 0),
        k = 0;
      while ((pick -= SHELLS[k][0]) > 0 && k < SHELLS.length - 1) k++;
      if (o.k !== undefined) k = o.k;
      let [, kind, many, drag, weight, tail, life, glitter] = SHELLS[k];
      const room =
          bt > b.h * 0.6
            ? Math.min(bt * 1.15, b.W * 0.8)
            : Math.min(b.w, b.h * 1.4),
        R =
          clamp(room * (kind === 0 && k === WILLOW ? 0.34 : 0.29), 20, 270) *
          P.scale *
          (0.72 + 0.5 * r()) *
          (o.power || 1),
        [ink, ink2] = this.inks(b, r),
        up = bt > b.h * 0.6;
      if (!up) {
        const low = Math.max(this.shore, bb),
          top = bb + b.h + bt * 0.6;
        y = clamp(
          y,
          Math.min(low + R * 0.55, (low + top) / 2),
          Math.max(top - R * 0.78, (low + top) / 2),
        );
      }
      const side = f === 4 ? Math.floor(r() * 4) : f,
        base = this.shore > 0 ? this.shore : bb + (up ? b.h * 0.7 : -4),
        x0 =
          side === 2
            ? bl
            : side === 3
              ? bl + b.w
              : f === 5
                ? bl + b.w / 2
                : clamp(x + (r() - 0.5) * b.w * 0.16, bl + 6, bl + b.w - 6),
        y0 =
          side === 1
            ? bb + b.h
            : side === 2 || side === 3
              ? lerp(base, y, 0.5 * r())
              : f === 5
                ? bb + b.h / 2
                : base;
      const rise =
          f === 6
            ? 0
            : clamp(0.42 + Math.hypot(x - x0, y - y0) / 820, 0.42, 1.2) *
              (o.quick ? 0.62 : 1),
        gold =
          k === WILLOW && b.palText === "gala"
            ? this.ink(r() < 0.7 ? "gold" : "silver", 0.72)
            : null;
      this.shells.push({
        x,
        y,
        x0,
        y0,
        rise,
        age: -rise,
        R,
        kind,
        n: clamp(Math.round(R * 1.15 * many + 24), 26, 270) & ~3,
        drag,
        weight: weight * R,
        tail,
        life,
        glit: glitter * Math.min(P.sparks, 1),
        seed: Math.floor(r() * 997),
        ink: gold || ink,
        ink2: gold ? gold : ink2,
        turn: r() < 0.35 ? 1 : 0,
        crack: r() < 0.32 * P.sparks || (kind === 2 && P.sparks > 0) ? 1 : 0,
        power: o.dim || 1,
      });
      if (this.shells.length > 14) this.shells.shift();
    }
    sky(b, r) {
      // a good place to open: high up, and beside the words if there are any
      const [bt, , bb, bl] = b.bleed,
        W = this.words,
        low = Math.max(this.shore, bb),
        high = bb + b.h;
      if (bt > b.h * 0.6)
        return [bl + b.w * (0.1 + 0.8 * r()), high + bt * (0.25 + 0.5 * r())];
      let x = bl + b.w * (0.1 + 0.8 * r()),
        y = low + (high - low) * (0.46 + 0.44 * r());
      if (W.length) {
        const top = Math.max(...W.map((w) => w[1] + w[3])),
          u = r();
        if (high - top > b.h * 0.22)
          y = top + (high - top) * (0.25 + 0.6 * r());
        else if (r() < 0.8)
          x = bl + b.w * (u < 0.5 ? 0.02 + 0.32 * u : 0.66 + 0.32 * u);
      } // with no room above the words, mostly at either side of them
      return [x, y];
    }
    centre(p, n) {
      const w = this.words,
        x = this.part[0] + this.part[1] * (p + 0.5),
        i = w.find((w) => x >= w[0] && x <= w[0] + w[2]) || w[0];
      return [
        x,
        i[1] + i[3] * (0.5 + 0.25 * Math.sin(n * 2.4 + p * 1.7)),
        w.indexOf(i),
      ];
    }
    step(b, dt) {
      if (!use("show-sparks")) return false;
      const P = b.P,
        still = b.still,
        r = (this.r = this.r || rng(Math.floor(P.seed) * 13 + b.id * 7 + 3)),
        v = b.vit.ptr,
        [bt, br, bb, bl] = b.bleed;
      b.plain = bare(b);
      this.shore =
        b.finish === 1 ? bb + b.h * clamp(0.24 * P.depth, 0, 0.6) : -1;
      this.flat =
        this.shore > 0
          ? clamp(((this.shore - bb) / (b.h + bb - this.shore)) * 1.04, 0.05, 1)
          : 0;
      const fuel = b.mask
          ? b.mask.items
              .filter((i) => i.role === "fuel" && (i.glyphs || i.art))
              .slice(0, 8)
          : [],
        was = this.words ? this.words.length : 0;
      this.words = fuel.map((i) => [
        i.at[0],
        b.H - i.at[1] - i.at[3],
        i.at[2],
        i.at[3],
      ]);
      if (fuel.length) {
        const L = Math.min(...this.words.map((w) => w[0])),
          R = Math.max(...this.words.map((w) => w[0] + w[2])),
          H = Math.max(...this.words.map((w) => w[3])),
          n = clamp(Math.round((R - L) / Math.max(H * 0.8, 60)), 1, 6);
        this.part = [L, (R - L) / n, n];
        if (!was) this.wt = -0.95;
        const m = hues(b.palText),
          at = [0.86, 0.46, 0.62, 0.74];
        this.wordInk = fuel.map((_, i) =>
          m ? this.pure(m[i % m.length]) : this.ink(b.palText, at[i % 4]),
        );
      }
      // the show: rockets of its own, more with more heat, and none with --phlo-spread at 0
      if (still) {
        // one moment of the show, with the words left clear
        const W = this.words,
          pose = [b.W, b.H, ...W.map((w) => w.map(Math.round))].join();
        if (pose !== this.posed) {
          this.posed = pose;
          this.shells = [];
          this.puffs = [];
          const s = rng(Math.floor(P.seed) + 9),
            high = bb + b.h,
            low = Math.max(this.shore, bb),
            top = W.length ? Math.max(...W.map((w) => w[1] + w[3])) : low,
            from = high - top > b.h * 0.12 ? top : low;
          for (const [x, y, k, age] of W.length
            ? [
                [0.12, 0.62, 1, 0.62],
                [0.89, 0.74, 2, 1.15],
                [0.5, 0.84, 3, 0.9],
                [0.68, 0.5, 0, 0.42],
              ]
            : [
                [0.24, 0.74, 1, 0.62],
                [0.7, 0.82, 2, 1.25],
                [0.88, 0.6, 0, 0.48],
                [0.47, 0.9, 3, 0.95],
              ]) {
            this.launch(
              b,
              bl + b.w * x,
              bt > b.h * 0.6
                ? high + bt * (0.2 + 0.5 * y)
                : from + (high - from) * y,
              { r: s, k, dim: W.length ? 0.6 : 1 },
            );
            this.shells[this.shells.length - 1].age = age;
          }
        }
      } else {
        this.posed = "";
        this.wt += dt;
        this.gust =
          26 * Math.sin(b.t * 0.13) +
          14 * Math.sin(b.t * 0.31 + 2) +
          (tilt.on && P.touch ? tilt.x * 90 : 0);
        this.wind += this.gust * dt * 0.6;
        const spread =
          P.spread *
          (P.heat + Math.max(P.heat - 1, 0) * (fuel.length ? 2.4 : 1.4));
        if (spread > 0.02 && dt) {
          this.wait -= dt * spread;
          if (this.wait <= 0) {
            const n = r() < 0.16 && b.w > 420 ? 3 : 1,
              [x, y] = this.sky(b, r);
            for (let i = 0; i < n; i++)
              this.launch(
                b,
                n > 1
                  ? clamp(x + (i - 1) * b.w * 0.2, bl + 10, bl + b.w - 10)
                  : x,
                y,
                { dim: fuel.length ? 0.62 : 1 },
              );
            this.wait =
              (fuel.length ? 1.9 : 1.15) * (0.5 + r()) * (n > 1 ? 1.6 : 1);
          }
        }
        const hit = tapped(this, b),
          up = bt > b.h * 0.6,
          go = (x, y, power) => {
            const px = bl + x * b.w,
              py = bb + (1 - y) * b.h;
            if (up)
              this.launch(
                b,
                lerp(px, bl + b.w / 2, 0.5) + (r() - 0.5) * b.W * 0.52,
                bb + b.h + bt * (0.36 + 0.3 * r()),
                { quick: true, power },
              );
            else
              this.launch(b, px, Math.max(py, this.shore + 12), {
                quick: true,
                power,
              });
          };
        const inner =
          hit &&
          pointer.tap.on.closest?.("a, button, input, select, textarea, label");
        if (inner && inner !== b.host && b.host.contains(inner)) {
          const [x, y] = this.sky(b, r);
          this.launch(b, x, y, { quick: true, power: 1.1 });
        } else if (hit) go(hit[0], hit[1], 1.1); // a button inside keeps its place clear
        for (const q of b.vit.flares)
          if (!this.seen.has(q)) {
            this.seen.add(q);
            go(q.x, q.y, clamp(0.6 + q.power * 0.4, 0.5, 1.8));
          }
        for (const s of this.shells) {
          const old = s.age;
          s.age += dt;
          if (old < 0 && s.age >= 0)
            this.puffs.push({
              x: s.x,
              y: s.y,
              z: s.R * 0.62,
              w: 0.85 * s.power,
              age: 0,
            });
        }
        this.shells = this.shells.filter((s) => s.age < s.life * 1.15);
        for (const p of this.puffs) {
          p.age += dt;
          p.x += this.gust * dt * 0.6;
          p.y += 3 * dt;
          p.z += (26 / (1 + p.age)) * dt * 1.6;
        }
        this.puffs = this.puffs.filter((p) => p.age < 9).slice(-8);
        // where the pointer has been during the last half second: the sparkler leaves its needles there
        this.beat += Math.min(b.dt || 0, 0.1) * 32;
        while (this.beat >= 1) {
          this.beat--;
          this.path.copyWithin(4, 0, 60);
        }
        this.path.set([v.x, v.y, 0, v.power > 0.03 ? 1 : 0], 0);
      }
      this.light(b);
      return true;
    }
    bursts(b) {
      // words: what opens where, and which rocket is on its way
      const out = [],
        T = 7.4,
        wait = 0.16;
      this.cycle = [this.wt, T, wait, b.still ? 1 : 0];
      if (!this.words.length || b.still) return out;
      for (let p = 0; p < this.part[2]; p++)
        for (const h of [0, 0.5]) {
          const now = this.wt - p * wait - h * T,
            n = Math.floor(now / T),
            since = now - n * T,
            left = T - since;
          if (now >= 0 && since < 2) out.push({ p, n, age: since });
          if (left < 0.85 && now + left >= 0)
            out.push({ p, n: n + 1, age: -left });
        }
      return out;
    }
    light(b) {
      // the six brightest bursts light the smoke, the water and the edges
      const l = [];
      for (const s of this.shells)
        if (s.age >= 0)
          l.push([
            s.x,
            s.y - s.weight * 0.12 * s.age,
            s.R * 1.9,
            (b.still
              ? 0.34
              : Math.min(s.age / 0.16, 1) * Math.exp(-s.age * 2.1)) * s.power,
            s.ink,
          ]);
      this.now = this.bursts(b);
      for (const s of this.now)
        if (s.age >= 0) {
          const [x, y, i] = this.centre(s.p, s.n);
          l.push([
            x,
            y,
            Math.max(this.words[i][3], this.part[1]) * 0.9,
            Math.min(s.age / 0.16, 1) * Math.exp(-s.age * 2.3) * 0.7,
            this.wordInk[i],
          ]);
        }
      const v = b.vit.ptr;
      if (v.power > 0.03 && !b.still)
        l.push([
          v.x,
          v.y,
          46,
          0.3 * Math.min(v.power, 1) * (0.8 + 0.2 * Math.sin(b.t * 31)),
          this.tail(b),
        ]);
      this.lamps = l.sort((a, b) => b[3] - a[3]).slice(0, 6);
    }
    common(b) {
      f1("uShore", this.shore);
      f1("uFlat", Math.max(this.flat, 0.05));
      f1("uGust", this.gust);
      const w = new Float32Array(32),
        k = new Float32Array(24);
      this.words.forEach((r, i) => {
        w.set(r, i * 4);
        k.set(this.wordInk[i], i * 3);
      });
      let u = at("uWords[0]");
      if (u) gl.uniform4fv(u, w);
      u = at("uWordInk[0]");
      if (u) gl.uniform3fv(u, k);
    }
    bind(b) {
      this.common(b);
      f1("uOwn", b.plain ? 0 : 1);
      f1("uWind", this.wind);
      const l = new Float32Array(24),
        t = new Float32Array(18),
        p = new Float32Array(32);
      this.lamps.forEach((s, i) => {
        l.set(s.slice(0, 4), i * 4);
        t.set(s[4], i * 3);
      });
      this.puffs.forEach((s, i) =>
        p.set(
          [
            s.x,
            s.y,
            s.z,
            s.w * Math.min(s.age / 0.4, 1) * Math.exp(-s.age / 3.4),
          ],
          i * 4,
        ),
      );
      gl.uniform4fv(at("uLamp[0]"), l);
      gl.uniform3fv(at("uTint[0]"), t);
      gl.uniform4fv(at("uPuff[0]"), p);
    }
    over(b, x, y) {
      if (!use("show-sparks")) return;
      const P = b.P,
        small = clamp(
          Math.min(b.w, Math.max(b.h, b.bleed[0])) / 420,
          0.55,
          1.25,
        );
      b.uniforms(b.t);
      this.common(b);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(
        gl.ONE,
        gl.ONE_MINUS_SRC_COLOR,
        gl.ONE,
        gl.ONE_MINUS_SRC_ALPHA,
      );
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(x, y, b.pw, b.ph);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(x, y, b.pw, b.ph);
      const draw = (
          kind,
          n,
          bits,
          shell,
          form,
          more,
          start,
          a,
          c,
          step = 1,
        ) => {
          i1("uKind", kind);
          i1("uCount", n);
          i1("uStep", step);
          f1("uBits", bits);
          f4("uShell", ...shell);
          f4("uForm", ...form);
          f4("uMore", ...more);
          f4("uStart", ...start);
          f3("uInk", ...a);
          f3("uInk2", ...c);
          if (n > 0)
            gl.drawArraysInstanced(
              gl.TRIANGLE_STRIP,
              0,
              2 * bits + 2,
              Math.ceil(n / step),
            );
        },
        none = [0, 0, 0],
        warm = this.tail(b);
      for (const flip of this.shore > 0 ? [1, 0] : [0]) {
        f1("uFlip", flip ? this.flat : 0);
        for (const s of this.shells) {
          const start = [s.x0, s.y0, s.turn, s.crack],
            q = s.power;
          if (s.age < 0) {
            draw(
              6,
              1 + Math.round(22 * Math.min(P.sparks, 2)),
              4,
              [s.x, s.y, s.rise + s.age, s.R],
              [s.rise, 1, 0, 9],
              [0.2, 1.25 * small, 0, s.seed],
              start,
              warm,
              warm,
            );
            continue;
          }
          draw(
            s.kind,
            s.n,
            s.tail > 0.3 ? 12 : 4,
            [s.x, s.y, s.age, s.R],
            [s.rise, s.drag, s.weight * s.drag * 0.9, s.life],
            [
              s.tail,
              clamp(s.R * 0.0082, 0.75, 1.7) * (0.6 + 0.4 * q),
              s.glit,
              s.seed,
            ],
            start,
            s.ink,
            s.ink2,
          );
        }
        if (this.words.length) {
          const big = b.mask.big || 40,
            size = clamp(big * 0.017, 1.05, 2.9),
            area = this.words.map(
              (w) =>
                (w[2] * w[3] * lerp(0.2, 0.4, clamp((big - 50) / 190, 0, 1))) /
                (size * size),
            ),
            less = Math.min(1, 15000 / (area.reduce((a, b) => a + b, 0) || 1)),
            upto = new Float32Array(8).fill(1e9);
          let n = 0;
          area.forEach((a, j) => (upto[j] = n += Math.round(a * less)));
          gl.uniform1fv(at("uUpto[0]"), upto);
          f4("uCycle", ...this.cycle);
          f4("uPart", ...this.part, 0);
          for (const s of this.now)
            if (s.age < 0) {
              const [cx, cy] = this.centre(s.p, s.n),
                low = this.shore > 0 ? this.shore : b.bleed[2] - 4;
              draw(
                6,
                1 + Math.round(16 * Math.min(P.sparks, 2)),
                4,
                [cx, cy, 0.85 + s.age, 40],
                [0.85, 1, 0, 9],
                [0.2, 1.2 * small, 0, s.p + 3],
                [cx + (s.p % 2 ? 1 : -1) * 14, Math.min(low, cy - 30), 0, 0],
                warm,
                warm,
              );
            }
          draw(
            4,
            n,
            1,
            [0, 0, 0, 40],
            [0, 1, 420, 9],
            [0, size, 0, 0],
            [0, 0, 0, 0],
            none,
            none,
            flip ? 3 : 1,
          );
          if (P.sparks > 0 && !b.still)
            draw(
              5,
              Math.min(Math.round(n * 0.1), 900),
              2,
              [0, 0, 0, 40],
              [0, 1, 150, 9],
              [0, size * 0.62, Math.min(0.35 * P.sparks, 1), 5],
              [0, 0, 0, 0],
              none,
              none,
            );
        }
        if (!flip && b.vit.ptr.power > 0.03 && !b.still) {
          const u = at("uPath[0]");
          if (u) gl.uniform4fv(u, this.path);
          draw(
            7,
            Math.round(170 * Math.min(P.touch, 2)),
            1,
            [0, 0, 0, clamp(Math.min(b.w, b.h) * 0.15, 16, 62)],
            [0, 9, 0, 9],
            [0.05, 1.05 * small, 0, 1],
            [0, 0, 0, 0],
            warm,
            warm,
          );
        }
      }
      gl.disable(gl.BLEND);
      gl.disable(gl.SCISSOR_TEST);
    }
    free() {}
  }
  SIMS.show = ShowSim;

  /* ── Falling and settled snow ── */

  const SHEET = 256; // small tables of numbers travel to the shaders as textures this wide
  function table(t, data, rows) {
    // four numbers per place, read with texelFetch
    if (!t.tex) {
      t.tex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      filter(gl.NEAREST);
      t.rows = 0;
    } else {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
    }
    if (t.rows !== rows) {
      t.rows = rows;
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA32F,
        SHEET,
        rows,
        0,
        gl.RGBA,
        gl.FLOAT,
        data,
      );
    } else
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        0,
        SHEET,
        rows,
        gl.RGBA,
        gl.FLOAT,
        data,
      );
  }
  const CELL = `vec4 cell(sampler2D t, int i){ return texelFetch(t, ivec2(i & ${SHEET - 1}, i >> 8), 0); }\n`;

  VERTS["snow-flakes"] = () =>
    HEAD.replace("in vec2 vUv; out vec4 phloOut;", "") +
    CELL +
    `
uniform sampler2D uAir, uBits; uniform vec4 uFall, uGrid; uniform vec2 uFlake; uniform float uLayer; uniform int uLoose;      // fall: how far they have fallen and drifted, in heights and widths, wind, how much is loose. grid: size of the wind field
out vec2 vD, vP; flat out vec4 vS, vK;             // vS: radius, blur, crystal, seed. vK: light, cover, turn, squash
vec2 blown(vec2 p){                                // how far the wind has carried what is here
  vec2 g = clamp((p - uBox.xy)/uBox.zw, 0., 1.)*(uGrid.xy - 1.), i = floor(g), f = g - i; int w = int(uGrid.x), n = int(i.y)*w + int(i.x), r = i.x < uGrid.x - 1. ? 1 : 0, u = i.y < uGrid.y - 1. ? w : 0;
  return mix(mix(cell(uAir, n).xy, cell(uAir, n + r).xy, f.x), mix(cell(uAir, n + u).xy, cell(uAir, n + u + r).xy, f.x), f.y);
}
void main(){
  int i = gl_InstanceID; vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1)*2. - 1., a; float R, soft_ = 1., star = 0., light = 1., cover, turn_ = 0., flat_ = 1.;
  if (uLoose > 0){                                 // powder, lumps and drops, worked out in script
    vec4 A = cell(uBits, i*2), B = cell(uBits, i*2 + 1); a = A.xy; R = A.z; cover = A.w; soft_ = B.x; light = B.y; flat_ = B.z;
  } else {
    vec2 h = h22(vec2(i, 17.) + floor(uSeed)*vec2(7., 3.)), k = h22(vec2(i, 53.) + floor(uSeed)*vec2(7., 3.)); float z = uLayer < .5 ? h.x : uLayer < 1.5 ? h.x*.80 : .80 + .20*h.x, go = floor(mix(16., 64., z*z) + .5)/64.;
    float along = uFall.x*go + h.y, id = mod(floor(along), 4.); vec2 s = h22(vec2(i, 91. + id)); vec2 m = vec2(26.), span = uBox.zw + 2.*m;
    a = uBox.xy - m + vec2(fract(s.x + uFall.y*go), 1. - fract(along))*span; float w = uT*(.7 + .9*k.x) + k.y*40.; a.x += (sin(w) + .5*sin(w*1.7 + 2.))*(3. + 13.*z)*uScale; a += blown(a)*(.35 + .85*z);
    R = mix(.55, 2.3, z*z)*(.7 + .6*k.x); cover = mix(.30, .92, z); light = mix(.52, .98, z);
    if (z > .90 && k.y > .80){ R = 3.4 + 6.*k.x*k.x; star = 1.; soft_ = .22; cover = .50 + .34*k.x; turn_ = uT*(.5*k.x - .25)*2. + k.y*6.; flat_ = .45 + .55*abs(cos(uT*(.4 + .5*k.x) + k.y*20.)); }      // a few are near enough to show what they are
    else if (z > .965){ R = 6. + 9.*k.x; soft_ = 1.6; cover = .17; }
    else if (z > .90){ R = 1.7 + 1.6*k.x; soft_ = 1.; }                                 // and a few are too near to be sharp
    R *= uScale*uFlake.x; if (uHasMask > .5) cover *= 1. - .85*textureLod(uSoft, clamp(a/uSize, 0., 1.), 0.).g*uCalm;
    vec2 e = max(max(uBox.xy - a, a - uBox.xy - uBox.zw), 0.)/max(max(uBox.xy, uSize - uBox.xy - uBox.zw), 1.); if (uSize.x > uBox.z || uSize.y > uBox.w) cover *= smoothstep(1., .5, length(e));
    cover *= smoothstep(.02, .5, lifeAt(a))*uFlake.y;
  }
  float r = max(R, .62*uPx); cover *= min(1., R*R/(r*r)*1.3); if (uPixel > 1.5){ a = (floor(a/uPx) + .5)*uPx; r = uPx*.6; star = 0.; soft_ = .1; }
  float W = r*(1. + 1.6*soft_) + uPx; vD = q*W; vP = a + vD; vS = vec4(r, soft_, star, float(i)); vK = vec4(light, cover, turn_, flat_); gl_Position = cover < .01 ? vec4(2., 2., 0., 1.) : vec4(vP/uSize*2. - 1., 0., 1.);
}`;
  SOURCES["snow-flakes"] = () =>
    HEAD.replace("in vec2 vUv;", "in vec2 vD, vP; flat in vec4 vS, vK;") +
    SNOW +
    `
vec3 out_(vec3 c){ c = clamp(c, 0., 1.); return mix(c*12.92, 1.055*pow(max(c, 1e-5), vec3(1./2.4)) - .055, step(.0031308, c)); }
float bar(vec2 p, float l, float w){ p.x -= clamp(p.x, 0., l); return smoothstep(w + uPx*.7, w - uPx*.5, length(p)); }
void main(){
  vec2 d = vD; float r = vS.x, a;
  if (vS.z > .5){                                   // six arms, all grown alike
    float c = cos(vK.z), s = sin(vK.z); d = mat2(c, s, -s, c)*d; d.y /= vK.w; float t = atan(d.y, d.x), l = length(d); t = abs(mod(t + PI/6., PI/3.) - PI/6.); vec2 q = l*vec2(cos(t), sin(t)); vec2 h = h22(vec2(vS.w, 5.)), k = vec2(.5, .866); float w = r*.055 + .25;
    a = bar(q, r, w); for (int j = 0; j < 3; j++){ float x = r*(.34 + .24*float(j) + .08*h.x), len = r*(.34 - .09*float(j))*(.6 + .7*(j == 1 ? h.y : h.x)); vec2 o = q - vec2(x, 0.); a = max(a, bar(vec2(dot(o, k), dot(o, vec2(-k.y, k.x))), len, w*.8)); }
    a = max(a, smoothstep(r*.20, r*.17, l*cos(t))*.7); a = max(a, exp(-l*l/(r*r)*1.6)*.16);
  } else { float l = length(d)/r; a = vS.y < .5 ? smoothstep(1. + uPx/r, 1. - uPx/r, l) : exp(-l*l/(vS.y*vS.y)*1.2)*smoothstep(1. + 1.6*vS.y, .6, l); }
  vec2 n = d/max(r, 1.); vec3 c = pal(vK.x)*(vS.z > .5 ? 1. : 1. - .16*clamp(dot(n, vec2(.2, -.8)), 0., 1.)); a *= vK.y; phloOut = vec4(out_(c)*a, a);
}`;

  // Settled snow is a row of columns: where the ledge is, and how much lies on it. Two neighbours make one piece of the ribbon.
  VERTS["snow-ledge"] = () =>
    HEAD.replace("in vec2 vUv; out vec4 phloOut;", "") +
    CELL +
    `
uniform sampler2D uCols; out vec2 vP; out vec4 vL; flat out float vFloor;      // vL: top of the snow, the ledge, slope of the top, thickness
void main(){
  int i = gl_InstanceID, j = i + (gl_VertexID & 1); vec4 A = cell(uCols, i), C = cell(uCols, j); bool on = A.w > .5; vFloor = step(1.5, A.w);
  vec4 L = j > 0 ? cell(uCols, j - 1) : C, N = cell(uCols, j + 1); if (j == i && L.w < .5) L = C; if (C.w < .5) N = C;
  float s = (N.y + N.z - L.y - L.z)/max(N.x - L.x, 1.), top = C.y + C.z; vL = vec4(top, C.y, s, C.z); vP = vec2(C.x, gl_VertexID > 1 ? top + 2.*uPx : C.y - (vFloor > .5 ? 0. : min(.46*C.z, 8.)*1.3 + 1. + 2.*uPx));
  gl_Position = on ? vec4(vP/uSize*2. - 1., 0., 1.) : vec4(2., 2., 0., 1.);
}`;
  SOURCES["snow-ledge"] = () =>
    HEAD.replace(
      "in vec2 vUv;",
      "in vec2 vP; in vec4 vL; flat in float vFloor;",
    ) +
    SNOW +
    `
vec3 out_(vec3 c){ c = clamp(c, 0., 1.); return mix(c*12.92, 1.055*pow(max(c, 1e-5), vec3(1./2.4)) - .055, step(.0031308, c)); }
void main(){
  float px = max(uPx, .5), h = vL.w, lump = noise(vec2(vP.x/8.5, vFloor*9.), 0.), hang = vFloor > .5 ? 0. : min(.42*h, 7.)*(.66 + .50*lump) + min(h*.5, .9), deep = vL.x - vP.y, room = h + hang;
  float a = smoothstep(-.6, .7, deep/px)*(vFloor > .5 ? 1. : smoothstep(-.7, .7, (vP.y - vL.y + hang)/px))*smoothstep(.5, 2.2, room); if (vFloor > .5) a *= smoothstep(.7, -.7, edge(vP)/px);
  float t = clamp(deep/clamp(room, 3., vFloor > .5 ? 58. : 30.), 0., 1.), e = t*(vFloor > .5 ? .95 : 2.05); vec3 n = normalize(vec3(-vL.z*(1. - t)*1.2 + .10*noise(vP/7., 2.), cos(e), sin(e) + .22));
  float grain = noise(vP/1.7, 4.)*.10 + noise(vP/5., 5.)*.08; if (vFloor > .5){ float w = noise(vec2(vP.x/74. + vP.y/40., deep/15.), 6.), v = noise(vec2(vP.x/23. + deep/9., deep/5.), 7.); n = normalize(n + vec3(w*.55 + v*.20, -.10*w, 0.)); grain += .30 + .16*w; }
  vec3 c = white(n, clamp(t*t*(vFloor > .5 ? .60 : .85) + grain, 0., 1.)) + pal(1.)*exp(-deep*deep/(px*px*3.))*.10;
  c += glint(vP, .06*uSparks)*(1. - .6*t)*2.2; a *= smoothstep(0., .3, uBreath); phloOut = vec4(out_(c)*a, a);
}`;

  const FLOOR = 90; // elements lower than this have no drift at the bottom
  class SnowSim {
    constructor() {
      this.tap = pointer.tap;
      this.seen = new WeakSet();
      this.t = { cols: {}, air: {}, bits: {} };
      this.n = 0;
      this.bits = [];
      this.fall = 40;
      this.drift = 40;
      this.waves = [];
      this.gx = 40;
      this.gy = 24;
      this.air = new Float32Array(SHEET * 4 * 4);
      this.vel = new Float32Array(this.gx * this.gy * 2);
      this.was = [0, 0];
      this.key = "";
      this.age = 0;
    }
    // the ledges: every place where something solid has air above it, read from the shapes of letters and boxes
    survey(b) {
      const P = b.P,
        tall = Math.max(P.depth, 0),
        [bt, , bb, bl] = b.bleed,
        dx = Math.max(2, b.W / 1100),
        n = Math.ceil(b.W / dx),
        sy = Math.min(1, 1000 / b.H),
        rows = Math.max(1, Math.round(b.H * sy)),
        f = b.from,
        runs = [],
        m = b.mask,
        letters =
          m && m.items.some((i) => i.role !== "break") && f !== 0 && f !== 1;
      // how deep it can get: in proportion to the letters, the box or the drawing that carries it
      const px = (i) =>
          Math.max(
            0,
            ...i.glyphs.map(
              (g) => parseFloat(/([\d.]+)px/.exec(g.font)?.[1]) || 0,
            ),
          ),
        much = tall * Math.sqrt(P.scale),
        own = m
          ? m.items
              .filter((i) => i.role !== "break")
              .map((i) => ({
                at: i.at,
                T:
                  clamp(
                    i.glyphs
                      ? 0.15 * px(i)
                      : i.art
                        ? 0.11 * Math.min(i.at[2], i.at[3])
                        : Math.min(0.34 * i.at[3], 10 + 0.12 * i.at[3]),
                    4,
                    46,
                  ) * much,
              }))
              .sort((p, q) => p.at[2] * p.at[3] - q.at[2] * q.at[3])
          : [];
      const deep = (r) => {
        const i = r.x.length >> 1,
          x = r.x[i],
          y = b.H - r.y[i],
          o =
            own.find(
              ({ at }) =>
                x > at[0] - 3 &&
                x < at[0] + at[2] + 3 &&
                y > at[1] - 3 &&
                y < at[1] + at[3] + 3,
            ) || own[0],
          open = (r.left ? 0 : 1) + (r.right ? 0 : 1);
        return Math.min(
          o ? o.T : 9 * much,
          (r.x[r.x.length - 1] - r.x[0]) * [1.2, 0.55, 0.34][open],
        );
      };
      if (letters) {
        const c = (this.cv = this.cv || document.createElement("canvas")),
          x = c.getContext("2d", { willReadFrequently: true });
        c.width = n;
        c.height = rows;
        x.drawImage(m.cv, 0, 0, n, rows);
        const d = x.getImageData(0, 0, n, rows).data,
          v = (i, j) =>
            i < 0 || i >= n || j < 0 || j >= rows
              ? 0
              : Math.max(d[(j * n + i) * 4], d[(j * n + i) * 4 + 2]);
        let live = [];
        const wall = (i, j) => {
          let c = 0;
          while (j - 1 - c >= 0 && v(i, j - 1 - c) >= 128) c++;
          return c / sy;
        }; // how high something stands right beside a ledge
        for (let i = 0; i < n; i++) {
          const now = [];
          let gap = 9,
            sky = true;
          for (let j = 0, was = 0; j < rows; j++) {
            const u = v(i, j);
            if (u >= 128 && was < 128 && gap * 1 >= 3) {
              const y = b.H - (j + 0.5 - (u - 128) / Math.max(u - was, 1)) / sy;
              let r = null,
                best = dx * 1.45 + 1;
              for (const q of live) {
                const e = Math.abs(q.y[q.y.length - 1] - y);
                if (e < best && !q.taken) {
                  best = e;
                  r = q;
                }
              }
              if (!r) {
                r = { x: [], y: [], air: [], left: wall(i - 1, j), right: 0 };
                runs.push(r);
              }
              r.taken = true;
              r.x.push((i + 0.5) * dx);
              r.y.push(y);
              r.air.push(sky ? 1e3 : gap);
              r.end = [i, j];
              now.push(r);
            }
            if (u >= 128) {
              gap = 0;
              sky = false;
            } else gap += 1 / sy;
            was = u;
          }
          live = now;
          for (const q of live) q.taken = false;
        }
        for (const r of runs) r.right = wall(r.end[0] + 1, r.end[1]);
      }
      if (bt > 3 && f !== 0) {
        const r = {
            x: [],
            y: [],
            left: 0,
            right: 0,
            T: Math.min(
              clamp(Math.max(b.h * 0.15, bt * 0.55), 5, 46) * much,
              bt * 0.86,
            ),
          },
          q = b.radius,
          k = Math.max(dx, 2);
        for (let x = 0; x <= b.w; x += k) {
          const e = Math.min(x, b.w - x),
            c =
              e < q ? q - Math.sqrt(Math.max(q * q - (q - e) * (q - e), 0)) : 0;
          r.x.push(bl + x);
          r.y.push(bb + b.h - c);
        }
        runs.push(r);
      }
      const old = this.cols,
        keep = (r) => r.x.length > 2;
      if (b.h >= FLOOR && f !== 1 && f !== 7 && P.depth > 0) {
        const r = {
            x: [],
            y: [],
            floor: true,
            T: clamp(b.h * 0.13, 10, 90) * tall,
          },
          k = Math.max(dx * 1.5, 3);
        for (let x = 0; x <= b.w + k; x += k) {
          r.x.push(bl + Math.min(x, b.w));
          r.y.push(bb);
        }
        runs.push(r);
      }
      const list = runs.filter(keep),
        N = Math.min(
          list.reduce((a, r) => a + r.x.length, 0),
          8192,
        ),
        C = {
          x: new Float32Array(N),
          y: new Float32Array(N),
          h: new Float32Array(N),
          max: new Float32Array(N),
          link: new Uint8Array(N),
        };
      let k = 0;
      const s = Math.floor(P.seed) * 3.1;
      for (const r of list)
        for (let i = 0; i < r.x.length && k < N; i++, k++) {
          const L = r.x.length,
            x = r.x[i],
            T1 = r.T === undefined ? (r.T = deep(r)) : r.T,
            slope = Math.abs(
              (r.y[Math.min(i + 2, L - 1)] - r.y[Math.max(i - 2, 0)]) /
                (r.x[Math.min(i + 2, L - 1)] - r.x[Math.max(i - 2, 0)] || 1),
            ),
            a = x - r.x[0] + r.left,
            c = r.x[L - 1] - x + r.right,
            e = r.floor
              ? 1
              : Math.min(Math.min(a, c) / Math.max(T1 * 1.15, 1), 1);
          const wave = r.floor
            ? 0.62 +
              0.26 * wobble(x / (T1 * 3.1) + s) +
              0.16 * wobble(x / (T1 * 1.1) + s + 9)
            : 0.84 +
              0.2 * wobble(x / Math.max(T1 * 1.6, 9) + s) +
              0.07 * wobble(x / 7 + s);
          C.x[k] = x;
          C.y[k] = r.y[i];
          C.max[k] = r.floor
            ? T1 * wave
            : Math.min(
                T1 *
                  wave *
                  Math.sqrt(1 - (1 - e) * (1 - e)) *
                  (1 - clamp((slope - 0.35) / 0.85, 0, 1)),
                (r.air ? r.air[i] : 1e3) * 0.55,
              );
          C.link[k] = i < L - 1 ? (r.floor ? 2 : 1) : 0;
          C.h[k] = -1;
          r.at = r.at === undefined ? k : r.at;
        }
      // and it comes to rest: too steep a slope slides until it holds, and against a wall it is no higher than the wall
      for (const r of list)
        if (!r.floor && r.at !== undefined) {
          const o = r.at,
            e = Math.min(o + r.x.length, N) - 1,
            M = C.max;
          for (let n = 0; n < 26; n++)
            for (let i = o; i < e; i++) {
              const d = C.y[i] + M[i] - C.y[i + 1] - M[i + 1],
                over = Math.abs(d) - (C.x[i + 1] - C.x[i]) * 1.2,
                q = clamp(
                  (M[i] - M[i + 1]) * 0.07 +
                    (over > 0 ? Math.sign(d) * over * 0.24 : 0),
                  -M[i + 1],
                  M[i],
                );
              M[i] -= q;
              M[i + 1] += q;
            }
          for (let i = o; i <= e; i++)
            M[i] = Math.min(
              M[i],
              r.left + 1.5 + (C.x[i] - C.x[o]) * 1.3,
              r.right + 1.5 + (C.x[e] - C.x[i]) * 1.3,
              (r.air ? r.air[i - o] : 1e3) * 0.6,
            );
        }
      // snow stays where it was when things only move a little
      if (old && old.x.length) {
        const map = new Map();
        for (let i = 0; i < old.x.length; i++) {
          const q = Math.round(old.x[i] / 4);
          if (!map.has(q)) map.set(q, []);
          map.get(q).push(i);
        }
        for (let i = 0; i < N; i++) {
          let best = 14,
            w = -1;
          for (const o of [0, -1, 1])
            for (const j of map.get(Math.round(C.x[i] / 4) + o) || []) {
              const e =
                Math.abs(old.y[j] - C.y[i]) + Math.abs(old.x[j] - C.x[i]);
              if (e < best) {
                best = e;
                w = j;
              }
            }
          C.h[i] = w < 0 ? -1 : Math.min(old.h[w], C.max[i]);
        }
      }
      const first = !old || this.age < 2.5;
      for (let i = 0; i < N; i++)
        if (C.h[i] < 0)
          C.h[i] = C.max[i] * P.fill * (b.still ? 1 : first ? 0.7 : 0.05);
      this.cols = C;
      this.n = N;
      this.data = new Float32Array(
        SHEET * 4 * Math.max(1, Math.ceil((N + 2) / SHEET)),
      );
    }
    puff(x, y, vx, vy, r, life, kind) {
      if (this.bits.length >= 500) {
        if (kind !== 1) return;
        this.bits.shift();
      }
      this.bits.push({ x, y, vx, vy, r, life, age: 0, kind });
    } // lumps go before powder
    step(b, dt) {
      for (const k of ["snow-flakes", "snow-ledge"]) if (!use(k)) return false;
      const P = b.P,
        still = b.still,
        r = (this.r = this.r || rng(b.id * 17 + 5)),
        v = b.vit.ptr,
        [bt, , bb, bl] = b.bleed,
        real = Math.min(b.dt || 0, 0.1);
      b.plain = bare(b);
      this.age += real;
      const key = [
        b.W,
        b.H,
        b.w,
        b.h,
        b.radius,
        b.from,
        P.depth,
        P.scale,
        P.seed,
        still,
        b.mask ? b.mask.v : -1,
      ].join();
      if (key !== this.key) {
        this.key = key;
        this.survey(b);
      }
      const C = this.cols,
        N = this.n,
        storm = clamp(P.heat - 1, 0, 1),
        gust =
          (tilt.on && P.touch ? tilt.x * 120 : 0) +
          (12 + 70 * storm) * Math.sin(b.t * 0.17) +
          (8 + 60 * storm) * Math.sin(b.t * 0.41 + 1) +
          50 * storm;
      this.wind = gust;
      if (!still) {
        this.fall = (this.fall + (dt * (92 + 60 * storm)) / (b.h + 52)) % 256;
        this.drift = (this.drift + (dt * gust) / (b.w + 52) + 256) % 256;
      }
      // settling: a little everywhere, more in some places, until the ledge is full
      if (still) for (let i = 0; i < N; i++) C.h[i] = C.max[i] * P.fill;
      else if (dt) {
        const grow = dt * (0.028 + 0.05 * storm) * P.heat * P.spread,
          melt = 1 - Math.exp(-dt * 1.5);
        let gone = 0;
        for (let i = 0; i < N; i++) {
          const want = C.max[i] * P.fill,
            h = C.h[i];
          if (h < want)
            C.h[i] = Math.min(
              want,
              h + grow * (C.max[i] * 0.7 + 3) * (0.4 + 1.2 * r()),
            );
          else if (h > want + 0.05) {
            const d = (h - want) * melt;
            C.h[i] = h - d;
            gone += d;
            if (C.link[i] !== 2 && r() < d * 0.1)
              this.puff(
                C.x[i],
                C.y[i] - 2,
                (r() - 0.5) * 5,
                -8 - 20 * r(),
                0.8 + 1.1 * r(),
                1.6,
                2,
              );
          }
        }
        for (let i = 0; i < N - 1; i++)
          if (C.link[i]) {
            const d = C.y[i] + C.h[i] - C.y[i + 1] - C.h[i + 1],
              w = C.x[i + 1] - C.x[i],
              over = Math.abs(d) - w * 1.5;
            let q = (C.h[i] - C.h[i + 1]) * Math.min(dt * 1.2, 0.2);
            if (over > 0) q += Math.sign(d) * over * 0.22;
            q = clamp(q, -C.h[i + 1], C.h[i]);
            C.h[i] -= q;
            C.h[i + 1] += q;
          }
        this.brush(b, real, r);
        this.shake(b, dt, r);
        this.move(b, dt, r);
      }
      this.blow(b, real, dt);
      if (still) this.bits = [];
      const D = this.data;
      for (let i = 0; i < N; i++) {
        D[i * 4] = C.x[i];
        D[i * 4 + 1] = C.y[i];
        D[i * 4 + 2] = C.h[i];
        D[i * 4 + 3] = C.link[i];
      }
      if (N) table(this.t.cols, D, D.length / 4 / SHEET);
      if (!still || !this.t.air.tex) table(this.t.air, this.air, 4);
      if (this.bits.length) {
        const B = (this.loose = this.loose || new Float32Array(SHEET * 4 * 4));
        this.bits.forEach((q, i) => {
          const u = q.age / q.life,
            wide = q.kind === 0 ? 1 + 2.2 * u : 1;
          B.set(
            [
              q.x,
              q.y,
              q.r * wide,
              q.kind === 0
                ? 0.55 * (1 - u)
                : q.kind === 1
                  ? Math.min((1 - u) * 5, 1)
                  : 0.75,
              q.kind === 0 ? 1.3 : q.kind === 1 ? 0.45 : 0.2,
              q.kind === 2 ? 0.8 : 0.97,
              1,
              0,
            ],
            i * 8,
          );
        });
        table(this.t.bits, B, 4);
      }
      return true;
    }
    brush(b, dt, r) {
      // a moving pointer sweeps snow off, and it flies the way the hand goes
      const v = b.vit.ptr,
        C = this.cols;
      this.pv = [0, 0];
      if (!(b.P.touch > 0) || v.power < 0.05 || !dt) {
        this.was = [v.x, v.y];
        this.on = false;
        return;
      }
      if (!this.on) {
        this.was = [v.x, v.y];
        this.on = true;
      }
      const vx = (v.x - this.was[0]) / dt,
        vy = (v.y - this.was[1]) / dt,
        go = Math.hypot(vx, vy);
      this.pv = [clamp(vx, -1600, 1600), clamp(vy, -1600, 1600)];
      this.was = [v.x, v.y];
      if (go < 40) return;
      const R =
          clamp(Math.min(b.w, b.h) * 0.085, 12, 42) * Math.sqrt(b.P.touch),
        k = 1 - Math.exp(-dt * Math.min(go / 28, 26));
      for (let i = 0; i < this.n; i++) {
        const x = C.x[i] - v.x,
          y = C.y[i] + C.h[i] * 0.5 - v.y,
          d = (x * x + y * y) / (R * R);
        if (d > 1.6 || C.h[i] < 0.4) continue;
        const q = C.h[i] * k * Math.exp(-d * 1.4);
        C.h[i] -= q;
        if (r() < q * 0.3)
          this.puff(
            C.x[i],
            C.y[i] + C.h[i],
            this.pv[0] * 0.22 * (0.4 + r()) + (r() - 0.5) * 60,
            Math.abs(this.pv[1]) * 0.1 + 20 + 60 * r(),
            0.9 + 2.2 * r(),
            0.5 + 0.8 * r(),
            r() < 0.3 ? 1 : 0,
          );
      }
    }
    shake(b, dt, r) {
      // a tap sends a jolt through everything, and the snow lets go as it passes
      const C = this.cols,
        [, , bb, bl] = b.bleed,
        hit = tapped(this, b),
        add = (x, y, power) =>
          this.waves.push({
            x: bl + x * b.w,
            y: bb + (1 - y) * b.h,
            r: 0,
            power,
          });
      if (hit) add(hit[0], hit[1], 1);
      for (const q of b.vit.flares)
        if (!this.seen.has(q)) {
          this.seen.add(q);
          add(q.x, q.y, clamp(q.power * 0.7, 0.4, 2));
        }
      for (const w of this.waves) {
        const r0 = w.r;
        w.r += dt * 1100;
        const far = Math.max(b.w, b.h) * 0.55 * w.power + 60;
        for (let i = 0; i < this.n; i++) {
          const d = Math.hypot(C.x[i] - w.x, C.y[i] - w.y);
          if (d < r0 || d >= w.r || d > far) continue;
          const floor = C.link[i] === 2,
            part = floor
              ? 0.25 * Math.exp(-d / 60)
              : (0.96 - 0.3 * r()) * smooth(far, far * 0.6, d),
            q = C.h[i] * part;
          C.h[i] -= q;
          if (r() < Math.min(q * (floor ? 0.5 : 0.085), 0.7))
            this.puff(
              C.x[i],
              C.y[i] + C.h[i] + q * 0.5,
              ((C.x[i] - w.x) / (d + 20)) * 70 + (r() - 0.5) * 40,
              floor ? 60 + 90 * r() : 10 + 50 * r(),
              floor
                ? 1 + 1.6 * r()
                : clamp(q * (0.16 + 0.34 * r() * r()), 1.6, 11),
              2.8,
              floor ? 0 : 1,
            );
        }
      }
      this.waves = this.waves.filter((w) => w.r < Math.max(b.W, b.H) * 1.5);
    }
    move(b, dt, r) {
      // lumps fall, trail powder, and are added to the drift where they land
      const C = this.cols,
        floor = this.n && C.link[this.n - 2] === 2 ? this.n : 0,
        base = b.bleed[2];
      let first = 0;
      if (floor) {
        first = this.n - 2;
        while (first > 0 && C.link[first - 1] === 2) first--;
      }
      for (const q of this.bits) {
        q.age += dt;
        const air = q.kind === 0 ? 2.6 : q.kind === 1 ? 0.35 : 0.1;
        q.vy -= (q.kind === 0 ? 70 : 520) * dt;
        q.vx +=
          (this.wind * (q.kind === 0 ? 1 : 0.2) - q.vx) *
          (1 - Math.exp(-dt * air));
        q.vy *= Math.exp(-dt * air);
        q.x += q.vx * dt;
        q.y += q.vy * dt;
        if (q.kind === 1 && r() < dt * 9 && q.r > 1.6) {
          this.puff(
            q.x,
            q.y,
            q.vx * 0.3,
            q.vy * 0.25,
            q.r * 0.5,
            0.5 + 0.5 * r(),
            0,
          );
          q.r *= 0.94;
        }
        let ground = base;
        if (floor) {
          const i =
            first +
            clamp(
              Math.round(
                (q.x - C.x[first]) / (C.x[first + 1] - C.x[first] || 1),
              ),
              0,
              this.n - 1 - first,
            );
          ground += C.h[i];
          if (q.y < ground && q.kind) {
            const m = q.kind === 1 ? q.r * 0.5 : 0;
            if (m)
              for (let k = -2; k <= 2; k++)
                if (i + k >= first && i + k < this.n)
                  C.h[i + k] = Math.min(
                    C.h[i + k] + m * (0.42 - 0.12 * Math.abs(k)),
                    C.max[i + k] * 1.6 + 4,
                  );
          }
        }
        if (q.y < ground - (floor ? 0 : 12)) {
          if (q.kind === 1 && floor)
            for (let k = 0; k < 2; k++)
              this.puff(
                q.x,
                ground,
                (r() - 0.5) * 90,
                30 + 50 * r(),
                q.r * 0.45,
                0.5 + 0.4 * r(),
                0,
              );
          q.age = 1e3;
        }
      }
      this.bits = this.bits.filter((q) => q.age < q.life);
    }
    blow(b, dt, step) {
      // a coarse field of wind: the pointer pushes it, and what it has moved drifts back
      const { gx, gy, vel, air } = this,
        v = b.vit.ptr,
        [, , bb, bl] = b.bleed,
        cw = b.w / (gx - 1),
        ch = b.h / (gy - 1),
        R = clamp(Math.min(b.w, b.h) * 0.2, 24, 110),
        P = b.P,
        p = this.pv || [0, 0],
        on = v.power > 0.05 && P.touch > 0,
        k = Math.min(dt * 9, 1),
        slow = Math.exp(-dt * 1.5),
        back = Math.exp(-dt * 0.55);
      if (!dt) return;
      for (let j = 0, n = 0; j < gy; j++)
        for (let i = 0; i < gx; i++, n++) {
          let u = vel[n * 2] * slow,
            w = vel[n * 2 + 1] * slow;
          if (on) {
            const x = bl + i * cw - v.x,
              y = bb + j * ch - v.y,
              d = (x * x + y * y) / (R * R);
            if (d < 6) {
              const e = Math.exp(-d) * k * P.touch,
                l = Math.sqrt(d) + 0.15;
              u += (p[0] * 0.55 + (x / R / l) * 36) * e;
              w += (p[1] * 0.55 + (y / R / l) * 36) * e;
            }
          }
          vel[n * 2] = u = clamp(u, -900, 900);
          vel[n * 2 + 1] = w = clamp(w, -900, 900);
          air[n * 4] = clamp((air[n * 4] + u * dt) * back, -150, 150);
          air[n * 4 + 1] = clamp((air[n * 4 + 1] + w * dt) * back, -150, 150);
        }
    }
    bind(b) {
      f1("uOwn", b.plain ? 0 : 1);
      this.moon(b);
      const floor =
        b.h >= FLOOR && b.from !== 1 && b.from !== 7 && b.P.depth > 0;
      f1(
        "uGround",
        floor && b.plain ? clamp(b.h * 0.13, 10, 90) * b.P.depth * b.P.fill : 0,
      );
    }
    moon(b) {
      const l = tilt.on && b.P.touch ? tilt.x : Math.sin(b.t * 0.09) * 0.25;
      f3("uMoon", -0.42 + l * 0.8, 0.78, 0.52);
    }
    over(b, x, y, layer) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(x, y, b.pw, b.ph);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(x, y, b.pw, b.ph);
      const P = b.P,
        A = b.w * b.h;
      const flakes = () => {
        use("snow-flakes");
        b.uniforms(b.t);
        f1("uLayer", layer);
        this.moon(b);
        tex(4, "uAir", this.t.air.tex);
        f4("uFall", this.fall, this.drift, this.wind, 0);
        f4("uGrid", this.gx, this.gy, 0, 0);
        f2(
          "uFlake",
          clamp(Math.sqrt(A) / 620, 0.62, 1.15),
          layer === 2 ? 0.85 : 1,
        );
        i1("uLoose", 0);
        const gap =
            lerp(9, 17, clamp(Math.sqrt(A) / 900, 0, 1)) * Math.sqrt(P.scale),
          n = clamp(
            Math.round(
              (A / (gap * gap)) * P.heat * (1 + 0.5 * clamp(P.heat - 1, 0, 1)),
            ),
            0,
            9000,
          ),
          part = layer === 1 ? 0.84 : layer === 2 ? 0.16 : 1;
        if (n)
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.round(n * part));
      };
      if (layer !== 2) flakes();
      if (layer !== 1) {
        if (this.n > 1 && use("snow-ledge")) {
          b.uniforms(b.t);
          this.moon(b);
          tex(4, "uCols", this.t.cols.tex);
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.n - 1);
        }
        if (this.bits.length && this.t.bits.tex) {
          use("snow-flakes");
          b.uniforms(b.t);
          this.moon(b);
          tex(4, "uAir", this.t.air.tex);
          tex(5, "uBits", this.t.bits.tex);
          i1("uLoose", 1);
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.bits.length);
        }
        if (layer === 2) flakes();
      }
      gl.disable(gl.BLEND);
      gl.disable(gl.SCISSOR_TEST);
    }
    free() {
      for (const k in this.t)
        if (this.t[k].tex && gl) {
          gl.deleteTexture(this.t[k].tex);
          this.t[k].tex = null;
        }
    }
  }
  const smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const wobble = (x) => {
    const i = Math.floor(x),
      f = x - i,
      u = f * f * (3 - 2 * f),
      h = (n) => {
        const s = Math.sin(n * 127.1 + 11.7) * 43758.5453;
        return (s - Math.floor(s)) * 2 - 1;
      };
    return lerp(h(i), h(i + 1), u);
  }; // smooth, random and repeatable, -1..1
  SIMS.snow = SnowSim;

  /* ── Growing ice ── */

  // Level 0 is a stem, level 1 a branch, level 2 a twig. Each fragment carries the time when the ice gets there, and the depth test keeps the first.
  VERTS["frost-grow"] = () =>
    HEAD.replace("in vec2 vUv; out vec4 phloOut;", "") +
    CELL +
    `
uniform sampler2D uFerns; uniform int uLevel, uFirst, uBranches, uTwigs; uniform float uBits; uniform vec4 uGap;      // gap: between branches, between twigs, length that takes one unit of time, size of a pixel
out vec2 vD; out vec3 vT; flat out vec2 vW;        // vD: across, in px. vT: time, direction, how fine. vW: core and half width
vec2 alike(vec2 p){ return p + vec2(noise(p/21. + uSeed, 0.), noise(p/21. + 40. + uSeed, 0.))*2.9*sqrt(uScale) + vec2(noise(p/5.5, 0.), noise(p/5.5 + 30., 0.))*.85; }      // no two twigs are quite alike
void walk(vec2 p, float a, float k, float s, out vec2 q, out float b){ b = a + k*s; q = p + (abs(k) < 1e-4 ? s*vec2(cos(a), sin(a)) : vec2(sin(b) - sin(a), cos(a) - cos(b))/k); }      // along an arc
void main(){
  int id = gl_InstanceID, f = uLevel == 0 ? id : uLevel == 1 ? id/uBranches : id/(uBranches*uTwigs), j = uLevel == 1 ? id - f*uBranches : (id - f*uBranches*uTwigs)/uTwigs, t = id - (f*uBranches + j)*uTwigs; f += uFirst;
  vec4 A = cell(uFerns, f*2), B = cell(uFerns, f*2 + 1); float L = A.w, s = float(gl_VertexID >> 1)/uBits, side = float(gl_VertexID & 1)*2. - 1., a = A.z, k = B.y, len = L, time = B.x, core = 1.25, wide = 2.6, fine0 = 0., fine1 = .12; vec2 p = A.xy; bool ok = true;
  if (uLevel > 0){
    float hand = float(j & 1)*2. - 1.; vec2 h = h22(vec2(f*131 + j, 7.)); float at0 = (float(j >> 1) + .35 + .25*hand + .3*(h.x - .5))*uGap.x, x = at0/L; ok = x < .97 && at0 > 0.; float b; vec2 q; walk(p, a, k, at0, q, b);
    len = L*.44*(smoothstep(-.05, .22, x)*pow(max(1. - x, 0.), .75) + .03)*(.70 + .55*h.y)*B.w; a = b + hand*(.98 + .10*h.x); k = -hand*.42/max(len, 6.); time += at0/uGap.z; p = q; core = .85; wide = 1.7; fine0 = .14; fine1 = .50;
    if (uLevel > 1){
      float turn_ = float(t & 1)*2. - 1.; vec2 g = h22(vec2(f*131 + j, 100 + t)); float u = (float(t >> 1) + .5 + .5*(g.x - .5))*uGap.y; ok = ok && u < len*.97; walk(p, a, k, u, q, b); float l1 = min(uGap.x*1.35, (len - u)*.70)*(.60 + .60*g.y);
      a = b + turn_*(1.00 + .12*g.x); k = -turn_*.25/max(l1, 3.); time += u*1.06/uGap.z; p = q; len = l1; core = .55; wide = uGap.y*.80; fine0 = .5; fine1 = 1.;
    }
  }
  core = max(core, uGap.w*.62); wide = max(wide, core*1.3); vec2 q; float b; walk(p, a, k, len*s, q, b); vec2 n = vec2(-sin(b), cos(b)); time += len*s/uGap.z; float taper = uLevel > 1 ? 1. - .55*s : 1. - .7*s;
  vD = vec2(side*wide, 0.); vT = vec3(time, b/PI, mix(fine0, fine1, s)); vW = vec2(core*mix(1., .6, float(uLevel > 0)*s), wide); q += n*side*wide*taper; vD.x *= taper; q = alike(q);
  gl_Position = ok ? vec4(q/uSize*2. - 1., 0., 1.) : vec4(2., 2., 0., 1.);
}`;
  SOURCES["frost-grow"] = () =>
    HEAD.replace("in vec2 vUv;", "in vec2 vD; in vec3 vT; flat in vec2 vW;") +
    `
uniform int uLevel; uniform vec4 uGap;
void main(){
  float d = abs(vD.x), h = exp(-d*d/(vW.x*vW.x))*(uLevel == 0 ? 1. : uLevel == 1 ? .82 : .58) + .16*(1. - d/vW.y); float t = vT.x + d*.9/uGap.z; if (t > 1.2) discard;
  gl_FragDepth = clamp(t/1.3 - h*.004, 0., 1.); phloOut = vec4(t, min(h, 1.), fract(vT.y + 4.), vT.z);
}`;
  // warmth on the glass: put there by the pointer and by running drops, spreading a little, and lost to the cold
  SOURCES["frost-melt"] = () =>
    HEAD +
    `
uniform sampler2D uPrev; uniform vec4 uStroke, uWarm, uDrop[12];      // stroke: from, to. warm: size, strength, seconds, refreezing
void main(){
  vec2 p = vUv*uSize, e = 1.5/vec2(textureSize(uPrev, 0)); vec4 c = texture(uPrev, vUv); float m = c.r*.72 + .07*(texture(uPrev, vUv + vec2(e.x, 0.)).r + texture(uPrev, vUv - vec2(e.x, 0.)).r + texture(uPrev, vUv + vec2(0., e.y)).r + texture(uPrev, vUv - vec2(0., e.y)).r);
  vec2 a = uStroke.xy, b = uStroke.zw - a, o = p - a; o -= b*clamp(dot(o, b)/max(dot(b, b), .01), 0., 1.); m += uWarm.y*uWarm.z*exp(-dot(o, o)/(uWarm.x*uWarm.x));
  for (int i = 0; i < 12; i++) if (uDrop[i].z > .1 && uDrop[i].w > 6.){ vec2 q = p - uDrop[i].xy; q.y -= clamp(q.y, 0., uDrop[i].w*uWarm.z + 2.); m = max(m, .95*exp(-dot(q, q)/(uDrop[i].z*uDrop[i].z*.8))); }
  m = clamp(m - uWarm.w*uWarm.z*(.35 + .65*m), 0., 1.35); phloOut = vec4(m, max(c.g - .10*uWarm.z, smoothstep(.35, .85, m)), 0., 1.);
}`;

  class FrostSim {
    constructor() {
      this.t = {};
      this.table = {};
      this.tap = pointer.tap;
      this.seen = new WeakSet();
      this.front = 0;
      this.cracks = [];
      this.drops = [];
      this.wait = 0;
      this.was = null;
      this.rest = 0;
    }
    seeds(b) {
      // where the feathers start, which way they go, and how far
      const P = b.P,
        [, , bb, bl] = b.bleed,
        r = rng(Math.floor(P.seed) * 7 + 3),
        w = b.w,
        h = b.h,
        f = b.from,
        S = P.scale,
        small = Math.min(w, h),
        out = [],
        add = (x, y, a, L, t = 0, wide = 1) =>
          out.push([x, y, a, L, t, ((r() - 0.5) * 2.2) / L, 0, wide]);
      const side = (n, reach) => {
        // along one side of the element
        const long = n < 2 ? w : h,
          deep = n < 2 ? Math.min(h, w * 1.7) : Math.min(w, h * 1.7),
          gap = clamp(Math.sqrt(small) * 1.05, 7, 30) * S,
          a0 = [1.571, -1.571, 0, 3.1416][n];
        for (let x = gap * r(); x < long; x += gap * (0.55 + 0.9 * r())) {
          const q = r(),
            L =
              clamp(
                deep *
                  reach *
                  (q < 0.24 ? 0.62 + 0.55 * r() : 0.16 + 0.34 * r()),
                9,
                620,
              ) * Math.sqrt(S),
            a = a0 + (r() - 0.5) * 1.15;
          if (n < 2) add(bl + x, bb + (n ? h + 1 : -1), a, L, 0.1 * r());
          else add(bl + (n === 3 ? w + 1 : -1), bb + x, a, L, 0.1 * r());
        }
      };
      if (f < 4) side(f, 1.05);
      else if (f === 4) {
        const k = clamp(w / h, 0.4, 2.6);
        side(0, 0.56);
        side(1, 0.56);
        side(2, 0.56 / Math.max(k * 0.8, 1));
        side(3, 0.56 / Math.max(k * 0.8, 1));
      } else if (f === 5) {
        const a = r() * 1.05;
        for (let i = 0; i < 6; i++) {
          add(
            bl + w / 2,
            bb + h / 2,
            a + i * 1.0472,
            Math.hypot(w, h) * 0.5 * (0.92 + 0.1 * r()),
            0,
            1.25,
          );
          out[out.length - 1][5] = 0;
        }
      } else if (f === 6) {
        const gap = clamp(small * 0.3, 26, 130) * S,
          n = clamp(Math.round(((w * h) / (gap * gap)) * 1.2), 3, 44);
        for (let i = 0; i < n; i++) {
          const x = bl + w * r(),
            y = bb + h * r(),
            a = r() * 1.05,
            t = 0.28 * r(),
            L = gap * (0.7 + 0.8 * r());
          for (let k = 0; k < 6; k++) {
            add(x, y, a + k * 1.0472, L * (0.8 + 0.3 * r()), t);
            out[out.length - 1][5] *= 0.35;
          }
        }
      }
      if (
        b.mask &&
        b.mask.items.some((i) => i.role === "solid" || i.role === "fuel")
      )
        this.outline(b, r, add);
      return out.slice(0, 380);
    }
    outline(b, r, add) {
      // letters and boxes grow feathers too: outwards, or inwards when they are made of ice
      const m = b.mask,
        W = Math.min(640, Math.ceil(b.W / 2)),
        k = b.W / W,
        H = Math.max(1, Math.round(b.H / k)),
        c = document.createElement("canvas"),
        x = c.getContext("2d", { willReadFrequently: true });
      c.width = W;
      c.height = H;
      x.drawImage(m.cv, 0, 0, W, H);
      const d = x.getImageData(0, 0, W, H).data,
        big = m.big || Math.min(b.w, b.h) * 0.3;
      for (const n of [2, 0]) {
        const v = (i, j) => d[(j * W + i) * 4 + n],
          pts = [];
        for (let j = 2; j < H - 2; j++)
          for (let i = 2; i < W - 2; i++)
            if (
              (v(i, j) > 100 && v(i, j) < 250) ||
              (v(i, j) >= 250 &&
                (v(i - 1, j) < 60 ||
                  v(i + 1, j) < 60 ||
                  v(i, j - 1) < 60 ||
                  v(i, j + 1) < 60))
            )
              pts.push([i, j]);
        const want = Math.min(
          Math.round((pts.length * k) / clamp(big * 0.16, 9, 26)),
          n ? 150 : 170,
        );
        for (let q = 0; q < want; q++) {
          const [i, j] = pts[Math.floor(r() * pts.length)],
            gx = v(i + 2, j) - v(i - 2, j),
            gy = v(i, j - 2) - v(i, j + 2),
            a = Math.atan2(gy, gx) + (n ? Math.PI : 0) + (r() - 0.5) * 0.9;
          add(
            (i + 0.5) * k,
            b.H - (j + 0.5) * k,
            a,
            clamp(
              big * (n ? 0.14 + 0.4 * r() * r() : 0.16 + 0.3 * r()),
              9,
              190,
            ),
            n ? 0.06 + 0.16 * r() : 0.12 * r(),
          );
        }
      }
    }
    bake(b) {
      // draws the feathers, a few per frame. False until the first picture is ready
      const T = this.t,
        P = b.P,
        key = [
          b.w,
          b.h,
          b.W,
          b.H,
          b.radius,
          b.from,
          P.scale,
          P.seed,
          b.mask ? b.mask.v : -1,
        ].join();
      if (key !== this.key) {
        if (this.now && key !== this.next) {
          this.next = key;
          this.rest = 0;
        }
        this.rest += b.dt || 0.016;
        if (!this.now || this.rest > 0.22 || b.still || forced) {
          this.key = this.next = key;
          this.start(b);
        }
      }
      const j = this.job;
      if (!j) return !!T.ice;
      if (!use("frost-grow")) return !!T.ice;
      b.uniforms(0);
      tex(4, "uFerns", this.table.tex);
      f4("uGap", ...j.gap);
      i1("uBranches", j.branches);
      i1("uTwigs", j.twigs);
      gl.bindFramebuffer(gl.FRAMEBUFFER, j.to.fbo);
      gl.viewport(0, 0, j.to.w, j.to.h);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LESS);
      gl.depthMask(true);
      const all = b.still || forced || cfg.sync;
      do {
        const n = Math.min(j.step, j.n - j.at);
        i1("uFirst", j.at);
        for (const [level, bits, many] of [
          [0, 40, 1],
          [1, 16, j.branches],
          [2, 3, j.branches * j.twigs],
        ]) {
          i1("uLevel", level);
          f1("uBits", bits);
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 2 * bits + 2, n * many);
        }
        j.at += n;
      } while (all && j.at < j.n);
      gl.disable(gl.DEPTH_TEST);
      if (j.at >= j.n) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, j.to.fbo);
        gl.framebufferRenderbuffer(
          gl.FRAMEBUFFER,
          gl.DEPTH_ATTACHMENT,
          gl.RENDERBUFFER,
          null,
        );
        gl.deleteRenderbuffer(j.depth);
        drop(T.ice);
        T.ice = j.to;
        this.job = null;
        this.v = (this.v || 0) + 1;
        this.now = true;
      }
      return !!T.ice;
    }
    start(b) {
      if (this.job) {
        drop(this.job.to);
        gl.deleteRenderbuffer(this.job.depth);
        this.job = null;
      }
      const list = this.seeds(b),
        rows = Math.max(1, Math.ceil((list.length * 2) / SHEET)),
        data = new Float32Array(SHEET * 4 * rows),
        top = Math.max(...list.map((s) => s[3]), 20);
      list.forEach((s, i) => data.set(s, i * 8));
      table(this.table, data, rows);
      const S = Math.sqrt(b.P.scale),
        d1 = clamp(top * 0.036, 4.2, 10.5) * S,
        d2 = clamp(d1 * 0.46, 2.2, 4.4),
        k = Math.min(
          Math.min(window.devicePixelRatio || 1, 1.6),
          Math.sqrt(1.6e6 / (b.W * b.H)),
          4000 / b.W,
          4000 / b.H,
        ),
        w = Math.max(4, Math.round(b.W * k)),
        h = Math.max(4, Math.round(b.H * k)),
        to = target(w, h, "rgba"),
        depth = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
      gl.framebufferRenderbuffer(
        gl.FRAMEBUFFER,
        gl.DEPTH_ATTACHMENT,
        gl.RENDERBUFFER,
        depth,
      );
      gl.clearColor(gpu.float ? 2 : 1, 0, 0, 1);
      gl.clearDepth(1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      this.job = {
        to,
        depth,
        at: 0,
        n: list.length,
        step: 14,
        branches: 2 * Math.ceil(top / d1),
        twigs: 2 * Math.ceil((top * 0.44 * 1.25) / d2),
        gap: [d1, d2, top * 1.62, 1 / k],
      };
    }
    step(b, dt) {
      if (!use("frost-melt") || !use("frost-grow")) return false;
      const T = this.t,
        P = b.P,
        still = b.still,
        v = b.vit.ptr,
        r = (this.r = this.r || rng(b.id * 31 + 7)),
        real = Math.min(b.dt || 0, 0.1),
        [, , bb, bl] = b.bleed;
      b.plain = bare(b);
      if (!this.bake(b)) return false;
      const want = P.fill,
        gap = want - this.front;
      if (still || (!this.lit && paused && !forced)) this.front = want;
      else this.front += clamp(gap, -dt * 1.1, dt * (this.lit ? 0.34 : 0.3));
      this.lit = true;
      this.grows =
        !still && Math.abs(gap) > 0.004
          ? 1
          : lerp(this.grows || 0, 0, 1 - Math.exp(-real * 2));
      const w = Math.max(
          8,
          Math.round(b.W / clamp(Math.sqrt(b.W * b.H) / 190, 1.5, 5)),
        ),
        h = Math.max(8, Math.round((b.H * w) / b.W));
      if (!T.melt || T.melt.w !== w || T.melt.h !== h) {
        drop(T.melt);
        drop(T.next);
        T.melt = target(w, h, "rg");
        T.next = target(w, h, "rg");
      }
      this.sun = [
        bl +
          b.w *
            (0.5 +
              0.2 * Math.sin(b.t * 0.047 + 1) +
              (tilt.on && P.touch ? tilt.x * 0.35 : 0)),
        bb + b.h * (0.3 + 0.1 * Math.sin(b.t * 0.061)),
        Math.max(b.w * 0.3, b.h * 0.42, 40),
      ];
      if (!still && dt) {
        const on = v.power > 0.05 && P.touch > 0,
          size = clamp(Math.min(b.w, b.h) * 0.11, 13, 58);
        if (!on) this.was = null;
        // a tap breaks the ice, and it heals
        const hit = tapped(this, b),
          add = (x, y, power) => {
            this.cracks.unshift({
              x: bl + x * b.w,
              y: bb + (1 - y) * b.h,
              age: 0,
              power,
            });
            this.cracks.length = Math.min(this.cracks.length, 3);
          };
        if (hit) add(hit[0], hit[1], 1);
        for (const q of b.vit.flares)
          if (!this.seen.has(q)) {
            this.seen.add(q);
            add(q.x, q.y, clamp(q.power * 0.7, 0.4, 1.4));
          }
        this.cracks = this.cracks.filter((c) => (c.age += dt) < 6);
        // melted water gathers, hangs for a moment, and runs down in jerks
        this.wait -= dt;
        if (on && this.wait < 0 && this.drops.length < 12 && b.h > 70) {
          this.wait = 0.28 + 0.7 * r();
          const a = r() * 6.28;
          this.drops.push({
            x: v.x + Math.cos(a) * size * 0.7,
            y: v.y - Math.abs(Math.sin(a)) * size * 0.8,
            r: 1.7 + 2.3 * r(),
            v: 0,
            hold: 0.5 + 1.8 * r(),
            age: 0,
          });
        }
        for (const d of this.drops) {
          d.age += dt;
          d.hold -= dt;
          if (d.hold < 0) {
            d.v = lerp(d.v, 46 + 60 * r() * d.r, 1 - Math.exp(-dt * 5));
            if (r() < dt * 1.3) {
              d.hold = 0.1 + 0.5 * r();
            }
          } else d.v *= Math.exp(-dt * 9);
          d.y -= d.v * dt;
          d.x += Math.sin(d.y * 0.11 + d.r * 9) * d.v * dt * 0.1;
        }
        this.drops = this.drops.filter((d) => d.y > bb - 4 && d.age < 14);
        if (on || this.drops.length || this.warm > 0) {
          this.warm = on || this.drops.length ? 9 : this.warm - dt;
          use("frost-melt");
          b.uniforms(0);
          tex(4, "uPrev", T.melt.tex);
          const a = this.was || [v.x, v.y];
          f4("uStroke", a[0], a[1], v.x, v.y);
          f4(
            "uWarm",
            size * Math.sqrt(Math.max(P.touch, 0.2)),
            on ? 7.5 * Math.min(v.power, 1) : 0,
            real,
            0.13,
          );
          this.beads(b);
          into(T.next);
          [T.melt, T.next] = [T.next, T.melt];
          if (on) this.was = [v.x, v.y];
        }
      }
      const quiet =
        !P.speed &&
        !this.warm &&
        !this.cracks.length &&
        Math.abs(gap) < 0.001 &&
        !this.job &&
        P.spread > 0.98 &&
        b.palMix >= 1;
      if (quiet && !still && !(paused && !forced)) {
        const sig = [
          b.W,
          b.H,
          b.pw,
          b.ph,
          b.palText,
          b.radius,
          b.bleedText,
          b.plain,
          this.v,
          b.mask && b.mask.v,
          ...Object.values(P),
        ].join();
        if (sig === this.still) return false;
        this.still = sig;
      } else this.still = "";
      return true;
    }
    beads(b) {
      const d = new Float32Array(48);
      this.drops.forEach((q, i) =>
        d.set([q.x, q.y, q.r * Math.min(q.age * 3, 1), q.v], i * 4),
      );
      const u = at("uDrop[0]");
      if (u) gl.uniform4fv(u, d);
    }
    bind(b) {
      // the front is bent a little, so that half the fill covers about half of the window
      f1("uOwn", b.plain ? 0 : 1);
      f1("uFront", this.front * (0.35 + 0.65 * this.front));
      f1("uGrows", this.grows || 0);
      f3("uSun", ...this.sun);
      tex(4, "uIce", this.t.ice.tex);
      tex(5, "uMelt", this.t.melt.tex);
      this.beads(b);
      const c = new Float32Array(12);
      this.cracks.forEach((q, i) =>
        c.set(
          [
            q.x,
            q.y,
            q.age * 1500 + 8,
            q.power * Math.min(1, (6 - q.age) / 4.4),
          ],
          i * 4,
        ),
      );
      const u = at("uCrack[0]");
      if (u) gl.uniform4fv(u, c);
    }
    free() {
      for (const k in this.t) drop(this.t[k]);
      this.t = {};
      if (this.job && gl) {
        drop(this.job.to);
        gl.deleteRenderbuffer(this.job.depth);
        this.job = null;
      }
      if (this.table.tex && gl) gl.deleteTexture(this.table.tex);
      this.table = {};
    }
  }
  SIMS.frost = FrostSim;

  function plainWinter(b) {
    // without WebGL: one still picture of the same thing
    const c = b.canvas,
      x = b.ctx,
      P = b.P,
      W = b.W,
      H = b.H,
      [t, , , l] = b.bleed,
      w = b.w,
      h = b.h,
      what = b.name,
      key = [what, b.palText, W, H, b.from, P.fill, P.seed, P.heat].join();
    if (b.from === FROM.text) {
      c.style.opacity = "0";
      return;
    }
    if (key === b.drawn) return;
    b.drawn = key;
    c.width = Math.max(1, Math.round(W));
    c.height = Math.max(1, Math.round(H));
    const many = what === "fireworks" && hues(b.palText),
      r = rng(Math.floor(P.seed) + 5),
      own = bare(b),
      shades = new Map();
    const col = (i, a = 1, n = b.palText) => {
        let p = shades.get(n);
        if (!p) shades.set(n, (p = ramp(n)));
        return `rgba(${p[i * 4]},${p[i * 4 + 1]},${p[i * 4 + 2]},${a})`;
      },
      box = () => {
        x.beginPath();
        if (x.roundRect)
          x.roundRect(l, t, w, h, Math.min(b.radius, w / 2, h / 2));
        else x.rect(l, t, w, h);
      };
    x.save();
    box();
    x.clip();
    if (own) {
      const g = x.createLinearGradient(0, t, 0, t + h);
      g.addColorStop(0, col(what === "fireworks" ? 0 : 6));
      g.addColorStop(1, col(what === "fireworks" ? 4 : 34));
      x.fillStyle = g;
      x.fillRect(l, t, w, h);
    }
    if (what === "fireworks") {
      const size = Math.min(w, h);
      [
        [0.24, 0.3, 0.3],
        [0.72, 0.26, 0.24],
        [0.5, 0.52, 0.19],
      ].forEach(([u, v, s], k) => {
        const R = size * s * P.scale,
          n = many ? many[(k + 1) % many.length] : b.palText;
        x.lineWidth = Math.max(1, R * 0.014);
        x.lineCap = "round";
        for (let i = 0; i < 90; i++) {
          const a = r() * 6.283,
            q = Math.sqrt(r()),
            e = R * q,
            X = l + w * u,
            Y = t + h * v;
          x.strokeStyle = col(
            many ? (PALETTES[n] ? 170 : 255) : 120 + k * 45,
            0.35 + 0.65 * r(),
            n,
          );
          x.beginPath();
          x.moveTo(
            X + Math.cos(a) * e * 0.72,
            Y + Math.sin(a) * e * 0.72 + e * 0.02,
          );
          x.lineTo(X + Math.cos(a) * e, Y + Math.sin(a) * e + e * 0.09);
          x.stroke();
        }
      });
    } else if (what === "snow") {
      for (
        let i = 0, n = clamp(((w * h) / 420) * P.heat, 12, 1500);
        i < n;
        i++
      ) {
        x.fillStyle = col(200, 0.25 + 0.65 * r());
        x.beginPath();
        x.arc(l + r() * w, t + r() * h, 0.6 + 1.7 * Math.pow(r(), 3), 0, 7);
        x.fill();
      }
      if (h >= FLOOR && P.depth > 0) {
        x.fillStyle = col(232);
        x.beginPath();
        x.moveTo(l, t + h);
        for (let i = 0; i < w + 8; i += 8)
          x.lineTo(
            l + Math.min(i, w),
            t +
              h -
              clamp(h * 0.13, 10, 90) *
                P.depth *
                P.fill *
                (0.62 + 0.28 * wobble(i / (h * 0.4) + P.seed)),
          );
        x.lineTo(l + w, t + h);
        x.fill();
      }
    } else {
      const e = Math.min(w, h) * 0.34 * P.fill;
      for (let i = 0, n = clamp((w + h) / 5, 24, 420); i < n; i++) {
        const s = r() * 2 * (w + h),
          [X, Y, A] =
            s < w
              ? [s, 0, 1.571]
              : s < w + h
                ? [w, s - w, 3.1416]
                : s < 2 * w + h
                  ? [s - w - h, h, -1.571]
                  : [0, s - 2 * w - h, 0];
        let a = A + (r() - 0.5) * 1.3,
          px = l + X,
          py = t + Y;
        const L = e * (0.25 + r());
        x.strokeStyle = col(205, 0.3 + 0.4 * r());
        x.lineWidth = 1;
        x.beginPath();
        x.moveTo(px, py);
        for (let k = 0; k < 9; k++) {
          const q = L / 9;
          a += (r() - 0.5) * 0.14;
          px += Math.cos(a) * q;
          py += Math.sin(a) * q;
          x.lineTo(px, py);
          for (const d of [-1, 1]) {
            const z = L * 0.22 * (1 - k / 9);
            x.moveTo(px, py);
            x.lineTo(px + Math.cos(a + d) * z, py + Math.sin(a + d) * z);
            x.moveTo(px, py);
          }
        }
        x.stroke();
      }
    }
    x.restore();
    c.style.opacity = "1";
  }

  /* ───────────────────────── 7  Masks ───────────────────────── */
  // Children of a burning element can take part. The kit reads their shape from the DOM:
  //   .phlo-fuel   burns, or is written in stars or sparks, or made of snow or ice (red channel)        .phlo-break  stays calm behind it (green)
  //   .phlo-solid  fire, water or gas flows around it, it throws a shadow in smoke and fog, it stands out of gold, starlight and fireworks catch its edge, snow settles on it, and frost grows from it
  //   .phlo-etch   pressed or engraved into the surface, or lying under it        .phlo-float  drifts on water

  const ROLES = {
    fuel: "#f00",
    break: "#0f0",
    solid: "#00f",
    etch: "#00f",
    float: "#f00",
  };
  const ROLE_CSS = Object.keys(ROLES)
    .map((r) => ".phlo-" + r)
    .join();
  const SVG = "http://www.w3.org/2000/svg";
  const CLEAR = /^(transparent|rgba\(\d+, \d+, \d+, 0\))$/;

  class Mask {
    constructor(b) {
      this.b = b;
      this.items = [];
      this.sig = "";
      this.stale = true;
      this.v = 0;
      this.cv = document.createElement("canvas");
      this.cx = this.cv.getContext("2d");
      this.raw = null;
      this.soft = this.tmp = null;
    }
    collect() {
      // who takes part, and the outlines of their letters
      const host = this.b.host,
        old = new Map(this.items.map((i) => [i.el, i]));
      const own =
        this.b.from === FROM.text && !host.querySelector(".phlo-fuel")
          ? [host]
          : [];
      const me =
        this.b.def.metal && !own.length
          ? Object.keys(ROLES).find(
              (r) => r !== "break" && host.classList.contains("phlo-" + r),
            )
          : ""; // gold can also shape its own words
      if (me) own.push(host);
      this.items = [...own, ...host.querySelectorAll(ROLE_CSS)]
        .filter((el) => el === host || ownerOf(el) === host)
        .map((el) => {
          const role =
            el === host
              ? me || "fuel"
              : Object.keys(ROLES).find((r) =>
                  el.classList.contains("phlo-" + r),
                );
          const cs = getComputedStyle(el),
            prev = old.get(el);
          const boxed =
            el !== host &&
            (VOID.test(el.tagName) ||
              role === "break" ||
              el.classList.contains("phlo-box") ||
              !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(cs.backgroundColor) ||
              cs.backgroundImage !== "none" ||
              !el.textContent.trim());
          // a border without a background is a ring. Gold hides backgrounds, so the first look counts
          const line = parseFloat(cs.borderLeftWidth) || 0,
            hollow = prev
              ? prev.hollow
              : boxed &&
                  line > 0.5 &&
                  CLEAR.test(cs.backgroundColor) &&
                  (this.b.def.gas || this.b.def.metal)
                ? line
                : 0;
          return {
            el,
            role,
            hollow,
            art:
              /^(svg|img)$/i.test(el.tagName) && role !== "break"
                ? this.trace(el, prev)
                : null,
            swim: prev && prev.swim,
            radius: cornerOf(cs, el),
            glyphs: boxed ? null : this.letters(el),
            dx: 0,
            dy: 0,
            at: prev ? prev.at : null,
          };
        });
      this.stale = false;
      this.sig = "";
    }
    trace(el, prev) {
      // a logo takes part with its own shape
      if (prev && prev.art) return prev.art;
      const art = { img: el, ok: false },
        w = Math.ceil(el.clientWidth || el.getBoundingClientRect().width) || 64,
        h =
          Math.ceil(el.clientHeight || el.getBoundingClientRect().height) || 64;
      const done = () => {
        art.ok = true;
        this.sig = "";
        wake();
      };
      if (el.tagName === "IMG") {
        if (el.complete && el.naturalWidth) art.ok = true;
        else el.addEventListener("load", done, { once: true });
        return art;
      }
      const c = el.cloneNode(true),
        from = [el, ...el.querySelectorAll("*")],
        to = [c, ...c.querySelectorAll("*")];
      from.forEach((n, i) => {
        const s = getComputedStyle(n);
        for (const p of [
          "fill",
          "stroke",
          "stroke-width",
          "stroke-linecap",
          "stroke-linejoin",
          "fill-rule",
          "display",
        ])
          to[i].style.setProperty(p, s.getPropertyValue(p));
      });
      for (const u of c.querySelectorAll("use")) {
        // an icon from a sprite sheet brings its symbol along
        const id = (
            u.getAttribute("href") ||
            u.getAttribute("xlink:href") ||
            ""
          ).slice(1),
          s =
            id &&
            !c.querySelector("#" + CSS.escape(id)) &&
            document.getElementById(id);
        if (s)
          c.appendChild(document.createElementNS(SVG, "defs")).append(
            s.cloneNode(true),
          );
      }
      c.setAttribute("xmlns", SVG);
      c.setAttribute("width", w * 3);
      c.setAttribute("height", h * 3);
      c.removeAttribute("class");
      c.style.opacity = "1";
      art.img = new Image();
      art.img.onload = done;
      art.img.src =
        "data:image/svg+xml," +
        encodeURIComponent(new XMLSerializer().serializeToString(c));
      return art;
    }
    letters(el) {
      const out = [],
        o = el.getBoundingClientRect(),
        k = el.offsetWidth && o.width ? el.offsetWidth / o.width : 1,
        range = document.createRange(),
        cx = this.cx;
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let node; (node = walk.nextNode()); ) {
        if (!node.data.trim()) continue;
        const cs = getComputedStyle(node.parentElement);
        const font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        cx.font = font;
        if ("fontStretch" in cx)
          try {
            cx.fontStretch = stretchName(cs.fontStretch);
          } catch (e) {
            /* older browsers */
          }
        const m = cx.measureText("H"),
          up = m.fontBoundingBoxAscent || parseFloat(cs.fontSize) * 0.8,
          dn = m.fontBoundingBoxDescent || parseFloat(cs.fontSize) * 0.2;
        const upper = cs.textTransform === "uppercase",
          lower = cs.textTransform === "lowercase";
        let i = 0;
        for (const ch of node.data) {
          range.setStart(node, i);
          range.setEnd(node, (i += ch.length));
          if (!ch.trim()) continue;
          const r = range.getClientRects()[0];
          if (!r || !r.width) continue;
          out.push({
            ch: upper ? ch.toUpperCase() : lower ? ch.toLowerCase() : ch,
            font,
            stretch: cs.fontStretch,
            x: (r.left - o.left) * k,
            y: (r.top - o.top) * k + (r.height * k - up - dn) / 2 + up,
          });
        }
      }
      return out;
    }
    update(rect, dt) {
      // redraw only when something moved
      if (this.stale) this.collect();
      const b = this.b,
        kx = b.w / (rect.width || 1),
        ky = b.h / (rect.height || 1);
      let sig = b.W + "," + b.H;
      for (const it of this.items) {
        const r = it.el.getBoundingClientRect(),
          x = (r.left - rect.left) * kx + b.bleed[3],
          y = (r.top - rect.top) * ky + b.bleed[0];
        it.dx = it.at && dt ? x - it.at[0] : 0;
        it.dy = it.at && dt ? y - it.at[1] : 0;
        it.at = [x, y, r.width * kx, r.height * ky];
        sig += "|" + it.at.map((v) => v.toFixed(1));
      }
      if (sig === this.sig) return;
      this.sig = sig;
      this.v++;
      const fine = this.items.some(
        (i) => i.role === "etch" || i.role === "fuel" || i.role === "solid",
      ); // only drawn shapes need sharp edges
      const k = !fine
          ? Math.min(0.5, 1024 / Math.max(b.W, b.H))
          : b.def.gas ||
              (b.def.sim === "sky" && !(b.def.deep && b.from === FROM.text))
            ? Math.min(1, 1024 / Math.max(b.W, b.H))
            : Math.min(
                b.def.metal ? 2 : window.devicePixelRatio || 1,
                2,
                2048 / Math.max(b.W, b.H),
              ),
        cv = this.cv,
        cx = this.cx;
      const w = Math.max(1, Math.round(b.W * k)),
        h = Math.max(1, Math.round(b.H * k));
      if (cv.width !== w || cv.height !== h) {
        cv.width = w;
        cv.height = h;
      }
      cx.setTransform(1, 0, 0, 1, 0, 0);
      cx.globalCompositeOperation = "source-over";
      cx.fillStyle = "#000";
      cx.fillRect(0, 0, w, h);
      cx.setTransform(w / b.W, 0, 0, h / b.H, 0, 0);
      cx.globalCompositeOperation = "lighter";
      let big = 0;
      for (const it of this.items) {
        cx.fillStyle =
          it.role === "solid" && (b.name === "water" || b.def.metal)
            ? "#f00"
            : it.role === "float" && b.def.gas
              ? "#00f"
              : ROLES[it.role];
        const [x, y, iw, ih] = it.at;
        if (it.art) {
          if (it.art.ok)
            it.el.classList.toggle(
              "phlo-shaped",
              this.stamp(cx, it.art.img, cx.fillStyle, x, y, iw, ih, w / b.W),
            );
          continue;
        }
        if (it.glyphs)
          for (const g of it.glyphs) {
            if (cx.font !== g.font) cx.font = g.font;
            if ("fontStretch" in cx)
              try {
                cx.fontStretch = stretchName(g.stretch);
              } catch (e) {
                /* older browsers */
              }
            big = Math.max(
              big,
              parseFloat(/([\d.]+)px/.exec(g.font)?.[1]) || 0,
            );
            cx.fillText(g.ch, x + g.x, y + g.y);
          }
        else {
          cx.beginPath();
          const pad = it.role === "break" ? 5 : 0,
            r = Math.min(it.radius + pad, iw / 2 + pad, ih / 2 + pad);
          if (cx.roundRect)
            cx.roundRect(
              x - pad,
              y - pad,
              iw + 2 * pad,
              ih + 2 * pad,
              Math.max(r, 0),
            );
          else cx.rect(x - pad, y - pad, iw + 2 * pad, ih + 2 * pad);
          const q = it.hollow;
          if (q && cx.roundRect && iw > 2 * q && ih > 2 * q)
            cx.roundRect(
              x + q,
              y + q,
              iw - 2 * q,
              ih - 2 * q,
              Math.max(Math.min(it.radius, iw / 2, ih / 2) - q, 0),
            );
          cx.fill("evenodd");
        }
      }
      this.big = big;
      this.raw = this.raw || gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.raw);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, cv);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      filter(gl.LINEAR);
      // a blurred copy: wide for firebreaks, and in proportion to the type size for etched letters
      const sw = Math.max(1, Math.round(b.W / 2)),
        sh = Math.max(1, Math.round(b.H / 2));
      if (!this.soft || this.soft.w !== sw || this.soft.h !== sh) {
        drop(this.soft);
        drop(this.tmp);
        this.soft = target(sw, sh, "rgba");
        this.tmp = target(sw, sh, "rgba");
      }
      if (use("blur")) {
        f3(
          "uSigma",
          b.name === "water" ? 3.6 : 2,
          7,
          b.def.metal ? 4.5 : clamp(big * 0.022, 0.9, 5),
        );
        for (let i = 0; i < 2; i++) {
          f2("uStep", 1 / sw, 0);
          tex(0, "uPrev", i ? this.soft.tex : this.raw);
          into(this.tmp);
          f2("uStep", 0, 1 / sh);
          tex(0, "uPrev", this.tmp.tex);
          into(this.soft);
        }
      }
    }
    stamp(cx, img, color, x, y, w, h, k) {
      // the outline of a picture, in one colour
      const t = this.ink || (this.ink = document.createElement("canvas")),
        c = t.getContext("2d");
      t.width = Math.max(1, Math.round(w * k));
      t.height = Math.max(1, Math.round(h * k));
      c.drawImage(img, 0, 0, t.width, t.height);
      c.globalCompositeOperation = "source-in";
      c.fillStyle = color;
      c.fillRect(0, 0, t.width, t.height);
      const id = img.currentSrc || img.src,
        seen = this.mine || (this.mine = new Set());
      if (!seen.has(id))
        try {
          c.getImageData(0, 0, 1, 1);
          seen.add(id);
        } catch (e) {
          this.ink = null;
          return false;
        } // a picture from another site cannot be read, so it stays as it is
      cx.drawImage(t, x, y, w, h);
      return true;
    }
    free() {
      if (gl) {
        gl.deleteTexture(this.raw);
        drop(this.soft);
        drop(this.tmp);
      }
      this.raw = this.soft = this.tmp = null;
      this.sig = "";
    }
  }
  function ownerOf(el) {
    let p = el.parentElement;
    while (p && !p.classList.contains("phlo-on")) p = p.parentElement;
    return p;
  }
  function cornerOf(cs, el) {
    // corner radius in px, also when it was given in percent
    const r = cs.borderTopLeftRadius,
      w = el.offsetWidth || 0,
      h = el.offsetHeight || 0;
    return Math.min(
      (parseFloat(r) || 0) * (/%/.test(r) ? Math.min(w, h) / 100 : 1),
      w / 2 || 1e4,
      h / 2 || 1e4,
    );
  }
  function stretchName(v) {
    // canvas wants a keyword where CSS reports a percentage
    const p = parseFloat(v);
    return isNaN(p)
      ? v
      : p <= 56
        ? "ultra-condensed"
        : p <= 68
          ? "extra-condensed"
          : p <= 81
            ? "condensed"
            : p <= 93
              ? "semi-condensed"
              : p <= 106
                ? "normal"
                : p <= 118
                  ? "semi-expanded"
                  : p <= 137
                    ? "expanded"
                    : p <= 175
                      ? "extra-expanded"
                      : "ultra-expanded";
  }

  /* ───────────────────────── 8  Vitals ───────────────────────── */
  // What makes an element look alive rather than looped: a slow breath, hotspots that
  // swell, drift and die somewhere else, now and then a flare, and warmth where it is touched.

  const pointer = { x: -1e4, y: -1e4, speed: 0, when: -1e9, down: false };
  const point = (e, down) => {
    const now = performance.now(),
      dt = Math.max(now - pointer.when, 8);
    if (now - pointer.when < 300)
      pointer.speed = lerp(
        pointer.speed,
        Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) / dt,
        0.4,
      );
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.when = now;
    pointer.type = e.pointerType;
    if (down !== undefined) pointer.down = down;
  };
  addEventListener("pointermove", (e) => point(e), {
    passive: true,
    capture: true,
  });
  addEventListener("pointerdown", (e) => point(e, true), {
    passive: true,
    capture: true,
  });
  for (const n of ["pointerup", "pointercancel"])
    addEventListener(
      n,
      (e) => {
        point(e, false);
        if (e.pointerType !== "mouse") pointer.when = -1e9;
      },
      { passive: true, capture: true },
    );
  addEventListener(
    "click",
    (e) => {
      pointer.tap = {
        x: e.clientX,
        y: e.clientY,
        on: e.target,
        keys: !e.detail,
      };
      wake();
    },
    { passive: true, capture: true },
  );
  document.documentElement.addEventListener("pointerleave", () => {
    pointer.when = -1e9;
  });

  class Vitals {
    constructor(seed) {
      this.r = rng(seed + 7);
      this.breath = 1;
      this.t = this.r() * 60;
      this.spots = [0.1, 0.43, 0.76].map((a) => ({
        age: a,
        life: 1,
        x: 0,
        y: 0,
        r: 1,
        amp: 0,
        dx: 0,
        dy: 0,
        fresh: true,
      }));
      this.ptr = { x: 0, y: 0, power: 0 };
      this.flares = [];
    }
    step(b, dt, rect) {
      const t = (this.t += dt),
        r = this.r,
        big = clamp(
          Math.min(Math.max(b.w, b.h) * 0.3, Math.min(b.w, b.h) * 1.1),
          26,
          420,
        );
      this.breath =
        1 +
        0.085 * Math.sin(t * 0.61) +
        0.06 * Math.sin(t * 1.13 + 2) +
        0.035 * Math.sin(t * 2.39 + 4);
      for (const s of this.spots) {
        s.age += dt / s.life;
        if (s.age >= 1 || s.fresh) {
          s.age = s.fresh ? s.age : 0;
          s.fresh = false;
          s.life = 6 + 3.5 * r();
          s.x = b.bleed[3] + b.w * (0.06 + 0.88 * r());
          s.y = b.bleed[2] + b.h * (0.1 + 0.8 * r());
          s.r = big * (0.55 + 0.6 * r());
          s.amp = r() < 0.22 ? 1.5 : 0.75 + 0.35 * r();
          const a = r() * 6.283;
          s.dx = Math.cos(a) * big * 0.07;
          s.dy = Math.sin(a) * big * 0.05;
        }
        s.x += s.dx * dt;
        s.y += s.dy * dt;
        s.now = s.amp * Math.pow(Math.sin(Math.PI * s.age), 1.4);
      }
      const p = this.ptr,
        now = performance.now();
      let want = 0;
      if (
        rect &&
        b.P.touch > 0 &&
        now - pointer.when < (pointer.down ? 1e9 : 1400)
      ) {
        const x = ((pointer.x - rect.left) / (rect.width || 1)) * b.w,
          y = ((rect.bottom - pointer.y) / (rect.height || 1)) * b.h,
          m = 24;
        if (x > -m && y > -m && x < b.w + m && y < b.h + m) {
          const nx = x + b.bleed[3],
            ny = y + b.bleed[2],
            k = p.power < 0.05 ? 1 : 1 - Math.exp(-dt * 16);
          p.x = lerp(p.x, nx, k);
          p.y = lerp(p.y, ny, k);
          want =
            clamp(
              0.55 + pointer.speed * 0.5 + (pointer.down ? 0.35 : 0),
              0,
              1.25,
            ) * b.P.touch;
        }
      }
      p.power +=
        (want - p.power) * (1 - Math.exp(-dt * (want > p.power ? 9 : 1.7)));
      if (p.power < 0.003) p.power = 0;
      p.r = big * 0.52;
      // flares started from script
      this.flare = null;
      this.flares = this.flares.filter((f) => (f.age += dt) < f.life);
      for (const f of this.flares)
        if (!this.flare || f.power > this.flare.power) this.flare = f;
    }
  }

  /* ───────────────────────── 9  Burner ───────────────────────── */

  const burners = new Map(); // element to Burner
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  let quality = 1,
    paused = false,
    forced = false;

  class Burner {
    constructor(host, byScript) {
      this.host = host;
      this.byScript = byScript;
      this.void = VOID.test(host.tagName);
      this.cs = getComputedStyle(host);
      this.P = {};
      this.name = "none";
      this.seen = false;
      this.w = this.h = 0;
      this.bleed = [0, 0, 0, 0];
      this.bleedKey = this.bleedText = null;
      this.palText = null;
      this.palA = this.palB = null;
      this.palMix = 0;
      this.id = Burner.count = (Burner.count || 0) + 1;
      this.t = 20 + rng(this.id)() * 200;
      host.classList.add(this.void ? "phlo-on-void" : "phlo-on");
      seen.observe(host);
      sized.observe(host);
    }

    leaf() {
      const c = document.createElement("canvas");
      c.setAttribute("aria-hidden", "true");
      c.className = "phlo-canvas";
      c.style.cssText =
        "position:absolute;margin:0;padding:0;border:0;max-width:none;max-height:none;min-width:0;min-height:0;display:block;pointer-events:none;opacity:0;transition:opacity .45s;";
      return c;
    }
    light() {
      // called the first time there is something to show
      this.canvas = this.leaf();
      this.ctx = this.canvas.getContext("2d");
      this.top = null;
      this.layer = "";
      this.vit = new Vitals(this.P.seed || this.id);
      this.mask = null;
      this.sim = null;
      this.simName = null;
      this.drawn = "";
    }

    seat() {
      // behind the content, in front of it, or part on either side
      const h = this.host,
        c = this.canvas,
        front = this.layer === "front",
        over = "2147483647";
      if (this.void) {
        if (front) {
          this.unback();
          h.after(c);
        } else {
          h.before(c);
          this.back();
        }
      } else {
        h.append(c);
        c.style.zIndex = front ? over : "-1";
      }
      c.classList.toggle("phlo-front", front);
      if (this.top) this.top.remove();
      this.top = null;
      if (this.layer === "both") {
        this.top = this.leaf();
        this.topCtx = this.top.getContext("2d");
        this.top.style.zIndex = over;
        this.top.style.opacity = c.style.opacity;
        h.append(this.top);
      }
      this.placed = this.drawn = "";
    }

    back() {
      // an <input> cannot hold children, so its background moves to a layer below the canvas
      const cs = this.cs,
        plain =
          /^(transparent|rgba\(0, 0, 0, 0\))$/.test(cs.backgroundColor) &&
          cs.backgroundImage === "none";
      if (plain || this.under) return;
      const u = (this.under = document.createElement("span"));
      u.className = "phlo-canvas";
      u.setAttribute("aria-hidden", "true");
      u.style.cssText = `position:absolute;pointer-events:none;background:${cs.background};border-radius:${cs.borderRadius}`;
      this.canvas.before(u);
      this.hadBg = this.host.style.getPropertyValue("background");
      this.host.style.setProperty("background", "transparent", "important");
    }
    unback() {
      if (!this.under) return;
      this.under.remove();
      this.under = null;
      this.host.style.removeProperty("background");
      if (this.hadBg) this.host.style.background = this.hadBg;
    }

    read(dt) {
      // the element's CSS is the only source of truth
      const cs = this.cs,
        get = (n) => cs.getPropertyValue("--phlo" + n).trim();
      let name = get("").replace(/^["']|["']$/g, "");
      if (name === "inferno" && gl && !gpu.float) name = "fire"; // the fluid solver needs signed numbers
      if (!EFFECTS[name]) name = "none";
      if (name === "none") {
        if (this.name !== "none") this.douse();
        return false;
      }
      const w = this.host.offsetWidth || this.w,
        h = this.host.offsetHeight || this.h;
      if (w < 2 || h < 2) return false;
      this.w = w;
      this.h = h;
      for (const k in NUMS) {
        const d = NUMS[k],
          v = parseFloat(get("-" + k));
        this.P[k] = v === v ? clamp(v, d[1], d[2]) : d[0];
      }
      this.finish = FINISH[get("-finish")] ?? 0;
      if (!this.canvas) this.light();
      const def = (this.def = EFFECTS[name]);
      let layer = get("-layer");
      if (!/^(front|back|both)$/.test(layer))
        layer =
          (def.gas || def.both || def.over) && PICTURE.test(this.host.tagName)
            ? "front"
            : def.both
              ? "both"
              : "back";
      if (layer === "both" && ((!def.gas && !def.both) || this.void))
        layer = def.gas ? "front" : "back";
      if (layer !== this.layer) {
        this.layer = layer;
        this.seat();
      }
      if (name !== this.name) {
        if (this.void && layer !== "front") this.back();
        this.placed = "";
        this.tag(name);
        if (this.mask) this.mask.sig = "";
        this.name = name;
        this.palText = null;
        this.drawn = "";
      }

      const from = get("-from");
      const f = from in FROM ? FROM[from] : (FROM[def.from] ?? 6);
      if (f !== this.from) {
        this.from = f;
        this.host.classList.toggle("phlo-by-text", f === FROM.text);
        if (this.mask) this.mask.stale = true;
        else this.look = 0;
      }
      this.dir =
        f === 1 ? [0, -1] : f === 2 ? [1, 0] : f === 3 ? [-1, 0] : [0, 1];

      // vw, vh and em follow the window and the element's text size, so a
      // change in either means measuring again.
      const bleed = get("-bleed") || "0",
        bleedKey = [bleed, innerWidth, innerHeight, cs.fontSize].join();
      if (bleedKey !== this.bleedKey) {
        this.bleedKey = bleedKey;
        // Custom properties come back unresolved, so clamp()/calc()/vw
        // must be measured, not split apart by whitespace. Split only
        // outside parentheses, then measure each length on a probe.
        const parts = [];
        let depth = 0,
          cur = "";
        for (const ch of bleed) {
          if (ch === "(") depth++;
          else if (ch === ")") depth--;
          if (/\s/.test(ch) && depth === 0) {
            if (cur) parts.push(cur);
            cur = "";
          } else cur += ch;
        }
        if (cur) parts.push(cur);
        const v = parts.map((x) => {
          if (/^-?\d*\.?\d+(px)?$/.test(x)) return Math.max(0, parseFloat(x));
          const probe = document.createElement("div");
          probe.style.cssText = `all:initial;position:absolute;visibility:hidden;font-size:${cs.fontSize};width:${x}`;
          document.body.appendChild(probe);
          const px = probe.offsetWidth;
          probe.remove();
          return Math.max(0, px);
        });
        this.bleed = [v[0], v[1] ?? v[0], v[2] ?? v[0], v[3] ?? v[1] ?? v[0]]; // top right bottom left
        this.bleedText = this.bleed.join(); // still pictures are drawn again only if the pixels changed
      }
      this.W = w + this.bleed[1] + this.bleed[3];
      this.H = h + this.bleed[0] + this.bleed[2];
      this.radius = cornerOf(cs, this.host);

      let pal = get("-palette").replace(/^["']|["']$/g, "");
      if (!pal || pal === "auto") pal = def.palette;
      if (pal !== this.palText) {
        // cross-fade between palettes
        this.palText = pal;
        if (this.palA && this.palMix < 0.5) this.palMix = 0;
        else if (this.palB) this.palA = this.palB;
        this.palB = pal;
        this.palA = this.palA || pal;
        this.palMix = this.palA === pal ? 1 : 0;
      }
      if (this.palMix < 1) {
        this.palMix = Math.min(
          1,
          this.palMix + dt * 2.6 + (this.still || (paused && !forced) ? 1 : 0),
        );
        if (this.palMix >= 1) this.palA = this.palB;
      }
      this.place();
      return true;
    }

    tag(name) {
      // lets CSS know which effect is running: phlo-now-water
      const c = this.host.classList;
      if (this.name !== "none") c.remove("phlo-now-" + this.name);
      if (name !== "none") c.add("phlo-now-" + name);
      this.moor();
    }

    moor() {
      // children that floated about go back to their places
      if (this.mask)
        for (const i of this.mask.items)
          if (i.swim) {
            i.swim = null;
            for (const p of ["translate", "rotate", "scale"])
              i.el.style.removeProperty(p);
          }
    }

    place() {
      const h = this.host,
        [t, r, b, l] = this.bleed,
        P = this.P;
      const bw = h.offsetWidth - h.clientWidth,
        bh = h.offsetHeight - h.clientHeight;
      const key = [
        t,
        r,
        b,
        l,
        h.clientLeft,
        h.clientTop,
        bw,
        bh,
        this.void ? [h.offsetLeft, h.offsetTop, this.w, this.h] : 0,
        P.pixel > 1,
      ].join();
      if (key === this.placed) return;
      this.placed = key;
      for (const { style: s } of this.top
        ? [this.canvas, this.top]
        : [this.canvas]) {
        if (this.void) {
          s.left = h.offsetLeft - l + "px";
          s.top = h.offsetTop - t + "px";
          s.width = this.W + "px";
          s.height = this.H + "px";
          if (this.under)
            Object.assign(this.under.style, {
              left: h.offsetLeft + "px",
              top: h.offsetTop + "px",
              width: this.w + "px",
              height: this.h + "px",
            });
        } else {
          s.left = -(h.clientLeft + l) + "px";
          s.top = -(h.clientTop + t) + "px";
          s.width = `calc(100% + ${bw + l + r}px)`;
          s.height = `calc(100% + ${bh + t + b}px)`;
        }
        s.borderRadius =
          t + r + b + l ? "0" : this.void ? this.cs.borderRadius : "inherit";
        s.imageRendering = P.pixel > 1 ? "pixelated" : "auto";
      }
    }

    size() {
      // rendered size of this element
      const P = this.P,
        etched =
          this.mask &&
          !this.def.gas &&
          this.mask.items.some((i) => i.role === "etch" || i.role === "solid");
      const dpr = Math.min(window.devicePixelRatio || 1, cfg.maxDpr);
      let q = lerp(1, quality, clamp((this.W * this.H) / 170000, 0.15, 1)); // small elements keep their detail: they cost little
      if (this.def.metal)
        q =
          this.rest || this.still || paused
            ? Math.max(q, 1)
            : Math.max(q, 0.55); // gold is only drawn once when nothing moves, so it can be sharp
      let d =
        P.pixel > 1
          ? 1 / P.pixel
          : dpr * (etched ? 1 : this.def.res) * q * P.resolution;
      d = Math.min(
        d,
        Math.sqrt(cfg.maxPixels / (this.W * this.H)),
        4000 / this.W,
        4000 / this.H,
      );
      this.pw = Math.max(1, Math.round(this.W * d));
      this.ph = Math.max(1, Math.round(this.H * d));
    }

    prepare(dt) {
      // everything before drawing: time, touch, masks, simulation
      const still = (this.still = calm.matches),
        hold = still || (paused && !forced);
      if (hold) dt = 0;
      this.dt = dt;
      const P = this.P,
        wantsMask =
          this.from === FROM.text ||
          ((this.look = (this.look || 0) - 1) < 0 &&
            ((this.look = 90),
            (this.roles =
              !!this.host.querySelector(ROLE_CSS) ||
              (!!this.def.metal && this.host.matches(ROLE_CSS))),
            this.roles)) ||
          this.roles;
      const needRect =
        wantsMask ||
        this.def.metal ||
        (!hold && performance.now() - pointer.when < 1600) ||
        this.vit.ptr.power > 0;
      const rect = (this.rect = needRect
        ? this.host.getBoundingClientRect()
        : null);
      if (still) this.t = 42 + (P.seed % 97);
      else if (!hold) {
        this.t += dt * P.speed;
        if (this.t > 9000) this.t -= 8000;
        this.vit.step(this, dt, rect);
      }
      if (wantsMask) {
        this.mask = this.mask || new Mask(this);
        this.mask.update(rect, dt);
      } else if (this.mask) {
        this.mask.free();
        this.mask = null;
      }
      this.size();
      if (hold) {
        // draw once, then only when something about the element changes
        const sig = [
          this.name,
          this.layer,
          this.pw,
          this.ph,
          this.palText,
          this.finish,
          this.from,
          this.radius,
          this.bleedText,
          this.mask && this.mask.v,
          this.def.metal && this.cs.borderLeftStyle + this.host.clientLeft,
          ...Object.values(P),
        ].join();
        if (sig === this.drawn) return false;
        this.nextDrawn = sig;
      }
      if ((this.def.gas || this.def.metal) && !gpu.float) {
        this.fallback();
        return false;
      } // the fluid solver needs signed numbers
      const sim = this.def.sim;
      if (sim !== this.simName) {
        if (this.sim) this.sim.free();
        this.sim = sim ? new SIMS[sim]() : null;
        this.simName = sim;
      }
      if (this.sim) {
        if (still) this.sim.warm = true;
        if (!this.sim.step(this, dt * Math.min(P.speed, 3))) {
          if (hold && this.def.metal && this.lit) {
            this.drawn = this.nextDrawn;
            this.nextDrawn = "";
          }
          return false;
        }
      }
      return !!use(this.def.same || this.name);
    }

    uniforms(t) {
      // the inputs every shader shares
      const P = this.P,
        v = this.vit,
        still = this.still;
      f2("uSize", this.W, this.H);
      f4("uBox", this.bleed[3], this.bleed[2], this.w, this.h);
      f1("uPx", this.W / this.pw);
      f1("uRadius", this.radius);
      f1("uT", t);
      f1("uHeat", P.heat);
      f1("uScale", P.scale);
      f1("uSpread", P.spread);
      f1("uGlass", P.glass);
      f1("uFill", P.fill);
      f1("uCalm", P.calm);
      f1("uSeed", P.seed);
      f1("uColors", P.colors);
      f1("uSparks", P.sparks);
      f1("uPixel", P.pixel);
      f1("uBreath", still ? 1 : v.breath);
      i1("uFrom", this.from);
      const l = at("uHot[0]");
      if (l) {
        const a = Burner.hot || (Burner.hot = new Float32Array(16));
        v.spots.forEach((s, i) => {
          a[i * 4] = s.x;
          a[i * 4 + 1] = s.y;
          a[i * 4 + 2] = s.r;
          a[i * 4 + 3] = still ? 0.6 : s.now || 0;
        });
        const f = v.flare,
          k = f
            ? Math.sin(Math.PI * Math.pow(f.age / f.life, 0.45)) * f.power
            : 0;
        a[12] = f ? f.x * this.w + this.bleed[3] : 0;
        a[13] = f ? (1 - f.y) * this.h + this.bleed[2] : 0;
        a[14] = f ? f.r : 1;
        a[15] = k;
        gl.uniform4fv(l, a);
      }
      f4("uPtr", v.ptr.x, v.ptr.y, v.ptr.r || 1, v.ptr.power);
      tex(0, "uPal", gpu.pal);
      f3("uRow", rowFor(this.palA), rowFor(this.palB), this.palMix);
      const m = this.mask && this.mask.raw && this.mask.soft;
      tex(1, "uMask", m ? this.mask.raw : gpu.none);
      tex(2, "uSoft", m ? this.mask.soft.tex : gpu.none);
      f1("uHasMask", m ? 1 : 0);
    }

    draw(x, y, i) {
      // i: 1 for the canvas in front, when there are two
      const layer = this.top ? i + 1 : 0;
      use(this.def.same || this.name);
      this.uniforms(this.t);
      f1("uLayer", layer);
      if (this.sim) this.sim.bind(this);
      into(null, x, y, this.pw, this.ph);
      if (this.sim && this.sim.over) this.sim.over(this, x, y, layer);
    }

    show(x, y, sheetH, i) {
      // copy from the shared canvas to this element's own
      const c = i ? this.top : this.canvas,
        ctx = i ? this.topCtx : this.ctx,
        w = this.pw,
        h = this.ph;
      if (c.width !== w || c.height !== h) {
        c.width = w;
        c.height = h;
      }
      ctx.globalCompositeOperation = "copy";
      ctx.drawImage(gpu.canvas, x, sheetH - y - h, w, h, 0, 0, w, h);
      if (i) c.style.opacity = "1";
      if (this.nextDrawn) {
        this.drawn = this.nextDrawn;
        this.nextDrawn = "";
      }
      if (!this.lit) {
        this.lit = true;
        c.style.opacity = "1";
        this.host.classList.add("phlo-live");
      }
    }

    fallback() {
      // no WebGL: a still picture in the right colours
      if (this.def.sim === "sky") return plainSky(this);
      if (/^(show|snow|frost)$/.test(this.def.sim)) return plainWinter(this);
      const c = this.canvas,
        x = this.ctx,
        w = this.w,
        h = this.h,
        f = this.from,
        fill = clamp(this.P.fill, 0, 1),
        sea = this.name === "water",
        tide = sea && fill < 0.999,
        gas = this.def.gas,
        metal = this.def.metal;
      if (((gas || metal) && f === 7) || (gas && this.layer === "front")) {
        c.style.opacity = "0";
        return;
      } // never cover content that nobody could wipe clear, and leave gold letters in their own colour
      const key = [this.name, this.palText, this.W, this.H, f, fill].join();
      if (key === this.drawn) return;
      this.drawn = key;
      c.width = Math.max(1, Math.round(this.W / 2));
      c.height = Math.max(1, Math.round(this.H / 2));
      x.scale(0.5, 0.5);
      x.translate(this.bleed[3], this.bleed[0]);
      const p = ramp(this.palText),
        col = (i, a = 1) =>
          `rgba(${p[i * 4]},${p[i * 4 + 1]},${p[i * 4 + 2]},${a})`,
        reach = tide || (gas === 2 && f < 6) ? fill : 1;
      const g = x.createLinearGradient(
        ...(metal
          ? [0, 0, Math.min(w, h) * 0.35, h]
          : f === 1
            ? [0, 0, 0, h]
            : f === 2 || (tide && f > 3)
              ? [0, 0, w, 0]
              : f === 3
                ? [w, 0, 0, 0]
                : [0, h, 0, 0]),
      );
      const stops = metal
        ? [
            [0, 178],
            [0.22, 208],
            [0.4, 160],
            [0.52, 128],
            [0.62, 172],
            [1, 112],
          ]
        : gas === 2
          ? f === 6
            ? [
                [0, 90, 0.8],
                [1, 150, 0.8],
              ]
            : [
                [0, 80, 0.9],
                [0.6, 120, 0.7],
                [1, 170, 0],
              ]
          : gas
            ? [
                [0, 120, 0.8],
                [0.4, 150, 0.4],
                [1, 190, 0],
              ]
            : tide
              ? [
                  [0, 45],
                  [0.6, 100],
                  [0.93, 160],
                  [0.96, 222],
                  [1, 222],
                ]
              : sea
                ? [
                    [0, 45],
                    [1, 160],
                  ]
                : [
                    [0, 200],
                    [0.35, 130],
                    [0.75, 60],
                    [1, 10],
                  ];
      for (const [at, i, a] of stops) g.addColorStop(at * reach, col(i, a));
      x.beginPath();
      if (x.roundRect)
        x.roundRect(0, 0, w, h, Math.min(this.radius, w / 2, h / 2));
      else x.rect(0, 0, w, h);
      x.clip();
      x.fillStyle = g;
      if (!tide) x.fillRect(0, 0, gas === 2 ? w : w * fill, h);
      else if (f < 2) x.fillRect(0, f ? 0 : h * (1 - fill), w, h * fill);
      else x.fillRect(f === 3 ? w * (1 - fill) : 0, 0, w * fill, h);
      c.style.opacity = "1";
    }

    forget() {
      this.sim = null;
      this.simName = null;
      this.drawn = "";
      if (this.mask) {
        this.mask.raw = this.mask.soft = this.mask.tmp = null;
        this.mask.sig = "";
      }
    }

    douse() {
      // --phlo went back to none
      this.tag("none");
      this.name = "none";
      this.host.classList.remove("phlo-live");
      this.lit = false;
      if (this.canvas) this.canvas.style.opacity = "0";
      if (this.top) this.top.style.opacity = "0";
      this.unback();
      if (this.sim) {
        this.sim.free();
        this.sim = null;
        this.simName = null;
      }
    }

    destroy() {
      seen.unobserve(this.host);
      sized.unobserve(this.host);
      burners.delete(this.host);
      this.tag("none");
      if (this.sim) this.sim.free();
      if (this.mask) this.mask.free();
      if (this.canvas) this.canvas.remove();
      if (this.top) this.top.remove();
      this.unback();
      this.host.classList.remove(
        "phlo-on",
        "phlo-on-void",
        "phlo-live",
        "phlo-by-text",
      );
    }
  }

  /* ───────────────────────── 10  Loop ───────────────────────── */

  const seen = new IntersectionObserver(
    (list) => {
      for (const e of list) {
        const b = burners.get(e.target);
        if (b) b.seen = e.isIntersecting;
      }
      wake();
    },
    { rootMargin: "48px" },
  );
  const sized = new ResizeObserver((list) => {
    for (const e of list) {
      const b = burners.get(e.target);
      if (b) {
        b.w = e.target.offsetWidth;
        b.h = e.target.offsetHeight;
        if (b.mask) b.mask.stale = true;
      }
    }
    wake();
  });

  let raf = 0,
    last = 0;
  function wake() {
    if (!raf && burners.size) {
      last = 0;
      raf = requestAnimationFrame(frame);
    }
  }

  function frame(now) {
    raf = 0;
    const dt = last ? (now - last) / 1000 : 1 / 60;
    last = now;
    const busy = render(Math.min(dt, 0.1));
    if (!paused) govern(dt * 1000);
    if (busy) raf = requestAnimationFrame(frame);
  }

  function render(dt) {
    const live = [];
    let any = false;
    for (const b of burners.values())
      if (b.seen) {
        any = true;
        if (b.read(dt)) live.push(b);
      }
    if (!live.length) return any;
    if (!boot()) {
      if (gpu.failed) for (const b of live) b.fallback();
      return any;
    }
    const todo = [];
    for (const b of live)
      if (b.prepare(dt)) {
        todo.push([b, 0]);
        if (b.top) todo.push([b, 1]);
      }
    todo.sort((a, b) => b[0].ph - a[0].ph);
    // pack everything onto shared sheets, so each frame needs as few GPU round trips as possible
    let i = 0,
      most = 0;
    while (i < todo.length) {
      const width = Math.min(
        4096,
        Math.max(...todo.slice(i).map(([b]) => b.pw)),
      );
      let x = 0,
        y = 0,
        row = 0;
      const sheet = [];
      for (; i < todo.length; i++) {
        const [b, n] = todo[i];
        if (x + b.pw > width) {
          x = 0;
          y += row;
          row = 0;
        }
        if (y + b.ph > 4096 && sheet.length) break;
        sheet.push([b, x, y, n]);
        x += b.pw;
        row = Math.max(row, b.ph);
      }
      const c = gpu.canvas,
        needH = y + row;
      most = Math.max(most, width * needH);
      if (c.width < width || c.height < needH) {
        c.width = Math.max(c.width, Math.ceil(width / 128) * 128);
        c.height = Math.max(c.height, Math.ceil(needH / 128) * 128);
      }
      for (const [b, bx, by, n] of sheet) b.draw(bx, by, n);
      for (const [b, bx, by, n] of sheet) b.show(bx, by, c.height, n);
    }
    if (todo.length) {
      // give memory back once the big elements have scrolled away
      const c = gpu.canvas;
      gpu.spare = most < c.width * c.height * 0.3 ? (gpu.spare || 0) + 1 : 0;
      if (gpu.spare > 150) {
        c.width = c.height = 256;
        gpu.spare = 0;
      }
    }
    return any;
  }

  // Keeps the frame rate by trading resolution, and remembers what was too much.
  const gov = {
    avg: 16,
    fast: 100,
    slowFor: 0,
    okFor: 0,
    stall: 0,
    ceiling: 1,
  };
  function govern(ms) {
    if (cfg.quality !== "auto") {
      quality = clamp(+cfg.quality || 1, 0.25, 1.5);
      return;
    }
    if (calm.matches) return;
    if (ms > 250) {
      if (++gov.stall < 3) return;
      ms = 250;
    } else gov.stall = 0; // one long pause is not a slow device, three are
    gov.fast = Math.min(gov.fast + 0.01, Math.max(ms, 6));
    gov.avg = lerp(gov.avg, ms, 0.06);
    if (gov.avg > Math.max(gov.fast * 1.5, 19.5)) {
      gov.slowFor++;
      gov.okFor = 0;
    } else {
      gov.okFor++;
      gov.slowFor = 0;
    }
    if (gov.slowFor * ms > 700 && gov.slowFor > 5 && quality > 0.4) {
      gov.ceiling = quality * 0.93;
      quality = Math.max(0.4, quality * 0.84);
      gov.slowFor = 0;
      gov.avg = gov.fast;
    } else if (gov.okFor > 420 && quality < gov.ceiling - 0.02) {
      quality = Math.min(gov.ceiling, quality * 1.06);
      gov.okFor = 0;
    }
  }

  calm.addEventListener("change", () => {
    for (const b of burners.values()) b.drawn = "";
    wake();
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) wake();
  });

  /* ───────────────────────── 11  Finding elements ───────────────────────── */
  // Three ways in, all ending at the same CSS property:
  //   class="phlo-fire"      data-phlo="fire"      #navbar { --phlo: fire }      (or the same in a style attribute)
  // For the third, the kit reads the page's style sheets and collects every selector that sets --phlo.

  const found = new Set();
  const STATES =
    /:(?:hover|active|focus-within|focus-visible|focus|checked|target|open|disabled|enabled|invalid|valid|placeholder-shown|popover-open|indeterminate)(?![\w-])/g;

  function gather(rules, parent) {
    for (const r of rules) {
      if (r.selectorText !== undefined) {
        const sel = parent
          ? splitTop(r.selectorText)
              .map((s) =>
                s.includes("&")
                  ? s.replace(/&/g, `:is(${parent})`)
                  : `:is(${parent}) ${s}`,
              )
              .join()
          : r.selectorText;
        if (r.style && r.style.getPropertyValue("--phlo").trim())
          for (const s of splitTop(sel))
            if (!s.includes("::")) found.add(s.replace(STATES, "") || "*");
        if (r.cssRules && r.cssRules.length) gather(r.cssRules, sel);
      } else if (r.cssRules) gather(r.cssRules, parent);
      else if (r.styleSheet) readSheet(r.styleSheet);
    }
  }
  function readSheet(s) {
    try {
      gather(s.cssRules);
    } catch (e) {
      /* a style sheet from another site cannot be read: use a class there */
    }
  }

  function scan() {
    // match selectors to elements, attach the new, release the gone
    const want = new Set();
    for (const s of [
      ...found,
      "[data-phlo]",
      '[style*="--phlo:"]',
      ...Object.keys(EFFECTS).map((n) => ".phlo-" + n),
    ]) {
      try {
        for (const el of document.querySelectorAll(s)) want.add(el);
      } catch (e) {
        found.delete(s);
      }
    }
    for (const el of want)
      if (!burners.has(el) && !el.classList.contains("phlo-canvas"))
        burners.set(el, new Burner(el, false));
    for (const [el, b] of burners)
      if (!el.isConnected || (!b.byScript && !want.has(el))) b.destroy();
    wake();
  }

  const ownSheet = document.createElement("style");
  function writeSheet() {
    ownSheet.textContent = `@layer phlo {
${Object.keys(EFFECTS)
  .map((n) => `  .phlo-${n}, [data-phlo="${n}"] { --phlo: ${n}; }`)
  .join("\n")}
  :where(.phlo-on) { position: relative; isolation: isolate; }
  :where(.phlo-on-void) { position: relative; background: transparent; }
  .phlo-live.phlo-now-gold:is(.phlo-by-text, .phlo-etch, .phlo-solid), .phlo-live.phlo-now-gold :is(.phlo-etch, .phlo-solid):not(.phlo-box) { -webkit-text-fill-color: transparent !important; text-shadow: none !important; }
  .phlo-live.phlo-now-gold :is(.phlo-etch, .phlo-solid).phlo-box { background: transparent !important; border-color: transparent !important; box-shadow: none !important; }
  .phlo-live.phlo-now-gold .phlo-shaped { opacity: 0 !important; }
  .phlo-live:is(.phlo-now-plasma, .phlo-now-water) .phlo-etch, .phlo-live.phlo-now-inferno .phlo-solid:not(.phlo-box, button, a, input) { color: transparent !important; }
  .phlo-live:is(.phlo-now-stars, .phlo-now-space, .phlo-now-fireworks, .phlo-now-snow, .phlo-now-frost).phlo-by-text, .phlo-live:is(.phlo-now-stars, .phlo-now-space, .phlo-now-fireworks, .phlo-now-snow, .phlo-now-frost) .phlo-fuel:not(.phlo-box) { -webkit-text-fill-color: transparent !important; text-shadow: none !important; }
  .phlo-live:is(.phlo-now-stars, .phlo-now-space, .phlo-now-fireworks, .phlo-now-snow, .phlo-now-frost) .phlo-fuel.phlo-shaped { opacity: 0 !important; }
  @media (prefers-reduced-motion: reduce) { .phlo-on:is(:hover, :focus, :focus-within) > .phlo-front { opacity: 0 !important; } }
  @media (forced-colors: active) { .phlo-canvas { display: none !important; } .phlo-live, .phlo-live :is(.phlo-etch, .phlo-solid, .phlo-fuel) { color: CanvasText !important; -webkit-text-fill-color: CanvasText !important; } }
}`;
  }

  let queued = false,
    reread = false;
  function later(sheets) {
    reread = reread || sheets;
    if (queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      if (reread) {
        reread = false;
        readAll();
      }
      scan();
    });
  }
  function readAll() {
    found.clear();
    for (const s of document.styleSheets)
      if (s.ownerNode !== ownSheet) readSheet(s);
    for (const s of document.adoptedStyleSheets || []) readSheet(s);
  }

  const isSheet = (n) =>
    n.nodeName === "STYLE" ||
    (n.nodeName === "LINK" && /stylesheet/i.test(n.rel));
  const watcher = new MutationObserver((list) => {
    let work = false,
      sheets = false;
    for (const m of list) {
      if (m.attributeName === "style") {
        if (
          !burners.has(m.target) &&
          m.target.style &&
          m.target.style.getPropertyValue("--phlo").trim()
        )
          work = true;
        continue;
      }
      if (m.type === "attributes") {
        if (!m.target.classList.contains("phlo-canvas")) work = true;
        continue;
      }
      if (m.type === "characterData" || m.type === "childList") {
        const el = m.target.nodeType === 1 ? m.target : m.target.parentElement;
        const b = el && burners.get(el.closest(".phlo-on"));
        if (b && b.mask) b.mask.stale = true;
        if (el && el.nodeName === "STYLE") sheets = work = true;
      }
      for (const n of m.addedNodes) {
        if (n.nodeType !== 1 || n.classList.contains("phlo-canvas")) continue;
        work = true;
        if (isSheet(n)) {
          sheets = true;
          n.addEventListener("load", () => later(true), { once: true });
        }
        const b = burners.get(
          n.parentElement && n.parentElement.closest(".phlo-on"),
        );
        if (b) b.look = 0;
      }
      for (const n of m.removedNodes)
        if (n.nodeType === 1 && !n.classList.contains("phlo-canvas")) {
          work = true;
          if (isSheet(n)) sheets = true;
        }
    }
    if (work) later(sheets);
  });

  /* ───────────────────────── 12  Public API ───────────────────────── */

  const all = (t) =>
    typeof t === "string"
      ? [...document.querySelectorAll(t)]
      : t instanceof Element
        ? [t]
        : [...t];
  function setProps(el, o) {
    for (const k in o) {
      const v = o[k],
        name =
          k === "effect"
            ? "--phlo"
            : "--phlo-" + k.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase());
      if (v === null || v === undefined) el.style.removeProperty(name);
      else
        el.style.setProperty(
          name,
          Array.isArray(v)
            ? v.join(k === "bleed" ? "px " : ", ") + (k === "bleed" ? "px" : "")
            : String(v),
        );
    }
  }
  function handle(b) {
    return {
      element: b.host,
      set(o) {
        setProps(b.host, o);
        wake();
        return this;
      },
      flare(x = 0.5, y = 0.5, power = 1.6, seconds = 1.1) {
        // a burst at a point, 0..1 from the top left
        if (b.vit)
          b.vit.flares.push({
            x,
            y,
            power,
            life: seconds,
            age: 0,
            r: clamp(Math.max(b.w, b.h) * 0.22, 24, 320),
          });
        return this;
      },
      refresh() {
        if (b.mask) b.mask.stale = true;
        b.look = 0;
        b.drawn = "";
        wake();
        return this;
      },
      /** What the element is doing right now, in px from its top left. Handy for debugging. */
      inspect() {
        const v = b.vit;
        if (!v) return null;
        const at = (x, y, r, power) => ({
          x: x - b.bleed[3],
          y: b.h - (y - b.bleed[2]),
          r,
          power,
        });
        return {
          effect: b.name,
          breath: v.breath,
          hotspots: v.spots.map((s) => at(s.x, s.y, s.r, s.now || 0)),
          pointer: at(v.ptr.x, v.ptr.y, v.ptr.r || 0, v.ptr.power),
          rendered: [b.pw, b.ph],
        };
      },
      destroy() {
        b.destroy();
        setProps(b.host, { effect: null });
      },
    };
  }

  const Phlogiston = {
    version: "1.5.0",
    /** Set elements alight. target: selector, element or list. options: an effect name, or { effect, palette, heat, … } */
    attach(target, options = {}) {
      const o = typeof options === "string" ? { effect: options } : options;
      const hs = all(target).map((el) => {
        setProps(el, o);
        let b = burners.get(el);
        if (!b) burners.set(el, (b = new Burner(el, true)));
        else b.byScript = true;
        return handle(b);
      });
      wake();
      return hs.length === 1 ? hs[0] : hs;
    },
    detach(target) {
      for (const el of all(target)) {
        const b = burners.get(el);
        if (b) b.destroy();
        setProps(el, { effect: null });
      }
    },
    get(target) {
      const b = burners.get(all(target)[0]);
      return b ? handle(b) : null;
    },
    scan() {
      readAll();
      scan();
    },
    pause() {
      paused = true;
    },
    play() {
      paused = false;
      for (const b of burners.values()) b.drawn = "";
      wake();
    },
    get paused() {
      return paused;
    },
    /** Add a named palette: a list of colours, or text such as '#000 0%, #f40 60%, #fff' */
    palette(name, colors) {
      PALETTES[name] = Array.isArray(colors) ? colors.join(", ") : colors;
    },
    /** Add an effect. glsl must define vec4 phlo(vec2 p, float life). It gets every helper in section 3. */
    effect(name, def) {
      EFFECTS[name] = { palette: "wood", from: "all", res: 1, ...def };
      delete gpu.progs[name];
      writeSheet();
      later(true);
    },
    /** Compile an effect without using it. Returns null if it is fine, or the compiler's message. */
    check(glsl) {
      if (!boot()) return "WebGL 2 is not available here.";
      const before = HEAD + enc(),
        s = gl.createShader(gl.FRAGMENT_SHADER);
      gl.shaderSource(s, before + glsl + MAIN);
      gl.compileShader(s);
      const ok = gl.getShaderParameter(s, gl.COMPILE_STATUS),
        log = gl.getShaderInfoLog(s) || "It did not compile.",
        skip = before.split("\n").length - 1;
      gl.deleteShader(s);
      return ok
        ? null
        : log
            .replace(/\0/g, "")
            .trim()
            .split("\n")[0]
            .replace(
              /^ERROR: \d+:(\d+): /,
              (_, n) => "Line " + (n - skip) + ": ",
            );
    },
    config(o) {
      Object.assign(cfg, o);
      if (o.quality && o.quality !== "auto") quality = +o.quality;
      wake();
    },
    /** Let a tilted phone move the light on gold and behind frost, steer the stars, and blow the snow about. Call it from a tap, because some phones ask first. Resolves to true once the sensor answers. */
    async tilt(on = true) {
      removeEventListener("deviceorientation", leaned);
      tilt.on = false;
      tilt.base = null;
      const D = window.DeviceOrientationEvent;
      if (!on || !D) return false;
      try {
        if (D.requestPermission && (await D.requestPermission()) !== "granted")
          return false;
      } catch (e) {
        return false;
      }
      return new Promise((done) => {
        tilt.first = done;
        addEventListener("deviceorientation", leaned);
        setTimeout(() => done(false), 900);
      });
    },
    /** Move time by hand, in ms. Useful for tests and for recording. */
    tick(ms = 16.7) {
      forced = true;
      try {
        render(ms / 1000);
      } finally {
        forced = false;
      }
    },
    get stats() {
      return {
        elements: burners.size,
        awake: [...burners.values()].filter((b) => b.seen && b.name !== "none")
          .length,
        quality,
        webgl: gpu.failed ? false : gl ? true : null,
        float: gpu.float,
      };
    },
    get effects() {
      return Object.keys(EFFECTS);
    },
    get palettes() {
      return Object.keys(PALETTES);
    },
    ramp,
  };
  root.Phlogiston = Phlogiston;
  if (typeof module === "object" && module.exports) module.exports = Phlogiston;

  if (window.CSS && CSS.registerProperty) {
    const reg = (d) => {
      try {
        CSS.registerProperty(d);
      } catch (e) {
        /* registered already */
      }
    };
    reg({ name: "--phlo", syntax: "*", inherits: false });
    for (const w of WORDS)
      reg({ name: "--phlo-" + w, syntax: "*", inherits: false });
    for (const k in NUMS)
      reg({
        name: "--phlo-" + k,
        syntax: "<number>",
        inherits: false,
        initialValue: String(NUMS[k][0]),
      });
  }
  writeSheet();
  document.head.prepend(ownSheet);

  function start() {
    readAll();
    scan();
    if (cfg.observe)
      watcher.observe(document.documentElement, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: ["class", "id", "data-phlo", "style"],
      });
  }
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", start);
  else start();
  addEventListener("load", () => later(true));
  if (document.fonts) {
    const again = () => {
      for (const b of burners.values()) if (b.mask) b.mask.stale = true;
      wake();
    };
    document.fonts.ready.then(again);
    document.fonts.addEventListener?.("loadingdone", again);
  }
})(globalThis);
