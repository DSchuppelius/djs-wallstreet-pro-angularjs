# DJS-Wallstreet-Pro AngularJS

![Plugin](assets/images/screenshot.png)


## Developing

-   **Contributors:** DSchuppelius
-   **Version:** 1.9.0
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
post (`table="next"`).

    [djs-chart type="bar" labels="A,B,C" values="1;2;3" unit=" EUR" title="Revenue"]
    [djs-chart type="line" table="next" x-title="Month" y-title="Visitors"]
    [djs-chart type="combo" table="next" unit=" EUR" unit2=" %"]
    [djs-chart type="scatter" x="1;2;3;4" values="2,1;3,9;4,2;6,8" x-title="Age" y-title="Price" trend="1"]
    [djs-chart type="bubble" table="next"]
    [djs-chart type="scatter" table="next" log="x" connect="1" x-unit=" Hz" unit=" dB"]
    [djs-chart type="histogram" table="next" log="x" x-unit=" ms"]

Tables for `scatter`: `x | y1 | y2 ...` or `name | x | y`; for `bubble` the last column is the
size (`name | x | y | size`). Further attributes: `series`, `stacked`, `log` (`y`, `x`, `xy`),
`min`, `max`, `x-min`, `x-max`, `x-unit`, `sizes`, `x-key`, `size-key`, `lines`, `height`,
`class`, `id`.

`connect="1"` joins the points of a `scatter` to a curve and hides them - a line over an axis of
numbers, with `log="x"` for example a frequency response.

`histogram` takes single values (`values`, a table with one column or one column per series)
and draws how many fall into each class. `bins` is the wanted number of classes (roughly - the
limits stay round) or a list of fixed limits (`bins="0;10;100;1000"`), `bin-width` a fixed
width. `log="x"` makes the classes logarithmic (each one wider by the same factor, values above
0 only), `log="y"` the counts.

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

Without a script of its own: `<div data-djs-draw='{"width":6,"height":2.4,"items":[["rect",0,0,
6,2.4,{"fill":"primary"}],["dimH",0,6,2.4,"6,00 m"]]}'></div>` - redraws when the attribute
changes. All options are described at the top of `assets/js/djs-draw.js`.
