# Brief for the Tentful agent: FreeView's cover looks as Projector slide backgrounds

**Goal.** Offer the ten background looks picked in FreeView's Cover Shader Lab as choices for the
animated background of Projector slides in Tentful (`~/Developer/tentful-app`). They should be drawn
in the tent's own palette, the way FreeView draws them in each deck's brand colours.

## Where the looks come from (read these, don't retype them)

- **Shader source:** `~/Developer/freeview-app-cover-looks/fvslide.js`. This is the GitHub repo
  fbmore/freeview-app on branch `cover-looks`. Read these two parts:
  - **`const SHADERS = {...}`**: one row per look, giving
    `[style, scale, colour amount, detail, speed, angle°, calm, vignette, grain, seed]`.
  - **`const FRAGMENT = ...`**: WebGL 1 GLSL. The looks are the `style == N` branches after the
    comment "The lab's looks".
    - It also holds the helpers `hash`, `hash2`, `noise`, `fbm`, `rot` and `bayer4`, and the shared
      finish: calm behind the title, then vignette, then film grain.
    - Styles 101–103 are FreeView's older Mesh Gradient, Waves and Spotlight. Leave them out.
- **Live playground:** `~/Developer/freeview-app-shader-lab/lab/cover-shaders.html` (open it as a
  file). It has every look with sliders and brand palettes, so you can compare against it.

## The ten looks

They are listed with FreeView's ids and the settings FreeView uses.

| Look | id | style | Notes |
|---|---|---|---|
| Aurora | aurora | 0 | subtle (colour 0.36), bands flipped (angle −180°) |
| Grain Gradient | grain | 5 | soft two-colour gradient with grain |
| Halftone | halftone | 6 | very faint (colour 0.07), as picked |
| Lava | lava | 13 | blobs (metaballs) |
| Dither | dither | 15 | ordered dithering; cells are at least 2 real pixels |
| Plasma | plasma | 18 | slow colour fields |
| Paper Cut | papercut | 26 | layered paper waves |
| Caustics | caustics | 29 | light through water, speed 0.64 |
| Confetti | confetti | 30 | falling shapes in accent, second and text colours |
| Mosaic | mosaic | 35 | tiles |

Four looks didn't keep the settings they were picked with. Lava, Plasma, Paper Cut and Caustics came
out of the lab with Halftone's colour amount of 0.07, which made them almost blank. FreeView uses
colour 1 and scale 1 for those four. Use the same values unless the user says otherwise.

## How it fits Tentful (what was seen in the code; check it yourself)

- **Where the backgrounds are drawn now:**
  - `src/components/room/ShaderBackground.tsx` draws the Projector background. It is one WebGL 1
    canvas with modes photo, photo_shader and generative (`uMode`).
  - The palette is `uC1`–`uC3`, from `resolvePalette`.
  - The canvas also draws the QR accent mask, the chrome pill and grain, adapts its render scale, and
    handles reduced motion and context loss.
  - The settings schema is `backgroundSchema` in `src/lib/coverBackground.ts`, with tests in
    `coverBackground.test.ts`. The editor is `src/components/room/BackgroundInspector.tsx`.
- **Suggested shape:**
  - Add a `look` setting to the generative mode.
  - The default stays Tentful's current generative look, so existing tents don't change.
  - The new looks replace only the generative background colour. Everything after it stays as it is:
    the QR plate mask (no accents over the code or its quiet zone), the pill and its shadow, the grain
    pass, and the scrim.
  - In BackgroundInspector, give each look a live tile, the way the photo effects are shown.
- **Colours.** FreeView's looks take four colours: background, accent, text, and a second colour that
  is the accent mixed 45% toward the text. Map Tentful's palette onto them. For example, the darkest
  colour is the background, the most saturated is the accent and the lightest is the text. Check the
  result on a light tent and a dark tent.
- **Coordinates.**
  - FreeView's `uv` runs from the top down (`uv.y = 1.0 - gl_FragCoord.y / res.y`). Tentful's `vUv`
    runs from the bottom up, so flip it once at the top of each look.
  - Details measured in pixels (Dither cells, grain, Grain Gradient's speckle) use `fc`, a coordinate
    on a 1920-wide slide. That keeps them the same at any render scale, which matters because Tentful
    drops to 75% and 50%.
- **"Calm behind the title."** In FreeView this blends the left two-thirds back to the background,
  because a FreeView cover's title sits on the left. Tentful's slides lay out differently. Drop it, or
  turn it on only for layouts with text on the left; the scrim may already do this job.
- **Speed.** FreeView runs each look's clock at its `speed` from the table. Tentful has its own
  `SPEED_MAX`, so keep one clock and scale it.
- **Performance.** Caustics, Lava and Confetti loop the most. Check them on the 50% render scale on a
  slow machine or a projector laptop.

## Done means

- Each look can be chosen in the Projector slide background editor and shows live in the tent's
  colours.
- Existing tents look exactly as before.
- The QR code is never covered.
- Reduced motion shows a still frame.
- The schema tests pass.
- Checked in the browser with the local shader harness (see Tentful's memory note
  "shader-visual-harness").
- Follow Tentful's own rules for commits and deploys.
