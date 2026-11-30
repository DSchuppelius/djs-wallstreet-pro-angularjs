/*
 * Created on   : Tue Dec 01 2026
 * Author       : Daniel Jörg Schuppelius
 * Author Uri   : https://schuppelius.org
 * Filename     : djs-draw.js
 * License      : GNU General Public License v3 or later
 * License Uri  : http://www.gnu.org/licenses/gpl.html
 *
 * Zentrale Zeichenflaeche fuer massstaebliche Skizzen (Zuschnitte, Schnitte, Grundrisse).
 *
 * Der Rechner nennt Masse in echten Einheiten (mm, m). Die Flaeche rechnet den Massstab selbst
 * aus und zeichnet in Bildschirmpixeln: Schrift und Linienstaerken bleiben bei jeder Breite
 * gleich. Bei Groessenaenderung, Wechsel hell/dunkel und vor dem Drucken wird neu gezeichnet.
 *
 *   var d = djsDraw.create(ziel, { width: 6, height: 2.4, maxWidth: 420, maxHeight: 260,
 *                                  yUp: false, title: "Ansicht" });
 *   d.rect(x, y, w, h, { fill: "primary", level: 2, stroke: "ink" });
 *   d.line(x1, y1, x2, y2, { stroke: "ink", dash: true, width: 1 });
 *   d.poly([[x, y], ...], { closed: true, fill: "primary", level: 1 });
 *   d.circle(cx, cy, r, { ... });            // px: true - Halbmesser in Pixeln (Markierung)
 *   d.arc(cx, cy, r, von, bis, { ... });     // Winkel in Grad, 0 = rechts, gegen den Uhrzeiger
 *   d.text(x, y, "Text", { anchor: "middle", valign: "middle", rotate: 0, size: "m" });
 *   d.dimH(x1, x2, y, "6,00 m", { side: "below", offset: 0 });   // Masslinie
 *   d.dimV(x, y1, y2, "2,40 m", { side: "left", offset: 0 });
 *   d.note("Skizze, nicht massstaeblich");   // Text unter der Zeichnung
 *   d.clear();                               // vor dem naechsten Rechenlauf
 *
 * ziel: id einer Flaeche des Shortcodes [djs-draw] oder ein Element (z. B. die Ergebniskarte -
 * die Flaeche haengt sich dann dort an).
 *
 * Optionen von create: width, height (Ausdehnung des Motivs, Pflicht), x, y (Ursprung, sonst 0),
 * maxWidth, maxHeight (Obergrenzen der Zeichnung in px), unit (hoechstens so viele px je
 * Einheit - fuer Schaltbilder), yUp (y waechst nach oben), title
 * (aria-label), save: false (ohne "Als Bild speichern").
 *
 * Farben nur als Namen: primary, secondary, success, warning, error, ink (Textfarbe), muted,
 * surface. level 1-4 = Deckkraft einer Flaeche (4 = deckend). Schrift: size "s", "m", "l".
 * Raender fuer Masse und Texte ausserhalb des Motivs reserviert die Flaeche selbst.
 *
 * Schutz: Ein Befehl mit einem nicht endlichen Wert wird ausgelassen. Ohne gueltige Ausdehnung
 * bleibt die Flaeche leer und versteckt. Nach 2.000 Befehlen werden weitere ausgelassen, dann
 * ist d.full === true. Fehler der Zeichenflaeche halten den Rechner nie an.
 * Texte: Zeichen-Codes aus HTML (&#8230; &amp; &Omega;) werden als Zeichen gezeichnet.
 *
 * Schaltbilder: nicht massstaeblich, sondern auf einem Raster. create(ziel, { width: 8, height: 4,
 * unit: 46 }) - eine Rastereinheit ist 46 px (bei wenig Platz weniger), die Symbole behalten ihre
 * Groesse.
 *   d.part("resistor", x1, y1, x2, y2, { name: "R1", value: "8,2 Ω" });   // von Punkt zu Punkt
 *       Arten: resistor, coil, capacitor, speaker, source, battery, diode, switch, lamp
 *       side: "above" | "below" | "left" | "right" (Lage der Beschriftung), flip: true (Symbol
 *       auf die andere Seite: Membran des Lautsprechers, Boegen der Spule)
 *   d.wire([[0, 0], [2, 0], [2, 1]]);          // Leitung
 *   d.node(2, 0);                              // Verbindungspunkt
 *   d.terminal(0, 0, { name: "+", side: "left" });   // offener Anschluss
 *   d.ground(2, 3);                            // Masse
 *       weitere Arten fuer part: led, zener, ecap, fuse, crystal, varres, pushbutton, vsource,
 *       isource, voltmeter, ammeter, motor, generator
 *
 * Bausteine mit mehreren Anschluessen geben die Lage ihrer Anschluesse zurueck (zum Verdrahten):
 *   var ic = d.ic(x, y, { name: "NE555", left: ["GND", "TRIG"], right: [["VCC", 8], "DIS"],
 *                         top: [], bottom: [], width: 4 });
 *       x, y = linke Kante, Hoehe des ersten Anschlusses. Eintrag: "Name" oder ["Name", Nummer],
 *       null = Luecke. Rueckgabe: { pins: { GND: [x, y], ... }, left: [...], right: [...], ... }
 *   var op = d.opamp(x, y, { name: "IC1", swap: false, supply: false, flip: false });
 *       -> { inv, non, out, vp, vn }
 *   var t = d.transistor(x, y, { type: "npn" | "pnp" | "nmos" | "pmos", swap: false, flip: false });
 *       -> { b, c, e } bzw. { g, d, s }
 *   var g = d.gate(x, y, { type: "and" | "or" | "nand" | "nor" | "xor" | "xnor" | "not" | "buffer",
 *                          inputs: 2, style: "iec" | "ansi" });   -> { in: [...], out }
 *   var tr = d.transformer(x, y, { name: "T1" });   -> { p1, p2, s1, s2 }
 *   var p = d.pot(x1, y1, x2, y2, { name: "P1", value: "10 k" });   -> { a, b, w }
 *   d.wire([ic.pins.OUT, [8, 2], t.b]);
 *
 * Ohne eigenes Skript: <div data-djs-draw='{"width":6,"height":2.4,"items":[["rect",0,0,6,2.4,
 * {"fill":"primary"}],["dimH",0,6,2.4,"6,00 m"]]}'></div> - zeichnet bei Aenderung neu.
 */
(function () {
    "use strict";

    if (window.djsDraw) {
        return;
    }
    var doc = document;
    var root = doc.documentElement;
    var NS = "http://www.w3.org/2000/svg";

    var LIMIT = 2000; // Befehle je Zeichnung
    var PAD = 6; // freier Rand um die Zeichnung (px)
    var DIM_GAP = 14; // Abstand der ersten Masslinie vom gemessenen Punkt (px)
    var SIZES = { s: [11, 10], m: [13, 11], l: [15, 13] }; // [normal, schmaler Bildschirm]
    var LEVELS = { 1: 0.12, 2: 0.25, 3: 0.45, 4: 1 };
    var COLORS = {
        primary: "var(--color-primary, var(--link-color, #257de0))",
        secondary: "var(--color-secondary, #f47230)",
        success: "var(--color-success, #008a17)",
        warning: "var(--color-warning, #f2a600)",
        error: "var(--color-error, #ec4647)",
        surface: "var(--color-base-100, Canvas)",
    };
    var COMMANDS = ["rect", "line", "poly", "circle", "arc", "text", "dimH", "dimV", "note", "part", "wire", "node", "terminal", "ground", "ic", "opamp", "transistor", "gate", "transformer", "pot"];
    var MULTI = { ic: 2, opamp: 2, transistor: 2, gate: 2, transformer: 2, pot: 4 }; // Zahl der Koordinaten
    var german = /^de/i.test(root.lang || "");
    var LABEL_SAVE = german ? "Als Bild speichern" : "Save as image";

    var states = []; // alle Zeichenflaechen der Seite
    var byPlot = new WeakMap();
    var palette = null; // aufgeloeste Farben, bis zum naechsten Wechsel hell/dunkel
    var printing = false;

    /* ---- Helfer ---------------------------------------------------------------- */
    function finite(value) {
        if (typeof value === "string" && value.trim() !== "") value = Number(value);
        return typeof value === "number" && isFinite(value) ? value : null;
    }

    function clamp(value, min, max, fallback) {
        value = finite(value);
        return value === null ? fallback : Math.min(max, Math.max(min, value));
    }

    function round(value) {
        return Math.round(value * 10) / 10;
    }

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

    /** CSS-Farbe (auch var()) -> der Wert, den der Browser daraus macht */
    function resolve(expression) {
        var el = doc.createElement("span");
        el.style.display = "none";
        el.style.color = expression;
        (doc.body || root).appendChild(el);
        var color = getComputedStyle(el).color;
        el.remove();
        return color;
    }

    function colors() {
        if (!palette) {
            palette = {};
            Object.keys(COLORS).forEach(function (name) {
                palette[name] = resolve(COLORS[name]);
            });
        }
        return palette;
    }

    var ruler = null;
    var widths = {};
    function measure(text, size, family, bold) {
        var font = (bold ? "600 " : "") + size + "px " + family;
        var key = font + "|" + text;
        if (widths[key] === undefined) {
            if (!ruler) ruler = doc.createElement("canvas").getContext("2d");
            ruler.font = font;
            widths[key] = ruler.measureText(text).width;
        }
        return widths[key];
    }

    /* ---- Befehle: jeder zeichnet (ctx.el) und meldet seinen Platzbedarf (ctx.box) ----
     * Koordinaten hier in Pixeln, Ursprung = linke obere Ecke des Motivs. */
    function stroke(ctx, o, fallback) {
        var name = o.stroke === undefined ? fallback : o.stroke;
        if (!name || name === "none") return { stroke: "none" };
        var c = ctx.color(name);
        var attrs = { stroke: c.c, "stroke-width": clamp(o.width, 0.25, 8, 1.25), "stroke-linejoin": "round" };
        if (c.o < 1) attrs["stroke-opacity"] = c.o;
        if (o.dash) attrs["stroke-dasharray"] = o.dash === true ? "5 4" : String(o.dash).replace(/[^\d., ]/g, "");
        else attrs["stroke-linecap"] = "round";
        return attrs;
    }

    function fill(ctx, o) {
        if (!o.fill || o.fill === "none") return { fill: "none" };
        var c = ctx.color(o.fill);
        var attrs = { fill: c.c };
        var opacity = (LEVELS[o.level] || LEVELS[2]) * c.o;
        if (opacity < 1) attrs["fill-opacity"] = opacity;
        return attrs;
    }

    function merge() {
        var out = {};
        for (var i = 0; i < arguments.length; i++) {
            var part = arguments[i];
            for (var key in part) out[key] = part[key];
        }
        return out;
    }

    function label(ctx, x, y, text, o) {
        // x, y in Pixeln. valign: wo der Punkt am Text sitzt (middle, top = Text darunter, bottom)
        text = plain(text);
        var size = ctx.size(o.size);
        var width = measure(text, size, ctx.family, o.bold);
        var anchor = o.anchor === "middle" || o.anchor === "end" ? o.anchor : "start";
        var base = o.valign === "top" ? size * 0.8 : o.valign === "bottom" ? -size * 0.25 : size * 0.35;
        var left = anchor === "middle" ? -width / 2 : anchor === "end" ? -width : 0;
        var turn = clamp(o.rotate, -360, 360, 0);
        var c = ctx.color(o.fill === undefined ? "ink" : o.fill);
        var attrs = { x: round(x), y: round(y + base), "text-anchor": anchor, fill: c.c, style: "font-size:" + size + "px" + (o.bold ? ";font-weight:600" : "") };
        if (c.o < 1) attrs["fill-opacity"] = c.o;
        if (turn) attrs.transform = "rotate(" + round(-turn) + " " + round(x) + " " + round(y) + ")";
        ctx.el("text", attrs, text);
        // Platzbedarf: die vier Ecken des (gedrehten) Textkastens
        var rad = (-turn * Math.PI) / 180;
        var cos = Math.cos(rad);
        var sin = Math.sin(rad);
        [
            [left, base - size * 0.8],
            [left + width, base - size * 0.8],
            [left, base + size * 0.25],
            [left + width, base + size * 0.25],
        ].forEach(function (corner) {
            var px = x + corner[0] * cos - corner[1] * sin;
            var py = y + corner[0] * sin + corner[1] * cos;
            ctx.box(px, py, px, py);
        });
    }

    var DRAW = {
        rect: function (ctx, n, o) {
            var x0 = Math.min(ctx.X(n[0]), ctx.X(n[0] + n[2]));
            var y0 = Math.min(ctx.Y(n[1]), ctx.Y(n[1] + n[3]));
            var w = Math.abs(n[2]) * ctx.s;
            var h = Math.abs(n[3]) * ctx.s;
            ctx.el("rect", merge({ x: round(x0), y: round(y0), width: round(w), height: round(h), rx: clamp(o.rx, 0, 40, 0) || null }, fill(ctx, o), stroke(ctx, o, "ink")));
            ctx.box(x0, y0, x0 + w, y0 + h);
        },
        line: function (ctx, n, o) {
            var x1 = ctx.X(n[0]), y1 = ctx.Y(n[1]), x2 = ctx.X(n[2]), y2 = ctx.Y(n[3]);
            ctx.el("line", merge({ x1: round(x1), y1: round(y1), x2: round(x2), y2: round(y2) }, stroke(ctx, o, "ink")));
            ctx.box(Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2));
        },
        poly: function (ctx, n, o) {
            var points = [];
            for (var i = 0; i < n.length; i += 2) {
                var x = ctx.X(n[i]), y = ctx.Y(n[i + 1]);
                points.push(round(x) + "," + round(y));
                ctx.box(x, y, x, y);
            }
            ctx.el(o.closed ? "polygon" : "polyline", merge({ points: points.join(" ") }, o.closed ? fill(ctx, o) : { fill: "none" }, stroke(ctx, o, "ink")));
        },
        circle: function (ctx, n, o) {
            var cx = ctx.X(n[0]), cy = ctx.Y(n[1]);
            var r = o.px ? Math.min(60, Math.abs(n[2])) : Math.abs(n[2]) * ctx.s;
            ctx.el("circle", merge({ cx: round(cx), cy: round(cy), r: round(r) }, fill(ctx, o), stroke(ctx, o, "ink")));
            ctx.box(cx - r, cy - r, cx + r, cy + r);
        },
        arc: function (ctx, n, o) {
            var cx = ctx.X(n[0]), cy = ctx.Y(n[1]);
            var r = Math.abs(n[2]) * ctx.s;
            var from = (n[3] * Math.PI) / 180;
            var span = Math.max(-360, Math.min(360, n[4] - n[3]));
            // als Linienzug: ohne Sonderfaelle fuer Vollkreis und Drehsinn
            var steps = Math.max(2, Math.ceil(Math.abs(span) / 6));
            var points = [];
            for (var i = 0; i <= steps; i++) {
                var a = from + (((span * i) / steps) * Math.PI) / 180;
                var x = cx + r * Math.cos(a), y = cy - r * Math.sin(a);
                points.push(round(x) + "," + round(y));
                ctx.box(x, y, x, y);
            }
            ctx.el("polyline", merge({ points: points.join(" "), fill: "none" }, stroke(ctx, o, "ink")));
        },
        text: function (ctx, n, o, text) {
            label(ctx, ctx.X(n[0]) + clamp(o.dx, -200, 200, 0), ctx.Y(n[1]) + clamp(o.dy, -200, 200, 0), text, o);
        },
        dimH: function (ctx, n, o, text) {
            var a = ctx.X(n[0]), b = ctx.X(n[1]), y0 = ctx.Y(n[2]);
            var dir = o.side === "above" ? -1 : 1;
            var size = ctx.size(o.size);
            var y = y0 + dir * (DIM_GAP + clamp(o.offset, 0, 8, 0) * (size + 15));
            var ink = ctx.color("ink").c;
            // Masshilfslinien vom gemessenen Punkt zur Masslinie, dann die Masslinie mit Endstrichen
            [a, b].forEach(function (x) {
                ctx.el("line", { x1: round(x), y1: round(y0 + dir * 3), x2: round(x), y2: round(y + dir * 4), stroke: ink, "stroke-width": 0.75, "stroke-opacity": 0.5 });
                ctx.el("line", { x1: round(x), y1: round(y - 4), x2: round(x), y2: round(y + 4), stroke: ink, "stroke-width": 1 });
            });
            ctx.el("line", { x1: round(a), y1: round(y), x2: round(b), y2: round(y), stroke: ink, "stroke-width": 1 });
            ctx.box(Math.min(a, b), Math.min(y0, y - 4), Math.max(a, b), Math.max(y0, y + 4));
            label(ctx, (a + b) / 2, y + dir * 5, text, { anchor: "middle", valign: dir > 0 ? "top" : "bottom", size: o.size });
        },
        dimV: function (ctx, n, o, text) {
            var x0 = ctx.X(n[0]), a = ctx.Y(n[1]), b = ctx.Y(n[2]);
            var dir = o.side === "right" ? 1 : -1;
            var size = ctx.size(o.size);
            var x = x0 + dir * (DIM_GAP + clamp(o.offset, 0, 8, 0) * (size + 15));
            var ink = ctx.color("ink").c;
            [a, b].forEach(function (y) {
                ctx.el("line", { x1: round(x0 + dir * 3), y1: round(y), x2: round(x + dir * 4), y2: round(y), stroke: ink, "stroke-width": 0.75, "stroke-opacity": 0.5 });
                ctx.el("line", { x1: round(x - 4), y1: round(y), x2: round(x + 4), y2: round(y), stroke: ink, "stroke-width": 1 });
            });
            ctx.el("line", { x1: round(x), y1: round(a), x2: round(x), y2: round(b), stroke: ink, "stroke-width": 1 });
            ctx.box(Math.min(x0, x - 4), Math.min(a, b), Math.max(x0, x + 4), Math.max(a, b));
            // Schrift laeuft von unten nach oben und steht ausserhalb der Masslinie
            label(ctx, x + dir * 5, (a + b) / 2, text, { anchor: "middle", valign: dir > 0 ? "top" : "bottom", rotate: 90, size: o.size });
        },
    };

    /* ---- Schaltsymbole ---------------------------------------------------------------
     * Jedes Symbol liegt zwischen zwei Punkten. Gezeichnet wird in eigenen Koordinaten: a laengs
     * (Mitte = 0), b quer - b > 0 zeigt bei senkrechten Bauteilen nach rechts, bei waagerechten
     * nach unten. half: halbe Laenge des Symbols, neg/pos: Ausdehnung quer. */
    var PARTS = {
        resistor: {
            half: 18, neg: 6.5, pos: 6.5,
            draw: function (t) {
                t.poly([[-18, -6.5], [18, -6.5], [18, 6.5], [-18, 6.5]], true);
            },
        },
        coil: {
            half: 20, neg: 6, pos: 6,
            draw: function (t, horizontal) {
                // vier Boegen: waagerecht nach oben, senkrecht nach rechts
                var side = horizontal ? -1 : 1;
                var points = [];
                for (var i = 0; i < 4; i++) {
                    for (var k = 0; k <= 8; k++) {
                        var angle = Math.PI - (k / 8) * Math.PI;
                        points.push([-15 + 10 * i + 5 * Math.cos(angle), side * 5 * Math.sin(angle)]);
                    }
                }
                t.poly(points, false);
            },
        },
        capacitor: {
            half: 3, neg: 11, pos: 11,
            draw: function (t) {
                t.line(-3, -11, -3, 11, 2);
                t.line(3, -11, 3, 11, 2);
            },
        },
        battery: {
            half: 3, neg: 11, pos: 11,
            draw: function (t) {
                t.line(-3, -11, -3, 11, 1.5);
                t.line(3, -6, 3, 6, 3.5);
            },
        },
        source: {
            half: 13, neg: 13, pos: 13,
            draw: function (t) {
                t.circle(0, 0, 13, false);
                var wave = [];
                for (var i = 0; i <= 16; i++) wave.push([-7 + (14 * i) / 16, -4 * Math.sin((i / 16) * 2 * Math.PI)]);
                t.poly(wave, false, true);
            },
        },
        lamp: {
            half: 11, neg: 11, pos: 11,
            draw: function (t) {
                t.circle(0, 0, 11, false);
                t.line(-7.8, -7.8, 7.8, 7.8);
                t.line(-7.8, 7.8, 7.8, -7.8);
            },
        },
        diode: {
            half: 8, neg: 8, pos: 8,
            draw: function (t) {
                t.poly([[-8, -8], [-8, 8], [8, 0]], true);
                t.line(8, -8, 8, 8);
            },
        },
        switch: {
            half: 14, neg: 10, pos: 3,
            draw: function (t) {
                t.line(-12, 0, 11, -9);
                t.circle(-14, 0, 2, false);
                t.circle(14, 0, 2, false);
            },
        },
        led: {
            half: 8, neg: 19, pos: 8,
            draw: function (t) {
                t.poly([[-8, -8], [-8, 8], [8, 0]], true);
                t.line(8, -8, 8, 8);
                t.arrow(-3, -11, 3, -18);
                t.arrow(4, -11, 10, -18);
            },
        },
        zener: {
            half: 8, neg: 8, pos: 8,
            draw: function (t) {
                t.poly([[-8, -8], [-8, 8], [8, 0]], true);
                t.poly([[11, -8], [8, -8], [8, 8], [5, 8]], false);
            },
        },
        ecap: {
            half: 5, neg: 11, pos: 11,
            draw: function (t) {
                // gepolter Kondensator: hohle Platte = Plus
                t.poly([[-5, -11], [-1, -11], [-1, 11], [-5, 11]], true);
                t.line(4, -11, 4, 11, 2.5);
                t.text(-12, -9, "+");
            },
        },
        fuse: {
            half: 16, neg: 5.5, pos: 5.5,
            draw: function (t) {
                t.poly([[-16, -5.5], [16, -5.5], [16, 5.5], [-16, 5.5]], true);
                t.line(-16, 0, 16, 0);
            },
        },
        crystal: {
            half: 9, neg: 11, pos: 11,
            draw: function (t) {
                t.line(-9, -9, -9, 9, 2);
                t.line(9, -9, 9, 9, 2);
                t.poly([[-4.5, -11], [4.5, -11], [4.5, 11], [-4.5, 11]], true);
            },
        },
        varres: {
            half: 18, neg: 13, pos: 13,
            draw: function (t) {
                t.poly([[-18, -6.5], [18, -6.5], [18, 6.5], [-18, 6.5]], true);
                t.arrow(-13, 12, 13, -12);
            },
        },
        pushbutton: {
            half: 14, neg: 14, pos: 3,
            draw: function (t) {
                t.circle(-14, 0, 2, false);
                t.circle(14, 0, 2, false);
                t.line(-13, -7, 13, -7);
                t.line(0, -7, 0, -14);
            },
        },
        vsource: {
            half: 13, neg: 13, pos: 13,
            draw: function (t) {
                t.circle(0, 0, 13, false);
                t.text(-6, 0, "+");
                t.text(6, 0, "\u2212");
            },
        },
        isource: {
            half: 13, neg: 13, pos: 13,
            draw: function (t) {
                t.circle(0, 0, 13, false);
                t.arrow(-8, 0, 8, 0);
            },
        },
        voltmeter: { half: 13, neg: 13, pos: 13, letter: "V" },
        ammeter: { half: 13, neg: 13, pos: 13, letter: "A" },
        motor: { half: 13, neg: 13, pos: 13, letter: "M" },
        generator: { half: 13, neg: 13, pos: 13, letter: "G" },
        speaker: {
            half: 9, neg: 4, pos: 16,
            draw: function (t) {
                t.poly([[-9, -4], [9, -4], [9, 4], [-9, 4]], true);
                t.poly([[-9, 4], [-18, 16], [18, 16], [9, 4]], false);
            },
        },
    };

    var ALIAS = { inductor: "coil", r: "resistor", l: "coil", c: "capacitor", cell: "battery", ac: "source", button: "pushbutton", potentiometer: "varres" };

    DRAW.part = function (ctx, n, o, type) {
        var x1 = ctx.X(n[0]), y1 = ctx.Y(n[1]), x2 = ctx.X(n[2]), y2 = ctx.Y(n[3]);
        var length = Math.sqrt((x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1));
        if (length < 1) return;
        var spec = PARTS[ALIAS[type] || type] || PARTS.resistor;
        var ux = (x2 - x1) / length, uy = (y2 - y1) / length;
        var horizontal = Math.abs(ux) >= Math.abs(uy);
        var vx = -uy, vy = ux;
        if (vx < -0.01 || (Math.abs(vx) <= 0.01 && vy < 0)) {
            vx = -vx;
            vy = -vy;
        }
        var flip = o.flip ? -1 : 1;
        // zu kurzer Abstand: das Symbol schrumpft, statt ueber die Anschluesse hinauszuragen
        var k = Math.min(1, length / (2 * spec.half + 6));
        var cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
        var pen = stroke(ctx, { stroke: o.stroke, width: clamp(o.width, 0.5, 4, 1.5) }, "ink");
        var at = function (a, b) {
            return [cx + ux * a * k + vx * b * k * flip, cy + uy * a * k + vy * b * k * flip];
        };
        var seen = function (p) {
            ctx.box(p[0], p[1], p[0], p[1]);
            return round(p[0]) + "," + round(p[1]);
        };
        var tools = {
            line: function (a1, b1, a2, b2, width) {
                var p = at(a1, b1), q = at(a2, b2);
                seen(p);
                seen(q);
                ctx.el("line", merge({ x1: round(p[0]), y1: round(p[1]), x2: round(q[0]), y2: round(q[1]) }, pen, width ? { "stroke-width": width, "stroke-linecap": "butt" } : {}));
            },
            poly: function (points, closed, thin) {
                var list = points.map(function (p) {
                    return seen(at(p[0], p[1]));
                });
                ctx.el(closed ? "polygon" : "polyline", merge({ points: list.join(" "), fill: "none" }, pen, thin ? { "stroke-width": 1 } : {}));
            },
            circle: function (a, b, r) {
                var p = at(a, b);
                ctx.box(p[0] - r * k, p[1] - r * k, p[0] + r * k, p[1] + r * k);
                ctx.el("circle", merge({ cx: round(p[0]), cy: round(p[1]), r: round(r * k), fill: "none" }, pen));
            },
            // Zeichen im Symbol: steht immer aufrecht
            text: function (a, b, sign) {
                var p = at(a, b);
                label(ctx, p[0], p[1], sign, { size: "s", anchor: "middle", fill: o.stroke });
            },
            arrow: function (a1, b1, a2, b2) {
                var p = at(a1, b1), q = at(a2, b2);
                seen(p);
                seen(q);
                ctx.el("line", merge({ x1: round(p[0]), y1: round(p[1]), x2: round(q[0]), y2: round(q[1]) }, pen, { "stroke-width": 1 }));
                pxArrow(ctx, q[0], q[1], q[0] - p[0], q[1] - p[1], 6 * k, pen);
            },
        };
        // Zuleitungen bis an das Symbol
        var a = at(-spec.half, 0), b = at(spec.half, 0);
        ctx.el("line", merge({ x1: round(x1), y1: round(y1), x2: round(a[0]), y2: round(a[1]) }, pen));
        ctx.el("line", merge({ x1: round(b[0]), y1: round(b[1]), x2: round(x2), y2: round(y2) }, pen));
        ctx.box(Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2));
        if (spec.letter) {
            tools.circle(0, 0, 13);
            tools.text(0, 0, spec.letter);
        } else {
            spec.draw(tools, horizontal);
        }

        // Beschriftung: Name und Wert neben dem Symbol
        var name = o.name == null ? "" : String(o.name).slice(0, 60);
        var value = o.value == null ? "" : String(o.value).slice(0, 60);
        if (!name && !value) return;
        var size = ctx.size(o.size || "s");
        var low = (flip > 0 ? spec.neg : spec.pos) * k; // Ausdehnung nach oben bzw. links
        var high = (flip > 0 ? spec.pos : spec.neg) * k; // nach unten bzw. rechts
        var side = o.side;
        var soft = { size: o.size || "s", fill: "muted" };
        if (side === "left" || side === "right" || (!horizontal && side !== "above" && side !== "below")) {
            var right = side !== "left";
            var x = cx + (right ? high + 6 : -low - 6);
            var both = name && value;
            if (name) label(ctx, x, cy - (both ? size * 0.62 : 0), name, { size: o.size || "s", anchor: right ? "start" : "end" });
            if (value) label(ctx, x, cy + (both ? size * 0.62 : 0), value, merge(soft, { anchor: right ? "start" : "end" }));
        } else if (side === "above") {
            if (value) label(ctx, cx, cy - low - 4, value, merge(soft, { anchor: "middle", valign: "bottom" }));
            if (name) label(ctx, cx, cy - low - 4 - (value ? size + 2 : 0), name, { size: o.size || "s", anchor: "middle", valign: "bottom" });
        } else if (side === "below") {
            if (name) label(ctx, cx, cy + high + 4, name, { size: o.size || "s", anchor: "middle", valign: "top" });
            if (value) label(ctx, cx, cy + high + 4 + (name ? size + 2 : 0), value, merge(soft, { anchor: "middle", valign: "top" }));
        } else {
            // waagerecht ohne Vorgabe: Name darueber, Wert darunter
            if (name) label(ctx, cx, cy - low - 4, name, { size: o.size || "s", anchor: "middle", valign: "bottom" });
            if (value) label(ctx, cx, cy + high + 4, value, merge(soft, { anchor: "middle", valign: "top" }));
        }
    };

    DRAW.wire = function (ctx, n, o) {
        DRAW.poly(ctx, n, { stroke: o.stroke, width: clamp(o.width, 0.5, 4, 1.5), dash: o.dash });
    };

    DRAW.node = function (ctx, n, o) {
        var x = ctx.X(n[0]), y = ctx.Y(n[1]);
        var c = ctx.color(o.stroke === undefined ? "ink" : o.stroke);
        ctx.el("circle", { cx: round(x), cy: round(y), r: 3, fill: c.c });
        ctx.box(x - 3, y - 3, x + 3, y + 3);
    };

    DRAW.terminal = function (ctx, n, o) {
        var x = ctx.X(n[0]), y = ctx.Y(n[1]);
        ctx.el("circle", merge({ cx: round(x), cy: round(y), r: 3.5, fill: ctx.color("surface").c }, stroke(ctx, { stroke: o.stroke, width: 1.5 }, "ink")));
        ctx.box(x - 4.5, y - 4.5, x + 4.5, y + 4.5);
        if (o.name == null || o.name === "") return;
        var text = String(o.name).slice(0, 60);
        var side = o.side || "left";
        if (side === "above" || side === "below") label(ctx, x, y + (side === "above" ? -8 : 8), text, { size: o.size || "s", anchor: "middle", valign: side === "above" ? "bottom" : "top" });
        else label(ctx, x + (side === "right" ? 9 : -9), y, text, { size: o.size || "s", anchor: side === "right" ? "start" : "end" });
    };

    DRAW.ground = function (ctx, n, o) {
        var x = ctx.X(n[0]), y = ctx.Y(n[1]);
        var pen = stroke(ctx, { stroke: o.stroke, width: 1.5 }, "ink");
        ctx.el("line", merge({ x1: round(x), y1: round(y), x2: round(x), y2: round(y + 8) }, pen));
        [[8, 8], [5, 12], [2, 16]].forEach(function (bar) {
            ctx.el("line", merge({ x1: round(x - bar[0]), y1: round(y + bar[1]), x2: round(x + bar[0]), y2: round(y + bar[1]) }, pen));
        });
        ctx.box(x - 8, y, x + 8, y + 17);
    };

    /* ---- Bausteine mit mehreren Anschluessen ------------------------------------------
     * Die Anschluesse liegen auf dem Raster. PINS rechnet ihre Lage (Modell-Koordinaten) - das
     * bekommt der Rechner zurueck, um Leitungen anzuschliessen; DRAW zeichnet dazu das Symbol.
     * dn: +1, wenn y nach unten waechst (ueblich), -1 bei yUp. */
    function names(listing) {
        return (Array.isArray(listing) ? listing : []).slice(0, 40).map(function (entry) {
            var parts = Array.isArray(entry) ? entry : [entry];
            return { label: parts[0] == null ? "" : String(parts[0]).slice(0, 30), number: parts[1] == null ? "" : String(parts[1]).slice(0, 6), used: parts[0] != null && parts[0] !== false };
        });
    }

    function gateInputs(o) {
        var type = String(o.type || "and").toLowerCase();
        return type === "not" || type === "buffer" ? 1 : Math.round(clamp(o.inputs, 2, 4, 2));
    }

    var PINS = {
        ic: function (x, y, o, dn) {
            var left = names(o.left), right = names(o.right), top = names(o.top), bottom = names(o.bottom);
            var rows = Math.max(1, left.length, right.length);
            var width = Math.max(clamp(o.width, 1, 40, left.length && right.length ? 4 : 3), top.length + 1, bottom.length + 1);
            var out = { left: [], right: [], top: [], bottom: [], pins: {}, width: width, rows: rows };
            var put = function (side, list, at) {
                list.forEach(function (pin, i) {
                    var point = pin.used ? at(i) : null;
                    out[side].push(point);
                    if (point && pin.label && !out.pins[pin.label]) out.pins[pin.label] = point;
                });
            };
            put("left", left, function (i) {
                return [x - 1, y + dn * i];
            });
            put("right", right, function (i) {
                return [x + width + 1, y + dn * i];
            });
            put("top", top, function (i) {
                return [x + 1 + i, y - dn * 2];
            });
            put("bottom", bottom, function (i) {
                return [x + 1 + i, y + dn * (rows + 1)];
            });
            return out;
        },
        opamp: function (x, y, o, dn) {
            var sx = o.flip ? -1 : 1;
            var up = o.swap ? 1 : -1; // swap: der nicht invertierende Eingang liegt oben
            var out = { inv: [x - sx, y + dn * up * 0.5], non: [x - sx, y - dn * up * 0.5], out: [x + sx, y], vp: [x, y - dn], vn: [x, y + dn] };
            out.minus = out.inv;
            out.plus = out.non;
            return out;
        },
        transistor: function (x, y, o, dn) {
            var sx = o.flip ? -1 : 1;
            var top = [x, y - dn], bottom = [x, y + dn], control = [x - sx, y];
            // Emitter bzw. Source liegt unten, mit swap oben
            var out = { b: control, g: control, c: o.swap ? bottom : top, e: o.swap ? top : bottom };
            out.d = out.c;
            out.s = out.e;
            return out;
        },
        gate: function (x, y, o, dn) {
            var n = gateInputs(o);
            var sx = o.flip ? -1 : 1;
            var out = { in: [], out: [x + sx, y] };
            for (var i = 0; i < n; i++) out.in.push([x - sx, y + dn * (i - (n - 1) / 2) * 0.5]);
            out.a = out.in[0];
            out.b = out.in[1];
            return out;
        },
        transformer: function (x, y, o, dn) {
            return { p1: [x - 1, y - dn], p2: [x - 1, y + dn], s1: [x + 1, y - dn], s2: [x + 1, y + dn] };
        },
        pot: function (x1, y1, x2, y2, o, dn) {
            var horizontal = Math.abs(x2 - x1) >= Math.abs(y2 - y1);
            var cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
            var side = o.flip ? -1 : 1;
            // Schleifer: bei waagerechtem Widerstand oben, bei senkrechtem rechts (flip: andere Seite)
            return { a: [x1, y1], b: [x2, y2], w: horizontal ? [cx, cy - dn * side] : [cx + side, cy] };
        },
    };

    /* Zeichnen in Pixeln */
    function pxLine(ctx, x1, y1, x2, y2, pen, width) {
        ctx.el("line", merge({ x1: round(x1), y1: round(y1), x2: round(x2), y2: round(y2) }, pen, width ? { "stroke-width": width, "stroke-linecap": "butt" } : {}));
        ctx.box(Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2));
    }

    function pxPoly(ctx, points, closed, pen, solid) {
        var list = points.map(function (p) {
            ctx.box(p[0], p[1], p[0], p[1]);
            return round(p[0]) + "," + round(p[1]);
        });
        ctx.el(closed ? "polygon" : "polyline", merge({ points: list.join(" ") }, pen, { fill: solid ? pen.stroke : "none" }));
    }

    function pxCircle(ctx, x, y, r, pen, fillColor) {
        ctx.el("circle", merge({ cx: round(x), cy: round(y), r: round(r) }, pen, { fill: fillColor || "none" }));
        ctx.box(x - r, y - r, x + r, y + r);
    }

    /** Pfeilspitze: Spitze bei (x, y), Richtung (dx, dy) */
    function pxArrow(ctx, x, y, dx, dy, size, pen) {
        var length = Math.sqrt(dx * dx + dy * dy) || 1;
        dx /= length;
        dy /= length;
        pxPoly(ctx, [[x, y], [x - dx * size - dy * size * 0.45, y - dy * size + dx * size * 0.45], [x - dx * size + dy * size * 0.45, y - dy * size - dx * size * 0.45]], true, merge(pen, { "stroke-width": 1 }), true);
    }

    function penOf(ctx, o) {
        return stroke(ctx, { stroke: o.stroke, width: clamp(o.width, 0.5, 4, 1.5) }, "ink");
    }

    /** Punkt aus PINS -> Pixel */
    function px(ctx, point) {
        return [ctx.X(point[0]), ctx.Y(point[1])];
    }

    DRAW.ic = function (ctx, n, o) {
        var dn = ctx.dn;
        var g = PINS.ic(n[0], n[1], o, dn);
        var pen = penOf(ctx, { stroke: o.stroke }); // o.width ist hier die Breite des Bausteins
        var x0 = ctx.X(n[0]), x1 = ctx.X(n[0] + g.width);
        var y0 = ctx.Y(n[1] - dn), y1 = ctx.Y(n[1] + dn * g.rows);
        var top = Math.min(y0, y1), bottom = Math.max(y0, y1);
        ctx.el("rect", merge({ x: round(x0), y: round(top), width: round(x1 - x0), height: round(bottom - top), rx: 3, fill: "none" }, pen));
        ctx.box(x0, top, x1, bottom);
        var soft = { size: "s", fill: "muted" };
        var sides = { left: names(o.left), right: names(o.right), top: names(o.top), bottom: names(o.bottom) };
        Object.keys(sides).forEach(function (side) {
            sides[side].forEach(function (pin, i) {
                var point = g[side][i];
                if (!point) return;
                var p = px(ctx, point);
                if (side === "left" || side === "right") {
                    var edge = side === "left" ? x0 : x1;
                    var dir = side === "left" ? 1 : -1;
                    pxLine(ctx, p[0], p[1], edge, p[1], pen);
                    if (pin.label) label(ctx, edge + dir * 5, p[1], pin.label, { size: "s", anchor: side === "left" ? "start" : "end" });
                    if (pin.number) label(ctx, edge - dir * 4, p[1] - 3, pin.number, merge(soft, { anchor: side === "left" ? "end" : "start", valign: "bottom" }));
                } else {
                    var rim = side === "top" ? top : bottom;
                    var down = rim === top ? 1 : -1;
                    pxLine(ctx, p[0], p[1], p[0], rim, pen);
                    if (pin.label) label(ctx, p[0], rim + down * 5, pin.label, { size: "s", anchor: "middle", valign: down > 0 ? "top" : "bottom" });
                    if (pin.number) label(ctx, p[0] + 4, rim - down * 4, pin.number, merge(soft, { anchor: "start", valign: down > 0 ? "bottom" : "top" }));
                }
            });
        });
        // Name in der freien Zeile ueber den Anschluessen, Wert in der Zeile darunter
        if (o.name) label(ctx, (x0 + x1) / 2, top + ctx.s * 0.5, String(o.name).slice(0, 40), { size: o.size || "m", anchor: "middle", bold: true });
        if (o.value) label(ctx, (x0 + x1) / 2, bottom - ctx.s * 0.5, String(o.value).slice(0, 40), merge(soft, { anchor: "middle" }));
    };

    DRAW.opamp = function (ctx, n, o) {
        var g = PINS.opamp(n[0], n[1], o, ctx.dn);
        var pen = penOf(ctx, o);
        var sx = o.flip ? -1 : 1;
        var cx = ctx.X(n[0]), cy = ctx.Y(n[1]);
        var back = ctx.X(n[0] - sx * 0.6), tip = ctx.X(n[0] + sx * 0.6);
        var half = 0.9 * ctx.s;
        pxPoly(ctx, [[back, cy - half], [back, cy + half], [tip, cy]], true, pen);
        var inv = px(ctx, g.inv), non = px(ctx, g.non), out = px(ctx, g.out);
        pxLine(ctx, inv[0], inv[1], back, inv[1], pen);
        pxLine(ctx, non[0], non[1], back, non[1], pen);
        pxLine(ctx, tip, cy, out[0], out[1], pen);
        var dir = back < tip ? 1 : -1;
        label(ctx, back + dir * 9, inv[1], "−", { size: "m", anchor: "middle" });
        label(ctx, back + dir * 9, non[1], "+", { size: "m", anchor: "middle" });
        if (o.supply) {
            // Versorgung: von der Mitte der schraegen Kanten nach oben und unten
            var vp = px(ctx, g.vp), vn = px(ctx, g.vn);
            pxLine(ctx, cx, vp[1], cx, cy + (vp[1] < cy ? -half / 2 : half / 2), pen);
            pxLine(ctx, cx, vn[1], cx, cy + (vn[1] < cy ? -half / 2 : half / 2), pen);
        }
        if (o.name) label(ctx, cx - dir * 4, cy, String(o.name).slice(0, 30), { size: "s", anchor: "middle" });
        if (o.value) label(ctx, cx, cy + half + 4, String(o.value).slice(0, 40), { size: "s", fill: "muted", anchor: "middle", valign: "top" });
    };

    DRAW.transistor = function (ctx, n, o) {
        var g = PINS.transistor(n[0], n[1], o, ctx.dn);
        var pen = penOf(ctx, o);
        var type = String(o.type || "npn").toLowerCase();
        var mos = type === "nmos" || type === "pmos";
        var inward = type === "pnp" || type === "pmos"; // Pfeil zeigt zum Baustein hin
        var sx = o.flip ? -1 : 1;
        var k = Math.min(1, ctx.s / 40);
        var legX = ctx.X(n[0]); // senkrechte Anschluesse (Kollektor/Emitter) liegen auf dem Raster
        var cx = legX - sx * 10 * k, cy = ctx.Y(n[1]);
        var control = px(ctx, g.b), top = [legX, ctx.Y(n[1]) - ctx.s], bottom = [legX, ctx.Y(n[1]) + ctx.s];
        // welcher Anschluss traegt den Pfeil? Emitter/Source - unten, mit swap oben
        var arrowDown = !o.swap;
        pxCircle(ctx, cx + sx * 2 * k, cy, 17 * k, merge(pen, { "stroke-width": 1 }));
        if (mos) {
            var gate = cx - sx * 9 * k, channel = cx - sx * 4 * k;
            pxLine(ctx, control[0], cy, gate, cy, pen);
            pxLine(ctx, gate, cy - 9 * k, gate, cy + 9 * k, pen);
            pxLine(ctx, channel, cy - 11 * k, channel, cy + 11 * k, pen, 2.5);
            [-1, 1].forEach(function (side) {
                var end = side < 0 ? top : bottom;
                pxPoly(ctx, [[channel, cy + side * 7 * k], [legX, cy + side * 7 * k], end], false, pen);
                if ((side > 0) === arrowDown) {
                    var mid = (channel + legX) / 2;
                    if (inward) pxArrow(ctx, mid + sx * 3 * k, cy + side * 7 * k, sx, 0, 7 * k, pen);
                    else pxArrow(ctx, mid - sx * 3 * k, cy + side * 7 * k, -sx, 0, 7 * k, pen);
                }
            });
        } else {
            var bar = cx - sx * 6 * k;
            pxLine(ctx, control[0], cy, bar, cy, pen);
            pxLine(ctx, bar, cy - 10 * k, bar, cy + 10 * k, pen, 2.5);
            [-1, 1].forEach(function (side) {
                var end = side < 0 ? top : bottom;
                var from = [bar, cy + side * 5 * k], knee = [legX, cy + side * 14 * k];
                pxPoly(ctx, [from, knee, end], false, pen);
                if ((side > 0) === arrowDown) {
                    var dx = knee[0] - from[0], dy = knee[1] - from[1];
                    if (inward) pxArrow(ctx, from[0] + dx * 0.3, from[1] + dy * 0.3, -dx, -dy, 7 * k, pen);
                    else pxArrow(ctx, from[0] + dx * 0.95, from[1] + dy * 0.95, dx, dy, 7 * k, pen);
                }
            });
        }
        var both = o.name && o.value;
        var lx = legX + sx * 8, size = ctx.size("s");
        if (o.name) label(ctx, lx, cy - (both ? size * 0.62 : 0), String(o.name).slice(0, 30), { size: "s", anchor: sx > 0 ? "start" : "end" });
        if (o.value) label(ctx, lx, cy + (both ? size * 0.62 : 0), String(o.value).slice(0, 30), { size: "s", fill: "muted", anchor: sx > 0 ? "start" : "end" });
    };

    var GATE_TEXT = { and: "&", nand: "&", or: "≥1", nor: "≥1", xor: "=1", xnor: "=1", not: "1", buffer: "1" };

    DRAW.gate = function (ctx, n, o) {
        var g = PINS.gate(n[0], n[1], o, ctx.dn);
        var pen = penOf(ctx, o);
        var type = String(o.type || "and").toLowerCase();
        if (!GATE_TEXT[type]) type = "and";
        var negated = type === "nand" || type === "nor" || type === "xnor" || type === "not";
        var kind = type === "nand" ? "and" : type === "nor" ? "or" : type === "xnor" ? "xor" : type;
        var sx = o.flip ? -1 : 1;
        var u = ctx.s;
        var cx = ctx.X(n[0]), cy = ctx.Y(n[1]);
        var hh = Math.max(0.75, g.in.length * 0.25 + 0.25) * u; // halbe Hoehe
        var hw = 0.6 * u * (ctx.X(n[0] + 1) > cx ? 1 : -1) * sx; // halbe Breite, mit Richtung
        var at = function (a, b) {
            return [cx + a * hw, cy + b * hh];
        };
        var backAt = function () {
            return -1;
        };
        if (o.style === "ansi") {
            var i, points;
            if (kind === "and") {
                points = [at(0, -1), at(-1, -1), at(-1, 1), at(0, 1)];
                for (i = 1; i < 12; i++) points.push(at(Math.sin((i / 12) * Math.PI), Math.cos((i / 12) * Math.PI)));
                pxPoly(ctx, points, true, pen);
            } else if (kind === "or" || kind === "xor") {
                backAt = function (b) {
                    return -1 + 0.28 * (1 - b * b);
                };
                points = [];
                for (i = 0; i <= 12; i++) points.push(at(backAt(-1 + i / 6), -1 + i / 6));
                // Vorderseite: zwei Boegen von den hinteren Ecken zur Spitze
                for (i = 1; i <= 12; i++) points.push(at(-1 + 2 * (1 - Math.pow(1 - i / 12, 1.7)), 1 - i / 12));
                for (i = 1; i < 12; i++) points.push(at(-1 + 2 * (1 - Math.pow(i / 12, 1.7)), -i / 12));
                pxPoly(ctx, points, true, pen);
                if (kind === "xor") {
                    points = [];
                    for (i = 0; i <= 12; i++) points.push(at(backAt(-1 + i / 6) - 0.22, -1 + i / 6));
                    pxPoly(ctx, points, false, pen);
                }
            } else {
                pxPoly(ctx, [at(-1, -1), at(-1, 1), at(1, 0)], true, pen);
            }
        } else {
            // DIN/IEC: Kasten mit Funktionszeichen
            pxPoly(ctx, [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)], true, pen);
            label(ctx, cx, cy, GATE_TEXT[type], { size: "m", anchor: "middle" });
        }
        g.in.forEach(function (point) {
            var p = px(ctx, point);
            pxLine(ctx, p[0], p[1], cx + backAt((p[1] - cy) / hh) * hw, p[1], pen);
        });
        var out = px(ctx, g.out);
        var tip = cx + hw;
        var dir = hw > 0 ? 1 : -1;
        if (negated) {
            pxCircle(ctx, tip + dir * 4, cy, 4, pen, ctx.color("surface").c);
            tip += dir * 8;
        }
        pxLine(ctx, tip, cy, out[0], out[1], pen);
        if (o.name) label(ctx, cx, cy - hh - 4, String(o.name).slice(0, 30), { size: "s", anchor: "middle", valign: "bottom" });
    };

    DRAW.transformer = function (ctx, n, o) {
        var g = PINS.transformer(n[0], n[1], o, ctx.dn);
        var pen = penOf(ctx, o);
        var k = Math.min(1, ctx.s / 34);
        var cx = ctx.X(n[0]), cy = ctx.Y(n[1]);
        [[-1, g.p1, g.p2], [1, g.s1, g.s2]].forEach(function (coil) {
            var side = coil[0];
            var column = cx + side * 9 * k;
            var points = [];
            for (var i = 0; i < 4; i++) {
                for (var j = 0; j <= 8; j++) {
                    var angle = -Math.PI / 2 + (j / 8) * Math.PI;
                    points.push([column - side * 5 * k * Math.cos(angle), cy - 15 * k + 10 * k * i + 5 * k * Math.sin(angle)]);
                }
            }
            pxPoly(ctx, points, false, pen);
            [[coil[1], -1], [coil[2], 1]].forEach(function (end) {
                var p = px(ctx, end[0]);
                var edge = cy + (p[1] < cy ? -20 * k : 20 * k);
                pxPoly(ctx, [p, [column, p[1]], [column, edge]], false, pen);
            });
        });
        pxLine(ctx, cx - 2.5 * k, cy - 20 * k, cx - 2.5 * k, cy + 20 * k, pen, 1);
        pxLine(ctx, cx + 2.5 * k, cy - 20 * k, cx + 2.5 * k, cy + 20 * k, pen, 1);
        var topY = Math.min(ctx.Y(n[1] - 1), ctx.Y(n[1] + 1));
        if (o.name) label(ctx, cx, topY - 5, String(o.name).slice(0, 30), { size: "s", anchor: "middle", valign: "bottom" });
        if (o.value) label(ctx, cx, Math.max(ctx.Y(n[1] - 1), ctx.Y(n[1] + 1)) + 5, String(o.value).slice(0, 30), { size: "s", fill: "muted", anchor: "middle", valign: "top" });
    };

    DRAW.pot = function (ctx, n, o) {
        var g = PINS.pot(n[0], n[1], n[2], n[3], o, ctx.dn);
        var horizontal = Math.abs(n[2] - n[0]) >= Math.abs(n[3] - n[1]);
        var w = px(ctx, g.w);
        var cx = (ctx.X(n[0]) + ctx.X(n[2])) / 2, cy = (ctx.Y(n[1]) + ctx.Y(n[3])) / 2;
        // Beschriftung auf die Seite, die dem Schleifer gegenueberliegt
        var side = horizontal ? (w[1] < cy ? "below" : "above") : w[0] > cx ? "left" : "right";
        DRAW.part(ctx, n, merge(o, { side: o.side || side, flip: false }), "resistor");
        var pen = penOf(ctx, o);
        var tip = horizontal ? [cx, cy + (w[1] < cy ? -8 : 8)] : [cx + (w[0] > cx ? 8 : -8), cy];
        pxLine(ctx, w[0], w[1], tip[0], tip[1], pen);
        pxArrow(ctx, tip[0], tip[1], tip[0] - w[0], tip[1] - w[1], 7, pen);
    };

    /* ---- Zeichnen ---------------------------------------------------------------- */
    function context(st, scale, ink, emit, bounds) {
        var o = st.opts;
        var narrow = window.innerWidth < 600;
        var pal = colors();
        return {
            s: scale,
            dn: o.yUp ? -1 : 1,
            family: st.family,
            X: function (x) {
                return (x - o.x) * scale;
            },
            Y: function (y) {
                return (o.yUp ? o.y + o.height - y : y - o.y) * scale;
            },
            size: function (name) {
                return (SIZES[name] || SIZES.m)[narrow ? 1 : 0];
            },
            color: function (name) {
                if (name === "muted") return { c: ink, o: 0.55 };
                if (name === "surface" && printing) return { c: "#fff", o: 1 };
                return { c: pal[name] || ink, o: 1 };
            },
            el: emit,
            box: function (x0, y0, x1, y1) {
                if (x0 < bounds[0]) bounds[0] = x0;
                if (y0 < bounds[1]) bounds[1] = y0;
                if (x1 > bounds[2]) bounds[2] = x1;
                if (y1 > bounds[3]) bounds[3] = y1;
            },
        };
    }

    function run(st, ctx) {
        st.items.forEach(function (item) {
            try {
                DRAW[item[0]](ctx, item[1], item[2], item[3]);
            } catch (e) {
                /* ein einzelner Befehl darf die Zeichnung nicht anhalten */
            }
        });
    }

    function nothing() {}

    function render(st) {
        st.raf = 0;
        var plot = st.plot;
        if (!plot.isConnected) return;
        st.seen = true;
        var visible = st.ok && st.items.length > 0;
        st.holder.hidden = !visible && !st.notes.length;
        notes(st);
        if (st.tools) st.tools.hidden = !visible;
        if (!visible) {
            plot.textContent = "";
            st.svg = null;
            return;
        }
        var avail = plot.clientWidth;
        if (!avail) return; // noch nicht sichtbar - der ResizeObserver meldet sich
        st.width = avail;
        var o = st.opts;
        var style = getComputedStyle(plot);
        st.family = style.fontFamily;
        var ink = printing ? "#111" : style.color;
        var maxW = Math.min(avail, o.maxWidth);
        var maxH = o.maxHeight;

        // Massstab: Motiv plus die Raender, die Masse und Texte in Pixeln brauchen. Die Raender
        // haengen (ueber die Lage der Texte) leicht vom Massstab ab - ein paar Durchgaenge genuegen.
        var least = 8 / Math.max(o.width, o.height);
        var most = o.unit || Infinity; // Schaltbilder: festes Raster, nur bei Platzmangel kleiner
        var scale = Math.max(least, Math.min(most, maxW / o.width, maxH / o.height));
        var bounds;
        for (var pass = 0; pass < 5; pass++) {
            bounds = [0, 0, o.width * scale, o.height * scale];
            run(st, context(st, scale, ink, nothing, bounds));
            var needW = bounds[2] - bounds[0] - o.width * scale + 2 * PAD;
            var needH = bounds[3] - bounds[1] - o.height * scale + 2 * PAD;
            var next = Math.max(least, Math.min(most, (maxW - needW) / o.width, (maxH - needH) / o.height));
            if (Math.abs(next - scale) <= scale * 0.002) break;
            scale = next;
        }
        bounds = [0, 0, o.width * scale, o.height * scale];
        run(st, context(st, scale, ink, nothing, bounds));
        var width = Math.ceil(bounds[2] - bounds[0] + 2 * PAD);
        var height = Math.ceil(bounds[3] - bounds[1] + 2 * PAD);

        var svg = doc.createElementNS(NS, "svg");
        svg.setAttribute("class", "djs-draw__svg");
        svg.setAttribute("width", width);
        svg.setAttribute("height", height);
        svg.setAttribute("viewBox", "0 0 " + width + " " + height);
        svg.setAttribute("role", "img");
        if (o.title) svg.setAttribute("aria-label", o.title);
        else svg.setAttribute("aria-hidden", "true");
        svg.style.fontFamily = st.family;
        var group = doc.createElementNS(NS, "g");
        group.setAttribute("transform", "translate(" + round(PAD - bounds[0]) + " " + round(PAD - bounds[1]) + ")");
        svg.appendChild(group);
        run(
            st,
            context(
                st,
                scale,
                ink,
                function (tag, attrs, text) {
                    var el = doc.createElementNS(NS, tag);
                    for (var key in attrs) {
                        if (attrs[key] !== null && attrs[key] !== undefined) el.setAttribute(key, attrs[key]);
                    }
                    if (text !== undefined) el.textContent = text;
                    group.appendChild(el);
                },
                [0, 0, 0, 0]
            )
        );
        plot.textContent = "";
        plot.appendChild(svg);
        st.svg = svg;
    }

    function notes(st) {
        if (st.holder === st.plot) return; // blankes Element mit data-djs-draw: kein Platz fuer Hinweise
        var have = st.holder.querySelectorAll(":scope > .djs-draw__note");
        if (have.length === st.notes.length) {
            for (var i = 0; i < have.length; i++) have[i].textContent = plain(st.notes[i]);
            return;
        }
        have.forEach(function (el) {
            el.remove();
        });
        st.notes.forEach(function (text) {
            var p = doc.createElement("p");
            p.className = "djs-draw__note";
            p.textContent = plain(text);
            st.holder.insertBefore(p, st.tools || null);
        });
    }

    function schedule(st) {
        if (st.raf) return;
        st.raf = window.requestAnimationFrame(function () {
            try {
                render(st);
            } catch (e) {
                st.raf = 0;
            }
        });
    }

    function redrawAll(now) {
        states = states.filter(function (st) {
            return st.plot.isConnected || !st.seen;
        });
        states.forEach(function (st) {
            if (now) {
                try {
                    if (st.raf) window.cancelAnimationFrame(st.raf);
                    render(st);
                } catch (e) {
                    st.raf = 0;
                }
            } else {
                schedule(st);
            }
        });
    }

    /* ---- Als Bild speichern ------------------------------------------------------ */
    function save(st) {
        if (!st.svg) return;
        var copy = st.svg.cloneNode(true);
        copy.setAttribute("xmlns", NS);
        var width = Number(copy.getAttribute("width"));
        var height = Number(copy.getAttribute("height"));
        var image = new Image();
        image.onload = function () {
            try {
                var canvas = doc.createElement("canvas");
                var ratio = 2;
                canvas.width = width * ratio;
                canvas.height = height * ratio;
                var g = canvas.getContext("2d");
                g.fillStyle = "#fff";
                g.fillRect(0, 0, canvas.width, canvas.height);
                g.fillStyle = colors().surface;
                g.fillRect(0, 0, canvas.width, canvas.height);
                g.drawImage(image, 0, 0, canvas.width, canvas.height);
                canvas.toBlob(function (blob) {
                    if (!blob) return;
                    var link = doc.createElement("a");
                    link.href = URL.createObjectURL(blob);
                    link.download = (String(st.opts.title || "skizze").replace(/[^\wÀ-ɏ-]+/g, "-").replace(/^-+|-+$/g, "") || "skizze") + ".png";
                    doc.body.appendChild(link);
                    link.click();
                    link.remove();
                    window.setTimeout(function () {
                        URL.revokeObjectURL(link.href);
                    }, 2000);
                }, "image/png");
            } catch (e) {
                /* Speichern ist Zugabe */
            }
        };
        image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(copy));
    }

    /* ---- Schnittstelle ----------------------------------------------------------- */
    var observer =
        typeof ResizeObserver === "function"
            ? new ResizeObserver(function (entries) {
                  entries.forEach(function (entry) {
                      var st = byPlot.get(entry.target);
                      if (st && Math.abs(entry.contentRect.width - st.width) > 0.5) schedule(st);
                  });
              })
            : null;

    function locate(target) {
        var el = typeof target === "string" ? doc.getElementById(target.replace(/^#/, "")) : target;
        if (!el || el.nodeType !== 1) return null;
        var holder, plot;
        if (el.classList.contains("djs-draw")) {
            holder = el;
            plot = el.querySelector(".djs-draw__plot");
            if (!plot) {
                plot = doc.createElement("div");
                plot.className = "djs-draw__plot";
                el.appendChild(plot);
            }
        } else if (el.classList.contains("djs-draw__plot") || el.hasAttribute("data-djs-draw")) {
            plot = el;
            plot.classList.add("djs-draw__plot");
            holder = el.closest(".djs-draw") || el;
        } else {
            // beliebiges Element (Ergebniskarte): die Flaeche haengt sich dort an
            holder = doc.createElement("div");
            holder.className = "djs-draw djs-draw--inline";
            plot = doc.createElement("div");
            plot.className = "djs-draw__plot";
            holder.appendChild(plot);
            el.appendChild(holder);
        }
        return { holder: holder, plot: plot };
    }

    function options(input, holder) {
        input = input || {};
        var width = finite(input.width);
        var height = finite(input.height);
        var caption = holder.querySelector(":scope > .djs-draw__title");
        return {
            ok: width !== null && height !== null && width > 0 && height > 0,
            width: width,
            height: height,
            x: finite(input.x) || 0,
            y: finite(input.y) || 0,
            maxWidth: clamp(input.maxWidth, 80, 2400, 640),
            maxHeight: clamp(input.maxHeight, 40, 2400, 420),
            unit: clamp(input.unit, 4, 400, 0),
            yUp: !!input.yUp,
            title: plain(String(input.title || (caption ? caption.textContent : "") || "")).slice(0, 200),
            save: input.save !== false && holder.getAttribute("data-save") !== "false",
        };
    }

    function dead() {
        var d = { full: false };
        COMMANDS.concat(["clear", "render"]).forEach(function (name) {
            d[name] = function () {
                return d;
            };
        });
        // die Lage der Anschluesse gibt es auch ohne Zeichenflaeche - das Skript rechnet damit weiter
        Object.keys(MULTI).forEach(function (name) {
            d[name] = function () {
                return multi(name, arguments, 1, nothing);
            };
        });
        return d;
    }

    /** Anschluesse eines Bausteins rechnen; gezeichnet (keep) wird nur mit endlichen Werten */
    function multi(name, args, dn, keep) {
        try {
            var count = MULTI[name];
            var opts = args[count] && typeof args[count] === "object" ? args[count] : {};
            var nums = [];
            var valid = true;
            for (var i = 0; i < count; i++) {
                var value = finite(args[i]);
                if (value === null) valid = false;
                nums.push(value === null ? NaN : value);
            }
            var pins = PINS[name].apply(null, nums.concat([opts, dn]));
            if (valid) keep(nums, opts);
            return pins;
        } catch (e) {
            return {};
        }
    }

    function create(target, input) {
        try {
            var place = locate(target);
            if (!place) return dead();
            var st = byPlot.get(place.plot);
            if (!st) {
                st = { plot: place.plot, holder: place.holder, items: [], notes: [], width: 0, raf: 0, seen: false, svg: null, tools: null, family: "sans-serif" };
                byPlot.set(place.plot, st);
                states.push(st);
                if (observer) observer.observe(place.plot);
            }
            st.opts = options(input, st.holder);
            st.ok = st.opts.ok;
            st.items = [];
            st.notes = [];
            if (st.opts.save && !st.tools && st.holder !== st.plot) {
                var tools = doc.createElement("div");
                tools.className = "djs-draw__tools";
                tools.hidden = true;
                var button = doc.createElement("button");
                button.type = "button";
                button.className = "djs-draw__save";
                button.textContent = LABEL_SAVE;
                button.addEventListener("click", function () {
                    save(st);
                });
                tools.appendChild(button);
                st.holder.appendChild(tools);
                st.tools = tools;
            } else if (!st.opts.save && st.tools) {
                st.tools.remove();
                st.tools = null;
            }
            schedule(st);
            return api(st);
        } catch (e) {
            return dead();
        }
    }

    function api(st) {
        var d = { full: false };
        // numbers: Stellen der Zahlen unter den Argumenten; danach folgen (Text,) Optionen
        function command(name, count, hasText) {
            d[name] = function () {
                try {
                    if (!st.ok) return d;
                    var nums = [];
                    for (var i = 0; i < count; i++) {
                        var value = finite(arguments[i]);
                        if (value === null) return d;
                        nums.push(value);
                    }
                    var text = hasText ? String(arguments[count] == null ? "" : arguments[count]).slice(0, 200) : undefined;
                    var opts = arguments[count + (hasText ? 1 : 0)];
                    push(name, nums, opts, text);
                } catch (e) {
                    /* Fehler der Zeichenflaeche halten den Rechner nie an */
                }
                return d;
            };
        }
        function push(name, nums, opts, text) {
            if (st.items.length >= LIMIT) {
                d.full = true;
                return;
            }
            st.items.push([name, nums, opts && typeof opts === "object" ? opts : {}, text]);
            schedule(st);
        }
        command("rect", 4);
        command("line", 4);
        command("circle", 3);
        command("arc", 5);
        command("text", 2, true);
        command("dimH", 3, true);
        command("dimV", 3, true);
        command("node", 2);
        command("terminal", 2);
        command("ground", 2);
        d.part = function (type, x1, y1, x2, y2, opts) {
            try {
                if (!st.ok) return d;
                var nums = [finite(x1), finite(y1), finite(x2), finite(y2)];
                if (nums.indexOf(null) >= 0) return d;
                push("part", nums, opts, String(type));
            } catch (e) {
                /* s. o. */
            }
            return d;
        };
        d.wire = function (points, opts) {
            return points_(points, opts, "wire");
        };
        // Bausteine mit mehreren Anschluessen geben die Lage ihrer Anschluesse zurueck
        Object.keys(MULTI).forEach(function (name) {
            d[name] = function () {
                return multi(name, arguments, st.opts.yUp ? -1 : 1, function (nums, opts) {
                    if (st.ok) push(name, nums, opts);
                });
            };
        });
        d.poly = function (points, opts) {
            return points_(points, opts, "poly");
        };
        function points_(points, opts, name) {
            try {
                if (!st.ok || !Array.isArray(points) || points.length < 2 || points.length > 5000) return d;
                var nums = [];
                for (var i = 0; i < points.length; i++) {
                    var x = finite(points[i] && points[i][0]);
                    var y = finite(points[i] && points[i][1]);
                    if (x === null || y === null) return d;
                    nums.push(x, y);
                }
                push(name, nums, opts);
            } catch (e) {
                /* s. o. */
            }
            return d;
        }
        d.note = function (text) {
            try {
                if (st.notes.length < 5 && text != null && text !== "") {
                    st.notes.push(String(text).slice(0, 400));
                    schedule(st);
                }
            } catch (e) {
                /* s. o. */
            }
            return d;
        };
        d.clear = function () {
            st.items = [];
            st.notes = [];
            d.full = false;
            schedule(st);
            return d;
        };
        /** sofort zeichnen (sonst im naechsten Bild) */
        d.render = function () {
            try {
                if (st.raf) window.cancelAnimationFrame(st.raf);
                render(st);
            } catch (e) {
                st.raf = 0;
            }
            return d;
        };
        return d;
    }

    /* ---- Zeichnungen aus einem Datenattribut ------------------------------------- */
    function fromData(el) {
        var raw = el.getAttribute("data-djs-draw") || "";
        if (!raw || /\{\{/.test(raw)) return; // AngularJS hat die Platzhalter noch nicht ersetzt
        var config;
        try {
            config = JSON.parse(raw);
        } catch (e) {
            return;
        }
        if (!config || typeof config !== "object") return;
        var d = create(el, config);
        (Array.isArray(config.items) ? config.items : []).forEach(function (item) {
            if (Array.isArray(item) && COMMANDS.indexOf(item[0]) >= 0) d[item[0]].apply(d, item.slice(1));
        });
    }

    function init(scope) {
        (scope || doc).querySelectorAll("[data-djs-draw]").forEach(function (el) {
            if (el._djsDrawWatched) return;
            el._djsDrawWatched = true;
            var timer = 0;
            new MutationObserver(function () {
                window.clearTimeout(timer);
                timer = window.setTimeout(function () {
                    fromData(el);
                }, 40);
            }).observe(el, { attributes: true, attributeFilter: ["data-djs-draw"] });
            fromData(el);
        });
    }

    /* ---- neu zeichnen: hell/dunkel, Drucken, Fenster ----------------------------- */
    var themeTimer = 0;
    function themeChanged() {
        window.clearTimeout(themeTimer);
        themeTimer = window.setTimeout(function () {
            palette = null;
            redrawAll(false);
        }, 60);
    }
    new MutationObserver(themeChanged).observe(root, { attributes: true, attributeFilter: ["data-theme", "class", "style"] });
    if (window.matchMedia) {
        window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", themeChanged);
    }
    window.addEventListener("beforeprint", function () {
        printing = true;
        redrawAll(true);
    });
    window.addEventListener("afterprint", function () {
        printing = false;
        redrawAll(true);
    });
    if (!observer) {
        window.addEventListener("resize", function () {
            redrawAll(false);
        });
    }

    window.djsDraw = {
        create: create,
        refresh: function (el) {
            if (el && el.hasAttribute && el.hasAttribute("data-djs-draw")) fromData(el);
            else init();
        },
    };

    if (doc.readyState === "loading") {
        doc.addEventListener("DOMContentLoaded", function () {
            init();
        });
    } else {
        init();
    }
})();
