<?php
/*
 * Created on   : Sat Dec 12 2026
 * Author       : Daniel Jörg Schuppelius
 * Author Uri   : https://schuppelius.org
 * Filename     : charts-loading.test.php
 * License      : GNU General Public License v3 or later
 * License Uri  : http://www.gnu.org/licenses/gpl.html
 *
 * Test fuer includes/charts.php: Wann laedt eine Seite Chart.js? Mit den echten Dateien von
 * WordPress fuer Filter und Shortcodes, ohne Datenbank; die Skript-Verwaltung ist nachgebildet:
 *   php tests/charts-loading.test.php [wordpress-verzeichnis]
 * Ohne Angabe gilt die WordPress-Installation, in der das Plugin liegt (wp-content/plugins/<plugin>).
 * Jeder Fall laeuft in einem eigenen Prozess (djs_charts_needed() merkt sich sein Ergebnis je
 * Seitenaufruf). Rueckgabewert 1, wenn eine Pruefung fehlschlaegt.
 */
if (PHP_SAPI !== "cli") {
    exit;
}

$wp = rtrim($argv[1] ?? dirname(__DIR__, 4), "/") . "/";
if (!is_file($wp . "wp-includes/shortcodes.php")) {
    fwrite(STDERR, "WordPress nicht gefunden: $wp\n");
    exit(2);
}

/*
 * Die Faelle: Ansicht (singular oder Liste), Beitragstexte, Widget-Text und was danach geschieht.
 * Erwartet wird der Zustand nach wp_enqueue_scripts ("start") und am Seitenende ("end"):
 * "" nichts geladen, "css" nur das Stylesheet, "footer" Skripte am Seitenende, "head" im <head>.
 */
const CHART   = 'Text [djs-chart type="bar" labels="A,B" values="1;2"] Text';
const CANVAS  = '<canvas data-djs-chart="bar" data-labels="A,B" data-values="1;2"></canvas>';
const OWN     = '<canvas id="c"></canvas><script>new Chart(document.getElementById("c"), {});</script>';
const PLAIN   = "Nur Text ohne Diagramm.";
// Shortcode eines anderen Plugins, der mit djs_chart_shortcode() zeichnet (wie [djs_stat_chart]
// aus dem Extensions-Plugin) und sich ueber den Filter djs_charts_shortcodes meldet
const FOREIGN = 'Text [stat-chart value="months"] Text';
$cases = [
    "Einzelseite mit [djs-chart]"                  => ["singular" => true,  "posts" => [CHART],        "render" => ["content"], "start" => "footer", "end" => "footer"],
    "Einzelseite mit eigenem Skript"               => ["singular" => true,  "posts" => [OWN],          "render" => ["content"], "start" => "head",   "end" => "head"],
    "Einzelseite ohne Diagramm"                    => ["singular" => true,  "posts" => [PLAIN],        "render" => ["content"], "start" => "",       "end" => ""],
    "Liste, Beitraege nur als Anriss"              => ["singular" => false, "posts" => [PLAIN, CHART], "render" => ["excerpt"], "start" => "css",    "end" => "css"],
    "Liste, Inhalt nur im <head> gerendert"        => ["singular" => false, "posts" => [PLAIN, CHART], "render" => ["head", "excerpt"], "start" => "css", "end" => "css"],
    "Liste mit vollem Beitragstext"                => ["singular" => false, "posts" => [PLAIN, CHART], "render" => ["content"], "start" => "css",    "end" => "footer"],
    "Liste, <canvas data-djs-chart> von Hand"      => ["singular" => false, "posts" => [CANVAS],       "render" => ["content"], "start" => "css",    "end" => "footer"],
    "Liste, Anriss von Hand-Canvas"                => ["singular" => false, "posts" => [CANVAS],       "render" => ["excerpt"], "start" => "css",    "end" => "css"],
    "Liste, Beitrag mit eigenem Skript"            => ["singular" => false, "posts" => [OWN],          "render" => ["excerpt"], "start" => "head",   "end" => "head"],
    "Liste ohne Diagramm"                          => ["singular" => false, "posts" => [PLAIN],        "render" => ["content"], "start" => "",       "end" => ""],
    "Liste, Diagramm im Widget"                    => ["singular" => false, "posts" => [PLAIN],        "render" => ["excerpt"], "widget" => CHART, "start" => "footer", "end" => "footer"],
    "Liste, Widget und Beitrag mit Diagramm"       => ["singular" => false, "posts" => [CHART],        "render" => ["excerpt"], "widget" => CHART, "start" => "footer", "end" => "footer"],
    "Shortcode aus einer Vorlage (do_shortcode)"   => ["singular" => true,  "posts" => [PLAIN],        "render" => ["content", "template"], "start" => "", "end" => "footer"],
    "Feed"                                         => ["singular" => false, "posts" => [CHART],        "render" => ["content"], "feed" => true, "start" => "css", "end" => "css"],
    "Liste, Beitrag gar nicht ausgegeben"          => ["singular" => false, "posts" => [PLAIN, CHART], "render" => [],          "start" => "css",    "end" => "css"],
    "Einzelseite mit fremdem Diagramm-Shortcode"   => ["singular" => true,  "posts" => [FOREIGN],      "render" => ["content"], "tags" => ["stat-chart"], "start" => "footer", "end" => "footer"],
    "Liste, fremder Shortcode nicht ausgegeben"    => ["singular" => false, "posts" => [PLAIN, FOREIGN], "render" => [],        "tags" => ["stat-chart"], "start" => "css",    "end" => "css"],
    "Liste, fremder Shortcode als Anriss"          => ["singular" => false, "posts" => [FOREIGN],      "render" => ["excerpt"], "tags" => ["stat-chart"], "start" => "css",    "end" => "css"],
    "Liste, fremder Shortcode mit vollem Text"     => ["singular" => false, "posts" => [FOREIGN],      "render" => ["content"], "tags" => ["stat-chart"], "start" => "css",    "end" => "footer"],
    "Fremder Shortcode, Filter mit Unsinn"         => ["singular" => true,  "posts" => [FOREIGN],      "render" => ["content"], "tags" => ["", "a]b", "x/", 5, null, "stat-chart"], "start" => "footer", "end" => "footer"],
    "Fremder Shortcode ohne Filter: laedt erst bei Ausgabe" => ["singular" => true, "posts" => [FOREIGN], "render" => ["content"], "tags" => [], "start" => "", "end" => "footer"],
];

// ---------- Aufruf ohne Fall: jeden Fall in einem eigenen Prozess pruefen ----------
$case = null;
foreach ($argv as $arg) {
    if (str_starts_with($arg, "--case=")) {
        $case = (int) substr($arg, 7);
    }
}
if ($case === null) {
    $failed = 0;
    foreach (array_keys($cases) as $i => $name) {
        $out = [];
        exec(escapeshellarg(PHP_BINARY) . " " . escapeshellarg(__FILE__) . " " . escapeshellarg($wp) . " --case=" . $i . " 2>&1", $out, $status);
        if ($status !== 0) {
            $failed++;
            echo "FEHLER  $name\n        " . implode("\n        ", $out) . "\n";
        }
    }
    echo $failed ? "charts-loading: $failed von " . count($cases) . " Faellen fehlgeschlagen\n" : "charts-loading: alle " . count($cases) . " Faelle bestanden\n";
    exit($failed ? 1 : 0);
}

// ---------- Ein Fall ----------
$scene = array_values($cases)[$case];
define("ABSPATH", $wp);
define("WPINC", "wp-includes");
foreach (["compat-utf8.php", "compat.php", "plugin.php", "class-wp-token-map.php", "utf8.php", "formatting.php", "functions.php", "kses.php", "shortcodes.php"] as $file) {
    if (is_file(ABSPATH . WPINC . "/" . $file)) {
        require_once ABSPATH . WPINC . "/" . $file;
    }
}
add_filter("pre_option_blog_charset", static fn(): string => "UTF-8");

// Nachbildung: Uebersetzung (ohne Sprachdateien), Ansicht und Skript-Verwaltung
function __(string $text, string $domain = "default"): string { return $text; }
function esc_html__(string $text, string $domain = "default"): string { return esc_html($text); }
function is_admin(): bool { return false; }
function is_singular(): bool { global $scene; return $scene["singular"]; }
function is_feed(): bool { global $scene; return !empty($scene["feed"]); }
// Widgets ohne Datenbank: Textwidget aus dem Fall, die anderen leer
foreach (["widget_text", "widget_custom_html", "widget_block"] as $option) {
    add_filter("pre_option_" . $option, static fn() => $option === "widget_text" && isset($scene["widget"]) ? [1 => ["text" => $scene["widget"]]] : []);
}
$assets = ["script" => [], "style" => []];
function wp_register_script(string $handle, $src = "", array $deps = [], $ver = false, $args = false): bool {
    global $assets;
    $assets["script"][$handle] ??= ["args" => $args, "enqueued" => false];
    return true;
}
function wp_register_style(string $handle, $src = "", array $deps = [], $ver = false): bool {
    global $assets;
    $assets["style"][$handle] ??= ["enqueued" => false];
    return true;
}
function wp_enqueue_script(string $handle): void { global $assets; $assets["script"][$handle]["enqueued"] = true; }
function wp_enqueue_style(string $handle): void { global $assets; $assets["style"][$handle]["enqueued"] = true; }
function wp_script_is(string $handle, string $status = "enqueued"): bool {
    global $assets;
    return isset($assets["script"][$handle]) && ($status === "registered" || $assets["script"][$handle]["enqueued"]);
}

define("DJS_ANGULARJS_PLUGIN", "djs-wallstreet-pro-angularjs");
define("DJS_ANGULARJS_PLUGIN_ASSETS_PATH", dirname(__DIR__) . "/assets/");
define("DJS_ANGULARJS_PLUGIN_ASSETS_PATH_URI", "https://example.org/assets/");
require_once dirname(__DIR__) . "/includes/charts.php";
add_filter("the_content", "do_shortcode", 11);
if (isset($scene["tags"])) {
    add_shortcode("stat-chart", static fn($atts): string => djs_chart_shortcode(["type" => "bar", "labels" => "A,B", "values" => "1;2"]));
    add_filter("djs_charts_shortcodes", static fn(array $tags): array => array_merge($tags, $scene["tags"]));
}

/** "" | "css" | "footer" | "head" - was die Seite jetzt laden wuerde */
function state(): string {
    global $assets;
    $chart = $assets["script"]["chartjs"] ?? null;
    $own   = $assets["script"]["djs-charts"] ?? null;
    $style = !empty($assets["style"]["djs-charts"]["enqueued"]);
    if ($chart && $chart["enqueued"] !== ($own["enqueued"] ?? false)) {
        return "Chart.js und Baustein nicht gemeinsam geladen";
    }
    if (!$chart || !$chart["enqueued"]) {
        return $style ? "css" : "";
    }
    if (!$style) {
        return "Skripte ohne Stylesheet";
    }
    return $chart["args"] === false ? "head" : (($chart["args"]["in_footer"] ?? false) && ($chart["args"]["strategy"] ?? "") === "defer" ? "footer" : "unbekannte Skript-Angaben");
}

$wp_query = (object) ["posts" => array_map(static fn(string $text): object => (object) ["post_content" => $text], $scene["posts"])];
$errors = [];

do_action("wp_enqueue_scripts");
if (state() !== $scene["start"]) {
    $errors[] = 'nach wp_enqueue_scripts: erwartet "' . $scene["start"] . '", ist "' . state() . '"';
}

$shown = "";
foreach ($scene["render"] as $how) {
    foreach ($scene["posts"] as $text) {
        if ($how === "content") {
            $shown .= apply_filters("the_content", $text);
        } elseif ($how === "excerpt") {
            // wie wp_trim_excerpt(): Shortcodes entfernt, dann der Inhaltsfilter - innerhalb von get_the_excerpt
            add_filter("get_the_excerpt", $excerpt = static fn(): string => wp_strip_all_tags(apply_filters("the_content", strip_shortcodes($text))));
            $shown .= apply_filters("get_the_excerpt", "");
            remove_filter("get_the_excerpt", $excerpt);
        } elseif ($how === "head") {
            // ein Plugin rendert den Inhalt im <head> fuer eine Beschreibung und verwirft das HTML
            add_action("wp_head", $head = static function () use ($text): void { apply_filters("the_content", $text); });
            do_action("wp_head");
            remove_action("wp_head", $head);
        }
    }
    if ($how === "template") {
        $shown .= do_shortcode(CHART);
    }
}
if (state() !== $scene["end"]) {
    $errors[] = 'am Seitenende: erwartet "' . $scene["end"] . '", ist "' . state() . '"';
}
// Kein Diagramm in der Ausgabe ohne Skripte
if (stripos($shown, "data-djs-chart") !== false && empty($scene["feed"]) && !in_array(state(), ["footer", "head"], true)) {
    $errors[] = "Diagramm ausgegeben, aber keine Skripte geladen";
}

if ($errors) {
    echo implode("\n", $errors) . "\n";
    exit(1);
}
exit(0);
