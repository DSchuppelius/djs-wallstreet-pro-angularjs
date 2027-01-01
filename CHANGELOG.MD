### Versionhistory

#### Version 1.17.0:
    1. Charts in print: before printing, every chart is redrawn at most 660 px wide (as before)
       and now also at most 240 px high. With the 22rem of the screen a chart was about 10 cm high
       on paper and, being unbreakable, jumped to the next page as a whole - the calculator above
       it would otherwise have fit on one sheet. Text keeps its size, only the plot gets flatter.
       Horizontal bars with more than six rows keep their height (every row needs room for its
       label), so do charts with a fixed aspect ratio. After printing the box gets its own width
       and height back
    2. Measured on 14 calculators with a chart on all seven sites (Chromium, A4, together with the
       print view of theme 3.95.0): 4 more calculators fit on one page without a page break
       (microwave time, gear development, gear steps, VM host)
    3. Tests: tests/djs-charts-repaint.test.js (size while printing, own sizes restored, low box,
       horizontal bars with 6 and 7 rows, fixed aspect ratio)

#### Version 1.16.3:
    1. .htaccess: Git data, tests and command line scripts are no longer delivered by Apache (404).
       Before, .git/config could be read where the plugin is a Git working copy, and the tests
       could be run by visitors

#### Version 1.16.2:
    1. Side bars (widget areas "Home right/left fixed-sidebar"): they are a page region of their
       own with a name (<aside aria-label>). Until now their content belonged to no region at all,
       a screen reader could not jump to it (axe "region", found live on every page that shows a
       side bar). Look and behaviour stay the same
    2. Tests: tests/side-bars.test.php

#### Version 1.16.1:
    1. Drawings and charts: muted text reaches 4.5:1 on the surface of the dark scheme. The note
       under a drawing, the buttons to save it and to switch the view, the hint to drag it and
       the note of a chart (failed, empty) were dimmed with opacity 0.55 to 0.75 - measured live
       on the stair calculator 3.1 to 4.3:1. They now use the token of the theme
       (--text-muted-share, 92 % without the theme, theme 3.63.11). The view buttons get a
       stronger border on hover, the text alone hardly brightens any more
    2. Tests: tests/muted-text.test.js - no fixed value below 92 % for text in assets/css, the
       exceptions (disabled zoom step, the chart area while loading) with a reason

#### Version 1.16.0:
    1. Charts: new filter djs_charts_shortcodes - other plugins add their own chart shortcodes
       (drawn with djs_chart_shortcode()) to the check that decides whether a page loads
       Chart.js. The same rules as for [djs-chart] then apply to them: single posts, pages and
       widgets load from the start, lists only once a chart is actually put out. Until now such
       a plugin had to answer the filter djs_charts_needed itself, which knows nothing about
       lists: the home page loaded Chart.js and djs-charts.js (about 85 kB compressed) because a
       listed post contained [djs_stat_chart] - the post is not even shown on the home page
    2. Charts: switching between light and dark no longer runs on every change of a class or
       style at <html>. The theme switches several of them that have nothing to do with the
       colors (loading screen, navigation, font size); each one read every color through helper
       elements again and redrew every chart - 20 such changes on a page with six charts cost
       about 2.5 s of main-thread time. Now a short key of everything the colors depend on
       (scheme, system setting, text color, font, the color variables) is compared first; only a
       real change reads the colors and redraws (0 redraws, 11 ms for the same 20 changes)
    3. Tests: tests/charts-loading.test.php has 21 cases (new: a listed post that is not put out
       at all, and a shortcode of another plugin registered through the filter - single view,
       list not shown, as an excerpt, with the full text, junk in the filter, no filter);
       tests/djs-charts-repaint.test.js runs the whole script in a mocked page and counts colour
       reads and redraws (class noise, scheme switch, system setting with light-dark() variables,
       other font or text color, printing)

#### Version 1.15.1:
    1. Charts: lists (home page, archives, search) no longer load Chart.js just because one of the
       listed posts contains a [djs-chart]. Lists usually show posts as an excerpt, the chart is
       not on the page at all - the home page still loaded 260 kB of script for it. The scripts
       are now loaded when a chart is actually put out (shortcode or <canvas data-djs-chart> in
       the content); only the small stylesheet is there from the start. Single posts and pages,
       widgets and posts with their own script (new Chart) load as before
    2. Charts: a [djs-chart] the check could not see beforehand (do_shortcode() in a template)
       now loads its scripts itself - before, such a chart stayed empty
    3. Test: tests/charts-loading.test.php runs 14 cases (single view, list with excerpts, list
       with full content, content rendered only in the <head>, widgets, own script, feed)

#### Version 1.15.0:
    1. Charts: new attribute dashed for [djs-chart] / data-dashed - the named series (numbers or
       names, like lines) run as a dashed line without points and without a filled area, for
       comparison or estimated values next to the real ones. Lines only (line, area, radar and
       the lines of a combo)
    2. Test: series by number or name (tests/djs-charts.test.js)

#### Version 1.14.2:
    1. Files are included with their full path (__DIR__). A bare file name is looked up in the
       current working directory first: WP-CLI run in the theme folder found the theme's files
    2. Test: tests/includes.test.php fails on any include with a relative path

#### Version 1.14.1:
    1. Customizer defaults only from the setup: every setting in wallstreet_pro_options is
       registered with option_setting() (functions/customizer/customizer-angularjs.php), which takes
       the default from plugin_setup_data.php. Before, every registration brought its own copy of the
       value (modules, version, locale, colors and symbol fonts of the widget bar) - the same values
       so far, but a second place to keep in step. The theme sets the same defaults itself since
       3.48.2; with an older theme or another theme they come from the plugin
    2. Colors of the widget bar: functions/scripts.php compares the saved colors with the defaults
       of the setup instead of its own copies of #cccccc and #ffffff; the output is the same
    3. Test: tests/customizer-defaults.test.php - with the theme DJS-Wallstreet-Pro and with another
       one every option comes from option_setting() with the value of the setup, switches have
       true/false, the version is one of the choices; the colors are written only when they differ
       from the defaults and are valid

#### Version 1.14.0:
    1. Bodies in space: zoom for drawings with rotate or views, up to 800 %. The scale grows,
       texts and lines keep their size; the frame stays and cuts off what reaches beyond it
       1. "−", the level ("100 %" - back to the whole drawing) and "+" in the bar
       2. Ctrl + wheel and two fingers on the trackpad zoom at the pointer, in full screen the
          wheel alone; on a phone two fingers zoom and move (the page neither scrolls nor zooms
          along); keys + and −, 0 for the whole drawing
       3. Move the detail: Shift + drag or the middle button, Ctrl + arrow keys; without rotate
          plain drag and the arrow keys (a finger only in full screen - on the page it scrolls)
       4. The detail stays while turning, in full screen and after a new calculation; the view
          buttons, "Reset", Home and a double click show everything again and glide with the view
       5. "Save as image" saves the detail as seen, printing shows the whole drawing
       zoom: false switches it off. Test: tests/djs-draw-zoom.test.js

#### Version 1.13.2:
    1. Security: the attributes of [ng-app] and [ng-form] went into the HTML unescaped, so
       [ng-app id='x" onfocus="..."'] put script into the page for anyone who may write posts
       (contributors and up; on multisite also editors and site admins, who lack unfiltered_html).
       All attributes are escaped now: names and controllers are plain identifiers, classes go
       through sanitize_html_class, style through the CSS filter of kses
    2. Security: AngularJS runs {{ ... }} and ng-* attributes as code inside an ng-app region, and
       kses keeps data-ng-app. Now
       1. [ng-app], [ng-form] and their -end shortcodes open a region only in posts whose author
          has unfiltered_html and in widgets saved by such a user (single site: all widget
          editors); otherwise only the content is shown
       2. AngularJS is only loaded for such posts and widgets
       3. kses removes AngularJS directives (ng-*, data-ng-*, x-ng-*, ng:*, class/id ng-app of
          1.2.x) from all HTML it filters - with the parser kses itself uses (legacy or HTML API)
       Widgets with AngularJS on a multisite must be saved once by a super admin after the update.
       Both bundled AngularJS versions (1.2.32, 1.8.2) are end of life since 2022 (no security fixes)
    3. Security: the widget colours are only written into the <style> block as valid hex colours;
       the settings angularjs_version (one of the bundled versions) and the colours (hex) are
       validated when saved. [ng-locale-load] accepts only locale names
    4. Every PHP file stops when called directly (ABSPATH guard)
       Test: tests/trust.test.php (real WordPress files, no database)

#### Version 1.13.1:
    1. Fixed: charts from a table read numbers in the notation of the page with the number module
       of the post types plugin (window.djsNumber, from 1.24.0). On an English page "1,234" was
       1.234 instead of 1234; a real minus sign (−5) lost its sign; on a German page "1.5" was 15.
       Attributes and JSON stay technical; without the module numbers are read as before.
       Test: tests/djs-charts.test.js

#### Version 1.13.0:
    1. Bodies in space: bodies stuck into each other (a purlin in a rafter, crossed beams)
       are cut at the faces of the other, so each piece finds its place from back to front.
       Glass stays whole; order still decides for a body entirely inside another
    2. Nets of triangles and polygons: d.mesh(points, faces, opts), for example from an STL
       file (up to 30,000 corners and faces)
       1. A closed net becomes one body: back faces are left out and the triangles of a flat
          side become one polygon - no diagonals, no seams. An open net (terrain, a skin) is
          seen from both sides
       2. A run of face() calls with the same options that closes a hull (an STL file drawn
          triangle by triangle) becomes such a body by itself - turning a model of 1,500
          triangles takes about an eighth of the time
    3. Dimensions and texts behind a body are drawn faint instead of on top (option behind:
       "faint", "show" or "hide"; also per dim3/text3). A text inside a body stays visible
    4. Shadow on the floor with shadow: true - light fixed in space from the front left;
       what lies flat on the floor stays under the shadow, glass casts none
    5. Changes of the view (buttons, arrow keys, reset) glide over in about 0.3 s and the
       frame follows; with "reduce motion" the view jumps as before. Dragging out of a flat
       view widens the frame smoothly. Printing shows the end of a running change
    6. "Full screen" next to "Save as image" for drawings with rotate or views: the drawing
       fills the screen in a dialog (beyond maxWidth/maxHeight), a finger tilts it there as
       well; Esc or "Close" puts it back in its place, printing closes it first.
       fullscreen: false removes the button

#### Version 1.12.1:
    1. Bodies in space: an outline with inward corners lost side faces and edges when
       several of its corners lay on one line - typically a staircase with equal steps (all
       inner corners on the pitch line) or a corner in the middle of a straight edge. The
       outline is now split so that every edge of the outline stays the side of a part

#### Version 1.12.0:
    1. Switch between views in the same place: a container with data-djs-switch shows one of
       its children marked with data-djs-switch-label and puts buttons with these labels
       above them - for example "2D" for the flat sketch and "3D" for the body in space
       1. The value of data-djs-switch is a name: the choice applies to every switch of
          that name on the page and stays when a calculator rebuilds its output
       2. With a single view there are no buttons; printed is the view that is shown
       3. The drawing area is also loaded on pages whose content names data-djs-switch

#### Version 1.11.0:
    1. Drawing area, bodies in space: change of view between 3D and flat. With views: true
       buttons below the drawing show the same model in 3D (the view from view), from the
       front, from the side and from above; an own choice is given as a list (views: ["3d",
       "front", "top"]). Works with and without rotate
       1. A flat view fills the drawing area. Turning out of it returns to the frame for
          turning; the chosen view stays after a new calculation and is what gets printed
          and saved
       2. With the buttons, "3D" takes the place of "Reset"

#### Version 1.10.0:
    1. Drawing area: bodies in space. With the option view (iso, dimetric, front, back, side,
       left, top or yaw/pitch in degrees) djsDraw draws boxes, cylinders (also slanted, cones
       and truncated cones), spheres, extruded outlines (d.prism: roofs, profiles, notched
       stair stringers), free faces, lines, texts and dimension lines in space (d.box,
       d.cylinder, d.sphere, d.prism, d.face, d.line3, d.text3, d.dim3)
       1. No canvas of its own: the bodies are turned into flat polygons and lines for the
          direction of view, so text sizes, the colors of the theme, light and dark, print
          and "save as image" work as for every sketch. Parallel projection - lengths stay
          comparable
       2. Faces are opaque and shaded by their position, back faces are left out, bodies are
          drawn from back to front (an outline with inward corners is split into simple
          parts for this). Options: glass, hidden edges dashed, edges only, order
       3. rotate: true - the view can be turned by dragging (on a phone: swiping sideways),
          with the arrow keys, and reset with Home, a double click or a button. Scale and
          frame stay put while turning; the turned view is what gets printed and saved
       4. The script for this (assets/js/djs-draw-3d.js) is only loaded on pages that name
          view or one of the commands, and fetched on demand everywhere else. Filter
          djs_draw_3d_needed
    2. Drawing area: d.dim draws a dimension line between any two points, parallel to the
       measured distance (so far only horizontal and vertical ones)

#### Version 1.9.3:
    1. Sketches that were taken over (and every drawing with shrinkText): a centred label that
       stands in a filled area and is wider than it - the size of a narrow part in a cutting
       plan - ran into the neighbouring parts. It is now set upright if it fits that way, and
       otherwise made smaller (never below 7 px) until it fits along the longer side

#### Version 1.9.2:
    1. Charts in print: legend, axis labels and grid were drawn for the screen - light text of a
       dark page ended up on white paper, and a chart wider than the sheet was squeezed, its
       legend with it. Before printing every chart is now redrawn in the light scheme with
       black text, in the width of the paper and at double resolution; afterwards it returns
       to the look of the page

#### Version 1.9.1:
    1. Sketches that were taken over (djsDraw.adopt): on a narrow area their labels ran into
       each other, because these drawings were laid out for text that shrinks with the image.
       Their text now shrinks with the drawing as soon as it is narrower than at full size -
       down to 9 px, and step by step to 7 px while labels still overlap. At full size the text
       keeps its fixed size. Available for every drawing as option shrinkText
    2. The drawing area also redraws in a tab that is not visible (after a change of width
       nothing was drawn there until the tab was shown)

#### Version 1.9.0:
    1. Drawing area: more components for circuit diagrams
       1. d.thyristor and d.triac (with gate connection), d.relay (coil with normally open,
          normally closed or changeover contact) - each returns its connections
       2. d.sevenSegment: seven-segment display showing digits, decimal points and some
          letters, or as a component with the pins a to g, dp and com
    2. Existing sketches of the calculators are taken over: djsDraw.adopt(svg) reads a
       finished <svg> and redraws it in a drawing area, so text and line widths get their
       fixed size at every width. Automatic for every <svg> in .djs-sb__out, also after each
       new calculation (off: window.djsDrawAuto = false or <svg data-djs-adopt="off">). The
       script is therefore also loaded on pages whose content builds an SVG itself
       1. An image stays as it is if it contains something the area cannot draw, or colors of
          its own - colors that carry meaning, such as the rings of a resistor
       2. Maximum widths given in rem, colors with built-in opacity, filled open outlines and
          rounded corners are carried over

#### Version 1.8.0:
    1. Drawing area: more for circuit diagrams
       1. Components with several connections, placed on the grid; each call returns the
          position of its connections for wiring
          - d.ic: box with named (and numbered) pins on all four sides
          - d.opamp: operational amplifier, optionally with supply pins
          - d.transistor: npn, pnp, nmos, pmos
          - d.gate: and, or, nand, nor, xor, xnor, not, buffer - DIN/IEC boxes or ANSI shapes,
            2 to 4 inputs
          - d.transformer and d.pot (potentiometer with wiper)
       2. More parts for d.part: led, zener, ecap (polarized), fuse, crystal, varres,
          pushbutton, vsource, isource, voltmeter, ammeter, motor, generator
       3. All of it also works from data-djs-draw

#### Version 1.7.1:
    1. Fix: character codes from HTML (&#8230; &amp; &euro;) in texts that reach a chart or a
       drawing from a script, from JSON or from AngularJS were shown literally. They are now
       drawn as characters - in labels, series names, titles, axis titles, units and point
       names of charts (also of charts a post draws with a script of its own) and in all texts
       of the drawing area. Text that came through HTML (shortcode, attribute, table) was
       already right

#### Version 1.7.0:
    1. Drawing area: circuit diagrams
       1. d.part(type, x1, y1, x2, y2, { name, value }) draws a symbol between two points, in
          any direction, with its leads and its label: resistor, coil, capacitor, speaker,
          source, battery, diode, switch, lamp. side places the label, flip mirrors the symbol
       2. d.wire(points), d.node(x, y), d.terminal(x, y, { name }), d.ground(x, y)
       3. Option unit for create: a fixed grid (pixels per unit) that only shrinks when there
          is too little room - the symbols keep their size
       4. All of it also works from data-djs-draw

#### Version 1.6.0:
    1. Central drawing area djsDraw for sketches true to scale, loaded only on pages that use it
       1. The calculator states measures in real units, the area works out the scale and draws
          in screen pixels: text and line widths are the same at every width. Redraws on
          resize, on the change between light and dark and before printing
       2. djsDraw.create(target, options) with rect, line, poly, circle, arc, text, dimH, dimV,
          note, clear; room for dimension lines and texts outside the subject is reserved
          automatically
       3. Colors only by name (theme colors), fill opacity in levels, text sizes s/m/l (one
          step smaller on screens below 600 px)
       4. Guards: commands with values that are not finite are skipped, an area without a
          valid extent stays hidden, at most 2,000 commands per drawing (d.full), errors inside
          the area never stop the calculator
       5. Shortcode [djs-draw id="..." title="..."] places an area; an element with
          data-djs-draw (JSON) draws without a script of its own and redraws on change
       6. "Save as image" stores the drawing as PNG

#### Version 1.5.0:
    1. New chart type histogram: single values are counted in classes
       1. bins: wanted number of classes (roughly - the limits stay round) or fixed limits;
          bin-width: fixed width; without both the number follows the amount of values
       2. log="x": logarithmic classes - each one wider by the same factor (limits at 1, 3 or
          1, 2, 5 per power of ten); log="y": counts on a logarithmic axis
       3. Values from attributes, JSON or a table (one column, or one column per series); the
          tooltip shows count and share
    2. scatter: connect="1" joins the points to a curve and hides them - a line over an axis of
       numbers, e.g. a frequency response with log="x". The tooltip shows all curves at the
       position of the pointer
    3. Logarithmic axes label as many powers of ten as there is room for (every second, third
       ... on narrow screens) instead of letting the labels run into each other; all grid
       lines stay
    4. Fix: values just below zero were shown as "-0"

#### Version 1.4.0:
    1. More chart types for [djs-chart] / <canvas data-djs-chart>
       1. scatter (point cloud) and bubble: every point has x and y, bubbles a size as well.
          Data from attributes (x, values, sizes), from JSON (x-key, size-key) or from a table
          ("x | y1 | y2", "name | x | y", "name | x | y | size"); named points show their name
          in the tooltip. trend="1" adds a trend line per series (least squares)
       2. combo: bars with one or more series as a line on top (lines); with unit2 the lines
          get an axis of their own on the right
       3. radar and polar
    2. Axis titles (x-title, y-title), logarithmic axes (log="y", "x", "xy") and limits of the
       axes (min, max, x-min, x-max)
    3. A chart without usable data shows the note for that instead of an empty box

#### Version 1.3.1:
    1. Stylesheets of the plugin carry the date of their last change as version. Without it a
       changed file stayed in the browser cache of visitors for up to four weeks - the fixed
       side panels could then not be opened until the page was reloaded without cache

#### Version 1.3.0:
    1. Charts with Chart.js 4.6.2, served locally (no CDN) and only on pages that contain a chart
       1. Shortcode [djs-chart] (bar, hbar, line, area, pie, doughnut) - data from attributes,
          from an address that returns JSON or from a table in the post
       2. <canvas data-djs-chart> redraws when its values change (AngularJS calculators)
       3. Look of the theme: font, text and grid colors, light and dark scheme; a single series
          in the theme color, several series in a fixed palette
       4. Posts that draw with a script of their own keep working: their <script> call to
          Chart.js at a CDN is replaced by the local file
    2. AngularJS is only loaded on pages that use it; the panel switches work without AngularJS

#### Version 1.2.3:
    1. Change design of main class
    2. Add symbolic fonts (localy stored)
    3. Add color settings for widget-area
    4. Change Configuration Classes
    5. Add some sanitizers
#### Version 1.2.2:
    1. Fix loading styles and scripts
#### Version 1.2.1:
    1. Fix widget angularjs code for run more apps on site
    2. Fix undefined var message (atts)
    3. Add Code to not expand widgets on small screens
#### Version 1.2.0:
    1. Add left widget-area
    2. Fix loading AngularJS in ADMIN
    3. Fix deprecated messages
    4. Add some shortcodes
        - [ng-app name="my-app"] for creating a div and [ng-app-end] to close it later when not [ng-app name="my-app"]...[/ng-app]
        - [ng-form controller="my-controller" class="class"] for creating a formular and [ng-form-end] to close it later when not [ng-form controller="my-controller" class="class"]...[/ng-form]
#### Version 1.1.0:
    1. Add right widget-area
    2. Add Locales
    3. Add legacy version of AngularJS (1.2.32)
#### Version 1.0.0:
    released
