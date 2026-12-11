<?php
defined('ABSPATH') or die('Hm, Are you ok?');
/*
 * Created on   : Tue Dec 01 2026
 * Author       : Daniel Jörg Schuppelius
 * Author Uri   : https://schuppelius.org
 * Filename     : draw.php
 * License      : GNU General Public License v3 or later
 * License Uri  : http://www.gnu.org/licenses/gpl.html
 *
 * Zentrale Zeichenflaeche fuer massstaebliche Skizzen (assets/js/djs-draw.js). Geladen wird nur
 * auf Seiten, die sie brauchen:
 *   - Shortcode [djs-draw ...] oder ein Element mit data-djs-draw (ohne eigenes Skript)
 *   - ein Umschalter zwischen Darstellungen (data-djs-switch)
 *   - Inhalte, deren Skript noch selbst ein SVG baut (createElementNS): die Zeichenflaeche
 *     uebernimmt solche Zeichnungen nach dem Laden
 *   - Inhalte, deren Skript djsDraw.create(...) aufruft - die Zeichenflaeche muss dann schon
 *     im <head> bereitstehen, weil das Skript des Inhalts beim Lesen der Seite laeuft
 *
 * Koerper im Raum (assets/js/djs-draw-3d.js) kommen nur dazu, wenn der Inhalt einen Blick (view)
 * oder einen 3D-Befehl nennt. Erkennt diese Pruefung eine Seite nicht (Skript aus einer Datei),
 * laedt die Zeichenflaeche den Zusatz selbst nach - dafuer steht seine Adresse in djsDraw3dUrl.
 */

/**
 * Braucht die aktuelle Seite die Zeichenflaeche? Rueckgabe: "" (nein), "declarative" (nur
 * [djs-draw] / data-djs-draw) oder "script". Eigene Faelle meldet der Filter "djs_draw_needed".
 */
function djs_draw_needed(): string {
    static $needed = null;
    if ($needed !== null) {
        return $needed;
    }

    global $wp_query;
    $texts = [];
    foreach (($wp_query->posts ?? []) as $queried) {
        $texts[] = (string) ($queried->post_content ?? "");
    }
    foreach (["widget_text", "widget_custom_html", "widget_block"] as $option) {
        $texts[] = (string) maybe_serialize(get_option($option, []));
    }

    $needed = "";
    foreach ($texts as $text) {
        if ($text === "") {
            continue;
        }
        if (!djs_draw_3d_needed() && preg_match('/\bview\s*(?:["\']|&quot;|&#0?34;|&#0?39;)?\s*:|\.(?:box|cylinder|sphere|prism|face|mesh|line3|text3|dim3)\s*\(|\[\s*(?:"|&quot;)(?:box|cylinder|sphere|prism|face|mesh|line3|text3|dim3)(?:"|&quot;)/', $text)) {
            djs_draw_3d_needed(true);
        }
        if (str_contains($text, "djsDraw.")) {
            $needed = "script";
        }
        if ($needed === "script") {
            continue;
        }
        // createElementNS: ein Rechner zeichnet sein SVG noch selbst - die Zeichenflaeche uebernimmt
        // es nach dem Laden (djsDraw.adopt), dafuer genuegt das Skript am Seitenende
        if (preg_match('/\[djs-draw[\s\]]|data-djs-draw|data-djs-switch/i', $text) || str_contains($text, "createElementNS")) {
            $needed = "declarative";
        }
    }

    return $needed = (string) apply_filters("djs_draw_needed", $needed);
}

/**
 * Nennt der Inhalt Koerper im Raum? Gesetzt von djs_draw_needed(); eigene Faelle meldet der
 * Filter "djs_draw_3d_needed".
 */
function djs_draw_3d_needed(?bool $set = null): bool {
    static $found = false;
    if ($set !== null) {
        $found = $set;
    }
    return $found;
}

function djs_draw_enqueue(): void {
    $needed = is_admin() ? "" : djs_draw_needed();
    if ($needed === "") {
        return;
    }
    $args = $needed === "script" ? false : ["strategy" => "defer", "in_footer" => true];
    $file = "js/djs-draw.js";
    $css  = "css/draw.css";

    wp_enqueue_script("djs-draw", DJS_ANGULARJS_PLUGIN_ASSETS_PATH_URI . $file, [], (string) @filemtime(DJS_ANGULARJS_PLUGIN_ASSETS_PATH . $file), $args);

    // Koerper im Raum: gleich mitladen, wenn der Inhalt sie nennt - sonst nur die Adresse zum Nachladen
    $file3d = "js/djs-draw-3d.js";
    $url3d  = add_query_arg("ver", (string) @filemtime(DJS_ANGULARJS_PLUGIN_ASSETS_PATH . $file3d), DJS_ANGULARJS_PLUGIN_ASSETS_PATH_URI . $file3d);
    wp_add_inline_script("djs-draw", "window.djsDraw3dUrl=" . wp_json_encode($url3d) . ";", "before");
    if (apply_filters("djs_draw_3d_needed", djs_draw_3d_needed())) {
        wp_enqueue_script("djs-draw-3d", DJS_ANGULARJS_PLUGIN_ASSETS_PATH_URI . $file3d, ["djs-draw"], (string) @filemtime(DJS_ANGULARJS_PLUGIN_ASSETS_PATH . $file3d), $args);
    }
    wp_enqueue_style("djs-draw", DJS_ANGULARJS_PLUGIN_ASSETS_PATH_URI . $css, [], (string) @filemtime(DJS_ANGULARJS_PLUGIN_ASSETS_PATH . $css));
}
add_action("wp_enqueue_scripts", "djs_draw_enqueue", 6);

/**
 * [djs-draw id="zn-skizze" title="Ansicht der ersten Felder"]
 *
 * Platziert eine leere Zeichenflaeche; gezeichnet wird per Skript: djsDraw.create("zn-skizze",
 * { width: ..., height: ... }). Weitere Attribute: class, save="0" (ohne "Als Bild speichern").
 */
function djs_draw_shortcode($atts): string {
    $a = shortcode_atts([
        "id"    => "",
        "title" => "",
        "class" => "",
        "save"  => "",
    ], $atts, "djs-draw");

    $class = "djs-draw" . ($a["class"] !== "" ? " " . implode(" ", array_map("sanitize_html_class", preg_split('/\s+/', trim($a["class"])))) : "");
    $html  = '<figure class="' . esc_attr($class) . '"' . ($a["id"] !== "" ? ' id="' . esc_attr($a["id"]) . '"' : "");
    if (in_array(strtolower($a["save"]), ["0", "false", "no"], true)) {
        $html .= ' data-save="false"';
    }
    // versteckt, bis das Skript gezeichnet hat - ohne Zeichnung bleibt kein leerer Kasten stehen
    $html .= " hidden>";
    if ($a["title"] !== "") {
        $html .= '<figcaption class="djs-draw__title">' . esc_html($a["title"]) . "</figcaption>";
    }
    return $html . '<div class="djs-draw__plot"></div></figure>';
}
add_shortcode("djs-draw", "djs_draw_shortcode");
