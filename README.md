# Phlogiston

Fire and plasma that live inside HTML elements. One file, no dependencies.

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

`fire`, `inferno` (a fluid simulation), `plasma`, `lava`, `magma`, `arc`, `aurora`, `corona`, or `none`.

## Properties

| Property            | What it does                              | Values                                                         |
| ------------------- | ----------------------------------------- | -------------------------------------------------------------- |
| `--phlo`            | The effect                                | see above                                                      |
| `--phlo-palette`    | The colours                               | a name, a temperature (`1900k`) or a list (`#000, #06f, #fff`) |
| `--phlo-from`       | Where it is fed                           | `bottom` `top` `left` `right` `edges` `center` `all` `text`    |
| `--phlo-heat`       | Energy                                    | 0 to 2, normally 1                                             |
| `--phlo-speed`      | How fast time runs                        | 0 to 8, normally 1                                             |
| `--phlo-scale`      | Size of the features                      | 0.1 to 12, normally 1                                          |
| `--phlo-spread`     | How much of the element is awake          | 1 everywhere, 0 only hotspots and pointer                      |
| `--phlo-fill`       | Progress, from the left                   | 0 to 1                                                         |
| `--phlo-glass`      | Thick glass in front                      | 0 to 1                                                         |
| `--phlo-bleed`      | How far it may reach outside the element  | px, as in `40px 12px 0`                                        |
| `--phlo-touch`      | Response to the pointer                   | 0 to 3, normally 1                                             |
| `--phlo-calm`       | Strength of firebreaks                    | 0 to 1                                                         |
| `--phlo-sparks`     | Sparks above flames                       | 0 to 4, normally 1                                             |
| `--phlo-pixel`      | Size of one drawn pixel, for a retro look | 1 to 64                                                        |
| `--phlo-colors`     | A limited palette                         | 0 for no limit, or 64, 216, 4096                               |
| `--phlo-resolution` | Render density                            | 0.1 to 3, normally 1                                           |
| `--phlo-seed`       | A different, repeatable variation         | any number                                                     |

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

Palettes: `wood` `coal` `lithium` `strontium` `sodium` `boron` `copper` `indium` `cesium` `potassium` `neon` `argon` `krypton` `xenon` `radon` `hydrogen` `titanium` `workbench` `vga` `aurora` `solar` `mono`.

## Deciding where it burns

Give children of a burning element a role with a class:

| Class         | Meaning                                                          |
| ------------- | ---------------------------------------------------------------- |
| `.phlo-break` | The effect stays calm behind this child, so text stays readable  |
| `.phlo-fuel`  | This child burns                                                 |
| `.phlo-solid` | `inferno` only: flames flow around it and heat it until it glows |
| `.phlo-etch`  | `plasma` only: the text is pressed into the surface as glass     |

Letters are used as shapes when the child has no background of its own. Add `.phlo-box` to use its box instead.

To set a heading itself on fire, give it room above for the flames:

```css
h1 {
  --phlo: fire;
  --phlo-from: text;
  --phlo-bleed: 60px 20px 8px;
}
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
- With `prefers-reduced-motion`, each effect is a single still picture.
- Without WebGL 2, elements get a still gradient in the same colours.
- The kit adds one hidden canvas as the last child of each element, and gives the element `position: relative` and `isolation: isolate` unless your CSS sets them. If you rely on `:last-child` inside such an element, count the canvas.
- `<input>`, `<img>` and other elements that cannot hold children work too. Their canvas sits just before them.
- Flames that reach outside the element need `overflow` to be visible on it and its parents.
- A style sheet loaded from another domain cannot be read by scripts. There, use a class or `data-phlo`.
- Text used as a shape is redrawn on a canvas, which ignores custom variable-font axes. Weight and width are fine.
- Large, fast changes in brightness can trigger seizures in some people. The built-in effects avoid full flashes. Keep it that way with high heat and speed.

MIT licence.
