# Color Fun

An ad-free coloring app for kids 3 to 7, made for family and friends. It runs in Safari on iPad and iPhone and works offline once added to the home screen.

- Ten modes:
  - **Color**: free coloring; the dancer button makes the finished picture dance to a little tune
  - **Numbers**: color by number, by sum (`2+3`) or by sight word (`the`); tapping a color reads its word aloud
  - **Dots**: connect the dots, counting by 1, 2, 5 or 10; the easy level always points at the next dot, the others only at the start or when the child is stuck
  - **Find**: small things hide in the picture, almost the same color as their hiding place; three levels, new places every time.
    Tap a thing in the list for a hint
  - **Monsters** and **Robots**: build one from parts, then color it like any other picture. A robot has its own dance: stiff
    poses and beeps, and its arms, head and antenna move on their own, in the child's colors
  - **Draw**: learn to draw. 31 small lessons, easy to hard (one, two or three dots), show a few new lines at a time. The child
    traces them, or copies them from a card beside the page (tap the card to make it as big as the page, for drawing on real paper).
    Or the child traces a photo from the device. Nothing is judged, and "next" always works. At the end the guide goes away and the child's
    own lines become a picture to color
  - **Scratch** and reveal, **Mirror** painting (blank pages), **Puzzle** (4, 6 or 9 pieces). Find and Puzzle use the child's own coloring when there is one
- Stickers in every mode except puzzle and find: tap to add, drag to move, tap to change size, drag off the picture to remove
- Tap-to-fill, marker, crayon, paintbrush, glitter and eraser
- Brushes stay inside the lines by default (toggle with the brick button)
- Pictures save automatically on the device
- No ads, no accounts, no tracking, nothing locked

## Code

`app.js` is the app. `monster.js` (monster parts), `find.js` (hidden things) `dance.js` (dancing and its tune), `robot.js` (robot parts), `robot-dance.js` and `learn.js` (showing a lesson, loading a photo, finding the spaces in a wobbly drawing) hold the larger pieces. No build step.

## Builders

Monsters and robots share one builder (`MAKERS` in `app.js`). Parts are lists; a saved monster or robot holds the place of each part in its list, so only add parts at the end. The lists are saved as `monster-list` and `robot-list`; an entry without a `type` is a monster.

## Drawing lessons

Lessons are drawn with code in `tools/lessons/subjects.js` (helpers in `draw.js`); `node tools/build-lessons.js` writes them to `art/lessons.js`. Each step is a few lines. What a later shape covers is left out of the earlier ones, so no step shows a line that has to be erased. Keep lesson ids.

A drawing is an entry in `drawing-list`, its lines are saved as `learn:<id>:ink` and its colors as `learn:<id>`. A child's lines do not quite meet, so `findSpaces` in `learn.js` closes small gaps before the spaces are filled.

A photo is made smaller, shown under the page and only kept in memory. It is never saved, and nothing is ever sent anywhere.

There are no lessons for other words: the app has no AI and no server, every lesson is drawn beforehand.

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
    node tools/check-robots.js        # every two robot parts together: spaces, edges, the dance
    node tools/check-lessons.js       # every lesson drawn like a child would: a tap fills its space, never the page
    node tools/sheets.js out robots   # robots to look at; `lessons` shows every lesson step by step
    node tools/contact-sheet.js out creatures sports   # pictures to look at
    node tools/build-sw.js            # offline file list and version; without it devices keep the old version
    node tools/build-sw.js --check

## Preview locally

    python -m http.server 8080

Then open http://localhost:8080/. The offline cache is off there, unless the address ends in `?offline`.
