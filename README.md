# Color Fun

An ad-free coloring app for kids 3 to 7, made for family and friends. It runs in Safari on iPad and iPhone and works offline once added to the home screen.

- Eight modes:
  - **Color**: free coloring; the dancer button makes the finished picture dance to a little tune
  - **Numbers**: color by number, by sum (`2+3`) or by sight word (`the`); tapping a color reads its word aloud
  - **Dots**: connect the dots, counting by 1, 2, 5 or 10; the easy level always points at the next dot, the others only at the start or when the child is stuck
  - **Find**: small things hide in the picture, almost the same color as their hiding place; three levels, new places every time.
    Tap a thing in the list for a hint
  - **Monsters**: build a monster from parts, then color it like any other picture
  - **Scratch** and reveal, **Mirror** painting (blank pages), **Puzzle** (4, 6 or 9 pieces). Find and Puzzle use the child's own coloring when there is one
- Stickers in every mode except puzzle and find: tap to add, drag to move, tap to change size, drag off the picture to remove
- Tap-to-fill, marker, crayon, paintbrush, glitter and eraser
- Brushes stay inside the lines by default (toggle with the brick button)
- Pictures save automatically on the device
- No ads, no accounts, no tracking, nothing locked

## Code

`app.js` is the app. `monster.js` (monster parts), `find.js` (hidden things) and `dance.js` (dancing and its tune) hold the larger pieces. No build step.

## Adding a picture pack

Packs live in `art/<pack>.js`, their game data in `art/extras/<pack>.js`; register both in the two `index.js` files. A picture is an SVG with `viewBox="0 0 1000 1000"` (white closed shapes, 8px black outline) or a line art PNG (`src`, 1536 square, 16 grays) with a small `thumb`.

Extras, per picture: `colors` is a list of `[x, y, '#hex']` points, one inside each space; `dots` is the connect-the-dots path around the main subject; `bg` is the background color used when the app shows the picture already colored in. There are three ways to make them:

- **From flat colored cartoons** (Creature Friends, Valentine's, Sports, Dinosaurs): black closed outlines, one flat color per space, white background. List them in `tools/packs.json` and run `tools/import-colored.js <folder>`. It makes the line art, thumbnail, colors and dots, and prints `MIXED` when a space holds two colors, which means its outline has a gap.
- **Drawn with code** (Thanksgiving, Christmas, Winter, Yummy Friends): edit `tools/seasonal/<pack>.js` (helpers in `draw.js`) and run `tools/build-seasonal.js [previewDir] <pack>`.
- **From plain line art** (New Friends): `tools/build-friends.js`, with the colors listed by hand.

The first six packs were made by hand; `tools/render-art.js` and `tools/render-extras.js` draw them for checking.

Keep picture ids: children's saved pictures are stored under them.

## Before every commit

The tools need Playwright and use the installed Chrome: set `NODE_PATH` to a `node_modules` folder that has it.

    node tools/check-art.js           # every picture: closed spaces, no leaking fill, data for the games
    node tools/check-app.js           # plays every mode with touches, at iPad sizes
    node tools/contact-sheet.js out creatures sports   # pictures to look at
    node tools/build-sw.js            # offline file list and version; without it devices keep the old version
    node tools/build-sw.js --check

## Preview locally

    python -m http.server 8080

Then open http://localhost:8080/. The offline cache is off there, unless the address ends in `?offline`.
