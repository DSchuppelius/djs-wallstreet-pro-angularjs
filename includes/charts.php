<?php
defined('ABSPATH') or die('Hm, Are you ok?');
/*
 * Created on   : Sun Nov 29 2026
 * Author       : Daniel Jörg Schuppelius
 * Author Uri   : https://schuppelius.org
 * Filename     : charts.php
 * License      : GNU General Public License v3 or later
 * License Uri  : http://www.gnu.org/licenses/gpl.html
 *
 * Diagramme mit Chart.js - lokal ausgeliefert (kein CDN) und im Aussehen des Themes
 * (assets/js/djs-charts.js). Geladen wird nur auf Seiten, die ein Diagramm enthalten:
 *   - Shortcode [djs-chart ...] oder <canvas data-djs-chart ...> (ohne eigenes Skript), auch
 *     Shortcodes anderer Plugins, die damit zeichnen (Filter djs_charts_shortcodes)
 *   - Beitraege mit eigenem Skript (new Chart(...)); deren <script src=".../chart.js"> von einem
 *     CDN wird durch die lokale Datei ersetzt
 */

const DJS_CHARTJS_VERSION = "4.6.2";

/**
 * Enthaelt die aktuelle Seite ein Diagramm? Rueckgabe:
 *   ""            nein
 *   "declarative" nur [djs-chart] / data-djs-chart
 *   "script"      ein Beitrag zeichnet selbst - Chart.js muss dann schon im <head> bereitstehen
 *   "on-demand"   Liste (Startseite, Archiv, Suche), in der ein Beitrag ein [djs-chart] /
 *                 data-djs-chart enthaelt: Listen zeigen Beitraege meist nur als Anriss, das
 *                 Diagramm erscheint dann gar nicht. Geladen wird erst, wenn eines ausgegeben
 *                 wird (djs_charts_load()) - die Skripte stehen am Seitenende, das reicht.
 * Eigene Diagramm-Shortcodes meldet der Filter "djs_charts_shortcodes" (djs_charts_shortcodes()),
 * andere eigene Faelle der Filter "djs_charts_needed".
 */
function djs_charts_needed(): string {
    static $needed = null;
    if ($needed !== null) {
        return $needed;
    }

    global $wp_query;
    $shown  = [];
    $listed = [];
    foreach (($wp_query->posts ?? []) as $queried) {
        if (is_singular()) {
            $shown[] = (string) ($queried->post_content ?? "");
        } else {
            $listed[] = (string) ($queried->post_content ?? "");
        }
    }
    foreach (["widget_text", "widget_custom_html", "widget_block"] as $option) {
        $shown[] = (string) maybe_serialize(get_option($option, []));
    }

    $needed = djs_charts_in_texts($shown);
    if ($needed !== "script") {
        $in_list = djs_charts_in_texts($listed);
        if ($in_list === "script") {
            // Eigenes Skript im Beitrag: laeuft es in der Liste mit, braucht es Chart.js sofort
            $needed = "script";
        } elseif ($in_list === "declarative" && $needed === "") {
            $needed = "on-demand";
        }
    }

    return $needed = (string) apply_filters("djs_charts_needed", $needed);
}

/**
 * Shortcodes, die ein Diagramm ausgeben (ueber djs_chart_shortcode()). Andere Plugins tragen
 * ihre eigenen ueber den Filter "djs_charts_shortcodes" ein - dann gilt fuer sie dieselbe
 * Unterscheidung zwischen Einzelseite und Liste wie fuer [djs-chart]. Ein eigener Filter
 * "djs_charts_needed" kennt diese Unterscheidung nicht: So lud die Startseite Chart.js, weil ein
 * gelisteter Beitrag ein Diagramm enthielt, das sie gar nicht ausgibt.
 *
 * @return string[]
 */
function djs_charts_shortcodes(): array {
    $tags = ["djs-chart"];
    foreach ((array) apply_filters("djs_charts_shortcodes", $tags) as $tag) {
        if (is_string($tag) && preg_match('/^[^\s\[\]\/<>&"\']+$/', $tag)) {
            $tags[] = $tag;
        }
    }
    return array_values(array_unique($tags));
}

/** Diagramme in Texten: "" (keins), "declarative" oder "script" - siehe djs_charts_needed(). */
function djs_charts_in_texts(array $texts): string {
    $tags = implode("|", array_map(static fn(string $tag): string => preg_quote($tag, "/"), djs_charts_shortcodes()));
    $found = "";
    foreach ($texts as $text) {
        if ($text === "") {
            continue;
        }
        if (preg_match('/new\s+Chart\s*\(|' . djs_charts_cdn_pattern(false) . '/i', $text)) {
            return "script";
        }
        if (preg_match('/\[(?:' . $tags . ')[\s\]\/]|data-djs-chart/i', $text)) {
            $found = "declarative";
        }
    }
    return $found;
}

/** <script>-Aufrufe von Chart.js bei jsDelivr, cdnjs oder unpkg (mit oder ohne Version). */
function djs_charts_cdn_pattern(bool $whole_tag = true): string {
    $src = '(?:https?:)?\/\/(?:cdn\.jsdelivr\.net\/npm\/chart\.js|cdnjs\.cloudflare\.com\/ajax\/libs\/Chart\.js|unpkg\.com\/chart\.js)[^"\'\s>]*';
    return $whole_tag ? '/<script\b[^>]*\bsrc\s*=\s*["\']' . $src . '["\'][^>]*>\s*<\/script>/i' : $src;
}

/** Meldet Skripte und Stylesheet an (einmal). $in_head: Chart.js ohne defer im <head>. */
function djs_charts_register(bool $in_head = false): void {
    if (wp_script_is("djs-charts", "registered")) {
        return;
    }
    $args = $in_head ? false : ["strategy" => "defer", "in_footer" => true];
    $file = "js/djs-charts.js";
    $css  = "css/charts.css";

    wp_register_script("chartjs", DJS_ANGULARJS_PLUGIN_ASSETS_PATH_URI . "js/chartjs/chart.umd.min.js", [], DJS_CHARTJS_VERSION, $args);
    // Tabellen und Beschriftungen liest der Zahlen-Baustein des Post-Types-Plugins in der Schreibweise der Seite
    $deps = wp_script_is("djs-number", "registered") ? ["chartjs", "djs-number"] : ["chartjs"];
    wp_register_script("djs-charts", DJS_ANGULARJS_PLUGIN_ASSETS_PATH_URI . $file, $deps, (string) @filemtime(DJS_ANGULARJS_PLUGIN_ASSETS_PATH . $file), $args);
    wp_register_style("djs-charts", DJS_ANGULARJS_PLUGIN_ASSETS_PATH_URI . $css, [], (string) @filemtime(DJS_ANGULARJS_PLUGIN_ASSETS_PATH . $css));
}

/**
 * Laedt Chart.js und den Diagramm-Baustein in die Seite. Auch waehrend der Ausgabe aufrufbar:
 * Der Shortcode und der Inhaltsfilter rufen es, sobald ein Diagramm tatsaechlich ausgegeben
 * wird - Skripte am Seitenende nimmt WordPress bis wp_footer an. So laedt auch ein Diagramm,
 * das die Vorpruefung nicht sehen konnte (do_shortcode() in einer Vorlage, Block-Vorlage).
 */
function djs_charts_load(bool $in_head = false): void {
    if (is_admin()) {
        return;
    }
    djs_charts_register($in_head);
    wp_enqueue_script("chartjs");
    wp_enqueue_script("djs-charts");
    wp_enqueue_style("djs-charts");
}

function djs_charts_enqueue(): void {
    $needed = is_admin() ? "" : djs_charts_needed();
    if ($needed === "") {
        return;
    }
    if ($needed === "on-demand") {
        // Nur das kleine Stylesheet schon im <head> (sonst kaeme es erst am Seitenende und das
        // Diagramm stuende bis dahin ohne Hoehe da) - die Skripte erst, wenn ein Diagramm erscheint
        djs_charts_register();
        wp_enqueue_style("djs-charts");
        return;
    }
    djs_charts_load($needed === "script");
}
add_action("wp_enqueue_scripts", "djs_charts_enqueue", 6);

/**
 * Landet der Text, der gerade entsteht, in der Seite? Nicht beim Erzeugen eines Anrisses (dort
 * laeuft der Inhaltsfilter mit, Shortcodes sind entfernt), nicht im <head> (Plugins fuer
 * Suchmaschinen-Angaben rendern den Inhalt dort nur fuer eine Beschreibung) und nicht im Feed.
 */
function djs_charts_is_output(): bool {
    return !doing_filter("get_the_excerpt") && !doing_action("wp_head") && !is_feed();
}

/*
 * Ein Diagramm wird ausgegeben, ohne dass die Skripte schon geladen sind (Liste mit vollem
 * Beitragstext, <canvas data-djs-chart> von Hand): jetzt laden. Beim Erzeugen eines Anrisses
 * und im <head> wird nichts ausgegeben, also auch nichts geladen (djs_charts_is_output()).
 */
function djs_charts_on_render($content) {
    if (is_string($content) && stripos($content, "data-djs-chart") !== false && djs_charts_is_output()) {
        djs_charts_load();
    }
    return $content;
}
add_filter("the_content", "djs_charts_on_render", 12);

/* Chart.js liegt lokal bereit: der Aufruf beim CDN im Beitrag entfaellt (kein Abruf bei Dritten). */
function djs_charts_strip_cdn($content) {
    if (!is_string($content) || stripos($content, "chart.js") === false || !wp_script_is("chartjs", "enqueued")) {
        return $content;
    }
    return preg_replace(djs_charts_cdn_pattern(), "", $content) ?? $content;
}
add_filter("the_content", "djs_charts_strip_cdn", 1);
add_filter("widget_text", "djs_charts_strip_cdn", 1);
add_filter("widget_block_content", "djs_charts_strip_cdn", 1);

/**
 * [djs-chart type="bar" labels="A,B,C" values="1;2;3" title="..."]
 * [djs-chart type="bar" src="https://.../daten.php" label-key="country" value-keys="count:Angriffe"]
 * [djs-chart type="line" table="next"]   (zeichnet die folgende Tabelle)
 * [djs-chart type="scatter" x="1;2;3" values="2,1;3,9;6,2" x-title="Alter" y-title="Wert" trend="1"]
 * [djs-chart type="bubble" table="next"]  (Spalten: Name | x | y | Groesse)
 * [djs-chart type="combo" table="next" unit=" EUR" unit2=" %"]  (Balken, letzte Reihe als Linie)
 * [djs-chart type="histogram" values="12;48;150;..." log="x" x-unit=" ms"]  (logarithmische Klassen)
 *
 * type: bar, hbar, line, area, combo, pie, doughnut, polar, radar, scatter, bubble, histogram.
 * Weitere Attribute: series, unit, stacked, x-title, y-title, log (y, x, xy), min, max, height
 * (z. B. "24rem"), class, id. Punktwolke/Blasen: x, sizes, x-key, size-key, x-unit, x-min, x-max,
 * trend, connect (Punkte zu einer Kurve verbinden). Kombi: lines (Nummern oder Namen der
 * Linien-Reihen), unit2 (eigene Achse rechts). Linien: dashed (Nummern oder Namen der Reihen,
 * die gestrichelt laufen - Vergleichs- oder Schaetzwerte).
 * Histogramm: bins (Anzahl der Klassen oder feste Grenzen "0;10;100"), bin-width, log="x"
 * (logarithmische Klassen), x-unit.
 * Werte mit Komma als Dezimalzeichen mit ";" trennen.
 */
function djs_chart_shortcode($atts): string {
    $a = shortcode_atts([
        "type"       => "bar",
        "labels"     => "",
        "values"     => "",
        "series"     => "",
        "src"        => "",
        "label-key"  => "",
        "value-keys" => "",
        "table"      => "",
        "title"      => "",
        "unit"       => "",
        "stacked"    => "",
        "x"          => "",
        "sizes"      => "",
        "x-key"      => "",
        "size-key"   => "",
        "x-title"    => "",
        "y-title"    => "",
        "x-unit"     => "",
        "unit2"      => "",
        "lines"      => "",
        "dashed"     => "",
        "log"        => "",
        "min"        => "",
        "max"        => "",
        "x-min"      => "",
        "x-max"      => "",
        "trend"      => "",
        "connect"    => "",
        "bins"       => "",
        "bin-width"  => "",
        "height"     => "",
        "class"      => "",
        "id"         => "",
    ], $atts, "djs-chart");

    // Jetzt wird wirklich ein Diagramm ausgegeben - Skripte laden, falls noch nicht geschehen
    if (djs_charts_is_output()) {
        djs_charts_load();
    }

    $type = in_array(strtolower($a["type"]), ["bar", "hbar", "line", "area", "combo", "pie", "doughnut", "polar", "radar", "scatter", "bubble", "histogram"], true) ? strtolower($a["type"]) : "bar";
    $data = ["djs-chart" => $type];
    foreach (["labels", "values", "series", "label-key", "value-keys", "table", "title", "unit", "x", "sizes", "x-key", "size-key", "x-title", "y-title", "x-unit", "unit2", "lines", "dashed", "min", "max", "x-min", "x-max", "bins", "bin-width"] as $key) {
        if ($a[$key] !== "") {
            // Der Editor macht aus Anfuehrungszeichen in Attributen typografische - fuer JSON zurueck
            $data[$key] = str_replace(["&#8220;", "&#8221;", "&#8243;", "“", "”", "″"], '"', $a[$key]);
        }
    }
    if ($a["src"] !== "") {
        $data["src"] = esc_url_raw($a["src"], ["http", "https"]);
    }
    foreach (["stacked", "trend", "connect"] as $key) {
        if ($a[$key] !== "" && !in_array(strtolower($a[$key]), ["0", "false", "no"], true)) {
            $data[$key] = "true";
        }
    }
    $log = strtolower($a["log"]);
    if (in_array($log, ["x", "y", "xy", "yx"], true)) {
        $data["log"] = $log;
    } elseif ($log !== "" && !in_array($log, ["0", "false", "no"], true)) {
        $data["log"] = "y";
    }

    $attributes = "";
    foreach ($data as $key => $value) {
        $attributes .= ' data-' . $key . '="' . esc_attr($value) . '"';
    }
    $style = preg_match('/^\d+(\.\d+)?(px|rem|em|vh)$/', $a["height"]) ? ' style="--djs-chart-h:' . $a["height"] . ";--djs-chart-h-mobile:" . $a["height"] . '"' : "";
    $class = "djs-chart djs-chart--" . $type . ($a["class"] !== "" ? " " . implode(" ", array_map("sanitize_html_class", preg_split('/\s+/', trim($a["class"])))) : "");

    $html  = '<figure class="' . esc_attr($class) . '"' . ($a["id"] !== "" ? ' id="' . esc_attr($a["id"]) . '"' : "") . $style . ">";
    if ($a["title"] !== "") {
        $html .= '<figcaption class="djs-chart__title">' . esc_html($a["title"]) . "</figcaption>";
    }
    $html .= '<div class="djs-chart__plot"><canvas' . $attributes . "></canvas></div>";
    $html .= '<p class="djs-chart__note djs-chart__note--failed">' . esc_html__("The data for this chart could not be loaded.", DJS_ANGULARJS_PLUGIN) . "</p>";
    $html .= '<p class="djs-chart__note djs-chart__note--empty">' . esc_html__("No data for this chart.", DJS_ANGULARJS_PLUGIN) . "</p>";
    return $html . "</figure>";
}
add_shortcode("djs-chart", "djs_chart_shortcode");
