<?php
/*
 * Created on   : Fri Dec 11 2026
 * Author       : Daniel Jörg Schuppelius
 * Author Uri   : https://schuppelius.org
 * Filename     : trust.php
 * License      : GNU General Public License v3 or later
 * License Uri  : http://www.gnu.org/licenses/gpl.html
 */
defined('ABSPATH') or die('Hm, Are you ok?');

/**
 * Wer darf einen AngularJS-Bereich anlegen?
 *
 * AngularJS fuehrt Ausdruecke in {{...}} und in ng-Attributen als Code aus. Ein Bereich mit ng-app
 * macht jeden Text darin zu Skript - kses und esc_html helfen dagegen nicht ({{ bleibt stehen).
 * Deshalb gilt:
 *   1. ng-Shortcodes oeffnen einen Bereich nur in Inhalten von Nutzern, die ohnehin Skripte einbauen
 *      duerfen (unfiltered_html; im Multisite hat das nur der Super-Admin). Sonst bleibt der Inhalt
 *      stehen, ohne Bereich.
 *   2. Widgets kennen keinen Verfasser: Beim Speichern wird vermerkt, ob die Person unfiltered_html
 *      hatte. Auf einer Einzelseite (ohne DISALLOW_UNFILTERED_HTML) haben alle Widget-Bearbeiter es.
 *   3. kses filtert nicht vertrauenswuerdiges HTML - daraus entfernt der Filter pre_kses alle
 *      AngularJS-Direktiven (ng-*, data-ng-*, x-ng-*, ng:*, dazu Klasse/ID "ng-app" fuer 1.2.x).
 *   4. AngularJS wird nur fuer Inhalte nach 1. und 2. geladen (djs_angularjs_needed()).
 */
final class DJS_AngularJS_Trust {
    /** Schluessel in Widget-Instanzen: gespeichert von jemandem mit unfiltered_html */
    public const WIDGET_KEY = "djs_ng_trusted";

    /** Attributnamen, die AngularJS als Direktive liest (Praefixe x- und data- mit : - _) */
    private const DIRECTIVE = '/^(?:(?:x|data)[:_-])?ng[:_-]/i';
    /** Klasse oder ID, mit der AngularJS 1.2.x eine App startet (ng-app, ng:app, ng-app: modul) */
    private const APP = '/^(?:(?:x|data)[:_-])?ng[:_-]app(?:[:;].*)?$/i';

    /** @var bool|null Vertrauen in das Widget, das gerade ausgegeben wird; null ausserhalb von Widgets */
    private static $widget = null;

    /** Darf der Verfasser dieses Beitrags Skripte einbauen? */
    public static function post($post): bool {
        $post = get_post($post);
        return $post instanceof WP_Post && (int) $post->post_author > 0 && user_can((int) $post->post_author, "unfiltered_html");
    }

    /** Haben alle, die Widgets bearbeiten duerfen, unfiltered_html? (Einzelseite: Administratoren) */
    public static function widget_editors(): bool {
        return !is_multisite() && !(defined("DISALLOW_UNFILTERED_HTML") && DISALLOW_UNFILTERED_HTML);
    }

    /** Stammt diese Widget-Instanz von jemandem mit unfiltered_html? */
    public static function widget($instance): bool {
        return self::widget_editors() || (is_array($instance) && !empty($instance[self::WIDGET_KEY]));
    }

    /**
     * Darf der Shortcode, der gerade ausgefuehrt wird, einen AngularJS-Bereich oeffnen?
     * Im Inhalt eines Beitrags (the_content) entscheidet dessen Verfasser, in einem Widget der
     * Vermerk der Instanz, beides zusammen, wenn ein Widget Beitragsinhalt ausgibt. Ohne
     * erkennbare Herkunft (z. B. do_shortcode auf Customizer-Text) nie.
     */
    public static function current(): bool {
        $in_content = doing_filter("the_content");
        if (self::$widget !== null) {
            return self::$widget && (!$in_content || self::post(get_post()));
        }
        return $in_content && self::post(get_post());
    }

    /** Filter widget_update_callback: Vermerk setzen oder entfernen, je nach Person, die speichert */
    public static function stamp_widget($instance) {
        if (is_array($instance)) {
            if (current_user_can("unfiltered_html")) {
                $instance[self::WIDGET_KEY] = true;
            } else {
                unset($instance[self::WIDGET_KEY]);
            }
        }
        return $instance;
    }

    /** Filter widget_display_callback: das folgende Widget gibt seine Inhalte aus */
    public static function begin_widget($instance) {
        self::$widget = $instance !== false && self::widget($instance);
        return $instance;
    }

    /** Aktion dynamic_sidebar_after: keine Widget-Ausgabe mehr */
    public static function end_widgets(): void {
        self::$widget = null;
    }

    /** Ist dieser Attributname eine AngularJS-Direktive? */
    public static function is_directive(string $name): bool {
        return (bool) preg_match(self::DIRECTIVE, $name);
    }

    /** Ist dieser Klassenname oder diese ID ein App-Start fuer AngularJS 1.2.x? */
    public static function is_app_marker(string $value): bool {
        return (bool) preg_match(self::APP, $value);
    }

    /**
     * Filter pre_kses: AngularJS-Direktiven aus HTML entfernen, das kses gleich filtert.
     * Zerlegt wird wie im Parser, den kses danach benutzt - sonst koennte ein Attribut, das hier
     * als Teil eines Werts gilt, dort als eigenes Attribut auftauchen.
     */
    public static function strip_directives($content, $allowed_html = null, $allowed_protocols = []) {
        // Ohne "ng" und ohne Entitaet (&#x6e;g-app in class/id) gibt es nichts zu entfernen
        if (!is_string($content) || $content === "" || (stripos($content, "ng") === false && !str_contains($content, "&"))) {
            return $content;
        }
        if (apply_filters("wp_kses_force_legacy_parser", true) || !class_exists("WP_HTML_Tag_Processor")) {
            return self::strip_legacy($content, empty($allowed_protocols) ? wp_allowed_protocols() : (array) $allowed_protocols);
        }
        return self::strip_html_api($content);
    }

    /** Wie wp_kses_split() / wp_kses_split2() / wp_kses_attr() zerlegen und Tags ohne Direktiven neu bauen */
    private static function strip_legacy(string $content, array $protocols): string {
        return (string) preg_replace_callback('%(<!--.*?(-->|$))|(<[^>]*(>|$)|>)%', static function (array $match) use ($protocols): string {
            $chunk = $match[0];
            // Kommentare filtert kses von innen mit wp_kses() (also wieder mit diesem Filter)
            if (!str_starts_with($chunk, "<") || str_starts_with($chunk, "<!--")) {
                return $chunk;
            }
            $tag = wp_kses_stripslashes($chunk);
            // Schliessende Tags verlieren bei kses ohnehin alle Attribute, Unlesbares faellt ganz weg
            if (!preg_match('%^<\s*(/\s*)?([a-zA-Z0-9-]+)([^>]*)>?$%', $tag, $parts) || trim($parts[1]) !== "") {
                return $chunk;
            }
            $changed = false;
            $kept = [];
            foreach (wp_kses_hair($parts[3], $protocols) as $attribute) {
                $value = self::strip_attribute((string) $attribute["name"], html_entity_decode((string) $attribute["value"], ENT_QUOTES | ENT_HTML5, "UTF-8"));
                if ($value === null) {
                    $changed = true;
                } elseif ($value === false) {
                    $kept[] = $attribute["whole"];
                } else {
                    $changed = true;
                    $kept[] = $attribute["name"] . '="' . esc_attr($value) . '"';
                }
            }
            if (!$changed) {
                return $chunk;
            }
            $slash = preg_match('%\s*/\s*$%', $parts[3]) ? " /" : "";
            return "<" . $parts[2] . ($kept ? " " . implode(" ", $kept) : "") . $slash . ">";
        }, $content);
    }

    /** Wie die HTML-API von kses (wp_kses_force_legacy_parser = false) zerlegen */
    private static function strip_html_api(string $content): string {
        $processor = new WP_HTML_Tag_Processor($content);
        while ($processor->next_tag()) {
            foreach ((array) $processor->get_attribute_names_with_prefix("") as $name) {
                $value = $processor->get_attribute($name);
                $stripped = self::strip_attribute($name, is_string($value) ? $value : "");
                if ($stripped === null) {
                    $processor->remove_attribute($name);
                } elseif ($stripped !== false) {
                    $processor->set_attribute($name, $stripped);
                }
            }
        }
        return $processor->get_updated_html();
    }

    /**
     * @param string $name  Attributname
     * @param string $value Wert ohne HTML-Entitaeten
     * @return string|false|null null = Attribut entfernen, false = unveraendert lassen, sonst neuer Wert
     */
    private static function strip_attribute(string $name, string $value) {
        if (self::is_directive($name)) {
            return null;
        }
        $name = strtolower($name);
        if ($name === "id") {
            return self::is_app_marker(trim($value)) ? null : false;
        }
        if ($name === "class") {
            $classes = preg_split('/\s+/', trim($value), -1, PREG_SPLIT_NO_EMPTY) ?: [];
            $kept = array_values(array_filter($classes, static fn(string $class): bool => !self::is_app_marker($class)));
            if (count($kept) === count($classes)) {
                return false;
            }
            return $kept ? implode(" ", $kept) : null;
        }
        return false;
    }
}

add_filter("widget_update_callback", [DJS_AngularJS_Trust::class, "stamp_widget"], PHP_INT_MAX);
add_filter("widget_display_callback", [DJS_AngularJS_Trust::class, "begin_widget"], PHP_INT_MAX);
add_action("dynamic_sidebar_after", [DJS_AngularJS_Trust::class, "end_widgets"]);
add_filter("pre_kses", [DJS_AngularJS_Trust::class, "strip_directives"], 10, 3);
