# Phlogiston

Fire, plasma, water and smoke that live inside HTML elements. One file, no dependencies.

```html
<script src="phlogiston.js" defer></script>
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

That is all it takes. The effect is drawn behind the element's content, inside its own box, and nothing else on the page moves.

## Ways to attach it

| Way                                                    | Example                                |
| ------------------------------------------------------ | -------------------------------------- |
| Any CSS rule, for a class, an ID or any other selector | `#navbar { --phlo: fire; }`            |
| A ready-made class                                     | `<nav class="phlo-fire">`              |
| An attribute                                           | `<nav data-phlo="fire">`               |
| A script                                               | `Phlogiston.attach('#navbar', 'fire')` |

All four set the same CSS property, `--phlo`. Elements that are added later are picked up on their own.

## Effects

`fire`, `inferno` (a fluid simulation), `smoke` and `fog` (a fluid simulation with light, shadows and dust), `plasma`, `water` (waves, ripples and a tide), `lava`, `magma`, `arc`, `aurora`, `corona`, or `none`.

## Properties

| Property            | What it does                                                            | Values                                                         |
| ------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------- |
| `--phlo`            | The effect                                                              | see above                                                      |
| `--phlo-palette`    | The colours                                                             | a name, a temperature (`1900k`) or a list (`#000, #06f, #fff`) |
| `--phlo-from`       | Where it is fed                                                         | `bottom` `top` `left` `right` `edges` `center` `all` `text`    |
| `--phlo-heat`       | Energy                                                                  | 0 to 2, normally 1                                             |
| `--phlo-speed`      | How fast time runs                                                      | 0 to 8, normally 1                                             |
| `--phlo-scale`      | Size of the features                                                    | 0.1 to 12, normally 1                                          |
| `--phlo-spread`     | How much of the element is awake                                        | 1 everywhere, 0 only hotspots and pointer                      |
| `--phlo-fill`       | Progress, from the left. For water and fog, how far they reach          | 0 to 1                                                         |
| `--phlo-layer`      | Behind the content or in front of it. Smoke and fog can do both at once | `back` `front` `both`                                          |
| `--phlo-glass`      | Thick glass in front                                                    | 0 to 1                                                         |
| `--phlo-bleed`      | How far it may reach outside the element                                | px, as in `40px 12px 0`                                        |
| `--phlo-touch`      | Response to the pointer                                                 | 0 to 3, normally 1                                             |
| `--phlo-calm`       | Strength of firebreaks                                                  | 0 to 1                                                         |
| `--phlo-sparks`     | Sparks above flames, raindrops on water, dust in smoke and fog          | 0 to 4, normally 1                                             |
| `--phlo-pixel`      | Size of one drawn pixel, for a retro look                               | 1 to 64                                                        |
| `--phlo-colors`     | A limited palette                                                       | 0 for no limit, or 64, 216, 4096                               |
| `--phlo-resolution` | Render density                                                          | 0.1 to 3, normally 1                                           |
| `--phlo-seed`       | A different, repeatable variation                                       | any number                                                     |

The number properties are real, typed CSS properties, so transitions, `calc()`, media queries and `:hover` all work:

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

Palettes: `wood` `coal` `lithium` `strontium` `sodium` `boron` `copper` `indium` `cesium` `potassium` `neon` `argon` `krypton` `xenon` `radon` `hydrogen` `titanium` `workbench` `vga` `aurora` `solar` `mono`, for water `sea` `sunset` `lagoon` `mercury`, and for gas `ash` `mist` `iodine` `bromine` `chlorine` `ink`. Any palette works with any effect.

## Deciding where it burns

Give children of a burning element a role with a class:

| Class         | Meaning                                                                                                                                                    |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.phlo-break` | The effect stays calm behind this child, so text stays readable. A tide flows around it, and fog thins out                                                 |
| `.phlo-fuel`  | This child burns, or smokes                                                                                                                                |
| `.phlo-solid` | `inferno`: flames flow around it and heat it until it glows. `water`: waves bounce off it. `smoke` and `fog`: gas flows around it, and it blocks the light |
| `.phlo-etch`  | `plasma`: the text is pressed into the surface as glass. `water`: it lies on the floor, under the waves                                                    |
| `.phlo-float` | `water` only: drifts, rocks and strands on the beach                                                                                                       |

Letters are used as shapes when the child has no background of its own. Add `.phlo-box` to use its box instead.

To set a heading itself on fire, give it room above for the flames:

```css
h1 {
  --phlo: fire;
  --phlo-from: text;
  --phlo-bleed: 60px 20px 8px;
}
```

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

That replaces a looping background video. `sea-background.html` is a complete page that does it. A side with `--phlo-fill: 1` gives a stream that flows away from that side.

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

One lamp lights the gas. It drifts by itself and follows the pointer. Children marked `.phlo-solid` block it, so the light falls between them in shafts. `fog-hero.html` is a complete page that does this.

If fog covers something, let keyboard users clear it too: give the element `tabindex="0"` and add `.spoiler:focus { --phlo-heat: 0; }`. With reduced motion, hovering or focusing the element hides the cover, and without WebGL there is none.

With `--phlo-layer: both`, one part of the gas is drawn behind the content and the rest in front of it. On `<img>` and `<video>`, smoke and fog are drawn in front from the start.

For a puff on demand, keep the heat at zero and call `flare`. Up to four can burst at once, and a resting element costs next to nothing:

```css
li {
  --phlo: smoke;
  --phlo-heat: 0;
  --phlo-layer: front;
  --phlo-bleed: 140px 60px 40px;
}
```

```js
const row = Phlogiston.get(li);
for (const x of [0.15, 0.5, 0.85]) row.flare(x, 0.5);
li.classList.add("gone");
```

## Script

```js
const card = Phlogiston.attach("#card", {
  effect: "lava",
  palette: ["#012", "#0af", "#fff"],
  glass: 1,
});
card.set({ heat: 1.5 }); // change anything later
card.flare(0.5, 0.8); // a burst at a point, 0..1 from the top left
card.inspect(); // hotspots, breath and pointer, in px
card.destroy();

Phlogiston.pause();
Phlogiston.play();
Phlogiston.palette("brand", ["#001", "#7a00ff", "#ffd0f0"]);
Phlogiston.config({ quality: "auto", maxDpr: 2 });
```

In a project with a bundler, write `import './phlogiston.js'` once. It sets the global `Phlogiston`, and `phlogiston.d.ts` gives it types.

## Your own effect

An effect is one GLSL function. `p` is the position in CSS px from the bottom left, `life` is how awake that spot is.

```js
Phlogiston.effect("rings", {
  palette: "argon",
  glsl: `vec4 phlo(vec2 p, float life) {
    float d = length(p - uSize * .5);
    float r = .5 + .5 * sin(d * .15 - uT * 3.);
    return vec4(pal(r) * life, 1.);   // linear colour, coverage
  }`,
});
```

Then use `--phlo: rings`. Ready to use inside it: `pal(x)`, `noise(p, t)`, `fbm(p, t)`, `edge(p)` (distance to the element's edge), `zone(p)`, and the uniforms `uT`, `uSize`, `uHeat`, `uScale`, `uPtr`, `uHot`.

## Good to know

- The whole page shares one WebGL context, so the number of elements is not limited by the browser's context limit.
- Off screen, nothing runs. On screen, resolution drops if the frame rate does.
- With `prefers-reduced-motion`, each effect is a single still picture, and floating children stay where you put them.
- Without WebGL 2, elements get a still gradient in the same colours.
- The kit adds one hidden canvas as the last child of each element (two with `--phlo-layer: both`), and gives the element `position: relative` and `isolation: isolate` unless your CSS sets them. If you rely on `:last-child` inside such an element, count the canvas.
- `<input>`, `<img>` and other elements that cannot hold children work too. Their canvas sits just before them.
- Flames that reach outside the element need `overflow` to be visible on it and its parents.
- A style sheet loaded from another domain cannot be read by scripts. There, use a class or `data-phlo`.
- Text used as a shape is redrawn on a canvas, which ignores custom variable-font axes. Weight and width are fine.
- Large, fast changes in brightness can trigger seizures in some people. The built-in effects avoid full flashes. Keep it that way with high heat and speed.

MIT licence.
