# Studwall

Draw walls to scale in feet and inches. Drag studs, plates, windows, doors, drywall, shelves and more onto a wall, and the framing around openings is worked out for you.

## Use it

- **Add a part:** drag it onto the wall, or tap it to drop it in the middle of the view.
- **Move or resize:** drag the part or its handles. On a touch screen, tap a part first, then drag it. Dragging anywhere else pans.
- **Reach a part underneath:** tap the same spot again.
- **Nudge by 1/16":** drag parts, use the arrow keys or the + and - buttons, or drag left and right on any number. Change the step under **Wall > Snapping**.
- **Type exact sizes:** fields accept `8' 1 1/8"`, `8ft 2in`, `5 1/2` or `97.125`. Every length field has its own **in / ft** switch, which sets how it's shown, what a plain number means, and whether the + and - buttons move by a small step or a foot.
- **Windows and doors:** adding one to a framed wall adds king studs, jack studs, a header, a sill and cripples. Move it and the framing follows.
- **Cut list and Save image** are in the top bar.

| Keys                  | Action                       |
| --------------------- | ---------------------------- |
| Arrows / Shift+arrows | Move by one step / by 1 foot |
| Ctrl/Cmd + Z, Shift+Z | Undo, redo                   |
| Ctrl/Cmd + D, A       | Duplicate, select all        |
| Delete, Esc           | Delete, clear selection      |
| `[` and `]`           | Previous / next part         |
| Alt while dragging    | Ignore nearby parts          |
| Shift+click or drag   | Select several               |
| Wheel, Ctrl/Cmd+wheel | Pan, zoom                    |

Lumber is drawn at its actual size, so a 2×4 is 1 1/2" × 3 1/2". Header sizes are a drawing default, not engineering: check them against your local code.

Projects are saved in the browser's local storage. Use **Projects > Save backup file** to move one to another device.

## Develop

Needs Node 22.12 or later.

```sh
npm install
npm run dev     # local server
npm run check   # everything CI runs: lint, formatting, tests, build
npm run format  # fix formatting
```

- `src/lib` holds the rules, with no React in it: units, snapping, framing, storage, cut list.
- `src/components` holds the canvas and panels.

## Deploy

1. Push to a GitHub repository with a `main` branch.
2. In **Settings > Pages**, set **Source** to **GitHub Actions**.
3. Push to `main`, or re-run the CI workflow.

Every push to `main` that passes linting, formatting, tests and the build is published. Pull requests are checked but not published. Asset paths are relative, so any repository name works.
