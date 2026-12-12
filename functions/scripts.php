<?php
/*
 * Created on   : Fri Sep 16 2022
 * Author       : Daniel Jörg Schuppelius
 * Author Uri   : https://schuppelius.org
 * Filename     : scripts.php
 * License      : GNU General Public License v3 or later
 * License Uri  : http://www.gnu.org/licenses/gpl.html
 */
defined('ABSPATH') or die('Hm, Are you ok?');

/** Mitgelieferte AngularJS-Versionen (Ordner unter assets/js/angularjs); beide sind seit 2022 ohne Pflege (EOL) */
const DJS_ANGULARJS_VERSIONS = ["1.2.32", "1.8.2"];

/** Eingestellte AngularJS-Version, nur eine der mitgelieferten (sie wird Teil von Dateipfaden) */
function djs_angularjs_version(): string {
    $version = (string) AangularJS_Plugin_Setup::instance()->get("angularjs_version");
    return in_array($version, DJS_ANGULARJS_VERSIONS, true) ? $version : "1.8.2";
}

/** sanitize_callback der Einstellung angularjs_version */
function djs_angularjs_sanitize_version($value): string {
    return in_array($value, DJS_ANGULARJS_VERSIONS, true) ? $value : "1.8.2";
}

// Stylesheets mit dem Aenderungsdatum der Datei als Version: Das Theme entfernt die WordPress-Version
// aus den Adressen, ohne eigene Version blieb eine geaenderte Datei beim Besucher bis zu vier Wochen
// im Browser-Cache (z. B. Randleisten nach der Umstellung der Schalter nicht mehr aufklappbar).
function angularjs_plugin_enqueue_style(string $handle, string $file): void {
    wp_enqueue_style($handle, DJS_ANGULARJS_PLUGIN_ASSETS_PATH_URI . $file, [], (string) @filemtime(DJS_ANGULARJS_PLUGIN_ASSETS_PATH . $file));
}

function angularjs_plugin_styles() {
    $current_setup = AangularJS_Plugin_Setup::instance();

    if($current_setup->get("symbolfonts_enabled")) {
        angularjs_plugin_enqueue_style("font-awesome",      "css/fonts/font-awesome/css/all.min.css");
        angularjs_plugin_enqueue_style("icon_font-faces",   "css/fonts/icon_font-faces.css");
    }

    // Eigene Farben der festen Widgetleiste nur, wenn sie von der Vorgabe im Setup abweichen
    if($current_setup->get("customcolor_enabled") != $current_setup->customcolor_enabled || $current_setup->get("customtextcolor_enabled") != $current_setup->customtextcolor_enabled) {
        add_action('wp_head', 'widget_colorsettings');
    }

    angularjs_plugin_enqueue_style("angularjs-widget-area", "css/widget-area.css");
    angularjs_plugin_enqueue_style("angularjs-font",        "css/fonts/font.css");
}
add_action('wp_enqueue_scripts', 'angularjs_plugin_styles');

/**
 * Braucht die aktuelle Seite AngularJS? Geladen wird es nur noch, wenn die angezeigten Beitraege
 * oder ein Text-/HTML-/Block-Widget Angular-Markup enthalten ([ng-...]-Shortcodes, ng-Attribute) -
 * oder ueberall, wenn "Load AngularJS on every page" gesetzt ist. Eigene Faelle (Templates,
 * PHP-Widgets) meldet der Filter "djs_angularjs_needed".
 * Mit zaehlen nur Beitraege und Widgets von Nutzern mit unfiltered_html (includes/trust.php):
 * Angular-Markup anderer wuerde AngularJS sonst als Code ausfuehren.
 */
function djs_angularjs_needed(): bool {
    static $needed = null;
    if ($needed !== null) {
        return $needed;
    }

    $setup  = AangularJS_Plugin_Setup::instance();
    $needed = (bool) $setup->get("angularjs_always");

    if (!$needed) {
        global $wp_query;
        $widgets = [];
        foreach (["widget_text", "widget_custom_html", "widget_block"] as $option) {
            $widgets[] = get_option($option, []);
        }
        $needed = djs_angularjs_markup_found((array) ($wp_query->posts ?? []), $widgets);
    }

    return $needed = (bool) apply_filters("djs_angularjs_needed", $needed);
}

/**
 * Enthalten vertrauenswuerdige Beitraege oder Widget-Instanzen Angular-Markup?
 *
 * @param array $posts   angezeigte Beitraege (WP_Post)
 * @param array $widgets Werte der Widget-Optionen (Instanzen je Nummer)
 */
function djs_angularjs_markup_found(array $posts, array $widgets): bool {
    $pattern = '/\\[ng-[a-z]|[\\s"\'](?:data-)?ng-[a-z-]+\\s*=/i';
    $texts   = [];
    foreach ($posts as $post) {
        if ($post instanceof WP_Post && DJS_AngularJS_Trust::post($post)) {
            $texts[] = (string) $post->post_content;
        }
    }
    foreach ($widgets as $instances) {
        $trusted = is_array($instances) ? array_filter($instances, [DJS_AngularJS_Trust::class, "widget"]) : [];
        $texts[] = $trusted ? (string) maybe_serialize($trusted) : "";
    }
    foreach ($texts as $text) {
        if ($text !== "" && preg_match($pattern, $text)) {
            return true;
        }
    }
    return false;
}

function angularjs_plugin_scripts() {
    $setup = AangularJS_Plugin_Setup::instance();

    if (!(defined("WP_ADMIN") && WP_ADMIN) && $setup->get("angularjs_enabled") && djs_angularjs_needed()) {
        $version  = djs_angularjs_version();
        $base_uri = DJS_ANGULARJS_PLUGIN_ASSETS_PATH_URI . "js/angularjs/" . $version . "/";
        $base_path = DJS_ANGULARJS_PLUGIN_ASSETS_PATH . "js/angularjs/" . $version . "/";

        $scripts = [
            "angularjs"                 => ["file" => "angular.min.js"],
            "angularjs-locale"         => ["file" => "i18n/angular-locale_" . str_replace("_", "-", $setup->get("angularjslocal")) . ".js", "condition" => $setup->get("angularjslocal_enabled")],
            "angularjs-animate"        => ["file" => "angular-animate.min.js",        "condition" => $setup->get("angular_animate_enabled")],
            "angularjs-aria"           => ["file" => "angular-aria.min.js",           "condition" => $setup->get("angular_aria_enabled")],
            "angularjs-cookies"        => ["file" => "angular-cookies.min.js",        "condition" => $setup->get("angular_cookies_enabled")],
            "angularjs-loader"         => ["file" => "angular-loader.min.js",         "condition" => $setup->get("angular_loader_enabled")],
            "angularjs-messages"       => ["file" => "angular-messages.min.js",       "condition" => $setup->get("angular_messages_enabled")],
            "angularjs-message-format" => ["file" => "angular-message-format.min.js", "condition" => $setup->get("angular_message_format_enabled")],
            "angularjs-mocks"          => ["file" => "angular-mocks.js",              "condition" => $setup->get("angular_mocks_enabled")],
            "angularjs-parse-ext"      => ["file" => "angular-parse-ext.min.js",      "condition" => $setup->get("angular_parse_ext_enabled")],
            "angularjs-resource"       => ["file" => "angular-resource.min.js",       "condition" => $setup->get("angular_resource_enabled")],
            "angularjs-route"          => ["file" => "angular-route.min.js",          "condition" => $setup->get("angular_route_enabled")],
            "angularjs-sanitize"       => ["file" => "angular-sanitize.min.js",       "condition" => $setup->get("angular_sanitize_enabled")],
            "angularjs-scenario"       => ["file" => "../1.2.32/angular-scenario.js", "condition" => $setup->get("angular_scenario_enabled")],
            "angularjs-touch"          => ["file" => "angular-touch.min.js",          "condition" => $setup->get("angular_touch_enabled")],
            "angularjs-uibootstrap"    => ["file" => "../ui-bootstrap-tpls-2.5.0.min.js","condition" => $setup->get("angular_uibootstrap_enabled")],
        ];

        foreach ($scripts as $handle => $daten) {
            $condition = $daten['condition'] ?? true;
            $file     = $daten['file'];

            if ($condition) {
                if ($handle === 'angularjs-locale' && !file_exists($base_path . $file)) {
                    continue;
                }

                wp_enqueue_script($handle, $base_uri . $file, [], null, ['strategy' => 'defer', 'in_footer' => true]);
            }
        }
    }
}
add_action('wp_enqueue_scripts', 'angularjs_plugin_scripts', 4);

function override_angularjs_scripts_for_shortcode() {
    global $post;

    // Die ng-Shortcodes rendern nur in Beitraegen von Verfassern mit unfiltered_html
    if (!is_a($post, 'WP_Post') || !djs_angularjs_needed() || !DJS_AngularJS_Trust::post($post)) {
        return;
    }

    $setup     = AangularJS_Plugin_Setup::instance();
    $version   = djs_angularjs_version();
    $base_uri  = DJS_ANGULARJS_PLUGIN_ASSETS_PATH_URI . "js/angularjs/" . $version . "/";
    $base_path = DJS_ANGULARJS_PLUGIN_ASSETS_PATH     . "js/angularjs/" . $version . "/";

    $has_ng_app    = has_shortcode($post->post_content, 'ng-app');
    $has_ng_locale = has_shortcode($post->post_content, 'ng-locale-load');

    if ($has_ng_app) {
        // AngularJS Hauptdatei ersetzen ohne defer, im HEAD
        wp_deregister_script('angularjs');
        wp_enqueue_script('angularjs', $base_uri . 'angular.min.js', [], null, false); // in_header, no defer
    }

    if ($has_ng_locale && $setup->get("angularjslocal_enabled")) {
        $locale     = strtolower(str_replace('_', '-', $setup->get("angularjslocal")));
        $localeFile = "i18n/angular-locale_{$locale}.js";

        if (file_exists($base_path . $localeFile)) {
            wp_deregister_script('angularjs-locale');
            wp_enqueue_script('angularjs-locale', $base_uri . $localeFile, ['angularjs'], null, false);
        }
    }
}
add_action('wp_enqueue_scripts', 'override_angularjs_scripts_for_shortcode', 5);


function widget_colorsettings() {
    $current_setup = AangularJS_Plugin_Setup::instance();
    // Nur gueltige Hex-Farben: der Wert steht in einem <style>-Block
    $background = sanitize_hex_color((string) $current_setup->get("customcolor_enabled"));
    $text       = sanitize_hex_color((string) $current_setup->get("customtextcolor_enabled"));
    // Steht eine Farbe auf ihrer Vorgabe (plugin_setup_data.php), gilt widget-area.css
    if ($background === $current_setup->customcolor_enabled) {
        $background = null;
    }
    if ($text === $current_setup->customtextcolor_enabled) {
        $text = null;
    }
    if (!$background && !$text) {
        return;
    } ?>
<style>
<?php if ($background) {
    ?>.wallstreet.fixed-widget {
        background-color: <?php echo esc_html($background);
        ?>;
    }

    <?php
}

if ($text) {

    ?>.wallstreet.fixed-widget,
    .wallstreet.fixed-widget button,
    .wallstreet.fixed-widget button:hover,
    .wallstreet.fixed-widget>div a,
    .wallstreet.fixed-widget>div a:hover {
        color: <?php echo esc_html($text);
        ?>;
    }

    <?php
}

?>
</style>
<?php } ?>
