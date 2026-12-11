<?php
/*
 * Created on   : Fri Dec 11 2026
 * Author       : Daniel Jörg Schuppelius
 * Author Uri   : https://schuppelius.org
 * Filename     : trust.test.php
 * License      : GNU General Public License v3 or later
 * License Uri  : http://www.gnu.org/licenses/gpl.html
 *
 * Tests fuer includes/trust.php und includes/shortcodes.php mit den echten Dateien von WordPress
 * (Filter, Shortcodes, kses, HTML-API), ohne Datenbank:
 *   php tests/trust.test.php [wordpress-verzeichnis]
 * Ohne Angabe gilt die WordPress-Installation, in der das Plugin liegt (wp-content/plugins/<plugin>).
 * Rueckgabewert 1, wenn eine Pruefung fehlschlaegt.
 */
if (PHP_SAPI !== "cli") {
    exit;
}

$wp = rtrim($argv[1] ?? dirname(__DIR__, 4), "/") . "/";
if (!is_file($wp . "wp-includes/kses.php")) {
    fwrite(STDERR, "WordPress nicht gefunden: $wp\n");
    exit(2);
}
define("ABSPATH", $wp);
define("WPINC", "wp-includes");

// Reihenfolge wie in wp-settings.php, nur Dateien ohne Datenbank
foreach (["compat-utf8.php", "compat.php", "plugin.php", "class-wp-token-map.php", "utf8.php", "formatting.php", "functions.php", "l10n.php", "class-wp-post.php", "kses.php", "shortcodes.php",
          "html-api/html5-named-character-references.php", "html-api/class-wp-html-attribute-token.php", "html-api/class-wp-html-span.php",
          "html-api/class-wp-html-doctype-info.php", "html-api/class-wp-html-text-replacement.php", "html-api/class-wp-html-decoder.php",
          "html-api/class-wp-html-tag-processor.php", "html-api/class-wp-html-unsupported-exception.php",
          "html-api/class-wp-html-active-formatting-elements.php", "html-api/class-wp-html-open-elements.php", "html-api/class-wp-html-token.php",
          "html-api/class-wp-html-stack-event.php", "html-api/class-wp-html-processor-state.php", "html-api/class-wp-html-processor.php",
          "class-wp-block-processor.php"] as $file) {
    if (is_file(ABSPATH . WPINC . "/" . $file)) {
        require_once ABSPATH . WPINC . "/" . $file;
    }
}

// Ohne Datenbank: Zeichensatz der Seite fest
add_filter("pre_option_blog_charset", static fn(): string => "UTF-8");

// ---------- Nachbildung: Nutzer, Beitraege, Multisite ----------
const TRUSTED = 1;    // Super-Admin: unfiltered_html
const UNTRUSTED = 2;  // Autor, Redakteur oder Site-Admin im Multisite
$multisite = true;
$current_user = UNTRUSTED;
function is_multisite(): bool { global $multisite; return $multisite; }
function user_can($user, string $cap): bool { return $cap === "unfiltered_html" && (int) $user === TRUSTED; }
function current_user_can(string $cap): bool { global $current_user; return user_can($current_user, $cap); }
function get_post($post = null) {
    if ($post instanceof WP_Post) {
        return $post;
    }
    return $GLOBALS["post"] ?? null;
}
function make_post(int $author, string $content = ""): WP_Post {
    return new WP_Post((object) ["ID" => 10 + $author, "post_author" => (string) $author, "post_content" => $content, "post_type" => "post"]);
}

require dirname(__DIR__) . "/includes/trust.php";
require dirname(__DIR__) . "/includes/shortcodes.php";
// scripts.php braucht nur beim Laden nichts ausser add_action
require dirname(__DIR__) . "/functions/scripts.php";

$failed = 0;
$passed = 0;
function check(string $name, $actual, $expected): void {
    global $failed, $passed;
    if ($actual === $expected) {
        $passed++;
        return;
    }
    $failed++;
    echo "FEHLER: $name\n  erwartet: " . var_export($expected, true) . "\n  erhalten: " . var_export($actual, true) . "\n";
}

/** Was ein Browser als Attribut sieht: Ereignis-Attribute und AngularJS-Direktiven im HTML */
function dangerous(string $html): array {
    $found = [];
    $processor = new WP_HTML_Tag_Processor($html);
    while ($processor->next_tag()) {
        foreach ((array) $processor->get_attribute_names_with_prefix("") as $name) {
            if (str_starts_with($name, "on") || DJS_AngularJS_Trust::is_directive($name)) {
                $found[] = $processor->get_tag() . "@" . $name;
            }
        }
        foreach ($processor->class_list() ?? [] as $class) {
            if (DJS_AngularJS_Trust::is_app_marker($class)) {
                $found[] = $processor->get_tag() . ".class=" . $class;
            }
        }
        $id = $processor->get_attribute("id");
        if (is_string($id) && DJS_AngularJS_Trust::is_app_marker($id)) {
            $found[] = $processor->get_tag() . "#" . $id;
        }
    }
    return $found;
}

/** Beitragsinhalt so rendern, wie the_content es tut (Shortcodes in Prioritaet 11) */
function render(WP_Post $post): string {
    $GLOBALS["post"] = $post;
    $html = apply_filters("the_content", $post->post_content);
    unset($GLOBALS["post"]);
    return $html;
}
add_filter("the_content", "do_shortcode", 11);

// ---------- Shortcodes: Attribute koennen das Tag nicht verlassen ----------
$payloads = [
    "ng-app id" => "[ng-app name=\"ng\" id='x\" tabindex=\"0\" autofocus onfocus=\"alert(document.domain)']text[/ng-app]",
    "ng-app class" => "[ng-app class='x\" onmouseover=\"alert(1)\" style=\"position:fixed']text[/ng-app]",
    "ng-app style" => "[ng-app style='color:red\" onclick=\"alert(1)']text[/ng-app]",
    "ng-app name" => "[ng-app name='ng\" onfocus=\"alert(1)' autofocus]text[/ng-app]",
    "ng-form controller" => "[ng-form controller='c\" onsubmit=\"alert(1)' name='f\" onreset=\"alert(1)']<input>[/ng-form]",
];
foreach ($payloads as $name => $shortcode) {
    $html = render(make_post(TRUSTED, $shortcode));
    check("vertrauenswuerdig, $name: kein Ereignis-Attribut", array_values(array_filter(dangerous($html), static fn($d) => !str_contains($d, "@ng-app") && !str_contains($d, "@ng-controller"))), []);
}
check("vertrauenswuerdig: Bereich wird geoeffnet", render(make_post(TRUSTED, '[ng-app name="rechner" class="ng-scope box" style="color:red" id="app1"]x[/ng-app]')),
    '<div ng-app="rechner" class="ng-scope box" style="color:red" id="app1">x</div>');
check("vertrauenswuerdig: Formular", render(make_post(TRUSTED, '[ng-form controller="RechnerCtrl" name="form1"]y[/ng-form]')),
    '<form name="form1" ng-controller="RechnerCtrl">y</form>');
check("vertrauenswuerdig: ungueltiger Name ergibt keinen App-Namen", str_contains(render(make_post(TRUSTED, "[ng-app name='a b\"']x[/ng-app]")), "ng-app="), false);
check("vertrauenswuerdig: offener Bereich und Ende", render(make_post(TRUSTED, '[ng-app name="a"]<p>x</p>[ng-app-end]')), '<div ng-app="a" class="ng-scope"><p>x</p></div>');

// ---------- Shortcodes: ohne unfiltered_html kein Bereich ----------
check("Autor ohne unfiltered_html: nur der Inhalt", render(make_post(UNTRUSTED, '[ng-app name="ng"]{{constructor.constructor(\'alert(1)\')()}}[/ng-app]')),
    "{{constructor.constructor('alert(1)')()}}");
check("Autor ohne unfiltered_html: offener Bereich und Ende entfallen", render(make_post(UNTRUSTED, '[ng-app name="a"]<p>x</p>[ng-app-end]')), "<p>x</p>");
check("Autor ohne unfiltered_html: Formular entfaellt", render(make_post(UNTRUSTED, '[ng-form controller="C"]y[/ng-form][ng-form-end]')), "y");
check("ohne Herkunft (do_shortcode ausserhalb von Inhalt und Widget)", do_shortcode('[ng-app name="a"]x[/ng-app]'), "x");

// ---------- Widgets ----------
$stamped_by_untrusted = DJS_AngularJS_Trust::stamp_widget(["text" => "[ng-app]x[/ng-app]", DJS_AngularJS_Trust::WIDGET_KEY => true]);
check("Vermerk faellt weg, wenn jemand ohne unfiltered_html speichert", isset($stamped_by_untrusted[DJS_AngularJS_Trust::WIDGET_KEY]), false);
$current_user = TRUSTED;
$stamped = DJS_AngularJS_Trust::stamp_widget(["text" => "[ng-app]x[/ng-app]"]);
check("Vermerk, wenn ein Super-Admin speichert", !empty($stamped[DJS_AngularJS_Trust::WIDGET_KEY]), true);
$current_user = UNTRUSTED;

DJS_AngularJS_Trust::begin_widget($stamped_by_untrusted);
check("Multisite: Widget ohne Vermerk oeffnet keinen Bereich", do_shortcode('[ng-app name="a"]x[/ng-app]'), "x");
DJS_AngularJS_Trust::begin_widget($stamped);
check("Multisite: Widget mit Vermerk oeffnet den Bereich", do_shortcode('[ng-app name="a"]x[/ng-app]'), '<div ng-app="a" class="ng-scope">x</div>');
DJS_AngularJS_Trust::end_widgets();
check("nach den Widgets wieder ohne Herkunft", do_shortcode('[ng-app name="a"]x[/ng-app]'), "x");
$multisite = false;
DJS_AngularJS_Trust::begin_widget(["text" => "x"]);
check("Einzelseite: Widget-Bearbeiter haben unfiltered_html", do_shortcode('[ng-app name="a"]x[/ng-app]'), '<div ng-app="a" class="ng-scope">x</div>');
DJS_AngularJS_Trust::end_widgets();
$multisite = true;

// ---------- Laden von AngularJS ----------
$ng = '<div data-ng-app=""><span title="{{1+1}}"></span></div>';
check("Beitrag ohne unfiltered_html laedt AngularJS nicht", djs_angularjs_markup_found([make_post(UNTRUSTED, $ng)], []), false);
check("Beitrag mit unfiltered_html laedt AngularJS", djs_angularjs_markup_found([make_post(TRUSTED, $ng)], []), true);
check("Widget ohne Vermerk laedt AngularJS nicht", djs_angularjs_markup_found([], [[2 => ["content" => $ng], "_multiwidget" => 1]]), false);
check("Widget mit Vermerk laedt AngularJS", djs_angularjs_markup_found([], [[2 => ["content" => $ng, DJS_AngularJS_Trust::WIDGET_KEY => true], "_multiwidget" => 1]]), true);

// ---------- kses entfernt AngularJS-Direktiven ----------
$untrusted_html = [
    "data-ng-app" => '<div data-ng-app=""><span title="{{constructor.constructor(\'alert(1)\')()}}">x</span></div>',
    "data-ng_app" => '<div data-ng_app="">x</div>',
    "Grossschreibung" => '<div DATA-NG-APP="">x</div>',
    "data-ng-init" => '<p data-x="1" data-ng-init="a=1" class="ok">x</p>',
    "Klasse und ID (1.2.x)" => '<p class="lead ng-app" id="ng-app">x</p><p class="ng:app: modul;">y</p>',
    "Klasse als Entitaet" => '<p class="&#x6e;g-app">x</p>',
    "in title versteckt" => '<title><div data-ng-app=""></title>',
    "in Kommentar" => '<!-- <div data-ng-app=""> -->',
    "ohne Leerzeichen" => '<div/data-ng-app="">x</div>',
    "Backslash" => '<div title="a\\" data-ng-app="" b="c">x</div>',
    "einfache Anfuehrungszeichen" => "<div title='a\" data-ng-app=\"\" x'>x</div>",
    "ohne schliessendes >" => '<p>a</p><div data-ng-app=""',
];
$parsers = ["kses (Standard)" => true];
if (function_exists("wp_sanitize_html_kses")) {
    $parsers["kses mit HTML-API"] = false;
}
foreach ($parsers as $parser => $legacy) {
    $force = static fn(): bool => $legacy;
    add_filter("wp_kses_force_legacy_parser", $force);
    foreach ($untrusted_html as $name => $html) {
        check("$parser, $name: keine Direktive", dangerous(wp_kses($html, "post")), []);
    }
    remove_filter("wp_kses_force_legacy_parser", $force);
}
check("andere Attribute bleiben", wp_kses('<p data-x="1" data-ng-init="a=1" class="ok">x</p>', "post"), '<p data-x="1" class="ok">x</p>');
check("Klasse ohne ng-app bleibt", wp_kses('<p class="lead ng-app">x</p>', "post"), '<p class="lead">x</p>');
check("Text mit {{ bleibt Text", wp_kses("<p>{{1+1}}</p>", "post"), "<p>{{1+1}}</p>");
check("unveraendert ohne Direktive", wp_kses('<a href="https://example.org/" title="ng">x</a>', "post"), '<a href="https://example.org/" title="ng">x</a>');

echo ($failed ? "$failed von " . ($failed + $passed) . " Pruefungen fehlgeschlagen\n" : "$passed Pruefungen bestanden\n");
exit($failed ? 1 : 0);
