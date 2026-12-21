# DJS-Wallstreet-Pro AngularJS

![Plugin](assets/images/screenshot.png)


## Developing

-   **Contributors:** DSchuppelius
-   **Version:** 1.16.3
-   **Requires at least:** 5.3
-   **Tested up to:** 6.0
-   **Requires PHP:** 5.6
-   **Requires MySQL:** 5.0
-   **License:** GNU General Public License v3 or later
-   **License URI:** http://www.gnu.org/licenses/gpl.html

## Description

A Plugin to load AngularJS-Script Files on Wordpress (Latest and Legacy).
Includes a local copy of "Material Icons", "Font Awesome" and "Bootstrap Icons"
In addition, a fixed widget area is created that appears on the start page and is minimized on the subpages.

## AngularJS and security

Both bundled versions of AngularJS (1.2.32 and 1.8.2) reached their end of life on 31 December 2021
and get no security fixes. AngularJS runs `{{ ... }}` expressions and `ng-*` attributes inside an
`ng-app` region as code, and neither `kses` nor `esc_html` stops that. So, since 1.13.2:

-   `[ng-app]` and `[ng-form]` (and their `-end` shortcodes) open a region only in posts whose author
    may add scripts anyway (`unfiltered_html`; on multisite only super admins), and in widgets saved
    by such a user (on a single site every widget editor qualifies). Otherwise only the content is shown.
-   AngularJS is only loaded for such posts and widgets.
-   `kses` removes AngularJS directives (`ng-*`, `data-ng-*`, `x-ng-*`, `ng:*`, and the class or id
    `ng-app` of 1.2.x) from all HTML it filters, i.e. from everything written by users without
    `unfiltered_html`.
-   All shortcode attributes are escaped.

Widgets with AngularJS on a multisite have to be saved once by a super admin after the update.
Tests: `php tests/trust.test.php [path-to-wordpress]` (real WordPress files, no database).

Customizer: settings in `wallstreet_pro_options` are registered with `option_setting()`
(`functions/customizer/customizer-angularjs.php`), their default comes only from
`plugin_setup_data.php`. Test: `php tests/customizer-defaults.test.php` (no WordPress).

`php tests/includes.test.php` fails on any `include`/`require` with a relative path.

## Charts

The shortcode `[djs-chart]` draws a chart with Chart.js (served locally, in the look of the theme).

| type                      | draws                                                   |
| ------------------------- | ------------------------------------------------------- |
| `bar`, `hbar`             | bars, upright or lying                                  |
| `line`, `area`            | lines, filled lines                                     |
| `combo`                   | bars with one or more series as a line on top           |
| `pie`, `doughnut`         | shares of a whole                                       |
| `polar`, `radar`          | polar area, radar (net)                                 |
| `scatter`, `bubble`       | point cloud (x/y), bubbles (x/y and a size)             |
| `histogram`               | counts single values in classes                         |

Data comes from attributes, from an address that returns JSON (`src`) or from a table in the
post (`table="next"`). Numbers in a table are read the way the language of the page writes them
(`1.234,5` in German, `1,234.5` in English, `1 234,5` in French) by the number module of the
post types plugin (`window.djsNumber`, from 1.24.0); attributes and JSON stay technical.
Tests: `node --test "tests/*.test.js"`.

    [djs-chart type="bar" labels="A,B,C" values="1;2;3" unit=" EUR" title="Revenue"]
    [djs-chart type="line" table="next" x-title="Month" y-title="Visitors"]
    [djs-chart type="combo" table="next" unit=" EUR" unit2=" %"]
    [djs-chart type="scatter" x="1;2;3;4" values="2,1;3,9;4,2;6,8" x-title="Age" y-title="Price" trend="1"]
    [djs-chart type="bubble" table="next"]
    [djs-chart type="scatter" table="next" log="x" connect="1" x-unit=" Hz" unit=" dB"]
    [djs-chart type="histogram" table="next" log="x" x-unit=" ms"]

Tables for `scatter`: `x | y1 | y2 ...` or `name | x | y`; for `bubble` the last column is the
size (`name | x | y | size`). Further attributes: `series`, `stacked`, `log` (`y`, `x`, `xy`),
`min`, `max`, `x-min`, `x-max`, `x-unit`, `sizes`, `x-key`, `size-key`, `lines`, `dashed`,
`height`, `class`, `id`.

`dashed="3"` draws the named series (numbers or names, like `lines`) as a dashed line without
points and without a filled area - for comparison or estimated values next to the real ones.
It applies to lines only (`line`, `area`, `radar` and the lines of a `combo`).

`connect="1"` joins the points of a `scatter` to a curve and hides them - a line over an axis of
numbers, with `log="x"` for example a frequency response.

`histogram` takes single values (`values`, a table with one column or one column per series)
and draws how many fall into each class. `bins` is the wanted number of classes (roughly - the
limits stay round) or a list of fixed limits (`bins="0;10;100;1000"`), `bin-width` a fixed
width. `log="x"` makes the classes logarithmic (each one wider by the same factor, values above
0 only), `log="y"` the counts.

Chart.js is loaded only where a chart is on the page. Single posts, pages and widgets with a
chart load it from the start; lists (home page, archives, search) only the small stylesheet, the
scripts follow once a chart is actually put out. A shortcode of another plugin that draws with
`djs_chart_shortcode()` is added to the filter `djs_charts_shortcodes`, then the same rules apply
to it:

    add_filter("djs_charts_shortcodes", fn(array $tags): array => [...$tags, "my_chart"]);

## Drawings

`djsDraw` is a central drawing area for sketches true to scale (cuts, sections, floor plans).
The calculator states measures in real units; the area works out the scale itself and draws in
screen pixels, so text and line widths stay the same at every width. It redraws on resize, on
the change between light and dark and before printing.

    [djs-draw id="zn-skizze" title="View of the first panels"]

    var d = djsDraw.create("zn-skizze", { width: 6, height: 2.4, maxWidth: 420, maxHeight: 260 });
    d.rect(0, 0, 6, 2.4, { fill: "primary", level: 2 });
    d.dimH(0, 6, 2.4, "6,00 m");
    d.dimV(0, 0, 2.4, "2,40 m");

The target is the id of a `[djs-draw]` area or an element (for example a result card - the area
then attaches itself there). Commands: `rect`, `line`, `poly`, `circle`, `arc`, `text`, `dimH`,
`dimV`, `note`, `clear`. Colors only by name (`primary`, `secondary`, `success`, `warning`,
`error`, `ink`, `muted`, `surface`), `level` 1-4 for the opacity of a fill, text sizes `s`, `m`,
`l`. A command with a value that is not finite is skipped, after 2,000 commands further ones
are skipped (`d.full`), and an error inside the area never stops the calculator.

Circuit diagrams are not true to scale but drawn on a grid: with `unit` one unit is a fixed
number of pixels (less only if there is too little room) and the symbols keep their size.

    var d = djsDraw.create("weiche", { width: 8, height: 5, unit: 46 });
    d.terminal(0, 0, { name: "+" });
    d.part("capacitor", 1, 0, 4, 0, { name: "C1", value: "4,7 µF" });
    d.part("coil", 4, 0, 4, 2, { name: "L1", value: "0,33 mH", side: "left" });
    d.wire([[4, 0], [6.5, 0]]).node(4, 0).ground(4, 2);

Parts: `resistor`, `coil`, `capacitor`, `ecap`, `speaker`, `source`, `vsource`, `isource`,
`battery`, `diode`, `led`, `zener`, `switch`, `pushbutton`, `lamp`, `fuse`, `crystal`, `varres`,
`voltmeter`, `ammeter`, `motor`, `generator` - each between two points, in any direction, with
`name` and `value` next to it.

Components with several connections sit on the grid and return where their connections are, so
wires can be attached without calculating:

    var ic = d.ic(0, 0, { name: "NE555", left: [["TRIG", 2], ["THR", 6]], right: [["OUT", 3]],
                          top: [["VCC", 8]], bottom: [["GND", 1]] });
    var t = d.transistor(8, 0, { type: "npn" });       // npn, pnp, nmos, pmos -> { b, c, e }
    d.wire([ic.pins.OUT, t.b]);
    var op = d.opamp(4, 3);                            // -> { inv, non, out, vp, vn }
    var g = d.gate(4, 6, { type: "nand", inputs: 2 }); // DIN/IEC, style: "ansi" -> { in, out }
    var tr = d.transformer(8, 6);                      // -> { p1, p2, s1, s2 }
    var p = d.pot(0, 8, 3, 8, { name: "P1" });         // -> { a, b, w }
    var th = d.thyristor(0, 10, 2, 10);                // -> { a, k, g }; d.triac -> { a1, a2, g }
    var k = d.relay(4, 10, { contacts: "co" });        // no, nc, co -> { a1, a2, com, no, nc }
    d.sevenSegment(8, 9, { value: "12.5", height: 2 });          // display with digits
    var s = d.sevenSegment(12, 6, { value: "8", pins: true });   // as a component: pins a-g, dp, com

Existing sketches: a calculator that still builds its SVG itself is taken over after loading.
`djsDraw.adopt(svg)` reads a finished `<svg>` and redraws it in a drawing area, so its text gets
the fixed size. This happens automatically for every `<svg>` in `.djs-sb__out`; switch it off
with `window.djsDrawAuto = false` for a page or `<svg data-djs-adopt="off">` for one image. An
image stays as it is if it contains something the area cannot draw or colors of its own (colors
that carry meaning, such as the rings of a resistor).

A dimension line between any two points, parallel to the measured distance:
`d.dim(x1, y1, x2, y2, "3,61 m", { side: "above" })` (`above`, `below`, `left`, `right`).

### Bodies in space

With `view` the drawing area draws bodies in space. They are not rendered on a canvas of their
own: for the direction of view they are turned into flat polygons, lines and texts, so they look
and behave like every other sketch (fixed text size, colors of the theme, light and dark, print,
"save as image"). The projection is parallel, without a vanishing point - lengths stay
comparable. Axes: x to the right, y to the back, z up.

    [djs-draw id="treppe" title="Stairs"]

    var d = djsDraw.create("treppe", { view: "iso", rotate: true, maxWidth: 420, maxHeight: 320 });
    d.box(0, 0, 0, 3, 2, 1.5, { fill: "primary" });              // x, y, z, width, depth, height
    d.cylinder(4.5, 1, 0, 0.8, 2, { fill: "secondary" });        // centre of the base, radius, height
    d.cylinder(0, 0, 1, 0.03, 0, { to: [2, 0, 2.4] });           // slanted, up to a point (handrail)
    d.cylinder(6.8, 1, 0, 0.8, 1.6, { r2: 0 });                  // r2: radius at the other end, 0 = cone
    d.sphere(8.8, 1, 0.8, 0.8);
    d.prism([[0, 0], [3, 0], [3, 1.2], [1.5, 2.2], [0, 1.2]], { plane: "xz", from: 3.5, depth: 2.5 });
    d.face([[0, 0, 2], [3, 0, 2], [1.5, 1, 3]], { fill: "warning" });
    d.mesh([[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]], [[0, 2, 1], [0, 1, 3], [1, 2, 3], [0, 3, 2]]);
    d.line3(0, 0, 0, 0, 0, 3, { dash: true });
    d.text3(4.5, 1, 2, "Tank", { anchor: "middle", valign: "bottom" });
    d.dim3([0, 0, 0], [3, 0, 0], "3,00 m", { dir: "-y" });

| Option           | Meaning                                                                              |
| ---------------- | ------------------------------------------------------------------------------------ |
| `view`           | `iso`, `dimetric`, `front`, `back`, `side` (from the right), `left`, `top` or `{ yaw: 30, pitch: 20 }` in degrees |
| `rotate: true`   | the view can be turned: drag with the mouse (on a phone: swipe sideways), arrow keys; Home, a double click or "Reset" returns to the start. Scale and frame stay put while turning |
| `views: true`    | buttons below the drawing switch the view of the same model: "3D" (the view from `view`) and flat from the front, from the side and from above. Own choice as a list, e.g. `["3d", "front", "top"]`. Works with and without `rotate`; a flat view fills the area, the chosen view stays after a new calculation |
| `hidden: "dash"` | hidden edges of all bodies dashed (also per body; `"none"` switches them off)         |
| `shadow: true`   | shadow on the floor; the light stays fixed in space (from the front left, above). What lies flat on the floor lies under the shadow; glass and bodies with `shadow: false` cast none |
| `behind`         | dimensions and texts behind a body: `"faint"` (default), `"show"` or `"hide"`; also per `dim3`/`text3`. A text inside a body belongs to it and stays visible |
| `fullscreen`     | with `rotate` or `views` the bar shows "Full screen": the drawing fills the screen (beyond `maxWidth`/`maxHeight`), on a phone a finger also tilts it there; Esc or "Close" puts it back. `fullscreen: false` removes the button |
| `zoom`           | with `rotate` or `views` the drawing can be zoomed up to 800 % (see below). `zoom: false` switches it off |

Changes of the view (buttons, arrow keys, reset) glide over in about 0.3 s, the frame with them;
with "reduce motion" set in the system the view jumps.

Zoom enlarges the scale only: texts and lines keep their size, as at every width of the drawing
area. The frame stays where it is and cuts off what reaches beyond it.

| Zoom           | Mouse and keyboard                                  | Touch                         |
| -------------- | --------------------------------------------------- | ----------------------------- |
| in and out     | "−", "+" in the bar; Ctrl + wheel or two fingers on the trackpad (in full screen the wheel alone); keys `+` and `−` | two fingers |
| move the detail | Shift + drag or the middle button (without `rotate`: drag); Ctrl + arrow keys (without `rotate`: arrow keys) | two fingers (without `rotate`, in full screen: one) |
| whole drawing  | the level in the bar ("150 %"), key `0`; Home, a double click, "Reset" and the view buttons also return to the start view | - |

The detail stays when the view turns, in full screen and after a new calculation. "Save as image"
saves the detail as it is seen; printing shows the whole drawing.
Tests: `node --test "tests/*.test.js"` (zoom: `tests/djs-draw-zoom.test.js`).

`prism` pulls an outline along the third axis - `plane: "xy"` (floor plan), `"xz"` (front
view) or `"yz"` (side view), from `from` over `depth`: roofs, profiles, L shapes, the notched
stringer of a staircase. Options of the bodies: `fill` (a color name, `"none"` = edges only),
`level` 1-4 (how strong the color is - faces are always opaque and shaded by their position),
`glass: true` (see-through), `stroke`, `width`, `edges: false`, `order`, `shadow: false`. `dim3` moves its
dimension line out in the direction `dir` (`"x"`, `"-x"`, `"y"`, `"-y"`, `"z"`, `"-z"` or
`[dx, dy, dz]`), without it away from the middle of the drawing. The flat commands `rect`,
`line`, `poly` and `text` lie on the floor (z = 0).

`mesh(points, faces, opts)` draws a net of corners and faces (corner numbers, triangles or
polygons), for example from an STL file, up to 30,000 each. A closed net (every edge once in each
direction) becomes one body: back faces are left out, triangles of one flat side become one
polygon without seams. An open net (terrain, a skin) is seen from both sides. A run of `face`
calls with the same options that together close a hull (an STL file triangle by triangle) is
turned into such a body as well - much faster and without the diagonals of the triangles.

Back faces are left out and the bodies are drawn from back to front. The order is right for
bodies that do not run through each other; an outline with inward corners is split into simple
parts for this by itself, and bodies stuck into each other (a purlin in a rafter, crossed beams)
are cut at the faces of the other. Glass stays whole. Where the order is still not clear (a body
entirely inside another), `order` helps: higher values are drawn later. The script for bodies (`assets/js/djs-draw-3d.js`) is
only loaded on pages whose content names `view` or one of these commands; otherwise the drawing
area fetches it when the first such drawing appears. Everything is described at the top of
that file.

### Switching between views in the same place

Several views can share one place, one of them is shown - for example the flat sketch and the
body in space. Only attributes are needed:

    <div data-djs-switch="stairs">
        <div data-djs-switch-label="2D"> ... sketch ... </div>
        <div data-djs-switch-label="3D"> ... drawing area with view ... </div>
    </div>

Buttons with the labels appear above the views. Shown first is the view with
`data-djs-switch-active`, otherwise the first one. The value of `data-djs-switch` is a name:
the choice applies to every switch of that name on the page and stays when a calculator
rebuilds its output (until the page is left). With a single view there are no buttons; printed
is the view that is shown. New switches are found by themselves, `djsDraw.switchViews(element)`
builds one at once.

Without a script of its own: `<div data-djs-draw='{"width":6,"height":2.4,"items":[["rect",0,0,
6,2.4,{"fill":"primary"}],["dimH",0,6,2.4,"6,00 m"]]}'></div>` - redraws when the attribute
changes. All options are described at the top of `assets/js/djs-draw.js`.
