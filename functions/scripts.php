<?php
/*
 * Created on   : Fri Sep 16 2022
 * Author       : Daniel Jörg Schuppelius
 * Author Uri   : https://schuppelius.org
 * Filename     : scripts.php
 * License      : GNU General Public License v3 or later
 * License Uri  : http://www.gnu.org/licenses/gpl.html
 */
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

    if($current_setup->get("customcolor_enabled") != "#cccccc" || $current_setup->get("customtextcolor_enabled") != "#ffffff") {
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
        $pattern = '/\\[ng-[a-z]|[\\s"\'](?:data-)?ng-[a-z-]+\\s*=/i';
        $texts   = [];
        foreach (($wp_query->posts ?? []) as $queried) {
            $texts[] = (string) ($queried->post_content ?? "");
        }
        foreach (["widget_text", "widget_custom_html", "widget_block"] as $option) {
            $texts[] = (string) maybe_serialize(get_option($option, []));
        }
        foreach ($texts as $text) {
            if ($text !== "" && preg_match($pattern, $text)) {
                $needed = true;
                break;
            }
        }
    }

    return $needed = (bool) apply_filters("djs_angularjs_needed", $needed);
}

function angularjs_plugin_scripts() {
    $setup = AangularJS_Plugin_Setup::instance();

    if (!(defined("WP_ADMIN") && WP_ADMIN) && $setup->get("angularjs_enabled") && djs_angularjs_needed()) {
        $version  = $setup->get("angularjs_version");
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

    if (!is_a($post, 'WP_Post') || !djs_angularjs_needed()) {
        return;
    }

    $setup     = AangularJS_Plugin_Setup::instance();
    $version   = $setup->get("angularjs_version");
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
    $current_setup = AangularJS_Plugin_Setup::instance(); ?>
<style>
<?php if ($current_setup->get("customcolor_enabled") !="#cccccc") {
    ?>.wallstreet.fixed-widget {
        background-color: <?php echo $current_setup->get("customcolor_enabled");
        ?>;
    }

    <?php
}

if ($current_setup->get("customtextcolor_enabled") !="#ffffff") {

    ?>.wallstreet.fixed-widget,
    .wallstreet.fixed-widget button,
    .wallstreet.fixed-widget button:hover,
    .wallstreet.fixed-widget>div a,
    .wallstreet.fixed-widget>div a:hover {
        color: <?php echo $current_setup->get("customtextcolor_enabled");
        ?>;
    }

    <?php
}

?>
</style>
<?php } ?>
