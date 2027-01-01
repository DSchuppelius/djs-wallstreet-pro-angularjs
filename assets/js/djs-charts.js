/*
 * Created on   : Sun Nov 29 2026
 * Author       : Daniel Jörg Schuppelius
 * Author Uri   : https://schuppelius.org
 * Filename     : djs-charts.js
 * License      : GNU General Public License v3 or later
 * License Uri  : http://www.gnu.org/licenses/gpl.html
 *
 * Diagramme im Aussehen des Themes (Chart.js, lokal ausgeliefert).
 *
 * 1. Vorgaben fuer JEDES Chart.js-Diagramm der Seite - auch fuer solche, die ein Beitrag mit
 *    eigenem Skript zeichnet (new Chart(...)): Schrift und Textfarbe der Seite, zurueckhaltendes
 *    Raster, Farben fuer Datenreihen ohne eigene Farbe, helles/dunkles Schema.
 * 2. Diagramme ohne eigenes Skript: <canvas data-djs-chart="bar" ...> bzw. Shortcode [djs-chart].
 *      data-djs-chart   bar | hbar | line | area | combo | pie | doughnut | polar | radar |
 *                       scatter | bubble | histogram
 *      data-labels      Beschriftungen: "A,B,C" oder JSON
 *      data-values      Werte: JSON ([1,2,3] oder [[1,2],[3,4]] fuer mehrere Reihen) oder "1;2;3"
 *      data-series      Namen der Reihen: "2024,2025" oder JSON
 *      data-src         Adresse, die JSON liefert (Liste von Objekten) - mit
 *      data-label-key   Feld fuer die Beschriftung und
 *      data-value-keys  Feldern fuer die Werte: "count" oder "count_a:Name A,count_b:Name B"
 *      data-table       Tabelle als Quelle: CSS-Selektor, "next" oder "prev" (erste Spalte =
 *                       Beschriftung, weitere Spalten = Reihen, Kopfzeile = Namen)
 *      data-unit        Einheit hinter den Werten (" EUR", " %")
 *      data-stacked     gestapelte Balken/Flaechen
 *      data-x-title, data-y-title   Beschriftung der Achsen
 *      data-log         logarithmische Achse: "y" (auch "true"), "x" oder "xy"
 *      data-min, data-max           Grenzen der Werteachse (data-x-min, data-x-max: Punktwolke)
 *      data-lines       combo: Reihen, die als Linie laufen - Nummern oder Namen (sonst die letzte)
 *      data-unit2       combo: Einheit der Linien; sie bekommen dann eine eigene Achse rechts
 *      data-dashed      Reihen, die gestrichelt und ohne Flaeche laufen (Vergleichs- oder
 *                       Schaetzwerte) - Nummern oder Namen; nur bei Linien (line, area, radar, combo)
 *    Punktwolke (scatter) und Blasen (bubble) - jeder Punkt hat x und y, Blasen dazu eine Groesse:
 *      data-x           x-Werte ("1;2;3" oder JSON); data-values sind die y-Werte
 *      data-sizes       Groessen der Blasen
 *      data-x-key, data-size-key    Felder bei data-src
 *      data-x-unit      Einheit der x-Werte
 *      data-trend       Trendgerade je Reihe (kleinste Quadrate)
 *      data-connect     Punkte in ihrer Reihenfolge verbinden und ausblenden: eine Kurve ueber
 *                       einer Zahlenachse (mit data-log="x" z. B. ein Frequenzgang)
 *      Ohne data-x: sind die Beschriftungen Zahlen, sind sie die x-Werte; sonst benennen sie die
 *      Punkte und die erste Reihe liefert x. Bei Blasen ist die letzte Reihe die Groesse.
 *      Tabelle also: "x | y1 | y2" oder "Name | x | y" bzw. "Name | x | y | Groesse".
 *      data-title       Titel (aria-label; die sichtbare Ueberschrift setzt der Shortcode)
 *    Histogramm (histogram) - data-values sind einzelne Messwerte, gezeichnet wird die Anzahl
 *    je Klasse (mehrere Reihen teilen sich die Klassen):
 *      data-bins        gewuenschte Anzahl der Klassen (ungefaehr - die Grenzen bleiben glatt)
 *                       oder feste Klassengrenzen ("0;10;100;1000")
 *      data-bin-width   feste Breite der Klassen
 *      data-log         "x": logarithmische Klassen (jede um denselben Faktor breiter; nur Werte
 *                       ueber 0), "y": Anzahl logarithmisch, "xy": beides
 *      data-x-unit      Einheit der Messwerte
 *    Aendern sich data-values / data-labels (z. B. durch AngularJS: data-values="{{werte | json}}"),
 *    zeichnet das Diagramm neu.
 * 3. window.djsCharts: { palette(), theme(), refresh(canvas) } fuer eigene Skripte.
 */
(function () {
    "use strict";

    if (typeof window.Chart === "undefined") {
        return;
    }
    var Chart = window.Chart;
    var doc = document;
    var root = doc.documentElement;

    /** Zeichen-Codes aus HTML (&#8230; &amp; &euro;) als Zeichen: Auf der Zeichenflaeche gibt es
     *  kein HTML - ein Text aus einem Skript, aus JSON oder aus AngularJS bliebe sonst woertlich
     *  stehen. Das Ergebnis ist reiner Text, nie HTML. */
    var decoder = null;
    function plain(text) {
        if (typeof text !== "string" || text.indexOf("&") < 0 || !/&(#\d+;?|#x[\da-f]+;?|[a-z][a-z\d]{1,30};)/i.test(text)) return text;
        if (!decoder) decoder = doc.createElement("textarea");
        // zweimal: doppelt kodierter Text (&amp;#8230;) kommt aus WordPress haeufig vor
        for (var i = 0; i < 2 && text.indexOf("&") >= 0; i++) {
            decoder.innerHTML = text;
            text = decoder.value;
        }
        return text;
    }

    /* ---- Farben --------------------------------------------------------------
     * Mehrere Reihen: feste Reihenfolge aus acht Farbtoenen, je Schema eigene Stufen. Die
     * Reihenfolge haelt benachbarte Reihen auch bei Farbfehlsichtigkeit auseinander - nicht
     * umsortieren. Eine einzelne Reihe traegt die Themefarbe der Seite. */
    var SERIES = {
        light: ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"],
        dark: ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"],
    };

    var probe = null;
    /** Beliebige CSS-Farbe (auch var(), oklch, color-mix) -> [r, g, b, a] */
    function rgba(color, fallback) {
        if (!probe) {
            probe = doc.createElement("canvas");
            probe.width = probe.height = 1;
        }
        var el = doc.createElement("span");
        el.style.color = fallback || "#000";
        el.style.color = color;
        el.style.display = "none";
        (doc.body || root).appendChild(el);
        var resolved = getComputedStyle(el).color;
        el.remove();
        var ctx = probe.getContext("2d", { willReadFrequently: true });
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = "#000";
        ctx.fillStyle = resolved;
        ctx.fillRect(0, 0, 1, 1);
        var d = ctx.getImageData(0, 0, 1, 1).data;
        return [d[0], d[1], d[2], d[3] / 255];
    }

    function css(c, alpha) {
        return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + (alpha === undefined ? 1 : alpha) + ")";
    }

    function isDark() {
        var scheme = getComputedStyle(root).colorScheme || "";
        if (/dark/.test(scheme) && !/light/.test(scheme)) return true;
        if (/light/.test(scheme) && !/dark/.test(scheme)) return false;
        // Ohne Angabe des Themes: an der Textfarbe ablesen (heller Text = dunkle Seite)
        var t = rgba(getComputedStyle(doc.body || root).color, "#000");
        return (t[0] * 299 + t[1] * 587 + t[2] * 114) / 1000 > 140;
    }

    /* Ausdruck: Die Zeichenflaeche ist ein Bild - was am Bildschirm hell auf dunkel steht, stuende
       hell auf weissem Papier. Solange gedruckt wird, gilt deshalb das helle Schema mit schwarzer
       Schrift (siehe "Drucken" unten). */
    var printing = false;

    var theme = null;

    /* Alles, wovon readTheme() abhaengt, als kurzer Text - ohne Farben aufzuloesen. Das Theme
       schaltet am <html> auch Klassen und Stile, die mit dem Aussehen der Diagramme nichts zu tun
       haben (Ladeblende, Navigation, Schriftgroesse). Jedes Mal alle Farben ueber Hilfselemente
       aufzuloesen und jedes Diagramm neu zu zeichnen, kostete auf jeder Seite Rechenzeit - auch
       auf Seiten ohne ein einziges Diagramm. Die Werte der Variablen kommen hier noch ungerechnet
       (z. B. light-dark(...)): Das Schema und die Systemeinstellung stehen deshalb mit darin. */
    var VARIABLES = ["--color-base-content", "--color-base-100", "--color-primary", "--link-color"];
    var darkQuery = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
    function themeKey() {
        var rootStyle = getComputedStyle(root);
        var body = getComputedStyle(doc.body || root);
        var key = [printing, darkQuery ? darkQuery.matches : "", rootStyle.colorScheme || "", body.colorScheme || "", body.color, body.fontFamily];
        VARIABLES.forEach(function (name) {
            key.push(body.getPropertyValue(name).trim());
        });
        return key.join("|");
    }
    var themeDrawn = "";

    function readTheme() {
        var dark = !printing && isDark();
        var body = getComputedStyle(doc.body || root);
        var text = printing ? [0, 0, 0, 1] : rgba("var(--color-base-content, " + body.color + ")", body.color);
        theme = {
            dark: dark,
            text: text,
            surface: printing ? [255, 255, 255, 1] : rgba("var(--color-base-100, " + (dark ? "#24262d" : "#ffffff") + ")"),
            primary: rgba("var(--color-primary, var(--link-color, " + SERIES[dark ? "dark" : "light"][0] + "))"),
            series: SERIES[dark ? "dark" : "light"].map(function (hex) {
                return rgba(hex);
            }),
            font: body.fontFamily,
        };
        return theme;
    }

    function isCircular(chart) {
        var type = chart.config.type;
        return type === "pie" || type === "doughnut" || type === "polarArea";
    }

    function applyDefaults() {
        themeDrawn = themeKey();
        var t = readTheme();
        var d = Chart.defaults;
        d.color = css(t.text, printing ? 1 : 0.82);
        d.borderColor = css(t.text, printing ? 0.3 : 0.12);
        d.font.family = t.font;
        d.font.size = 13;
        d.responsive = true;
        d.plugins.colors = d.plugins.colors || {};
        d.plugins.colors.enabled = false; // Farben vergibt djsTheme (unten)
        d.plugins.legend.position = "bottom";
        d.plugins.legend.labels.usePointStyle = true;
        d.plugins.legend.labels.boxHeight = 8;
        d.plugins.legend.labels.padding = 16;
        d.plugins.tooltip.backgroundColor = t.dark ? "rgba(12,13,16,0.94)" : "rgba(29,35,48,0.94)";
        d.plugins.tooltip.titleColor = "#fff";
        d.plugins.tooltip.bodyColor = "#fff";
        d.plugins.tooltip.padding = 10;
        d.plugins.tooltip.cornerRadius = 6;
        d.plugins.tooltip.boxPadding = 4;
        d.plugins.tooltip.usePointStyle = true;
        d.elements.bar.borderRadius = 4;
        d.elements.bar.borderSkipped = "start";
        d.elements.line.borderWidth = 2;
        d.elements.line.tension = 0.25;
        d.elements.point.radius = 3;
        d.elements.point.hoverRadius = 5;
        d.elements.arc.borderWidth = 2;
        d.datasets.bar = d.datasets.bar || {};
        d.datasets.bar.maxBarThickness = 24;
        d.datasets.bar.categoryPercentage = 0.7;
    }

    /* Farben fuer Datenreihen, die keine eigene mitbringen. Vom Plugin gesetzte Farben sind
       markiert und werden beim Wechsel hell/dunkel ersetzt; eigene Farben eines Skripts bleiben. */
    var OWN = "_djsAuto";
    var TREND = "_djsTrend";
    function paint(chart) {
        var t = theme || readTheme();
        var sets = chart.data.datasets || [];
        var circular = isCircular(chart);
        var own = sets.filter(function (set) {
            return !set[TREND];
        }).length;
        var single = own === 1 && !circular;
        sets.forEach(function (set, i) {
            var auto = set[OWN] || (set.backgroundColor === undefined && set.borderColor === undefined);
            if (!auto) {
                return;
            }
            set[OWN] = true;
            if (circular) {
                var n = (set.data || []).length;
                var solid = chart.config.type === "polarArea" ? 0.78 : 1;
                set.backgroundColor = Array.from({ length: n }, function (_, k) {
                    return css(t.series[k % t.series.length], solid);
                });
                set.borderColor = css(t.surface);
                set.hoverBorderColor = css(t.surface);
                return;
            }
            // Eine Trendgerade traegt die Farbe ihrer Reihe
            var at = set[TREND] ? set._djsOf : i;
            var color = single ? t.primary : t.series[at % t.series.length];
            var type = set.type || chart.config.type;
            var line = type === "line" || type === "radar";
            // Punkte und Blasen ueberdecken sich: durchscheinend, damit Haeufungen sichtbar bleiben
            var alpha = type === "bubble" ? 0.45 : type === "scatter" ? 0.7 : 0.85;
            set.borderColor = css(color);
            set.backgroundColor = line ? css(color, set.fill ? 0.18 : 1) : css(color, alpha);
            set.hoverBackgroundColor = css(color);
            if (line) {
                set.pointBackgroundColor = css(color);
                set.pointBorderColor = css(t.surface);
                set.pointBorderWidth = 1.5;
            }
        });
    }

    /* Beschriftungen, Namen der Reihen, Titel und Achsentitel: Zeichen-Codes aufloesen */
    function texts(chart) {
        var labels = chart.data.labels || [];
        for (var i = 0; i < labels.length; i++) {
            if (typeof labels[i] === "string") labels[i] = plain(labels[i]);
        }
        (chart.data.datasets || []).forEach(function (set) {
            if (typeof set.label === "string") set.label = plain(set.label);
        });
        var options = chart.config.options || {};
        var title = options.plugins && options.plugins.title;
        if (title && typeof title.text === "string") title.text = plain(title.text);
        Object.keys(options.scales || {}).forEach(function (axis) {
            var caption = options.scales[axis] && options.scales[axis].title;
            if (caption && typeof caption.text === "string") caption.text = plain(caption.text);
        });
    }

    Chart.register({
        id: "djsTheme",
        beforeUpdate: function (chart) {
            paint(chart);
            texts(chart);
        },
    });

    applyDefaults();

    /* Wechsel hell/dunkel (Schalter des Themes oder Betriebssystem): Vorgaben neu lesen, neu zeichnen */
    var repaintTimer = 0;
    function repaint() {
        window.clearTimeout(repaintTimer);
        repaintTimer = window.setTimeout(repaintNow, 60);
    }
    function repaintNow() {
        window.clearTimeout(repaintTimer);
        if (themeKey() === themeDrawn) return;
        {
            var before = { color: Chart.defaults.color, border: Chart.defaults.borderColor };
            applyDefaults();
            var after = { color: Chart.defaults.color, border: Chart.defaults.borderColor };
            // Chart.js schreibt die Vorgaben beim Anlegen in die Optionen jeder Achse: dort die
            // alte Vorgabe ersetzen - eine eigene Farbe des Diagramms bleibt, wie sie ist.
            var swap = function (target, key) {
                if (!target) return;
                if (target[key] === before.color) target[key] = after.color;
                else if (target[key] === before.border) target[key] = after.border;
            };
            Object.keys(Chart.instances).forEach(function (id) {
                var chart = Chart.instances[id];
                var options = chart.config.options || {};
                swap(options, "color");
                swap(options, "borderColor");
                Object.keys(options.scales || {}).forEach(function (axis) {
                    var scale = options.scales[axis];
                    ["ticks", "grid", "border", "title", "pointLabels", "angleLines"].forEach(function (part) {
                        swap(scale[part], "color");
                        swap(scale[part], "tickColor");
                    });
                });
                if (chart.config.clearCache) chart.config.clearCache();
                chart.update("none");
            });
        }
    }
    new MutationObserver(repaint).observe(root, { attributes: true, attributeFilter: ["data-theme", "class", "style"] });
    if (darkQuery) {
        darkQuery.addEventListener("change", repaint);
    }

    /* ---- Drucken ---------------------------------------------------------------
     * Vor dem Ausdruck: helles Schema, schwarze Schrift, und jedes Diagramm in der Breite des
     * Papiers neu gezeichnet. Sonst verkleinert der Browser das Bild vom breiten Bildschirm auf
     * die Seite - Legende und Achsen schrumpfen mit und sind kaum zu lesen. Danach zurueck. */
    var PRINT_WIDTH = 660; // nutzbare Breite einer A4-/Letter-Seite in CSS-Pixeln (Rand 1,5 cm)
    /* Und hoechstens so hoch: Mit den 22rem des Bildschirms war ein Diagramm auf Papier rund 10 cm
       hoch und sprang als Ganzes auf die naechste Seite - der Rechner darueber passte sonst auf
       eine. Die Schrift bleibt gleich gross, nur die Zeichenflaeche wird flacher. Liegende Balken
       (indexAxis "y") mit mehr als sechs Zeilen brauchen ihre Hoehe fuer die Beschriftung jeder
       Zeile, Diagramme mit festem Seitenverhaeltnis bestimmen ihre Hoehe selbst - beide bleiben,
       wie sie sind. */
    var PRINT_HEIGHT = 240;
    /* Chart.js zeichnet jede Aenderung erst im naechsten Bild (auch ohne Animation laeuft sie ueber
       dessen Taktgeber). Der Browser nimmt das Druckbild aber gleich nach "beforeprint" auf:
       den Taktgeber von Hand weiterdrehen, bis alles gezeichnet ist. */
    function flush() {
        var animator = Chart.animator;
        if (!animator || typeof animator._update !== "function") return;
        var late = Date.now() + 60000;
        for (var i = 0; i < 3; i++) animator._update(late);
    }

    function setPrinting(on) {
        if (printing === on) return;
        printing = on;
        var charts = Object.keys(Chart.instances).map(function (id) {
            return Chart.instances[id];
        });
        // Ohne Animation zeichnet Chart.js sofort - der Browser nimmt das Bild der Seite gleich
        // nach diesem Ereignis auf, ein Bild spaeter waere zu spaet
        charts.forEach(function (chart) {
            if (on) {
                chart._djsAnimation = chart.options.animation;
                chart.options.animation = false;
            }
        });
        repaintNow();
        if (on) flush();
        charts.forEach(function (chart) {
            var box = chart.canvas && chart.canvas.parentNode;
            if (!box) return;
            // Chart.js misst den Kasten um die Zeichenflaeche aus: dessen Breite und Hoehe begrenzen
            if (on) {
                chart._djsWidth = box.style.width;
                chart._djsHeight = box.style.height;
                if (box.clientWidth > PRINT_WIDTH) box.style.width = PRINT_WIDTH + "px";
                var rows = ((chart.data && chart.data.labels) || []).length;
                if (box.clientHeight > PRINT_HEIGHT && chart.options.maintainAspectRatio === false && (chart.options.indexAxis !== "y" || rows <= 6)) {
                    box.style.height = PRINT_HEIGHT + "px";
                }
                chart.options.devicePixelRatio = Math.max(window.devicePixelRatio || 1, 2);
                chart.resize();
            } else {
                box.style.width = chart._djsWidth || "";
                box.style.height = chart._djsHeight || "";
                delete chart._djsWidth;
                delete chart._djsHeight;
                chart.options.devicePixelRatio = undefined;
                chart.resize();
                chart.options.animation = chart._djsAnimation;
                delete chart._djsAnimation;
            }
        });
        if (on) {
            flush();
            charts.forEach(function (chart) {
                chart.draw();
            });
        }
    }
    window.addEventListener("beforeprint", function () {
        setPrinting(true);
    });
    window.addEventListener("afterprint", function () {
        setPrinting(false);
    });

    /* ---- Diagramme aus Attributen ---------------------------------------------- */
    var locale = root.lang || undefined;
    var digits = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
    var number = {
        format: function (value) {
            var text = digits.format(value);
            // -0,001 rundet auf "-0"
            return text === "-0" ? "0" : text;
        },
    };
    var small = new Intl.NumberFormat(locale, { maximumSignificantDigits: 3 });

    function list(value) {
        value = (value || "").trim();
        if (!value) return [];
        if (value[0] === "[") {
            try {
                return JSON.parse(value);
            } catch (e) {
                return [];
            }
        }
        return value.split(value.indexOf(";") >= 0 ? ";" : ",").map(function (part) {
            return part.trim();
        });
    }

    // Welche Reihen nennt eine Angabe wie "2,Summe"? Nummern (ab 1) oder Namen -> { Index: true }
    function chosen(wanted, series) {
        var hits = {};
        series.forEach(function (s, i) {
            var hit = wanted.some(function (entry) {
                return String(entry) === s.name || Number(entry) === i + 1;
            });
            if (hit) hits[i] = true;
        });
        return hits;
    }

    // Schreibt die Sprache der Seite Dezimalzahlen mit Komma (de: 1.234,5)?
    var commaDecimal = number.format(1.5).indexOf(",") >= 0;
    // Wo im Text die erste Zahl beginnt ("1.234,50 €", "ca. 3", "\u22125 %")
    var FIRST = /[+\-\u2212]?(?:\d|[.,]\d)/;

    /**
     * Text -> Zahl. localized: Text fuer Leser (Tabellenzelle, Beschriftung) in der Schreibweise der Seite.
     * Den liest der Zahlen-Baustein des Post-Types-Plugins (window.djsNumber), ab der ersten Zahl im Text:
     * 1.234,5 auf Deutsch, 1,234.5 auf Englisch, 1 234,5 auf Franzoesisch. Technische Werte (Attribute,
     * JSON) und Seiten ohne den Baustein lesen wie bisher.
     */
    function num(value, localized) {
        if (typeof value === "number") return value;
        if (localized && window.djsNumber) {
            var raw = String(value == null ? "" : value);
            var at = raw.search(FIRST);
            var parsed = at < 0 ? NaN : window.djsNumber.parse(raw.slice(at));
            return isFinite(parsed) ? parsed : null;
        }
        var text = String(value == null ? "" : value).trim().replace(/[^\d.,eE+-]/g, "");
        var comma = text.lastIndexOf(",");
        var dot = text.lastIndexOf(".");
        if (comma > dot || (localized && commaDecimal)) {
            // 1.234,5 - in einer deutschen Tabelle ist auch "1.100" eintausendeinhundert
            text = text.replace(/\./g, "").replace(",", ".");
        } else if (comma >= 0) {
            text = text.replace(/,/g, "");
        }
        var n = parseFloat(text);
        return isFinite(n) ? n : null;
    }

    function fromAttributes(el) {
        var values = list(el.dataset.values);
        var rows = values.length && Array.isArray(values[0]) ? values : values.length ? [values] : [];
        var names = list(el.dataset.series);
        var x = list(el.dataset.x);
        var sizes = list(el.dataset.sizes);
        return {
            x: x.length ? x.map(num) : null,
            sizes: sizes.length ? sizes.map(num) : null,
            labels: list(el.dataset.labels),
            series: rows.map(function (row, i) {
                return { name: names[i] || "", data: row.map(num) };
            }),
        };
    }

    function fromTable(el) {
        var sel = el.dataset.table;
        var holder = el.closest(".djs-chart") || el;
        var table = null;
        if (sel === "next" || sel === "prev") {
            var node = holder;
            while (node && !table) {
                node = sel === "next" ? node.nextElementSibling : node.previousElementSibling;
                if (node) table = node.matches("table") ? node : node.querySelector("table");
            }
        } else {
            table = doc.querySelector(sel);
        }
        if (!table) return null;
        var head = table.tHead ? Array.from(table.tHead.rows[0].cells) : [];
        var body = Array.from(table.tBodies).reduce(function (all, tb) {
            return all.concat(Array.from(tb.rows));
        }, []);
        if (!head.length && body.length) {
            head = Array.from(body.shift().cells);
        }
        var columns = Math.max(0, head.length - 1);
        var series = [];
        for (var c = 1; c <= columns; c++) {
            series.push({ name: head[c].textContent.trim(), data: [] });
        }
        var labels = [];
        body.forEach(function (row) {
            // Tabelle mit einer einzigen Spalte (Messwerte fuer ein Histogramm): jede Zeile zaehlt
            if (row.cells.length < Math.min(2, head.length)) return;
            labels.push(row.cells[0].textContent.trim());
            series.forEach(function (s, i) {
                s.data.push(row.cells[i + 1] ? num(row.cells[i + 1].textContent, true) : null);
            });
        });
        return { labels: labels, series: series, labelName: head.length ? head[0].textContent.trim() : "", localized: true };
    }

    function fromJson(el, json) {
        var items = Array.isArray(json) ? json : (json && (json.data || json.items)) || [];
        var labelKey = el.dataset.labelKey || "label";
        var keys = list(el.dataset.valueKeys || "value").map(function (entry) {
            var parts = String(entry).split(":");
            return { key: parts[0].trim(), name: (parts[1] || "").trim() };
        });
        var column = function (key) {
            return key
                ? items.map(function (item) {
                      return num(item[key]);
                  })
                : null;
        };
        return {
            x: column(el.dataset.xKey),
            sizes: column(el.dataset.sizeKey),
            labels: items.map(function (item) {
                return item[labelKey] == null ? "" : String(item[labelKey]);
            }),
            series: keys.map(function (k) {
                return {
                    name: k.name,
                    data: items.map(function (item) {
                        return num(item[k.key]);
                    }),
                };
            }),
        };
    }

    var TYPES = { hbar: "bar", area: "line", combo: "bar", polar: "polarArea", histogram: "bar" };

    function flag(el, name) {
        var value = el.getAttribute("data-" + name);
        return value !== null && value !== "false" && value !== "0";
    }

    function limit(el, name) {
        var value = el.getAttribute("data-" + name);
        return value === null || value === "" ? undefined : (num(value) === null ? undefined : num(value));
    }

    function axisTitle(text) {
        return { display: !!text, text: text || "" };
    }

    /** Achse mit Zahlen. Logarithmisch: beschriftet werden die Zehnerpotenzen und, wo der Platz
     *  reicht, 2 und 5 dazwischen. Reicht er nicht einmal fuer jede Zehnerpotenz (schmale
     *  Bildschirme, lange Einheiten), nur jede zweite, dritte ... */
    function numberAxis(format, log, extra, slack) {
        var axis = {
            type: log ? "logarithmic" : "linear",
            border: { display: false },
            ticks: {
                maxRotation: 0,
                // logarithmisch duennt die Beschriftung sich selbst aus - alle Rasterlinien bleiben
                autoSkip: !log,
                callback: function (value) {
                    if (!log) return format(value);
                    var power = Math.floor(Math.log10(value) + 1e-9);
                    var lead = Math.round((value / Math.pow(10, power)) * 1e6) / 1e6;
                    if (lead !== 1 && lead !== 2 && lead !== 5) return "";
                    var decades = this.min > 0 ? Math.max(1, Math.log10(this.max / this.min)) : 1;
                    // Platz: waagerecht nach der laengsten Beschriftung, senkrecht nach der Zeilenhoehe
                    var room = this.isHorizontal() ? this.width / (((format(this.min).length + format(this.max).length) / 2) * 7.5 + 18) : this.height / 24;
                    if (lead !== 1) return decades * 3 <= room ? format(value) : "";
                    // eine Beschriftung, die rechts ueber den Rand des Diagramms ragte, entfaellt
                    // (slack: freier Rand rechts neben der Zeichenflaeche)
                    // - ausser am Ende der Achse selbst: dafuer haelt Chart.js den Platz frei
                    if (this.isHorizontal() && this.max > this.min && value < this.max) {
                        var rest = (1 - Math.log10(value / this.min) / Math.log10(this.max / this.min)) * this.width;
                        if (rest + (slack || 0) < format(value).length * 3.5) return "";
                    }
                    var every = Math.max(1, Math.ceil((decades + 1) / Math.max(1, room)));
                    // gezaehlt ab der kleinsten Zehnerpotenz der Achse
                    var first = Math.ceil(Math.log10(this.min) - 1e-9);
                    return (power - first) % every === 0 ? format(value) : "";
                },
            },
        };
        if (log) {
            // Zwischenlinien (2 ... 9) deutlich zarter als die Linien der Zehnerpotenzen
            axis.grid = {
                color: function (ctx) {
                    var value = ctx.tick ? ctx.tick.value : 0;
                    var major = value > 0 && Math.abs(Math.log10(value) - Math.round(Math.log10(value))) < 1e-9;
                    return major ? Chart.defaults.borderColor : css((theme || readTheme()).text, 0.045);
                },
            };
        }
        Object.keys(extra || {}).forEach(function (key) {
            if (extra[key] !== undefined) axis[key] = extra[key];
        });
        return axis;
    }

    /** Punktwolke / Blasen: aus Beschriftungen und Reihen werden Punkte (siehe Kopf der Datei). */
    function points(kind, data) {
        var series = data.series.slice();
        var labels = data.labels || [];
        var named = labels.some(function (label) {
            return label !== "" && label != null;
        });
        var names = named ? labels : null;
        var x = data.x;
        var xName = "";
        if (!x && named) {
            var parsed = labels.map(function (label) {
                return num(label, data.localized);
            });
            if (
                parsed.every(function (value) {
                    return value !== null;
                })
            ) {
                x = parsed;
                xName = data.labelName || "";
                names = null;
            }
        }
        if (!x && series.length > 1) {
            var first = series.shift();
            x = first.data;
            xName = first.name;
        }
        if (!x) return null;
        var sizes = null;
        var sizeName = "";
        if (kind === "bubble") {
            if (data.sizes) {
                sizes = data.sizes;
            } else if (series.length > 1) {
                var last = series.pop();
                sizes = last.data;
                sizeName = last.name;
            }
        }
        var largest = (sizes || []).reduce(function (max, value) {
            return Math.max(max, Math.abs(value || 0));
        }, 0);
        return {
            xName: xName,
            sizeName: sizeName,
            series: series.map(function (s) {
                var list = [];
                s.data.forEach(function (y, k) {
                    if (y === null || x[k] === null || x[k] === undefined) return;
                    var point = { x: x[k], y: y, name: names ? plain(String(names[k])) : "" };
                    if (kind === "bubble") {
                        var size = sizes ? sizes[k] : null;
                        point.v = size;
                        // Die Flaeche der Blase folgt dem Wert, nicht ihr Halbmesser
                        point.r = size === null || size === undefined || !largest ? 6 : 4 + 18 * Math.sqrt(Math.abs(size) / largest);
                    }
                    list.push(point);
                });
                return { name: s.name, data: list };
            }),
        };
    }

    /** Trendgerade (kleinste Quadrate). Auf einer logarithmischen Achse wird mit dem Logarithmus
     *  gerechnet (Potenz- bzw. Exponentialverlauf) - im Bild bleibt es eine Gerade. */
    function trendLine(list, logX, logY) {
        var fx = function (v) {
            return logX ? Math.log10(v) : v;
        };
        var fy = function (v) {
            return logY ? Math.log10(v) : v;
        };
        var n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0, min = Infinity, max = -Infinity;
        list.forEach(function (p) {
            if ((logX && p.x <= 0) || (logY && p.y <= 0)) return;
            var x = fx(p.x);
            var y = fy(p.y);
            n++;
            sx += x;
            sy += y;
            sxx += x * x;
            sxy += x * y;
            min = Math.min(min, x);
            max = Math.max(max, x);
        });
        var spread = n * sxx - sx * sx;
        if (n < 2 || !spread || min === max) return null;
        var slope = (n * sxy - sx * sy) / spread;
        var offset = (sy - slope * sx) / n;
        return [min, max].map(function (x) {
            var y = slope * x + offset;
            return { x: logX ? Math.pow(10, x) : x, y: logY ? Math.pow(10, y) : y };
        });
    }

    var LOG_EDGE = 20;

    function configPoints(el, kind, data) {
        var p = points(kind, data);
        if (!p) return null;
        var log = (el.dataset.log || "").toLowerCase();
        var logX = log.indexOf("x") >= 0;
        var logY = log.indexOf("y") >= 0 || log === "true" || log === "1";
        var unit = plain(el.dataset.unit || "");
        var xUnit = plain(el.dataset.xUnit || "");
        var fy = function (value) {
            return number.format(value) + unit;
        };
        var fx = function (value) {
            return number.format(value) + xUnit;
        };
        var xTitle = el.dataset.xTitle || p.xName;
        var yTitle = el.dataset.yTitle || (p.series.length === 1 ? p.series[0].name : "");
        var connect = kind === "scatter" && flag(el, "connect");
        var datasets = p.series.map(function (s) {
            if (connect) {
                return { label: s.name, data: s.data, showLine: true, borderWidth: 2, tension: 0, pointRadius: 0, pointHoverRadius: 4, pointHitRadius: 8 };
            }
            return { label: s.name, data: s.data, pointRadius: 4, pointHoverRadius: 6 };
        });
        if (flag(el, "trend")) {
            p.series.forEach(function (s, i) {
                var line = trendLine(s.data, logX, logY);
                if (!line) return;
                var set = { type: "line", label: s.name, data: line, _djsOf: i, borderDash: [6, 4], borderWidth: 1.5, pointRadius: 0, pointHoverRadius: 0, pointHitRadius: 0, fill: false, tension: 0, order: 1 };
                set[TREND] = true;
                datasets.push(set);
            });
        }
        return {
            type: kind,
            data: { datasets: datasets },
            options: {
                maintainAspectRatio: false,
                // Platz fuer die letzte Beschriftung einer logarithmischen x-Achse (sie steht selten am Rand)
                layout: { padding: { right: logX ? LOG_EDGE : 0 } },
                // Kurven: der Zeiger muss sie nicht treffen - es gelten die Punkte an seiner x-Stelle
                interaction: connect ? { mode: "nearest", axis: "x", intersect: false } : { mode: "nearest", intersect: true },
                plugins: {
                    legend: {
                        display: p.series.length > 1,
                        labels: {
                            filter: function (item, chartData) {
                                return !chartData.datasets[item.datasetIndex][TREND];
                            },
                        },
                    },
                    tooltip: {
                        filter: function (item) {
                            return !item.dataset[TREND];
                        },
                        callbacks: {
                            title: function (items) {
                                if (!items.length) return "";
                                if (connect) return (xTitle ? xTitle + ": " : "") + fx(items[0].raw.x);
                                return items[0].raw.name || items[0].dataset.label || "";
                            },
                            label: function (ctx) {
                                if (connect) return (ctx.dataset.label || yTitle || "y") + ": " + fy(ctx.raw.y);
                                var lines = [];
                                var yName = yTitle || ctx.dataset.label || "y";
                                if (ctx.raw.name && ctx.dataset.label && yName !== ctx.dataset.label) lines.push(ctx.dataset.label);
                                lines.push((xTitle || "x") + ": " + fx(ctx.raw.x));
                                lines.push(yName + ": " + fy(ctx.raw.y));
                                if (ctx.raw.v !== null && ctx.raw.v !== undefined) lines.push((p.sizeName ? p.sizeName + ": " : "") + number.format(ctx.raw.v));
                                return lines;
                            },
                        },
                    },
                },
                scales: {
                    x: numberAxis(fx, logX, { title: axisTitle(xTitle), min: limit(el, "x-min"), max: limit(el, "x-max") }, LOG_EDGE),
                    y: numberAxis(fy, logY, { title: axisTitle(yTitle), min: limit(el, "min"), max: limit(el, "max") }),
                },
            },
        };
    }

    /* ---- Histogramm -------------------------------------------------------------
     * Aus einzelnen Messwerten werden Klassen, gezeichnet wird die Anzahl je Klasse. */
    function niceStep(raw) {
        var power = Math.pow(10, Math.floor(Math.log10(raw)));
        var lead = raw / power;
        return (lead <= 1 ? 1 : lead <= 2 ? 2 : lead <= 5 ? 5 : 10) * power;
    }

    function tidy(value) {
        return parseFloat(value.toPrecision(12));
    }

    /** Gleich breite Klassen mit glatten Grenzen. */
    function linearEdges(min, max, target, width) {
        var step = width > 0 ? width : niceStep((max - min) / target || Math.abs(min) / target || 1);
        // nie mehr als 200 Klassen - eine zu kleine Breite wird vergroebert
        if ((max - min) / step > 200) step = niceStep((max - min) / 200);
        var start = Math.floor(min / step) * step;
        var edges = [tidy(start)];
        for (var i = 1; edges[edges.length - 1] <= max && i <= 201; i++) {
            edges.push(tidy(start + i * step));
        }
        return edges;
    }

    /** Logarithmische Klassen: jede ist um denselben Faktor breiter als die vorige. Grenzen je
     *  Zehnerstufe bei 1 | 1, 3 | 1, 2, 5 - was der gewuenschten Anzahl am naechsten kommt; liegen
     *  die Werte dafuer zu eng beieinander, gleichmaessig im Logarithmus geteilt. */
    function logEdges(min, max, target) {
        var best = null;
        [[1], [1, 3], [1, 2, 5]].forEach(function (leads) {
            var all = [];
            for (var e = Math.floor(Math.log10(min)); e <= Math.ceil(Math.log10(max)); e++) {
                leads.forEach(function (lead) {
                    all.push(tidy(lead * Math.pow(10, e)));
                });
            }
            var from = 0;
            while (from + 1 < all.length && all[from + 1] <= min) from++;
            var to = all.length - 1;
            while (to - 1 > from && all[to - 1] > max) to--;
            var edges = all.slice(from, to + 1);
            if (!best || Math.abs(edges.length - 1 - target) < Math.abs(best.length - 1 - target)) best = edges;
        });
        if (best.length - 1 >= target * 0.6 || min === max) return best;
        var edges = [];
        for (var i = 0; i <= target; i++) {
            edges.push(parseFloat((min * Math.pow(max / min, i / target)).toPrecision(3)));
        }
        edges[0] = Math.min(edges[0], min);
        edges[target] = Math.max(edges[target], max);
        return edges;
    }

    function histogram(el, data) {
        var series = data.series;
        // Tabelle mit nur einer Spalte bzw. nur Beschriftungen: das sind die Messwerte
        if (!series.length && data.labels.length) {
            series = [
                {
                    name: data.labelName || "",
                    data: data.labels.map(function (label) {
                        return num(label, data.localized);
                    }),
                },
            ];
        }
        var mode = (el.dataset.log || "").toLowerCase();
        var logX = mode.indexOf("x") >= 0;
        var usable = function (value) {
            return value !== null && value !== undefined && isFinite(value) && (!logX || value > 0);
        };
        var all = [];
        series.forEach(function (s) {
            s.data.forEach(function (value) {
                if (usable(value)) all.push(value);
            });
        });
        if (!all.length) return null;
        var min = Math.min.apply(null, all);
        var max = Math.max.apply(null, all);
        var wanted = list(el.dataset.bins).map(function (entry) {
            return num(entry);
        });
        var edges;
        if (wanted.length > 1) {
            // feste Klassengrenzen
            edges = wanted
                .filter(function (value) {
                    return value !== null;
                })
                .sort(function (a, b) {
                    return a - b;
                });
        } else {
            // Faustregel nach Sturges, wenn keine Anzahl gewuenscht ist
            var target = wanted[0] > 0 ? Math.min(200, Math.round(wanted[0])) : Math.max(5, Math.min(30, Math.ceil(Math.log2(all.length)) + 1));
            edges = logX ? logEdges(min, max, target) : linearEdges(min, max, target, num(el.dataset.binWidth) || 0);
        }
        if (edges.length < 2) return null;
        var bins = edges.length - 1;
        // Grenzen unter 1 mit drei gueltigen Stellen (0,002 statt 0)
        var edge = function (value) {
            return value !== 0 && Math.abs(value) < 1 ? small.format(value) : number.format(value);
        };
        var xUnit = plain(el.dataset.xUnit || "");
        var labels = [];
        for (var i = 0; i < bins; i++) {
            labels.push(edge(edges[i]) + "\u2013" + edge(edges[i + 1]) + xUnit);
        }
        return {
            labels: labels,
            series: series.map(function (s) {
                var counts = labels.map(function () {
                    return 0;
                });
                s.data.forEach(function (value) {
                    if (!usable(value) || value < edges[0] || value > edges[bins]) return;
                    // Klasse = [untere Grenze, obere Grenze), die letzte schliesst ihre obere Grenze ein
                    var at = bins - 1;
                    for (var k = 1; k < bins; k++) {
                        if (value < edges[k]) {
                            at = k - 1;
                            break;
                        }
                    }
                    counts[at]++;
                });
                return { name: s.name, data: counts };
            }),
        };
    }

    function config(el, data) {
        var kind = (el.dataset.djsChart || "bar").toLowerCase();
        if (kind === "scatter" || kind === "bubble") {
            return configPoints(el, kind, data);
        }
        var bins = kind === "histogram";
        if (bins) data = histogram(el, data);
        if (!data || !data.labels.length) return null;
        var type = TYPES[kind] || kind;
        var circular = type === "pie" || type === "doughnut" || type === "polarArea";
        var radial = type === "polarArea" || type === "radar";
        var unit = plain(el.dataset.unit || "");
        var unit2 = kind === "combo" ? plain(el.dataset.unit2 || "") : "";
        var stacked = flag(el, "stacked");
        var horizontal = kind === "hbar";
        var log = !!el.dataset.log && el.dataset.log !== "false";
        // Histogramm: "x" meint die Klassen - die Anzahl ist nur mit "y" logarithmisch
        if (bins) log = /y|true|1/.test((el.dataset.log || "").toLowerCase());
        var fmt = function (value) {
            return number.format(value) + unit;
        };
        var fmt2 = function (value) {
            return number.format(value) + unit2;
        };

        // Kombi: welche Reihen laufen als Linie ueber den Balken?
        var lines = {};
        if (kind === "combo") {
            var wanted = list(el.dataset.lines);
            if (wanted.length) lines = chosen(wanted, data.series);
            else if (data.series.length > 1) lines[data.series.length - 1] = true;
        }
        // Gestrichelte Reihen: Vergleichs- oder Schaetzwerte neben den eigentlichen
        var dashed = chosen(list(el.dataset.dashed), data.series);

        var options = {
            // Die Hoehe gibt der Kasten .djs-chart__plot vor (CSS), nicht das Seitenverhaeltnis
            maintainAspectRatio: false,
            indexAxis: horizontal ? "y" : "x",
            interaction: circular || radial ? { mode: "nearest", intersect: true } : { mode: "index", intersect: false, axis: horizontal ? "y" : "x" },
            plugins: {
                legend: { display: circular || data.series.length > 1 },
                tooltip: {
                    callbacks: {
                        label: function (ctx) {
                            var name = circular ? ctx.label : ctx.dataset.label;
                            var value = typeof ctx.parsed === "number" ? ctx.parsed : radial ? ctx.parsed.r : horizontal ? ctx.parsed.x : ctx.parsed.y;
                            var text = (name ? name + ": " : "") + (ctx.dataset.yAxisID === "y2" ? fmt2 : fmt)(value);
                            if ((circular && !radial) || bins) {
                                var total = ctx.dataset.data.reduce(function (a, b) {
                                    return a + (b || 0);
                                }, 0);
                                if (total > 0) text += " (" + number.format((value / total) * 100) + " %)";
                            }
                            return text;
                        },
                    },
                },
            },
        };
        if (kind === "combo") {
            // Linien liegen ueber den Balken (order) - die Legende behaelt die Reihenfolge der Reihen
            options.plugins.legend.labels = {
                sort: function (a, b) {
                    return a.datasetIndex - b.datasetIndex;
                },
            };
        }
        if (radial) {
            options.scales = { r: { beginAtZero: true, min: limit(el, "min"), max: limit(el, "max"), ticks: { callback: fmt, showLabelBackdrop: false, z: 1 } } };
        } else if (!circular) {
            var valueAxis = numberAxis(fmt, log, {
                beginAtZero: !log && (type === "bar" || stacked),
                stacked: stacked,
                min: limit(el, "min"),
                max: limit(el, "max"),
                title: axisTitle(horizontal ? el.dataset.xTitle : el.dataset.yTitle),
            });
            var labelAxis = { stacked: stacked, grid: { display: false }, title: axisTitle(horizontal ? el.dataset.yTitle : el.dataset.xTitle) };
            options.scales = horizontal ? { x: valueAxis, y: labelAxis } : { x: labelAxis, y: valueAxis };
            if (unit2 && Object.keys(lines).length) {
                // Linien mit eigener Einheit: Achse rechts, ohne zweites Raster
                options.scales.y2 = numberAxis(fmt2, false, { position: "right", beginAtZero: true, grid: { drawOnChartArea: false } });
            }
        }
        return {
            type: type,
            data: {
                labels: data.labels,
                datasets: data.series.map(function (s, i) {
                    var set = { label: s.name, data: s.data };
                    if (kind === "area") set.fill = stacked ? "stack" : "origin";
                    if (type === "radar") set.fill = true;
                    if (circular && !radial) set.hoverOffset = 6;
                    if (bins) {
                        // Klassen grenzen aneinander: Balken ohne Luecke ueber die ganze Breite
                        set.categoryPercentage = 1;
                        set.barPercentage = data.series.length > 1 ? 0.9 : 0.97;
                        set.maxBarThickness = 9999;
                        set.borderRadius = 2;
                    }
                    if (kind === "combo") {
                        if (lines[i]) {
                            set.type = "line";
                            set.order = 0;
                            set.stack = "djs-line-" + i;
                            if (options.scales.y2) set.yAxisID = "y2";
                        } else {
                            set.order = 1;
                        }
                    }
                    if (dashed[i] && (set.type === "line" || (!set.type && (type === "line" || type === "radar")))) {
                        set.borderDash = [6, 4];
                        set.borderWidth = 1.5;
                        set.fill = false;
                        set.pointRadius = 0;
                        set.pointHoverRadius = 4;
                    }
                    return set;
                }),
            },
            options: options,
        };
    }

    var charts = new WeakMap();

    function draw(el, data) {
        var holder = el.closest(".djs-chart");
        var cfg = data && (data.series.length || data.labels.length) ? config(el, data) : null;
        var filled =
            cfg &&
            cfg.data.datasets.some(function (set) {
                return set.data.length > 0;
            });
        if (!filled) {
            if (holder) {
                holder.classList.remove("is-loading");
                holder.classList.add("is-empty");
            }
            return;
        }
        if (holder) holder.classList.remove("is-empty", "is-loading");
        var chart = charts.get(el);
        if (chart && chart.config.type === cfg.type && chart.data.datasets.length === cfg.data.datasets.length) {
            chart.data.labels = cfg.data.labels;
            chart.data.datasets.forEach(function (set, i) {
                set.data = cfg.data.datasets[i].data;
                set.label = cfg.data.datasets[i].label;
            });
            chart.update();
            return;
        }
        if (chart) chart.destroy();
        charts.set(el, new Chart(el, cfg));
        el.setAttribute("role", "img");
        if (el.dataset.title && !el.hasAttribute("aria-label")) el.setAttribute("aria-label", plain(el.dataset.title));
    }

    function pending(el) {
        // AngularJS hat die Platzhalter noch nicht ersetzt
        return /\{\{/.test((el.dataset.values || "") + (el.dataset.labels || "") + (el.dataset.x || "") + (el.dataset.sizes || ""));
    }

    function refresh(el) {
        if (pending(el)) return;
        if (el.dataset.src) {
            if (el._djsLoaded) {
                draw(el, el._djsLoaded);
                return;
            }
            var holder = el.closest(".djs-chart");
            if (holder) holder.classList.add("is-loading");
            fetch(el.dataset.src, { credentials: "omit" })
                .then(function (response) {
                    if (!response.ok) throw new Error(String(response.status));
                    return response.json();
                })
                .then(function (json) {
                    el._djsLoaded = fromJson(el, json);
                    draw(el, el._djsLoaded);
                })
                .catch(function () {
                    if (holder) {
                        holder.classList.remove("is-loading");
                        holder.classList.add("is-failed");
                    }
                });
            return;
        }
        draw(el, el.dataset.table ? fromTable(el) : fromAttributes(el));
    }

    function init(scope) {
        (scope || doc).querySelectorAll("canvas[data-djs-chart]").forEach(function (el) {
            if (el._djsWatched) return;
            el._djsWatched = true;
            var timer = 0;
            new MutationObserver(function () {
                window.clearTimeout(timer);
                timer = window.setTimeout(function () {
                    refresh(el);
                }, 40);
            }).observe(el, { attributes: true, attributeFilter: ["data-values", "data-labels", "data-series", "data-x", "data-sizes", "data-djs-chart"] });
            refresh(el);
        });
    }

    window.djsCharts = {
        palette: function () {
            return (theme || readTheme()).series.map(function (c) {
                return css(c);
            });
        },
        theme: function () {
            var t = theme || readTheme();
            return { dark: t.dark, text: css(t.text), surface: css(t.surface), primary: css(t.primary) };
        },
        refresh: function (el) {
            if (el) refresh(el);
            else init();
        },
    };

    if (doc.readyState === "loading") {
        doc.addEventListener("DOMContentLoaded", function () {
            applyDefaults();
            init();
        });
    } else {
        init();
    }
})();
