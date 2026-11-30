# DJS-Wallstreet-Pro AngularJS

![Plugin](assets/images/screenshot.png)


## Developing

-   **Contributors:** DSchuppelius
-   **Version:** 1.5.0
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
