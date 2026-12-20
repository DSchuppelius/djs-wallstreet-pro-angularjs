<?php
/*
 * Created on   : Sun Dec 20 2026
 * Author       : Daniel Jörg Schuppelius
 * Author Uri   : https://schuppelius.org
 * Filename     : side-bars.test.php
 * License      : GNU General Public License v3 or later
 * License Uri  : http://www.gnu.org/licenses/gpl.html
 *
 * Prueft die Randleisten (includes/widget-areas.php):
 *   php tests/side-bars.test.php
 * Jede Leiste ist ein eigener Bereich der Seite mit Namen (<aside aria-label>), zwei Leisten heissen
 * verschieden, und der Schalter nennt seinen Zustand. Rueckgabewert 1, wenn eine Pruefung fehlschlaegt.
 */
if (PHP_SAPI !== "cli") {
    exit;
}

define("ABSPATH", __DIR__);
define("DJS_ANGULARJS_PLUGIN", "wallstreet-angularjs");
$aktiv = [];
$startseite = false;
function add_action(...$args): void {}
function is_active_sidebar(string $id): bool { return in_array($id, $GLOBALS["aktiv"], true); }
function is_front_page(): bool { return $GLOBALS["startseite"]; }
function dynamic_sidebar(string $id): void { echo "<div><a href=\"#\">{$id}</a></div>"; }
function esc_attr_e(string $text, string $domain): void { echo htmlspecialchars($text, ENT_QUOTES); }
require dirname(__DIR__) . "/includes/widget-areas.php";

$fehler = [];
$geprueft = 0;
$pruefe = function (string $was, $ist, $soll) use (&$fehler, &$geprueft): void {
    $geprueft++;
    if ($ist !== $soll) {
        $fehler[] = "{$was}: " . var_export($ist, true) . " statt " . var_export($soll, true);
    }
};

foreach ([[["home_right_fixed"], false], [["home_left_fixed"], true], [["home_right_fixed", "home_left_fixed"], true]] as [$aktiv, $startseite]) {
    ob_start();
    (new Fixed_Widget_Areas())->load_home_widgets_fixed();
    $html = ob_get_clean();
    $fall = implode("+", $aktiv) . ($startseite ? " (Startseite)" : "");

    $dom = new DOMDocument();
    libxml_use_internal_errors(true);
    $dom->loadHTML('<?xml encoding="utf-8"?>' . $html);
    $xpath = new DOMXPath($dom);
    $leisten = $xpath->query('//*[contains(concat(" ", @class, " "), " fixed-widget ")]');
    $pruefe("{$fall}: Leisten", $leisten->length, count($aktiv));
    $namen = [];
    foreach ($leisten as $leiste) {
        $namen[] = $leiste->getAttribute("aria-label");
        $pruefe("{$fall}: Element", $leiste->nodeName, "aside");
        $pruefe("{$fall}: offen", str_contains($leiste->getAttribute("class"), "is-open"), $startseite);
        $pruefe("{$fall}: Zustand am Schalter", $xpath->query("./button", $leiste)->item(0)?->getAttribute("aria-expanded"), $startseite ? "true" : "false");
        $pruefe("{$fall}: Inhalt in der Leiste", $xpath->query("./div/a", $leiste)->length, 1);
    }
    $pruefe("{$fall}: Namen ohne Leere", in_array("", $namen, true), false);
    $pruefe("{$fall}: Namen verschieden", count(array_unique($namen)), count($aktiv));
    $pruefe("{$fall}: oeffnende und schliessende <aside>", substr_count($html, "<aside"), substr_count($html, "</aside>"));
}

foreach ($fehler as $zeile) {
    echo "FEHLER {$zeile}\n";
}
echo $geprueft, " Pruefungen, ", count($fehler), " Fehler\n";
exit($fehler ? 1 : 0);
