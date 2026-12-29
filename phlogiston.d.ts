export type PhloEffect =
  | "fire"
  | "inferno"
  | "smoke"
  | "fog"
  | "plasma"
  | "water"
  | "lava"
  | "magma"
  | "arc"
  | "aurora"
  | "corona"
  | "gold"
  | "stars"
  | "space"
  | "fireworks"
  | "snow"
  | "frost"
  | "none"
  | (string & {});
export type PhloPalette =
  | "wood"
  | "coal"
  | "lithium"
  | "strontium"
  | "sodium"
  | "boron"
  | "copper"
  | "indium"
  | "cesium"
  | "potassium"
  | "neon"
  | "argon"
  | "krypton"
  | "xenon"
  | "radon"
  | "hydrogen"
  | "titanium"
  | "workbench"
  | "vga"
  | "aurora"
  | "solar"
  | "sea"
  | "sunset"
  | "lagoon"
  | "mercury"
  | "ash"
  | "mist"
  | "iodine"
  | "bromine"
  | "chlorine"
  | "ink"
  | "gold"
  | "rose"
  | "silver"
  | "starlight"
  | "orion"
  | "hubble"
  | "gala"
  | "zen"
  | "moonlight"
  | "glacier"
  | "dawn"
  | "mono"
  | (string & {});

export interface PhloOptions {
  effect?: PhloEffect | null;
  /** A name, a temperature such as '1900k', or a list of CSS colours from cold to hot. Fireworks also take a list of names or colours, one for each shell. */
  palette?: PhloPalette | string[] | null;
  from?:
    | "bottom"
    | "top"
    | "left"
    | "right"
    | "edges"
    | "center"
    | "all"
    | "text"
    | null;
  heat?: number | null;
  speed?: number | null;
  scale?: number | null;
  spread?: number | null;
  fill?: number | null;
  glass?: number | null;
  touch?: number | null;
  calm?: number | null;
  sparks?: number | null;
  pixel?: number | null;
  colors?: number | null;
  resolution?: number | null;
  seed?: number | null;
  /** Gold: the surface, how far things stand out (below 0 they sink in), and the width of the slopes in px. Fireworks: "mirror" is still water, and depth its height. Snow: how deep it lies. */
  finish?: "satin" | "mirror" | "brushed" | "spun" | "hammered" | "leaf" | null;
  depth?: number | null;
  bevel?: number | null;
  /** Behind the content or in front of it. Smoke, fog and snow can do both at once. */
  layer?: "back" | "front" | "both" | null;
  /** Room outside the element in px: top, right, bottom, left. */
  bleed?: string | number[] | null;
}

export interface PhloSpot {
  x: number;
  y: number;
  r: number;
  power: number;
}

export interface PhloHandle {
  readonly element: Element;
  set(options: PhloOptions): PhloHandle;
  /** A burst at a point, 0..1 from the top left. In stars it is a leap ahead, in space a nova, in fireworks a rocket, in snow a jolt, in frost a crack. */
  flare(x?: number, y?: number, power?: number, seconds?: number): PhloHandle;
  /** Read the shapes of fuel, breaks, solids and etched text again. */
  refresh(): PhloHandle;
  inspect(): {
    effect: string;
    breath: number;
    hotspots: PhloSpot[];
    pointer: PhloSpot;
    rendered: [number, number];
  } | null;
  destroy(): void;
}

export interface PhlogistonApi {
  readonly version: string;
  readonly paused: boolean;
  readonly effects: string[];
  readonly palettes: string[];
  readonly stats: {
    elements: number;
    awake: number;
    quality: number;
    webgl: boolean | null;
    float: boolean;
  };
  /** One element gives one handle, several give a list. */
  attach(
    target: string | Element | Iterable<Element>,
    options?: PhloEffect | PhloOptions,
  ): PhloHandle | PhloHandle[];
  detach(target: string | Element | Iterable<Element>): void;
  get(target: string | Element): PhloHandle | null;
  scan(): void;
  pause(): void;
  play(): void;
  palette(name: string, colors: string | string[]): void;
  effect(
    name: string,
    definition: {
      glsl: string;
      palette?: PhloPalette;
      from?: PhloOptions["from"];
      res?: number;
    },
  ): void;
  check(glsl: string): string | null;
  config(options: {
    quality?: "auto" | number;
    maxDpr?: number;
    maxPixels?: number;
    observe?: boolean;
  }): void;
  tick(ms?: number): void;
  /** Let a tilted phone move the light on gold and behind frost, steer the stars, and blow the snow about. Call it from a tap. Resolves to false if there is no sensor or no permission. */
  tilt(on?: boolean): Promise<boolean>;
  /** 256 RGBA steps of a palette. */
  ramp(palette: string): Uint8Array;
}

declare global {
  const Phlogiston: PhlogistonApi;
  interface Window {
    Phlogiston: PhlogistonApi;
  }
}
