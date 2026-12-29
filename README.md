# Phlogiston

Fire, plasma, water, smoke, gold, stars, fireworks, snow and frost that live inside HTML elements. One JavaScript file, no runtime dependencies.

Try the [interactive gallery](./index.html) — or the [live gallery](https://demo.viest.in/) — which demos every built-in effect: [starter](./starter.html) (fire and plasma), [fog](./fog-hero.html), [gold](./gold-nameplate.html), [water](./sea-background.html), [inferno](./inferno-hero.html), [lava](./lava-field.html), [magma](./magma-crust.html), [arc](./arc-frame.html), [aurora](./aurora-sky.html), [corona](./corona-star.html), [smoke](./smoke-steam.html), [stars](./star-field.html), [space](./deep-space.html), [fireworks](./fireworks-night.html), [snow](./snow-fall.html), and [frost](./frost-window.html).

## Quick start

Load the script once. A deferred script tag is enough; there is no build step. Live effects need WebGL 2 — without it, elements fall back to a still gradient in the same colours (see [Performance and fallback](#performance-and-fallback)).

```html
<script src="./phlogiston.js" defer></script>
```

Then opt elements in with CSS or HTML:

```html
<nav id="navbar">Phlogiston</nav>
<header class="hero">
  <h1>Make something move</h1>
</header>
```

```css
#navbar {
  --phlo: fire;
}

.hero {
  --phlo: plasma;
  --phlo-palette: titanium;
}
```

By default, the effect is drawn behind the element's content and inside its box unless `--phlo-bleed` gives it room to extend beyond the edges. Use `--phlo-layer` to choose another layer; some picture elements default to the front. The original HTML content remains in the document.

## Effects at a glance

| Effect      | What it looks like and a good use                                                |
| ----------- | -------------------------------------------------------------------------------- |
| `fire`      | Flames rising from an edge or lettering; headings, navigation and buttons        |
| `inferno`   | A fluid fire simulation with heat and glowing solids; interactive fire art       |
| `smoke`     | Rising smoke or steam; buttons, lettering and on-demand puffs                    |
| `fog`       | A lit fog bank; atmospheric heroes and pointer- or focus-driven reveals          |
| `plasma`    | A flowing colour surface; heroes, backgrounds and etched text                    |
| `water`     | Waves, ripples, tides and streams; interactive backgrounds and panels            |
| `lava`      | Slow molten blobs; cards and warm backgrounds                                    |
| `magma`     | Dark plates with glowing cracks; geological or industrial themes                 |
| `arc`       | Jagged electric filaments; energy and technology accents                         |
| `aurora`    | Curtains of coloured light and stars; night skies and heroes                     |
| `corona`    | A small glowing star; badges, orbs and space-themed elements                     |
| `gold`      | Pointer-lit metal relief; nameplates, medals and buttons                         |
| `stars`     | A flight through a star field up to warp speed; heroes and navigation            |
| `space`     | A nebula lit by one star, or a whole galaxy; backgrounds and cards               |
| `fireworks` | Rockets, shells and words written in sparks; celebrations and buttons            |
| `snow`      | Falling snow that settles on letters, boxes and roofs; winter heroes and cards   |
| `frost`     | Feathers of ice that grow, melt under the pointer and crack; windows and buttons |
| `none`      | Disables the effect                                                              |

Every effect can use a custom palette. The examples below show how to choose where an effect is fed and how to keep important content readable.

Defaults when `--phlo-palette` or `--phlo-from` is not set (the last column is the effect's internal render density, not a CSS property):

| Effect      | Default palette | Default feed | Internal density |
| ----------- | --------------- | ------------ | ---------------- |
| `fire`      | `wood`          | `bottom`     | 1                |
| `inferno`   | `wood`          | `bottom`     | 1                |
| `smoke`     | `ash`           | `bottom`     | 0.8              |
| `fog`       | `mist`          | `bottom`     | 0.7              |
| `plasma`    | `titanium`      | `all`        | 0.8              |
| `water`     | `sea`           | `all`        | 1                |
| `lava`      | `radon`         | `all`        | 1                |
| `magma`     | `coal`          | `all`        | 0.85             |
| `arc`       | `argon`         | `edges`      | 1.35             |
| `aurora`    | `aurora`        | `all`        | 0.7              |
| `corona`    | `solar`         | `edges`      | 1                |
| `gold`      | `gold`          | `all`        | 1                |
| `stars`     | `starlight`     | `center`     | 1                |
| `space`     | `orion`         | `all`        | 1                |
| `fireworks` | `gala`          | `bottom`     | 1                |
| `snow`      | `moonlight`     | `all`        | 1                |
| `frost`     | `glacier`       | `edges`      | 1                |
| `none`      | —               | —            | —                |

## Ways to attach it

| Way                                               | Example                                                  |
| ------------------------------------------------- | -------------------------------------------------------- |
| Any CSS rule, using a class, ID or other selector | `#navbar { --phlo: fire; }`                              |
| A ready-made class                                | `<nav class="phlo-fire">`                                |
| An attribute or inline style                      | `<nav data-phlo="fire">` or `<nav style="--phlo: fire">` |
| A script                                          | `Phlogiston.attach('#navbar', 'fire')`                   |

All four use the same `--phlo` property. `attach()` also accepts an `Element` or an iterable of elements and returns one handle or an array of handles. Elements added later are detected automatically by default; call `Phlogiston.scan()` to force a scan after programmatic changes, or when automatic observation is disabled.

## CSS reference

Set these custom properties on the element that should contain the effect. Numeric values are clamped by the renderer to the ranges shown below. Unless a property says otherwise, its default depends on the selected effect.

| Property            | Default / range         | Purpose                                                                                                                                                                          |
| ------------------- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--phlo`            | `none` when unset       | The effect name: `fire`, `plasma`, `water`, `gold`, a custom effect, or `none`                                                                                                   |
| `--phlo-palette`    | Effect-dependent        | A palette name, a Kelvin temperature such as `1900k`, or CSS colours/stops such as `#000, #06f, #fff`. For `fireworks` also a list of palettes or colours, one for each shell    |
| `--phlo-from`       | Effect-dependent        | Where the effect is fed: `bottom`, `top`, `left`, `right`, `edges`, `center`, `all`, or `text`                                                                                   |
| `--phlo-heat`       | `1` (0–2)               | Energy and brightness                                                                                                                                                            |
| `--phlo-speed`      | `1` (0–8)               | How quickly effect time runs; `0` freezes time-based motion, while pointer interaction can still respond                                                                         |
| `--phlo-scale`      | `1` (0.1–12)            | Size of the effect's features                                                                                                                                                    |
| `--phlo-spread`     | `1` (0–1)               | Base area that is awake; `0` leaves hotspots and pointer activity                                                                                                                |
| `--phlo-fill`       | `1` (0–1)               | Effect-specific progress or reach: water and fog, gold's torn-leaf edge, words gathering from stars or sparks, how much snow lies, how far frost has grown, and other fill masks |
| `--phlo-layer`      | `back` for most effects | Draw `back`, `front`, or `both` where supported; smoke, fog and snow can use `both`, and snow does so by default                                                                 |
| `--phlo-glass`      | `0` (0–1)               | Thick glass in front of the effect                                                                                                                                               |
| `--phlo-touch`      | `1` (0–3)               | Pointer response; on gold, `0` fixes the lamp; in space, it sets the size of the black hole; on frost, it is the warmth of the finger                                            |
| `--phlo-calm`       | `1` (0–1)               | Strength of the calm areas created by `.phlo-break`                                                                                                                              |
| `--phlo-sparks`     | `1` (0–4)               | Sparks, raindrops, dust, glints on gold, snow and ice, shooting stars, or glitter in fireworks, depending on the effect                                                          |
| `--phlo-pixel`      | `1` (1–64)              | Size of one drawn pixel in CSS pixels, for a retro look                                                                                                                          |
| `--phlo-colors`     | `0` (0–32768)           | Colour quantization: `0` is off; common choices are `64`, `216`, and `4096`                                                                                                      |
| `--phlo-resolution` | `1` (0.1–3)             | Render density multiplier                                                                                                                                                        |
| `--phlo-seed`       | `0` (-1000000–1000000)  | A repeatable variation; in space, every number is another sky                                                                                                                    |
| `--phlo-bleed`      | `0`                     | Room outside the element, using one to four CSS lengths in the usual top/right/bottom/left shorthand, such as `40px 12px 0`                                                      |
| `--phlo-finish`     | `satin`                 | Gold surface: `satin`, `mirror`, `brushed`, `spun`, `hammered`, or `leaf`. With `fireworks`, `mirror` adds still water along the lower edge                                      |
| `--phlo-depth`      | `1` (-3–3)              | How far gold relief stands out; negative values sink in. How deep snow lies, and how high the water stands under fireworks                                                       |
| `--phlo-bevel`      | `0` (0–120)             | Gold slope width in pixels, expressed as a unitless number; `0` chooses a width from the element size                                                                            |

### Animating numeric properties

When the browser supports `CSS.registerProperty`, Phlogiston registers the numeric properties as typed `<number>` properties. In supporting browsers they can be transitioned and used in `calc()`; hover rules and other style changes still work normally. The registered properties are not inherited, so set them on the element itself (or a class it carries) rather than expecting them to cascade from an ancestor.

```css
.button {
  --phlo: fire;
  --phlo-heat: 0.5;
  transition: --phlo-heat 0.4s;
}
.button:hover {
  --phlo-heat: 1.4;
}
```

Browsers without property registration still render the effect, but numeric transitions may not interpolate.

### Palettes

Palettes can be used with any effect; the effect's default palette is just a starting point. These built-in names are grouped by their usual use:

```text
wood coal lithium strontium sodium boron copper indium cesium potassium
neon argon krypton xenon radon hydrogen titanium workbench vga aurora solar mono
sea sunset lagoon mercury
ash mist iodine bromine chlorine ink
gold rose silver
starlight orion hubble
gala zen moonlight glacier dawn
```

A palette can also be a Kelvin temperature (`1900k`) or a list of CSS colours. Positioned colour stops are supported, for example `#000 0%, #f40 60%, #fff 100%`. Register your own named palettes with `Phlogiston.palette()` in the JavaScript API section.

## Content roles and shapes

Give children of an effect host a role class to shape how the effect interacts with them:

| Class         | Meaning                                                                                                                                                                                                                   |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.phlo-break` | Keep the area calm behind this child so text stays readable. A tide flows around it, and fog thins out                                                                                                                    |
| `.phlo-fuel`  | Make this child a source of fire or smoke, write it in stars or sparks, or make it of snow or ice                                                                                                                         |
| `.phlo-solid` | Block fire, water, or gas flow; cast a shadow in smoke and fog; stand out of gold. In `inferno`, flames flow around it and heat it until it glows. Snow settles on it, frost grows from it, and fireworks light its edges |
| `.phlo-etch`  | Press plasma text into the surface, place water text below the waves, or engrave gold text                                                                                                                                |
| `.phlo-float` | Let a water child drift, rock, or strand like a beach object                                                                                                                                                              |

`.phlo-box` is a modifier, not another role: use the child's rectangular box instead of its letter shapes. Children without a background of their own normally contribute their letters. A background, background image, void element, or `.phlo-box` uses the box; SVG and image children can also supply artwork. After changing role classes or artwork, call `Phlogiston.get(element)?.refresh()` (or `Phlogiston.scan()`) to rebuild the masks.

For example, this keeps a label calm while etching the large word into plasma:

```html
<div class="plasma-card">
  <span class="phlo-break">Readable label</span>
  <strong class="phlo-etch">HELLO</strong>
</div>
```

```css
.plasma-card {
  --phlo: plasma;
  --phlo-palette: titanium;
  padding: 2rem;
}
```

To set a heading itself on fire, use `text` as the feed source and give the flames room to extend above it:

```css
h1 {
  --phlo: fire;
  --phlo-from: text;
  --phlo-bleed: 60px 20px 8px;
}
```

The surrounding layout needs `overflow: visible`; see [Troubleshooting](#troubleshooting) if flames are clipped or create horizontal scrolling.

## Water

By default the element is open water, seen from above. Touch it, and ripples spread. Give it a side and a `--phlo-fill` below 1, and it becomes a tide that washes over the element's own background:

```css
#background {
  position: fixed;
  inset: 0;
  z-index: -1;
  background: #b98348; /* the sand */
  --phlo: water;
  --phlo-palette: sunset;
  --phlo-from: top; /* where the waves come from */
  --phlo-fill: 0.5; /* where the shoreline lies */
}
```

It can replace a looping background video. [`sea-background.html`](./sea-background.html) is a complete page that does it. With a side and `--phlo-fill: 1`, it can give a stream that flows away from that side.

The kit moves `.phlo-float` children with the CSS properties `translate`, `rotate` and `scale`. Place them with `left` and `top`, margins or a grid, not with `transform`.

## Smoke and fog

Both are the same gas. `smoke` rises from where it is fed and thins out. `fog` lies in a bank as deep as `--phlo-fill` says, and closes again after you stir it.

```css
.button {
  --phlo: smoke;
  --phlo-heat: 0.7;
  --phlo-bleed: 180px 60px 0;
} /* steam that leaves the button */
h1 {
  --phlo: smoke;
  --phlo-from: text;
  --phlo-bleed: 260px 60px 10px;
} /* letters that smoke */
#navbar {
  --phlo: fog;
  --phlo-from: top;
  --phlo-bleed: 0 0 160px;
} /* dry ice that spills over the edge */
.spoiler {
  --phlo: fog;
  --phlo-from: all;
  --phlo-heat: 2;
  --phlo-layer: front;
} /* a cover the pointer wipes clear */
.hero {
  --phlo: fog;
  --phlo-fill: 0.7;
  --phlo-layer: both;
} /* content that stands in the fog */
```

One lamp lights the gas. It drifts by itself and follows the pointer. Children marked `.phlo-solid` block it, so the light falls between them in shafts. [`fog-hero.html`](./fog-hero.html) is a complete page that does this.

If fog covers something and the cover is a control, use a native `<button>` or link and give keyboard focus a clear state. For example:

```html
<button class="spoiler" type="button">Reveal the text</button>
```

```css
.spoiler:focus {
  --phlo-heat: 0;
  outline: 2px solid currentColor;
  outline-offset: 4px;
}
```

Avoid making noninteractive content a tab stop just to dismiss a decorative effect. With reduced motion, hovering or focusing the element hides the front cover; without WebGL there is no cover to dismiss.

With `--phlo-layer: both`, one part of the gas is drawn behind the content and the rest in front of it. On `<img>` and `<video>`, smoke and fog are drawn in front from the start.

For a puff on demand, keep the heat at zero and call `flare`; several bursts can be triggered in succession, and a resting element costs next to nothing:

```css
li {
  --phlo: smoke;
  --phlo-heat: 0;
  --phlo-layer: front;
  --phlo-bleed: 140px 60px 40px;
}
```

```js
const li = document.querySelector("li");
const row = li && Phlogiston.get(li);

if (row) {
  for (const x of [0.15, 0.5, 0.85]) row.flare(x, 0.5);
}
li?.classList.add("gone");
```

## Gold

Gold holds still. The kit turns the shapes inside the element into a relief and lights it. The pointer is the lamp, a photo studio is reflected in the metal, and scrolling moves the reflections. It draws only when the light or a shape changes.

```css
h1 {
  --phlo: gold;
  --phlo-from: text;
  --phlo-bleed: 10px 24px 40px;
} /* letters of gold */
```

```html
<div class="phlo-gold">
  <!-- a plate -->
  <b class="phlo-solid">Raised</b>
  <i class="phlo-etch">Engraved</i>
  <svg class="phlo-solid" viewBox="0 0 64 64" aria-hidden="true">
    <path d="M8 8h48v48H8z" fill="currentColor" />
  </svg>
  <!-- SVG artwork keeps its own shape -->
</div>
<button class="phlo-gold phlo-solid" type="button">Buy</button>
<!-- an element can also raise or engrave its own text -->
```

The element's own `border-style` shapes the edge, as wide as the border:

| Border           | Edge                             |
| ---------------- | -------------------------------- |
| none             | a bevel                          |
| `solid` `double` | one raised rim, or two           |
| `dotted`         | a row of beads                   |
| `dashed`         | reeds, like the edge of a coin   |
| `groove` `ridge` | a channel cut in, or a round bar |
| `inset` `outset` | a tray, or a wide slope up       |

```css
.medal {
  --phlo: gold;
  --phlo-finish: spun;
  border: 15px dotted;
  border-radius: 50%;
}
.button {
  --phlo: gold;
  transition: --phlo-depth 0.12s;
}
.button:active {
  --phlo-depth: -1;
} /* presses in */
.item {
  --phlo: gold;
  --phlo-finish: leaf;
  --phlo-fill: 0;
  transition: --phlo-fill 1s;
}
.item:hover {
  --phlo-fill: 1;
} /* turns to gold */
```

- `--phlo-palette` is the metal: `gold`, `rose`, `silver`, `titanium`, or any other palette.
- Give it some `--phlo-bleed`, so its shadow has room to fall on the page.
- Set a dark `color` and a gold `background`. They show until the first frame is drawn, and where there is no WebGL. The colour is also used for plain text on the plate.
- Now and then a gleam runs across. `--phlo-speed: 0` turns that off, and `--phlo-sparks: 0` removes the glints too.
- An `<img>` works as a shape as well, if it comes from your own site and has a transparent background.
- On phones, `await Phlogiston.tilt()` makes the light follow the way the phone is held. Call it from a tap, because some phones ask first. It resolves to `false` if there is no sensor or no permission. If the effect is inside an iframe, that iframe needs `allow="accelerometer; gyroscope"`.

[`gold-nameplate.html`](./gold-nameplate.html) is a complete page.

## Stars and space

`stars` is a flight through single stars. `space` is a picture of a nebula with one star shining through its clouds. Words and planets work in both.

```css
.hero {
  --phlo: stars;
  transition: --phlo-speed 0.7s;
}
.hero.warp {
  --phlo-speed: 8;
} /* add this class for warp speed */
.button {
  --phlo: stars;
  --phlo-speed: 4;
  --phlo-bleed: 70px;
} /* stars fly out of the button */
#navbar {
  --phlo: stars;
  --phlo-from: right;
} /* a side-scrolling star field */
.card {
  --phlo: space;
  --phlo-palette: hubble;
  --phlo-seed: 7;
} /* a nebula: every seed is another sky */
.badge {
  --phlo: space;
  --phlo-from: center;
} /* a galaxy that turns */
h1 {
  --phlo: space;
  --phlo-from: text;
  --phlo-bleed: 0 20px;
} /* letters filled with space */
```

`--phlo-from` decides where the stars come from, and where the light comes from:

| `--phlo-from`                 | `stars`                                                         | `space`                        |
| ----------------------------- | --------------------------------------------------------------- | ------------------------------ |
| `center`                      | Straight ahead (default)                                        | A whole galaxy                 |
| `left` `right` `top` `bottom` | Past you from that side, near ones faster than far ones         | The star shines from that side |
| `edges`                       | Backwards                                                       | As `all`                       |
| `all`                         | A night sky that turns; at higher speeds the stars draw circles | A nebula (default)             |
| `text`                        | The element's own words, written in stars                       | Its letters, filled with space |

The star field has no sky of its own if the element has a background: the stars shine in front of it. Without one, the sky is black. Give an element some `--phlo-bleed`, and the stars fly out of it.

### Words, logos and planets

A child with the class `.phlo-fuel`, a word or an SVG logo, is written in stars. `--phlo-fill` says how many of them have arrived, so a title can gather from the sky with nothing but CSS:

```css
.hero {
  --phlo: stars;
  animation: gather 2.8s both;
}
@keyframes gather {
  from {
    --phlo-fill: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .hero {
    animation: none;
  }
}
```

```html
<header class="hero">
  <h1 class="phlo-fuel">HELLO</h1>
</header>
```

This needs large letters. A child with the class `.phlo-solid` stands in front of the light, which catches its edge: make a word or a round element black, and it becomes an eclipse or a planet.

### Pointer, taps and novas

- In `stars`, the pointer steers, and a click or a tap leaps ahead. In `space`, the pointer is a small black hole that bends the light behind it, and a click sets off a nova that lights up the clouds as its light rolls out.
- `flare()` does the same from script, for example `Phlogiston.get(".hero").flare(0.3, 0.4)`.
- `--phlo-touch: 0` turns off the pointer, the taps and the tilt. `--phlo-sparks` sets how many shooting stars cross the sky; there are none when you fly straight ahead.
- On phones, `await Phlogiston.tilt()` lets the way the phone is held steer the stars.
- The nebula is worked out once and then only lit. With `--phlo-speed: 0` it is a still texture, which is drawn once and then costs nothing until something changes.

[`star-field.html`](./star-field.html) and [`deep-space.html`](./deep-space.html) are complete pages.

## Fireworks, snow and frost

Three effects for a winter night, and all of them take the shapes of the page into account. Sparks write words and light up edges, snow settles on whatever is solid, and ice grows in from the frame and out from the letters.

```css
.hero {
  --phlo: fireworks;
  --phlo-palette: zen;
  --phlo-finish: mirror;
  transition: --phlo-heat 1s;
} /* rockets over still water */
.hero.finale {
  --phlo-heat: 2;
} /* add this class for more of them */
.button {
  --phlo: fireworks;
  --phlo-spread: 0;
  --phlo-bleed: 240px 160px 40px;
} /* waits until it is pressed, then rockets rise from it */

.night {
  --phlo: snow;
} /* snow on the letters, the buttons and the floor */
.card {
  --phlo: snow;
  --phlo-from: top;
  --phlo-bleed: 34px 14px 14px;
} /* snow on the roof of a card */

.window {
  --phlo: frost;
  --phlo-fill: 0.6;
} /* a window that is more than half frozen */
#navbar {
  --phlo: frost;
  --phlo-bleed: 0 0 60px;
} /* icicles under the navigation */
.link {
  --phlo: frost;
  transition: --phlo-fill 1.2s;
}
.link:hover {
  --phlo-fill: 0.2;
} /* thaws when somebody comes close */
```

`--phlo-from` decides where the rockets start, what the snow lies on, and where the ice begins:

| `--phlo-from`  | `fireworks`                                | `snow`                                           | `frost`                        |
| -------------- | ------------------------------------------ | ------------------------------------------------ | ------------------------------ |
| `bottom`       | Rockets rise from the lower edge (default) | Only the drift on the floor                      | From below                     |
| `top`          | Rockets come down from the upper edge      | Only the element's own roof                      | From above                     |
| `left` `right` | Rockets from that side                     | As `all`                                         | From that side                 |
| `edges`        | Rockets from any side                      | As `all`                                         | From the whole frame (default) |
| `center`       | Rockets from the middle                    | As `all`                                         | One large crystal              |
| `all`          | Shells open without rockets                | Letters, boxes, the roof and the floor (default) | Star-shaped crystals all over  |
| `text`         | The element's own words, written in sparks | Its words, made of snow                          | Its words, made of ice         |

### Letters, boxes and branches

- `.phlo-fuel` words are written in sparks, or made of snow or ice. Rockets keep renewing the sparks part by part, so the word stays readable. `--phlo-fill` gathers them, as with [stars](#words-logos-and-planets). Several words take several colours.
- `.phlo-solid` gives snow something to lie on: letters, a button, or the drawing in an inline SVG. The same shapes grow frost, and catch the light of every shell on their edges.
- `.phlo-break` keeps sparks and flakes faint behind a text, and the ice there thin.
- Fireworks and frost cover an `<img>` from the front. Snow falls in front of it too, with a drift along its lower edge.

### What the pointer does

- In `fireworks`, the pointer is a sparkler, and a click or a tap launches a rocket to that place. With plenty of bleed above a small element, the rocket rises from the element instead. Pressing a button or a link inside the element sends one up beside the words, so the button stays readable.
- In `snow`, the pointer stirs the flakes and sweeps snow off its ledges. A click shakes everything loose, and what falls lands on the drift below.
- In `frost`, the pointer melts the ice. Water beads and runs, and the glass freezes over again, stems first. A click cracks the ice, and it heals.
- `flare()` does what a click does, for example `Phlogiston.get(".hero").flare(0.3, 0.2)`. `--phlo-touch: 0` turns the pointer, the clicks and the tilt off.
- On phones, `await Phlogiston.tilt()` lets the snow drift the way the phone leans, and moves the light behind the ice.

### Settings worth knowing

- `--phlo-heat` is the number of rockets (from 1 to 2 it rises quickly, for a finale), how hard it snows, or how brightly the light shines through the ice.
- `--phlo-fill` is how much snow lies and how far the ice has grown. Lower it, and the snow melts and drips, and the ice draws back.
- `--phlo-depth` is how deep the snow lies; `0` leaves only the flakes. With `--phlo-finish: mirror`, it is how high the water stands under the fireworks.
- `--phlo-palette` can name several palettes or colours for `fireworks`, such as `strontium, silver, copper` or `#e60012, #fff`, and every shell takes one. `gala`, the default, mixes eight metals. `zen` is silver, seal red and a cold light.
- Fireworks and snow shine in front of the element's own background, and frost lets it show through. Without a background they bring a night of their own.

[`fireworks-night.html`](./fireworks-night.html), [`snow-fall.html`](./snow-fall.html) and [`frost-window.html`](./frost-window.html) are complete pages.

## JavaScript API

The global `Phlogiston` object controls all attached elements. With a bundler, include it once for its side effect:

```js
import "./phlogiston.js";
```

The adjacent `phlogiston.d.ts` file declares the global API, the exported effect and palette unions, and the option, handle, and API interfaces for TypeScript.

### Attaching and using a handle

```js
const card = Phlogiston.attach("#card", {
  effect: "smoke",
  palette: ["#012", "#0af", "#fff"],
  glass: 1,
});

card.set({ heat: 1.5 });
card.refresh(); // rebuild masks after changing roles or artwork
card.destroy();
```

`Phlogiston.attach(target, options)` accepts a CSS selector, an `Element`, or an iterable of elements. It returns one handle for one element and an array for multiple elements. `Phlogiston.get(target)` returns the handle for the first matching element, or `null`. Option names map to CSS properties: `effect` becomes `--phlo`; other camel-case keys become `--phlo-` plus the kebab-case name (for example, `heat` becomes `--phlo-heat` and `resolution` becomes `--phlo-resolution`). `config()` separately accepts `maxDpr`. A `palette` array is joined as colour stops, and a `bleed` number array is joined as pixel lengths. Pass `null` or `undefined` to remove an inline option.

| Handle member                     | Behavior                                                                                                                                                                                           |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `element`                         | The host element (read-only)                                                                                                                                                                       |
| `set(options)`                    | Update options and return the handle for chaining                                                                                                                                                  |
| `flare(x?, y?, power?, seconds?)` | Add a burst at `x`, `y`, 0–1 from the top left; defaults `0.5`, `0.5`, `1.6`, `1.1`. It is a leap in `stars`, a nova in `space`, a rocket in `fireworks`, a jolt in `snow`, and a crack in `frost` |
| `refresh()`                       | Mark shapes, fuel, breaks, solids, and etched text for rebuilding; returns the handle                                                                                                              |
| `inspect()`                       | Return `effect`, `breath`, `hotspots`, `pointer`, and `rendered`; positions and sizes are in pixels, or `null` before initialization                                                               |
| `destroy()`                       | Remove the effect, its canvases, and the inline `--phlo` property                                                                                                                                  |

For `inspect()`, each hotspot and the pointer have `{ x, y, r, power }`; `x` and `y` are pixels from the host's top left, and `rendered` is the `[width, height]` of the drawing buffer.

`flare()` and `inspect()` are most useful after the first rendered frame. Calling `flare()` synchronously immediately after `attach()` can happen before the simulation has been initialized; `inspect()` returns `null` until then.

### Global methods and state

| API                        | Behavior                                                                                   |
| -------------------------- | ------------------------------------------------------------------------------------------ |
| `version`                  | The Phlogiston version string                                                              |
| `paused`                   | Whether global animation is paused (read-only)                                             |
| `effects`                  | Names of built-in and custom effects (read-only)                                           |
| `palettes`                 | Names of built-in and custom palettes (read-only)                                          |
| `stats`                    | `elements`, `awake`, `quality`, `webgl`, and `float` diagnostics                           |
| `attach(target, options?)` | Attach one or many elements; accepts an effect name or options object                      |
| `detach(target)`           | Detach one or many elements                                                                |
| `get(target)`              | Get the first matching handle or `null`                                                    |
| `scan()`                   | Re-read stylesheets and discover newly added elements                                      |
| `pause()` / `play()`       | Pause or resume animation globally                                                         |
| `palette(name, colors)`    | Register a palette from a colour list or a string of position-aware stops                  |
| `effect(name, definition)` | Register a custom GLSL effect                                                              |
| `check(glsl)`              | Compile GLSL without attaching it; returns `null` on success or an error message           |
| `config(options)`          | Change quality, resolution caps, or DOM observation                                        |
| `tick(ms?)`                | Advance time manually for tests or recording; defaults to `16.7` ms                        |
| `tilt(on?)`                | Enable or disable phone tilt for gold, stars, snow and frost; returns a `Promise<boolean>` |
| `ramp(palette)`            | Return a `Uint8Array` containing 256 RGBA palette steps                                    |

`stats.elements` counts attached hosts, `stats.awake` counts visible effects that are not `none`, and `stats.quality` is the current render quality. `stats.webgl` is `true` or `false` after initialization and `null` before it; `stats.float` reports floating-point render support.

The configuration defaults are `quality: "auto"`, `maxDpr: 2`, `maxPixels: 1900000`, and `observe: true`. A fixed quality is clamped to `0.25`–`1.5` while rendering.

Configure rendering and discovery with:

```js
Phlogiston.config({
  quality: "auto", // or a fixed quality such as 0.75
  maxDpr: 2,
  maxPixels: 1900000,
  observe: true,
});
```

Register a custom palette and inspect its ramp with:

```js
Phlogiston.palette("brand", ["#001", "#7a00ff", "#ffd0f0"]);
Phlogiston.palette("brandStops", "#000 0%, #f40 60%, #fff 100%");
const rgba = Phlogiston.ramp("brand"); // 256 steps, 1024 bytes
```

`tilt()` should be called from a user gesture because some browsers require permission. It resolves to `false` when no sensor is available or permission is denied; `tilt(false)` disables tilt.

## Custom effects

A custom effect is a GLSL function named `phlo`. It must have this signature:

```glsl
vec4 phlo(vec2 p, float life)
```

`p` is the position in CSS pixels from the bottom left of the effect canvas, and `life` describes how active that point is. Return linear-light RGB in the first three components and coverage in alpha. Phlogiston applies the shared fill, glass, colour-quantization, and output transformations around your function.

Check the shader before registering it. `check()` returns `null` when compilation succeeds and an error string otherwise (including when WebGL 2 is unavailable):

```js
const ringsGLSL = `
  vec4 phlo(vec2 p, float life) {
    float d = length(p - uSize * 0.5);
    float r = 0.5 + 0.5 * sin(d * 0.15 - uT * 3.0);
    float coverage = smoothstep(0.0, 0.2, life);
    return vec4(pal(r) * (0.25 + 0.75 * life), coverage);
  }
`;

const error = Phlogiston.check(ringsGLSL);
if (error) throw new Error(error);

Phlogiston.effect("rings", {
  glsl: ringsGLSL,
  palette: "argon",
  from: "all",
  res: 1,
});
```

Now use it with CSS or script:

```css
#card {
  --phlo: rings;
}
```

```js
Phlogiston.attach("#card", "rings");
```

The optional `palette`, `from`, and `res` definition fields have defaults of `wood`, `all`, and `1`. You can also use the resulting effect through `Phlogiston.attach()` with an options object.

### Shader helpers

These helpers are included before every custom effect:

| Helper                | Purpose                                                                 |
| --------------------- | ----------------------------------------------------------------------- |
| `pal(x)`              | Sample the current palette at `x` from `0` to `1`, returning linear RGB |
| `noise(p, t)`         | Animated value noise                                                    |
| `fbm(p, t)`           | Four-octave fractal noise                                               |
| `edge(p)`             | Signed distance to the element box; negative values are inside          |
| `edgeN(p)`            | Approximate outward normal of that box edge                             |
| `zone(p)`             | The feed mask selected by `--phlo-from`                                 |
| `mask(p)` / `soft(p)` | Sample the current role masks when one is available                     |

### Common uniforms

| Uniform                                 | Meaning                                                              |
| --------------------------------------- | -------------------------------------------------------------------- |
| `uSize`                                 | Canvas size in CSS pixels (`vec2`)                                   |
| `uBox`                                  | Host box inside the bleed area: left, bottom, width, height (`vec4`) |
| `uT`                                    | Current time in seconds                                              |
| `uHeat`, `uScale`, `uSpread`, `uBreath` | Energy, feature scale, base activity, and breathing activity         |
| `uGlass`, `uFill`, `uCalm`, `uSeed`     | Glass, fill, firebreak, and repeatable-variation controls            |
| `uColors`, `uSparks`, `uPixel`          | Quantization, particles/glints, and drawn-pixel size                 |
| `uFrom`                                 | Integer feed mode corresponding to `--phlo-from`                     |
| `uHot[4]`                               | Up to four hotspot positions, radii, and powers (`vec4[4]`)          |
| `uPtr`                                  | Pointer position, radius, and power (`vec4`)                         |
| `uPx`, `uRadius`                        | Rendered pixel size and host corner radius                           |
| `uPal`, `uRow`                          | Palette texture and sampling-row data                                |
| `uMask`, `uSoft`, `uHasMask`            | Role-mask textures and availability flag                             |

The shader source is wrapped with WebGL 2 GLSL ES 3.00 declarations, so do not add another `#version` directive to the function string.

## Accessibility, performance, and compatibility

### Accessibility and motion

- The generated canvases are `aria-hidden`; keep meaningful text and controls as normal semantic HTML. Do not make the canvas the only source of essential information.
- With `prefers-reduced-motion: reduce`, effects render as still pictures and floating children stay where you put them. Front fog covers are hidden on hover, focus, or focus-within so keyboard and pointer users can reveal content.
- In forced-colors mode, the canvas is hidden and system text colours are restored. Keep a sensible `color` and `background` fallback for browsers without WebGL as well.
- Large, fast changes in brightness can trigger seizures in some people. The built-in effects avoid full flashes, but high heat and speed can still produce rapid changes. Keep brightness changes gentle, honor reduced-motion preferences, and test your particular combination rather than treating the built-ins as a photosensitivity guarantee.
- A fast star flight can make some people feel unwell. Keep warp speed short, and let people start it themselves.
- In `fireworks`, shells open softly, but many of them together still flicker. Keep the show modest, and let people start a finale themselves.
- For an interactive reveal, use a native button or link and a visible focus state, as shown in [Smoke and fog](#smoke-and-fog).

### Performance and fallback

- The page shares one WebGL context, so the number of effect elements is not limited by the browser's usual WebGL-context limit.
- Off-screen elements are not animated. When frame rate drops, Phlogiston can lower render resolution; use `Phlogiston.config()` to set `quality`, `maxDpr`, and `maxPixels`, or use `Phlogiston.stats` to inspect the current state.
- Without WebGL 2, elements get a still gradient in the same colours, and letters keep their own colour. If only a still picture appears, check `Phlogiston.stats.webgl` and the browser's graphics support.
- `Phlogiston.pause()` stops global animation and `Phlogiston.play()` resumes it. `--phlo-speed: 0` freezes an individual effect's time; `--phlo-heat: 0` can be useful for resting elements that are triggered with `flare()`.

### DOM and styling notes

- For normal elements, Phlogiston adds hidden canvas layers as children: normally one, or two for snow and for smoke and fog using `--phlo-layer: both`. It gives the host `position: relative` and `isolation: isolate` unless your CSS overrides them. Because it adds these layers, account for them if you rely on `:last-child`. Void elements are placed differently, as noted below.
- `<input>`, `<img>`, and other elements that cannot contain children also work; their canvas is placed just before the element.
- Flames and other bleed effects need `overflow: visible` on the host and its relevant ancestors. If they extend past a phone screen, the page can slide sideways. `overflow-x: clip` on an outer wrapper can contain that scrolling, but may also clip the effect.
- A stylesheet from another domain cannot be read by scripts. Use a class, `data-phlo`, or an inline style for effects in that case. Call `Phlogiston.scan()` after adding elements or changing styles programmatically.
- Text used as a shape is redrawn on a canvas. Standard font weight and width are supported, but custom variable-font variation axes may not be reproduced.
- An `<img>` can supply a gold shape when it comes from your own site and has a transparent background. Cross-origin artwork can be blocked by browser security rules.

## Troubleshooting

| Symptom                                      | What to check                                                                                                                                                                                                     |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No effect appears                            | Confirm that `phlogiston.js` loaded and the element matches a CSS rule, `.phlo-*` class, `[data-phlo]`, or inline `--phlo`. Run `Phlogiston.scan()` and inspect `Phlogiston.stats.webgl`.                         |
| Only a static gradient appears               | WebGL 2 may be unavailable. Check the browser/GPU settings and `Phlogiston.stats.webgl`; the gradient is the fallback.                                                                                            |
| Text disappears or looks different           | Gold, stars, space, fireworks, snow, frost and some plasma/water roles intentionally make lettering transparent. Keep semantic content and fallback colours, and use `.phlo-break` for important readable labels. |
| No stars on a light element                  | Stars shine in front of the element's own background. Make it dark, or remove it to get a black sky. The same goes for fireworks.                                                                                 |
| No snow settles                              | Snow needs something to lie on: a child with the class `.phlo-solid`, some `--phlo-bleed` above the element, or an element at least 90 pixels high for a drift along its floor.                                   |
| Flames are clipped                           | Give the host and its ancestors `overflow: visible`, and allow enough `--phlo-bleed` for the flames.                                                                                                              |
| The page scrolls horizontally                | Bleed can extend beyond the viewport. Reduce it or use `overflow-x: clip` on an outer wrapper, checking that clipping does not cut off the desired effect.                                                        |
| New elements or changed shapes do not update | Call `Phlogiston.scan()` for new elements/styles and `handle.refresh()` after changing role classes or artwork.                                                                                                   |
| A custom shader does not compile             | Run `Phlogiston.check(glsl)`, use the required `vec4 phlo(vec2 p, float life)` signature, and omit `#version` because Phlogiston supplies it.                                                                     |
| Effects seem expensive                       | Lower `--phlo-resolution`, use a fixed lower `quality`, reduce `maxDpr`/`maxPixels`, or pause animation with `Phlogiston.pause()`. Off-screen elements are already not animated.                                  |
| CSS from a CDN is not detected               | Use a `.phlo-*` class, `data-phlo`, or inline style; cross-origin stylesheet rules cannot be inspected by the script.                                                                                             |

Licensed under the [Apache License, Version 2.0](./LICENSE).
