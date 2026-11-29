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
 *      data-djs-chart   bar | hbar | line | area | pie | doughnut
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
 *      data-title       Titel (aria-label; die sichtbare Ueberschrift setzt der Shortcode)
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

    var theme = null;
    function readTheme() {
        var dark = isDark();
        var body = getComputedStyle(doc.body || root);
        var text = rgba("var(--color-base-content, " + body.color + ")", body.color);
        theme = {
            dark: dark,
            text: text,
            surface: rgba("var(--color-base-100, " + (dark ? "#24262d" : "#ffffff") + ")"),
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
        var t = readTheme();
        var d = Chart.defaults;
        d.color = css(t.text, 0.82);
        d.borderColor = css(t.text, 0.12);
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
    function paint(chart) {
        var t = theme || readTheme();
        var sets = chart.data.datasets || [];
        var circular = isCircular(chart);
        var single = sets.length === 1 && !circular;
        sets.forEach(function (set, i) {
            var auto = set[OWN] || (set.backgroundColor === undefined && set.borderColor === undefined);
            if (!auto) {
                return;
            }
            set[OWN] = true;
            if (circular) {
                var n = (set.data || []).length;
                set.backgroundColor = Array.from({ length: n }, function (_, k) {
                    return css(t.series[k % t.series.length]);
                });
                set.borderColor = css(t.surface);
                set.hoverBorderColor = css(t.surface);
                return;
            }
            var color = single ? t.primary : t.series[i % t.series.length];
            var type = set.type || chart.config.type;
            var line = type === "line" || type === "radar";
            set.borderColor = css(color);
            set.backgroundColor = line ? css(color, set.fill ? 0.18 : 1) : css(color, 0.85);
            set.hoverBackgroundColor = css(color);
            if (line) {
                set.pointBackgroundColor = css(color);
                set.pointBorderColor = css(t.surface);
                set.pointBorderWidth = 1.5;
            }
        });
    }

    Chart.register({
        id: "djsTheme",
        beforeUpdate: function (chart) {
            paint(chart);
        },
    });

    applyDefaults();

    /* Wechsel hell/dunkel (Schalter des Themes oder Betriebssystem): Vorgaben neu lesen, neu zeichnen */
    var repaintTimer = 0;
    function repaint() {
        window.clearTimeout(repaintTimer);
        repaintTimer = window.setTimeout(function () {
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
        }, 60);
    }
    new MutationObserver(repaint).observe(root, { attributes: true, attributeFilter: ["data-theme", "class", "style"] });
    if (window.matchMedia) {
        window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", repaint);
    }

    /* ---- Diagramme aus Attributen ---------------------------------------------- */
    var locale = root.lang || undefined;
    var number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });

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

    // Schreibt die Sprache der Seite Dezimalzahlen mit Komma (de: 1.234,5)?
    var commaDecimal = number.format(1.5).indexOf(",") >= 0;

    /** Text -> Zahl. localized: Text fuer Leser (Tabellenzelle) in der Schreibweise der Seite. */
    function num(value, localized) {
        if (typeof value === "number") return value;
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
        return {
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
            if (row.cells.length < 2) return;
            labels.push(row.cells[0].textContent.trim());
            series.forEach(function (s, i) {
                s.data.push(row.cells[i + 1] ? num(row.cells[i + 1].textContent, true) : null);
            });
        });
        return { labels: labels, series: series };
    }

    function fromJson(el, json) {
        var items = Array.isArray(json) ? json : (json && (json.data || json.items)) || [];
        var labelKey = el.dataset.labelKey || "label";
        var keys = list(el.dataset.valueKeys || "value").map(function (entry) {
            var parts = String(entry).split(":");
            return { key: parts[0].trim(), name: (parts[1] || "").trim() };
        });
        return {
            labels: items.map(function (item) {
                return String(item[labelKey]);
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

    function config(el, data) {
        var kind = (el.dataset.djsChart || "bar").toLowerCase();
        var type = { hbar: "bar", area: "line" }[kind] || kind;
        var circular = type === "pie" || type === "doughnut";
        var unit = el.dataset.unit || "";
        var stacked = el.hasAttribute("data-stacked") && el.dataset.stacked !== "false";
        var horizontal = kind === "hbar";
        var fmt = function (value) {
            return number.format(value) + unit;
        };
        var options = {
            // Die Hoehe gibt der Kasten .djs-chart__plot vor (CSS), nicht das Seitenverhaeltnis
            maintainAspectRatio: false,
            indexAxis: horizontal ? "y" : "x",
            interaction: circular ? { mode: "nearest", intersect: true } : { mode: "index", intersect: false, axis: horizontal ? "y" : "x" },
            plugins: {
                legend: { display: circular || data.series.length > 1 },
                tooltip: {
                    callbacks: {
                        label: function (ctx) {
                            var name = circular ? ctx.label : ctx.dataset.label;
                            var value = circular ? ctx.parsed : horizontal ? ctx.parsed.x : ctx.parsed.y;
                            var text = (name ? name + ": " : "") + fmt(value);
                            if (circular) {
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
        if (!circular) {
            var valueAxis = { beginAtZero: type === "bar" || stacked, stacked: stacked, ticks: { callback: fmt }, border: { display: false } };
            var labelAxis = { stacked: stacked, grid: { display: false } };
            options.scales = horizontal ? { x: valueAxis, y: labelAxis } : { x: labelAxis, y: valueAxis };
        }
        return {
            type: type,
            data: {
                labels: data.labels,
                datasets: data.series.map(function (s) {
                    var set = { label: s.name, data: s.data };
                    if (kind === "area") set.fill = stacked ? "stack" : "origin";
                    if (circular) set.hoverOffset = 6;
                    return set;
                }),
            },
            options: options,
        };
    }

    var charts = new WeakMap();

    function draw(el, data) {
        var holder = el.closest(".djs-chart");
        if (!data || !data.series.length || !data.labels.length) {
            if (holder) holder.classList.add("is-empty");
            return;
        }
        if (holder) holder.classList.remove("is-empty", "is-loading");
        var chart = charts.get(el);
        var cfg = config(el, data);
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
        if (el.dataset.title && !el.hasAttribute("aria-label")) el.setAttribute("aria-label", el.dataset.title);
    }

    function pending(el) {
        // AngularJS hat die Platzhalter noch nicht ersetzt
        return /\{\{/.test((el.dataset.values || "") + (el.dataset.labels || ""));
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
            }).observe(el, { attributes: true, attributeFilter: ["data-values", "data-labels", "data-series", "data-djs-chart"] });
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
