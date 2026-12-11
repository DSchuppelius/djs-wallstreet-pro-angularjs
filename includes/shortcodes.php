<?php
/*
 * Created on   : Fri Sep 16 2022
 * Author       : Daniel Jörg Schuppelius
 * Author Uri   : https://schuppelius.org
 * Filename     : shortcodes.php
 * License      : GNU General Public License v3 or later
 * License Uri  : http://www.gnu.org/licenses/gpl.html
 */
defined('ABSPATH') or die('Hm, Are you ok?');

// Die ng-Shortcodes oeffnen einen AngularJS-Bereich nur in vertrauenswuerdigen Inhalten
// (DJS_AngularJS_Trust::current(), includes/trust.php); sonst bleibt nur der Inhalt stehen.

/** Name einer App, eines Formulars oder Controllers: nur Bezeichner, sonst leer */
function djs_angularjs_identifier($value): string {
    $value = trim((string) $value);
    return preg_match('/^[A-Za-z0-9_.-]+$/', $value) ? $value : "";
}

/** Klassenliste: jeder Name einzeln durch sanitize_html_class */
function djs_angularjs_classes($value): string {
    $classes = preg_split('/\s+/', trim((string) $value), -1, PREG_SPLIT_NO_EMPTY) ?: [];
    return implode(" ", array_filter(array_map("sanitize_html_class", $classes)));
}

/** Attribute als HTML; leere Werte entfallen, style geht durch den CSS-Filter von kses */
function djs_angularjs_attributes(array $attributes): string {
    $html = "";
    foreach ($attributes as $name => $value) {
        $value = $name === "style" ? safecss_filter_attr((string) $value) : (string) $value;
        if ($value !== "") {
            $html .= " " . $name . '="' . esc_attr($value) . '"';
        }
    }
    return $html;
}

// The [ng-app name="my-app" class="class"] shortcode
function angluarapp_div($atts, $content = null) {
    $atts = shortcode_atts([
        'name'  => 'my-app',
        'class' => 'ng-scope',
        'style' => '',
        'id'    => '',
    ], $atts, 'ng-app');

    if (!DJS_AngularJS_Trust::current()) {
        return (string) $content;
    }

    $result = '<div' . djs_angularjs_attributes([
        'ng-app' => djs_angularjs_identifier($atts['name']),
        'class'  => djs_angularjs_classes($atts['class']),
        'style'  => $atts['style'],
        'id'     => $atts['id'],
    ]) . '>';
    if (!empty($content)) $result .= $content . "</div>";
    return $result;
}
add_shortcode('ng-app', 'angluarapp_div');

// The [ng-locale-load locale="en-us"] shortcode
function angluarapp_load_locale($atts) {
    $atts = shortcode_atts([
        'locale'  => 'en-us',
    ], $atts, 'ng-locale-load');
    $locale = strtolower(trim((string) $atts['locale']));
    if (!preg_match('/^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/', $locale)) {
        return '';
    }
    $file = "js/angularjs/" . djs_angularjs_version() . "/i18n/angular-locale_" . $locale . ".js";
    if (file_exists(DJS_ANGULARJS_PLUGIN_ASSETS_PATH . $file)) {
        wp_enqueue_script("angularjs-locale-shortcode", DJS_ANGULARJS_PLUGIN_ASSETS_PATH_URI . $file);
    }
    return '';
}
add_shortcode('ng-locale-load', 'angluarapp_load_locale');


// The [ng-app-end] shortcode
function angluarapp_end_div() {
    return DJS_AngularJS_Trust::current() ? '</div>' : '';
}
add_shortcode('ng-app-end', 'angluarapp_end_div');

// The [ng-form controller="my-controller" class="class"] shortcode
function angluarapp_form($atts, $content = null) {
    $atts = shortcode_atts([
        'controller'    => 'my-controller',
        'name'          => 'my-form',
        'class'         => '',
        'style'         => '',
        'id'            => '',
    ], $atts, 'ng-form');

    if (!DJS_AngularJS_Trust::current()) {
        return (string) $content;
    }

    $result = '<form' . djs_angularjs_attributes([
        'name'          => djs_angularjs_identifier($atts['name']),
        'ng-controller' => djs_angularjs_identifier($atts['controller']),
        'class'         => djs_angularjs_classes($atts['class']),
        'style'         => $atts['style'],
        'id'            => $atts['id'],
    ]) . '>';
    if (!empty($content)) $result .= $content . "</form>";
    return $result;
}
add_shortcode('ng-form', 'angluarapp_form');

// The [ng-form-end] shortcode
function angluarapp_end_form() {
    return DJS_AngularJS_Trust::current() ? '</form>' : '';
}
add_shortcode('ng-form-end', 'angluarapp_end_form');
