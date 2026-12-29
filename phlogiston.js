/*!
 * Phlogiston 1.0.0
 * Fire and plasma that live inside HTML elements. No dependencies. MIT licence.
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
 *   5  Simulations       fire (feedback) and inferno (fluid)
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
    fill: [1, 0, 1], // progress, from the left
    glass: [0, 0, 1], // thick glass in front
    touch: [1, 0, 3], // response to the pointer
    calm: [1, 0, 1], // strength of firebreaks
    sparks: [1, 0, 4], // fire and inferno
    pixel: [1, 1, 64], // size of one rendered pixel, in CSS px
    colors: [0, 0, 32768], // limit the palette, 0 for no limit
    resolution: [1, 0.1, 3], // render density multiplier
    seed: [0, -1e6, 1e6], // pick a different, repeatable variation
  };
  const WORDS = ["palette", "from", "bleed"];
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
    /^(INPUT|IMG|VIDEO|TEXTAREA|SELECT|PROGRESS|METER|IFRAME|CANVAS|EMBED|OBJECT|BR)$/;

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
  c.rgb *= 1. - .72*calm;
  if (uFill < 1. && uFrom != 0){ float x = uBox.x + uBox.z*uFill; c.a *= smoothstep(.6, -.6, (p.x - x)/max(uPx, .5)); }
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
  vec3 c = vec3(0.); float on = smoothstep(0., .3, uHeat), L = 46.*uScale;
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
    press: `
uniform sampler2D uPrs, uDiv; uniform vec2 uTexel;
float at(vec2 o, float c){
  vec2 q = vUv + o*uTexel;
  if (q.y < 0.) return c;                           // floor
  if (q.y > 1. || q.x < 0. || q.x > 1.) return 0.;  // open air
  float s = uHasMask > .5 ? texture(uMask, q).b : 0.;
  return mix(texture(uPrs, q).x, c, step(.5, s));
}
void main(){
  float c = texture(uPrs, vUv).x;
  phloOut = vec4(.25*(at(vec2(-1., 0.), c) + at(vec2(1., 0.), c) + at(vec2(0., -1.), c) + at(vec2(0., 1.), c) - texture(uDiv, vUv).x), 0., 0., 1.);
}`,
    project: `
uniform sampler2D uPrs, uVel; uniform vec2 uTexel; uniform float uHf;
float at(vec2 o, float c){
  vec2 q = vUv + o*uTexel;
  if (q.y < 0.) return c;
  if (q.y > 1. || q.x < 0. || q.x > 1.) return 0.;
  float s = uHasMask > .5 ? texture(uMask, q).b : 0.;
  return mix(texture(uPrs, q).x, c, step(.5, s));
}
void main(){
  float c = texture(uPrs, vUv).x; vec2 v = texture(uVel, vUv).xy;
  float s = uHasMask > .5 ? texture(uMask, vUv).b : 0.;
  if (s < .5) v -= .5*vec2(at(vec2(1., 0.), c) - at(vec2(-1., 0.), c), at(vec2(0., 1.), c) - at(vec2(0., -1.), c));
  if (vUv.y < uTexel.y*1.5) v.y = max(v.y, 14.*sqrt(uHf)*.45);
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
      p.sh = [add(gl.VERTEX_SHADER, VERT), add(gl.FRAGMENT_SHADER, src)];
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
            (gl.getShaderInfoLog(p.sh[1]) || gl.getProgramInfoLog(p.h)),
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

  /* ───────────────────────── 7  Masks ───────────────────────── */
  // Children of a burning element can take part. The kit reads their shape from the DOM:
  //   .phlo-fuel   burns (red channel)        .phlo-break  stays calm behind it (green)
  //   .phlo-solid  fire flows around it       .phlo-etch   pressed into the surface (both blue)

  const ROLES = { fuel: "#f00", break: "#0f0", solid: "#00f", etch: "#00f" };
  const ROLE_CSS = Object.keys(ROLES)
    .map((r) => ".phlo-" + r)
    .join();

  class Mask {
    constructor(b) {
      this.b = b;
      this.items = [];
      this.sig = "";
      this.stale = true;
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
      this.items = [...own, ...host.querySelectorAll(ROLE_CSS)]
        .filter((el) => el === host || ownerOf(el) === host)
        .map((el) => {
          const role =
            el === host
              ? "fuel"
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
          return {
            el,
            role,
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
      const k = Math.min(
          window.devicePixelRatio || 1,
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
        cx.fillStyle = ROLES[it.role];
        const [x, y, iw, ih] = it.at;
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
          cx.fill();
        }
      }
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
        f3("uSigma", 2, 7, clamp(big * 0.022, 0.9, 5));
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
      this.bleedText = null;
      this.palText = null;
      this.palA = this.palB = null;
      this.palMix = 0;
      this.id = Burner.count = (Burner.count || 0) + 1;
      this.t = 20 + rng(this.id)() * 200;
      host.classList.add(this.void ? "phlo-on-void" : "phlo-on");
      seen.observe(host);
      sized.observe(host);
    }

    light() {
      // called the first time there is something to show
      const c = (this.canvas = document.createElement("canvas"));
      c.setAttribute("aria-hidden", "true");
      c.className = "phlo-canvas";
      c.style.cssText =
        "position:absolute;margin:0;padding:0;border:0;max-width:none;max-height:none;min-width:0;min-height:0;display:block;pointer-events:none;opacity:0;transition:opacity .45s;" +
        (this.void ? "" : "z-index:-1;");
      this.ctx = c.getContext("2d");
      if (this.void) {
        this.host.before(c);
        this.back();
      } else this.host.append(c);
      this.vit = new Vitals(this.P.seed || this.id);
      this.mask = null;
      this.sim = null;
      this.simName = null;
      this.drawn = "";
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
      if (!this.canvas) this.light();
      const def = (this.def = EFFECTS[name]);
      if (name !== this.name) {
        if (this.void) this.back();
        this.placed = "";
        this.name = name;
        this.palText = null;
        this.drawn = "";
      }

      const from = get("-from");
      const f = from in FROM ? FROM[from] : (FROM[def.from] ?? 6);
      if (f !== this.from) {
        this.from = f;
        if (this.mask) this.mask.stale = true;
        else this.look = 0;
      }
      this.dir =
        f === 1 ? [0, -1] : f === 2 ? [1, 0] : f === 3 ? [-1, 0] : [0, 1];

      const bleed = get("-bleed") || "0";
      if (bleed !== this.bleedText) {
        this.bleedText = bleed;
        const v = bleed
          .split(/\s+/)
          .map((x) => Math.max(0, parseFloat(x) || 0));
        this.bleed = [v[0], v[1] ?? v[0], v[2] ?? v[0], v[3] ?? v[1] ?? v[0]]; // top right bottom left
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
          this.palMix + dt * 2.6 + (this.still ? 1 : 0),
        );
        if (this.palMix >= 1) this.palA = this.palB;
      }
      this.place();
      return true;
    }

    place() {
      const s = this.canvas.style,
        h = this.host,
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

    size() {
      // rendered size of this element
      const P = this.P,
        etched =
          this.mask &&
          this.mask.items.some((i) => i.role === "etch" || i.role === "solid");
      const dpr = Math.min(window.devicePixelRatio || 1, cfg.maxDpr);
      const q = lerp(1, quality, clamp((this.W * this.H) / 170000, 0.15, 1)); // small elements keep their detail: they cost little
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
      const P = this.P,
        wantsMask =
          this.from === FROM.text ||
          ((this.look = (this.look || 0) - 1) < 0 &&
            ((this.look = 90),
            (this.roles = !!this.host.querySelector(ROLE_CSS)),
            this.roles)) ||
          this.roles;
      const needRect =
        wantsMask ||
        (!hold && performance.now() - pointer.when < 1600) ||
        this.vit.ptr.power > 0;
      const rect = needRect ? this.host.getBoundingClientRect() : null;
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
          this.pw,
          this.ph,
          this.palText,
          this.from,
          this.radius,
          this.bleedText,
          this.mask && this.mask.sig,
          ...Object.values(P),
        ].join();
        if (sig === this.drawn) return false;
        this.nextDrawn = sig;
      }
      const sim = this.def.sim;
      if (sim !== this.simName) {
        if (this.sim) this.sim.free();
        this.sim = sim ? new SIMS[sim]() : null;
        this.simName = sim;
      }
      if (this.sim) {
        if (still) this.sim.warm = true;
        if (!this.sim.step(this, dt * Math.min(P.speed, 3))) return false;
      }
      return !!use(this.name);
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

    draw(x, y) {
      use(this.name);
      this.uniforms(this.t);
      if (this.sim) this.sim.bind(this);
      into(null, x, y, this.pw, this.ph);
    }

    show(x, y, sheetH) {
      // copy from the shared canvas to this element's own
      const c = this.canvas,
        w = this.pw,
        h = this.ph;
      if (c.width !== w || c.height !== h) {
        c.width = w;
        c.height = h;
      }
      this.ctx.globalCompositeOperation = "copy";
      this.ctx.drawImage(gpu.canvas, x, sheetH - y - h, w, h, 0, 0, w, h);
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
      const c = this.canvas,
        x = this.ctx,
        key = this.palText + this.W + this.H;
      if (key === this.drawn) return;
      this.drawn = key;
      c.width = Math.max(1, Math.round(this.W / 2));
      c.height = Math.max(1, Math.round(this.H / 2));
      const p = ramp(this.palText),
        col = (i) => `rgb(${p[i * 4]},${p[i * 4 + 1]},${p[i * 4 + 2]})`;
      const g = x.createLinearGradient(0, c.height, 0, 0);
      g.addColorStop(0, col(200));
      g.addColorStop(0.35, col(130));
      g.addColorStop(0.75, col(60));
      g.addColorStop(1, col(10));
      x.fillStyle = g;
      x.fillRect(0, 0, c.width, c.height);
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
      this.name = "none";
      this.host.classList.remove("phlo-live");
      this.lit = false;
      if (this.canvas) this.canvas.style.opacity = "0";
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
      if (this.sim) this.sim.free();
      if (this.mask) this.mask.free();
      if (this.canvas) this.canvas.remove();
      this.unback();
      this.host.classList.remove("phlo-on", "phlo-on-void", "phlo-live");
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
    const todo = live.filter((b) => b.prepare(dt)).sort((a, b) => b.ph - a.ph);
    // pack everything onto shared sheets, so each frame needs as few GPU round trips as possible
    let i = 0,
      most = 0;
    while (i < todo.length) {
      const width = Math.min(4096, Math.max(...todo.slice(i).map((b) => b.pw)));
      let x = 0,
        y = 0,
        row = 0;
      const sheet = [];
      for (; i < todo.length; i++) {
        const b = todo[i];
        if (x + b.pw > width) {
          x = 0;
          y += row;
          row = 0;
        }
        if (y + b.ph > 4096 && sheet.length) break;
        sheet.push([b, x, y]);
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
      for (const [b, bx, by] of sheet) b.draw(bx, by);
      for (const [b, bx, by] of sheet) b.show(bx, by, c.height);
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
  //   class="phlo-fire"      data-phlo="fire"      #navbar { --phlo: fire }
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
  .phlo-live .phlo-etch, .phlo-live .phlo-solid:not(.phlo-box, button, a, input) { color: transparent !important; }
  @media (forced-colors: active) { .phlo-canvas { display: none !important; } .phlo-live .phlo-etch, .phlo-live .phlo-solid { color: CanvasText !important; } }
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
    version: "1.0.0",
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
        attributeFilter: ["class", "id", "data-phlo"],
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
