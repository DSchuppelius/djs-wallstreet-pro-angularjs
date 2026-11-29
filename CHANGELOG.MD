### Versionhistory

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
