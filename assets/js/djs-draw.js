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
 * (aria-label), save: false (ohne "Als Bild speichern"), shrinkText: true (die Schrift schrumpft
 * mit, sobald die Zeichnung schmaler ist als in voller Groesse - nie unter 9 px; fuer
 * Zeichnungen, deren Beschriftung auf eine feste Bildgroesse ausgelegt ist).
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
 *   var th = d.thyristor(x1, y1, x2, y2, { name: "Th1" });   -> { a, k, g }   (Anode -> Kathode)
 *   var tc = d.triac(x1, y1, x2, y2, { name: "Q1" });        -> { a1, a2, g }
 *   var k = d.relay(x, y, { name: "K1", contacts: "no" | "nc" | "co" });
 *       -> { a1, a2, com, no, nc }   (Spule bei x, Kontakt zwei Einheiten rechts davon)
 *   d.sevenSegment(x, y, { value: "12.5", height: 3, color: "error" });   // Anzeige mit Ziffern
 *   var s = d.sevenSegment(x, y, { value: "8", pins: true });   // als Baustein -> pins.a ... g, dp, com
 *   d.wire([ic.pins.OUT, [8, 2], t.b]);
 *
 * Ohne eigenes Skript: <div data-djs-draw='{"width":6,"height":2.4,"items":[["rect",0,0,6,2.4,
 * {"fill":"primary"}],["dimH",0,6,2.4,"6,00 m"]]}'></div> - zeichnet bei Aenderung neu.
 *
 * Schraege Masslinie zwischen zwei beliebigen Punkten:
 *   d.dim(x1, y1, x2, y2, "3,61 m", { side: "above" | "below" | "left" | "right", offset: 0 });
 *
 * Koerper im Raum: create(ziel, { view: "iso", views: true }) schaltet auf 3D um (views: Knoepfe
 * zum Wechsel zwischen 3D und den flachen Ansichten) - Befehle box, cylinder,
 * sphere, prism, face, mesh, line3, text3, dim3; Optionen rotate, shadow, behind, fullscreen, zoom.
 * Beschrieben in djs-draw-3d.js; die Datei wird nur fuer solche Zeichnungen geladen
 * (includes/draw.php, sonst bei Bedarf von hier nachgeladen).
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
    var MIN_TEXT = 9; // kleinste Schrift bei shrinkText (px) ...
    var LEAST_TEXT = 7; // ... und wie weit sie sinken darf, solange sich Texte noch ueberdecken
    var TURN_ROOM = 34; // Rand einer drehbaren Ansicht (px)
    var FAINT = 0.38; // Deckkraft verdeckter Masse und Texte (3D)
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
    var COMMANDS = ["rect", "line", "poly", "circle", "arc", "text", "dimH", "dimV", "dim", "box", "cylinder", "sphere", "prism", "face", "mesh", "line3", "text3", "dim3", "note", "part", "wire", "node", "terminal", "ground", "ic", "opamp", "transistor", "gate", "transformer", "pot", "thyristor", "triac", "relay", "sevenSegment"];
    var MULTI = { ic: 2, opamp: 2, transistor: 2, gate: 2, transformer: 2, pot: 4, thyristor: 4, triac: 4, relay: 2, sevenSegment: 2 }; // Zahl der Koordinaten
    var german = /^de/i.test(root.lang || "");
    var LABEL_SAVE = german ? "Als Bild speichern" : "Save as image";

    var states = []; // alle Zeichenflaechen der Seite
    var byPlot = new WeakMap();
    var palette = null; // aufgeloeste Farben, bis zum naechsten Wechsel hell/dunkel
    var printing = false;
    var three = null; // Zusatz fuer Koerper im Raum (djs-draw-3d.js), sobald geladen
    var threeAsked = false;
    var self = doc.currentScript ? doc.currentScript.src : "";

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
        // gemischte Farbe [r, g, b] der 3D-Vorstufe: deckend, ausser sie nennt eine Deckkraft
        var opacity = Array.isArray(o.fill) ? clamp(o.alpha, 0.05, 1, 1) : (LEVELS[o.level] || LEVELS[2]) * c.o;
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
        if (o.cx !== undefined) {
            x = o.cx;
            y = o.cy;
        }
        var size = o.px > 0 ? o.px : ctx.size(o.size);
        var width = measure(text, size, ctx.family, o.bold);
        var anchor = o.anchor === "middle" || o.anchor === "end" ? o.anchor : "start";
        var base = o.valign === "top" ? size * 0.8 : o.valign === "bottom" ? -size * 0.25 : size * 0.35;
        var left = anchor === "middle" ? -width / 2 : anchor === "end" ? -width : 0;
        var turn = clamp(o.rotate, -360, 360, 0);
        var c = ctx.color(o.fill === undefined ? "ink" : o.fill);
        var attrs = { x: round(x), y: round(y + base), "text-anchor": anchor, fill: c.c, style: "font-size:" + size + "px" + (o.bold ? ";font-weight:600" : "") };
        // faint: liegt hinter einem Koerper (3D) - zurueckgenommen, aber noch lesbar
        var opacity = c.o * (o.faint ? FAINT : 1);
        if (opacity < 1) attrs["fill-opacity"] = opacity;
        if (turn) attrs.transform = "rotate(" + round(-turn) + " " + round(x) + " " + round(y) + ")";
        ctx.el("text", attrs, text);
        // Platzbedarf: die vier Ecken des (gedrehten) Textkastens
        var rad = (-turn * Math.PI) / 180;
        var cos = Math.cos(rad);
        var sin = Math.sin(rad);
        var corners = [
            [left, base - size * 0.8],
            [left + width, base - size * 0.8],
            [left, base + size * 0.25],
            [left + width, base + size * 0.25],
        ];
        var frame = [Infinity, Infinity, -Infinity, -Infinity];
        corners.forEach(function (corner) {
            var px = x + corner[0] * cos - corner[1] * sin;
            var py = y + corner[0] * sin + corner[1] * cos;
            ctx.box(px, py, px, py);
            frame = [Math.min(frame[0], px), Math.min(frame[1], py), Math.max(frame[2], px), Math.max(frame[3], py)];
        });
        if (ctx.labels) ctx.labels.push(frame);
    }

    /** shrinkText: Eine mittig gesetzte Beschriftung, die in einer gefuellten Flaeche (rect) steht
     *  und breiter ist als diese - etwa das Mass eines schmalen Teils im Zuschnittplan -, ragt in
     *  die Nachbarteile. Sie wird hochkant gestellt, wenn sie so hineinpasst, und sonst so weit
     *  verkleinert (nie unter LEAST_TEXT), bis sie in der laengeren Richtung Platz hat. */
    function fitted(ctx, x, y, text, o) {
        if (o.anchor !== "middle" || o.rotate || o.px) return o;
        var rects = ctx.rects();
        var home = null;
        for (var i = 0; i < rects.length; i++) {
            var r = rects[i];
            if (x > r[0] && x < r[2] && y > r[1] && y < r[3] && (!home || (r[2] - r[0]) * (r[3] - r[1]) < (home[2] - home[0]) * (home[3] - home[1]))) home = r;
        }
        if (!home) return o;
        var size = ctx.size(o.size);
        var width = measure(plain(text), size, ctx.family, o.bold);
        var across = home[2] - home[0] - 6;
        var along = home[3] - home[1] - 6;
        if (width <= across) return o;
        var upright = along > across;
        var room = Math.max(across, along, 1);
        var out = merge(o, {});
        if (upright) out.rotate = 90;
        if (width > room) out.px = Math.round(Math.max(Math.min(LEAST_TEXT, size), (size * room) / width) * 10) / 10;
        if (upright) {
            // hochkant in die Mitte der Flaeche: der Punkt des Rechners galt fuer waagerechten Text
            out.valign = "middle";
            out.cx = (home[0] + home[2]) / 2;
            out.cy = (home[1] + home[3]) / 2;
        }
        return out;
    }

    /** Zahl der Textpaare, die sich in beiden Richtungen um mehr als 3 px ueberdecken */
    function collisions(frames) {
        var count = 0;
        for (var a = 0; a < frames.length; a++) {
            for (var b = a + 1; b < frames.length; b++) {
                var x = Math.min(frames[a][2], frames[b][2]) - Math.max(frames[a][0], frames[b][0]);
                var y = Math.min(frames[a][3], frames[b][3]) - Math.max(frames[a][1], frames[b][1]);
                if (x > 3 && y > 3) count++;
            }
        }
        return count;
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
            var x = ctx.X(n[0]) + clamp(o.dx, -200, 200, 0);
            var y = ctx.Y(n[1]) + clamp(o.dy, -200, 200, 0);
            label(ctx, x, y, text, ctx.fit ? fitted(ctx, x, y, text, o) : o);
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
        /** Masslinie zwischen zwei beliebigen Punkten: parallel zur gemessenen Strecke, um den
         *  Abstand in Richtung dir verschoben (dir: Richtung auf dem Bildschirm, y nach unten -
         *  nennt die 3D-Vorstufe; sonst quer zur Strecke auf der Seite side). */
        dim: function (ctx, n, o, text) {
            var x1 = ctx.X(n[0]), y1 = ctx.Y(n[1]), x2 = ctx.X(n[2]), y2 = ctx.Y(n[3]);
            var dx = x2 - x1, dy = y2 - y1;
            var length = Math.sqrt(dx * dx + dy * dy);
            if (length < 6) return; // Strecke zeigt auf den Betrachter: nichts zu bemassen
            var ex = dx / length, ey = dy / length;
            var ux, uy;
            if (Array.isArray(o.dir) && finite(o.dir[0]) !== null && finite(o.dir[1]) !== null && Math.abs(o.dir[0] * -ey + o.dir[1] * ex) > 0.2) {
                var dl = Math.sqrt(o.dir[0] * o.dir[0] + o.dir[1] * o.dir[1]);
                ux = o.dir[0] / dl;
                uy = o.dir[1] / dl;
            } else {
                ux = -ey;
                uy = ex;
                var side = o.side || (Math.abs(ex) < 0.3 ? "left" : "below");
                var want = side === "above" ? [0, -1] : side === "left" ? [-1, 0] : side === "right" ? [1, 0] : [0, 1];
                if (ux * want[0] + uy * want[1] < 0) {
                    ux = -ux;
                    uy = -uy;
                }
            }
            var size = ctx.size(o.size);
            // Abstand quer zur Strecke gemessen, auch wenn die Hilfslinien schraeg laufen
            var cross = Math.abs(ux * -ey + uy * ex);
            var gap = (DIM_GAP + clamp(o.offset, 0, 8, 0) * (size + 15)) / cross;
            var ink = ctx.color("ink").c;
            // faint: die gemessene Strecke liegt hinter einem Koerper (3D)
            var strong = o.faint ? { "stroke-opacity": FAINT } : {};
            var ends = [
                [x1, y1],
                [x2, y2],
            ].map(function (p) {
                var q = [p[0] + ux * gap, p[1] + uy * gap];
                ctx.el("line", { x1: round(p[0] + ux * 3), y1: round(p[1] + uy * 3), x2: round(q[0] + ux * 4), y2: round(q[1] + uy * 4), stroke: ink, "stroke-width": 0.75, "stroke-opacity": o.faint ? 0.5 * FAINT : 0.5 });
                // Endstrich quer zur Masslinie
                ctx.el("line", merge({ x1: round(q[0] + ey * 4), y1: round(q[1] - ex * 4), x2: round(q[0] - ey * 4), y2: round(q[1] + ex * 4), stroke: ink, "stroke-width": 1 }, strong));
                ctx.box(Math.min(p[0], q[0]) - 4, Math.min(p[1], q[1]) - 4, Math.max(p[0], q[0]) + 4, Math.max(p[1], q[1]) + 4);
                return q;
            });
            ctx.el("line", merge({ x1: round(ends[0][0]), y1: round(ends[0][1]), x2: round(ends[1][0]), y2: round(ends[1][1]), stroke: ink, "stroke-width": 1 }, strong));
            // Schrift laengs der Masslinie, lesbar von unten bzw. von rechts, ausserhalb der Linie
            var turn = (Math.atan2(-dy, dx) * 180) / Math.PI;
            if (turn > 90.5) turn -= 180;
            else if (turn <= -89.5) turn += 180;
            var rad = (turn * Math.PI) / 180;
            // "oben" der Schrift auf dem Bildschirm; aussen = von der gemessenen Strecke weg
            var nx = -Math.sin(rad), ny = -Math.cos(rad);
            var out = -ey * ux + ex * uy > 0 ? [-ey, ex] : [ey, -ex];
            var above = nx * out[0] + ny * out[1] > 0;
            label(ctx, (ends[0][0] + ends[1][0]) / 2 + out[0] * 5, (ends[0][1] + ends[1][1]) / 2 + out[1] * 5, text, { anchor: "middle", valign: above ? "bottom" : "top", rotate: turn, size: o.size, faint: o.faint });
        },
        /** Flaeche aus mehreren Ringen in einem Pfad (Schatten der 3D-Vorstufe): Ueberlappungen
         *  werden nicht dunkler. o.rings: Zahl der Punkte je Ring. */
        shape: function (ctx, n, o) {
            var rings = Array.isArray(o.rings) ? o.rings : [n.length / 2];
            var d = [];
            var at = 0;
            rings.forEach(function (count) {
                for (var i = 0; i < count && at + 1 < n.length; i++, at += 2) {
                    var x = ctx.X(n[at]), y = ctx.Y(n[at + 1]);
                    d.push((i ? "L" : "M") + round(x) + " " + round(y));
                    ctx.box(x, y, x, y);
                }
                d.push("Z");
            });
            ctx.el("path", merge({ d: d.join(""), "fill-rule": "nonzero", stroke: "none" }, fill(ctx, o)));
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

    /* ---- Thyristor, Triac, Relais, Sieben-Segment-Anzeige ------------------------------ */

    /** dritter Anschluss quer zur Mitte eines Bauteils: eine Rastereinheit daneben */
    function sidePin(x1, y1, x2, y2, o, dn, up) {
        var horizontal = Math.abs(x2 - x1) >= Math.abs(y2 - y1);
        var cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
        var side = (o.flip ? -1 : 1) * (up ? 1 : -1);
        return horizontal ? [cx, cy - dn * side] : [cx + side, cy];
    }

    PINS.thyristor = function (x1, y1, x2, y2, o, dn) {
        // Steueranschluss: bei waagerechtem Bauteil unten, bei senkrechtem links (flip: andere Seite)
        return { a: [x1, y1], k: [x2, y2], g: sidePin(x1, y1, x2, y2, o, dn, false) };
    };

    PINS.triac = function (x1, y1, x2, y2, o, dn) {
        var out = { a1: [x1, y1], a2: [x2, y2], g: sidePin(x1, y1, x2, y2, o, dn, false) };
        out.mt1 = out.a1;
        out.mt2 = out.a2;
        return out;
    };

    PINS.relay = function (x, y, o, dn) {
        var kind = String(o.contacts || "no").toLowerCase();
        var out = { a1: [x, y - dn], a2: [x, y + dn], com: [x + 2, y + dn] };
        if (kind === "nc") out.nc = [x + 2, y - dn];
        else if (kind === "co") {
            out.nc = [x + 2, y - dn];
            out.no = [x + 3, y - dn];
        } else out.no = [x + 2, y - dn];
        return out;
    };

    var SEGMENT_PINS = ["a", "b", "c", "d", "e", "f", "g", "dp"];

    PINS.sevenSegment = function (x, y, o, dn) {
        if (!o.pins) {
            var count = digits(o.value).length || 1;
            var height = clamp(o.height, 0.5, 40, 3);
            return { width: count * height * 0.62 + 0.3, height: height };
        }
        var g = PINS.ic(x, y, { left: SEGMENT_PINS, bottom: [null, null, "COM"], width: 5 }, dn);
        g.pins.com = g.pins.COM;
        return g;
    };

    function gated(ctx, n, o, type) {
        var g = PINS[type](n[0], n[1], n[2], n[3], o, ctx.dn);
        var x1 = ctx.X(n[0]), y1 = ctx.Y(n[1]), x2 = ctx.X(n[2]), y2 = ctx.Y(n[3]);
        var length = Math.sqrt((x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1));
        if (length < 1) return;
        var horizontal = Math.abs(x2 - x1) >= Math.abs(y2 - y1);
        var cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
        var w = px(ctx, g.g);
        // Beschriftung auf die Seite, die dem Steueranschluss gegenueberliegt
        var side = horizontal ? (w[1] < cy ? "below" : "above") : w[0] > cx ? "left" : "right";
        DRAW.part(ctx, n, merge(o, { side: o.side || side, flip: false }), type);
        var k = Math.min(1, length / 22);
        var ux = (x2 - x1) / length, uy = (y2 - y1) / length;
        var reach = Math.sqrt((w[0] - cx) * (w[0] - cx) + (w[1] - cy) * (w[1] - cy)) || 1;
        var nx = (w[0] - cx) / reach, ny = (w[1] - cy) / reach;
        // vom Ende des Kathodenstrichs schraeg zur Mittelachse, dann gerade zum Anschluss
        pxPoly(ctx, [[cx + ux * 8 * k + nx * 8 * k, cy + uy * 8 * k + ny * 8 * k], [cx + nx * 17 * k, cy + ny * 17 * k], w], false, penOf(ctx, o));
    }

    PARTS.thyristor = PARTS.diode;
    PARTS.triac = {
        half: 8, neg: 10, pos: 10,
        draw: function (t) {
            t.line(-8, -10, -8, 10);
            t.line(8, -10, 8, 10);
            t.poly([[-8, -10], [-8, 0], [8, -5]], true);
            t.poly([[8, 0], [8, 10], [-8, 5]], true);
        },
    };

    DRAW.thyristor = function (ctx, n, o) {
        gated(ctx, n, o, "thyristor");
    };

    DRAW.triac = function (ctx, n, o) {
        gated(ctx, n, o, "triac");
    };

    DRAW.relay = function (ctx, n, o) {
        var g = PINS.relay(n[0], n[1], o, ctx.dn);
        var pen = penOf(ctx, o);
        var k = Math.min(1, ctx.s / 36);
        var cx = ctx.X(n[0]), cy = ctx.Y(n[1]);
        var top = cy - ctx.s, bottom = cy + ctx.s;
        // Spule: Kasten mit Anschluessen oben und unten
        pxPoly(ctx, [[cx - 14 * k, cy - 8 * k], [cx + 14 * k, cy - 8 * k], [cx + 14 * k, cy + 8 * k], [cx - 14 * k, cy + 8 * k]], true, pen);
        pxLine(ctx, cx, top, cx, cy - 8 * k, pen);
        pxLine(ctx, cx, cy + 8 * k, cx, bottom, pen);
        // Kontakt: Zunge vom gemeinsamen Anschluss (unten) nach oben
        var x2 = ctx.X(n[0] + 2), x3 = ctx.X(n[0] + 3);
        pxLine(ctx, x2, bottom, x2, cy + 10 * k, pen);
        pxLine(ctx, x2, top, x2, cy - 10 * k, pen);
        if (g.nc) {
            // Oeffner: die Zunge liegt am Anschlag an
            pxLine(ctx, x2, cy - 10 * k, x2 + 7 * k, cy - 10 * k, pen);
            pxLine(ctx, x2, cy + 10 * k, x2 + 7 * k, cy - 12 * k, pen);
            if (g.no) pxPoly(ctx, [[x3, top], [x3, cy - 10 * k], [Math.min(x3, x2 + 16 * k), cy - 10 * k]], false, pen);
        } else {
            pxLine(ctx, x2, cy + 10 * k, x2 - 9 * k, cy - 8 * k, pen);
        }
        // Wirkverbindung Spule - Kontakt
        var linkTo = g.nc ? x2 + 2 * k : x2 - 5 * k;
        ctx.el("line", merge({ x1: round(cx + 14 * k), y1: round(cy), x2: round(linkTo), y2: round(cy) }, pen, { "stroke-width": 1, "stroke-dasharray": "3 3", "stroke-linecap": "butt" }));
        var both = o.name && o.value, size = ctx.size("s");
        if (o.name) label(ctx, cx - 14 * k - 6, cy - (both ? size * 0.62 : 0), String(o.name).slice(0, 30), { size: "s", anchor: "end" });
        if (o.value) label(ctx, cx - 14 * k - 6, cy + (both ? size * 0.62 : 0), String(o.value).slice(0, 30), { size: "s", fill: "muted", anchor: "end" });
    };

    /* Sieben Segmente: a oben, b/c rechts, d unten, e/f links, g Mitte */
    var GLYPHS = {
        0: "abcdef", 1: "bc", 2: "abdeg", 3: "abcdg", 4: "bcfg", 5: "acdfg", 6: "acdefg", 7: "abc", 8: "abcdefg", 9: "abcdfg",
        "-": "g", _: "d", " ": "", A: "abcefg", b: "cdefg", C: "adef", c: "deg", d: "bcdeg", E: "adefg", F: "aefg", H: "bcefg", h: "cefg",
        L: "def", n: "ceg", o: "cdeg", P: "abefg", r: "eg", t: "defg", U: "bcdef", u: "cde", "°": "abfg",
    };

    /** Text -> Stellen: [{ on: "abc", dp: true }]; ein Punkt gehoert zur Stelle davor */
    function digits(value) {
        var text = value == null ? "" : String(value).slice(0, 16);
        var out = [];
        for (var i = 0; i < text.length; i++) {
            var ch = text[i];
            if ((ch === "." || ch === ",") && out.length && !out[out.length - 1].dp) {
                out[out.length - 1].dp = true;
                continue;
            }
            var on = GLYPHS[ch];
            if (on === undefined) on = GLYPHS[ch.toUpperCase()] !== undefined ? GLYPHS[ch.toUpperCase()] : GLYPHS[ch.toLowerCase()];
            out.push({ on: on === undefined ? (ch === "." || ch === "," ? "" : "g") : on, dp: ch === "." || ch === "," });
        }
        return out;
    }

    /** Stellen zeichnen: linke obere Ecke (x, y), Hoehe h der Ziffern in Pixeln */
    function segments(ctx, x, y, h, list, o) {
        var lit = ctx.color(o.color || "error");
        var ink = ctx.color("ink").c;
        var w = h * 0.5; // Breite einer Ziffer
        var t = Math.max(1.5, h * 0.1); // Staerke eines Segments
        var step = h * 0.62;
        // Segment als Sechseck zwischen zwei Punkten
        var bar = function (x1, y1, x2, y2, on) {
            var horizontal = y1 === y2;
            var a = t / 2;
            var points = horizontal
                ? [[x1 + a, y1 - a], [x2 - a, y1 - a], [x2, y1], [x2 - a, y1 + a], [x1 + a, y1 + a], [x1, y1]]
                : [[x1 - a, y1 + a], [x1, y1], [x1 + a, y1 + a], [x1 + a, y2 - a], [x1, y2], [x1 - a, y2 - a]];
            var text = points
                .map(function (p) {
                    return round(p[0]) + "," + round(p[1]);
                })
                .join(" ");
            ctx.el("polygon", on ? { points: text, fill: lit.c } : { points: text, fill: ink, "fill-opacity": 0.1 });
        };
        list.forEach(function (digit, i) {
            var l = x + i * step + t / 2, r = l + w - t / 2 - t / 2;
            var top = y + t / 2, mid = y + h / 2, bottom = y + h - t / 2;
            var has = function (segment) {
                return digit.on.indexOf(segment) >= 0;
            };
            bar(l, top, r, top, has("a"));
            bar(r, top, r, mid, has("b"));
            bar(r, mid, r, bottom, has("c"));
            bar(l, bottom, r, bottom, has("d"));
            bar(l, mid, l, bottom, has("e"));
            bar(l, top, l, mid, has("f"));
            bar(l, mid, r, mid, has("g"));
            var dot = { cx: round(r + t * 1.1), cy: round(bottom), r: round(t * 0.6) };
            ctx.el("circle", digit.dp ? merge(dot, { fill: lit.c }) : merge(dot, { fill: ink, "fill-opacity": 0.1 }));
        });
    }

    DRAW.sevenSegment = function (ctx, n, o) {
        var list = digits(o.value);
        if (!list.length) list = [{ on: "", dp: false }];
        if (o.pins) {
            // als Baustein: Anschluesse a bis g, dp und der gemeinsame Anschluss
            var g = PINS.sevenSegment(n[0], n[1], o, ctx.dn);
            DRAW.ic(ctx, n, { left: SEGMENT_PINS, bottom: [null, null, "COM"], width: 5, stroke: o.stroke });
            var left = ctx.X(n[0] + 1.7), right = ctx.X(n[0] + 5) - 8;
            var top = Math.min(ctx.Y(n[1] - ctx.dn), ctx.Y(n[1] + ctx.dn * g.rows));
            var room = Math.abs(ctx.Y(n[1] + ctx.dn * g.rows) - ctx.Y(n[1] - ctx.dn));
            var h = Math.max(8, Math.min(room * 0.6, (right - left) / 0.62));
            segments(ctx, (left + right) / 2 - h * 0.31, top + (room - h) / 2, h, [list[0]], o);
            if (o.name) label(ctx, (left + right) / 2, top + 6, String(o.name).slice(0, 30), { size: "s", anchor: "middle", valign: "top" });
            return;
        }
        var size = PINS.sevenSegment(n[0], n[1], o, ctx.dn);
        var x0 = ctx.X(n[0]);
        var y0 = Math.min(ctx.Y(n[1]), ctx.Y(n[1] + ctx.dn * size.height));
        var hpx = size.height * ctx.s, wpx = size.width * ctx.s;
        var pad = Math.max(3, hpx * 0.12);
        ctx.el("rect", merge({ x: round(x0), y: round(y0), width: round(wpx), height: round(hpx), rx: 3, fill: ctx.color("ink").c, "fill-opacity": 0.08 }, stroke(ctx, { stroke: o.stroke, width: 1 }, "ink")));
        ctx.box(x0, y0, x0 + wpx, y0 + hpx);
        segments(ctx, x0 + pad, y0 + pad, hpx - 2 * pad, list, o);
        if (o.name) label(ctx, x0 + wpx / 2, y0 - 4, String(o.name).slice(0, 30), { size: "s", anchor: "middle", valign: "bottom" });
    };

    /* ---- Zeichnen ---------------------------------------------------------------- */
    function context(st, scale, ink, emit, bounds) {
        var o = st.opts;
        var narrow = window.innerWidth < 600;
        var pal = colors();
        var found = null;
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
                var sizes = SIZES[name] || SIZES.m;
                if (!o.shrinkText) return sizes[narrow ? 1 : 0];
                if (!st.shrink) return sizes[0]; // volle Groesse: feste Schrift
                // Schrift schrumpft mit der Zeichnung, sobald diese kleiner ist als in ihrer vollen
                // Groesse - nie unter MIN_TEXT und nie groesser als die feste Groesse
                return Math.round(Math.max(Math.min(st.minText || MIN_TEXT, sizes[0]), Math.min(1, scale / o.fullScale) * sizes[0]) * 10) / 10;
            },
            color: function (name) {
                if (Array.isArray(name)) return { c: "rgb(" + clamp(name[0], 0, 255, 0).toFixed(0) + "," + clamp(name[1], 0, 255, 0).toFixed(0) + "," + clamp(name[2], 0, 255, 0).toFixed(0) + ")", o: 1 };
                if (name === "muted") return { c: ink, o: 0.55 };
                if (name === "surface" && printing) return { c: "#fff", o: 1 };
                return { c: pal[name] || ink, o: 1 };
            },
            el: emit,
            // shrinkText: Beschriftungen an ihre Flaeche anpassen (siehe fitted)
            fit: !!o.shrinkText,
            rects: function () {
                if (!found) {
                    var self = this;
                    found = [];
                    (st.flat || st.items).forEach(function (item) {
                        var n = item[1];
                        if (item[0] !== "rect" || !item[2].fill || item[2].fill === "none") return;
                        var x0 = Math.min(self.X(n[0]), self.X(n[0] + n[2]));
                        var y0 = Math.min(self.Y(n[1]), self.Y(n[1] + n[3]));
                        found.push([x0, y0, x0 + Math.abs(n[2]) * scale, y0 + Math.abs(n[3]) * scale]);
                    });
                }
                return found;
            },
            box: function (x0, y0, x1, y1) {
                if (x0 < bounds[0]) bounds[0] = x0;
                if (y0 < bounds[1]) bounds[1] = y0;
                if (x1 > bounds[2]) bounds[2] = x1;
                if (y1 > bounds[3]) bounds[3] = y1;
            },
        };
    }

    function run(st, ctx) {
        (st.flat || st.items).forEach(function (item) {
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
        var o = st.opts;
        var keep = st.keep;
        st.keep = false;
        st.flat = null;
        if (o.three && st.ok && st.items.length > 0) {
            if (!three) {
                loadThree(); // zeichnet, sobald der Zusatz da ist
                return;
            }
            // Koerper im Raum: fuer die Blickrichtung in flache Befehle uebersetzen; das Motiv ist
            // dann die Ausdehnung des Bildes
            var pal = colors();
            var flat = three.lower(st, { ink: printing ? "#111" : getComputedStyle(plot).color, colors: pal, surface: printing ? "#fff" : pal.surface });
            st.flat = flat.items;
            o.x = flat.x;
            o.y = flat.y;
            o.width = flat.width;
            o.height = flat.height;
            o.tall = flat.tall;
            o.tight = !!flat.tight;
            o.room = flat.room === undefined ? 1 : flat.room;
        }
        st.seen = true;
        var visible = st.ok && (st.flat || st.items).length > 0;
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
        var style = getComputedStyle(plot);
        st.family = style.fontFamily;
        var ink = printing ? "#111" : style.color;
        var maxW = Math.min(avail, o.maxWidth);
        var maxH = o.maxHeight;
        if (st.fullscreen) {
            // Vollbild (3D): die ganze Flaeche, ueber maxWidth/maxHeight hinaus
            maxW = avail;
            maxH = Math.max(160, plot.clientHeight - 2 * PAD);
        }

        // Massstab: Motiv plus die Raender, die Masse und Texte in Pixeln brauchen. Die Raender
        // haengen (ueber die Lage der Texte) leicht vom Massstab ab - ein paar Durchgaenge genuegen.
        var least = 8 / Math.max(o.width, o.height);
        // drehbare Ansicht: der Massstab richtet sich nach der groessten Hoehe beim Kippen
        var tall = o.three && o.tall > o.height ? o.tall : o.height;
        var most = o.unit || Infinity; // Schaltbilder: festes Raster, nur bei Platzmangel kleiner
        var scale, bounds;
        // drehbare Ansicht: ringsum Platz fuer Masse und Texte, die beim Drehen die Seite wechseln
        var roomToTurn = function (b) {
            if (!o.three || !o.rotate || o.tight) return;
            // room < 1: auf dem Weg in eine flache Ansicht schrumpft der Rand mit
            var turnRoom = TURN_ROOM * clamp(o.room, 0, 1, 1);
            b[0] = Math.min(b[0], -turnRoom);
            b[1] = Math.min(b[1], -turnRoom);
            b[2] = Math.max(b[2], o.width * scale + turnRoom);
            b[3] = Math.max(b[3], o.height * scale + turnRoom);
        };
        var fit = function () {
            scale = Math.max(least, Math.min(most, maxW / o.width, maxH / tall));
            for (var pass = 0; pass < 5; pass++) {
                bounds = [0, 0, o.width * scale, o.height * scale];
                run(st, context(st, scale, ink, nothing, bounds));
                roomToTurn(bounds);
                var needW = bounds[2] - bounds[0] - o.width * scale + 2 * PAD;
                var needH = bounds[3] - bounds[1] - o.height * scale + 2 * PAD;
                var next = Math.max(least, Math.min(most, (maxW - needW) / o.width, (maxH - needH) / tall));
                if (Math.abs(next - scale) <= scale * 0.002) break;
                scale = next;
            }
            bounds = [0, 0, o.width * scale, o.height * scale];
            var measured = context(st, scale, ink, nothing, bounds);
            measured.labels = [];
            run(st, measured);
            roomToTurn(bounds);
            return measured.labels;
        };
        st.minText = MIN_TEXT;
        st.shrink = false;
        o.fullScale = 0;
        if (o.shrinkText && avail < o.maxWidth) {
            // Bezugsgroesse: der Massstab, den die Zeichnung bei voller Breite bekaeme (mit Raendern
            // und fester Schrift); erst darunter schrumpft die Schrift mit
            var room = maxW;
            maxW = o.maxWidth;
            fit();
            o.fullScale = scale;
            maxW = room;
            st.shrink = true;
        }
        // Beim Drehen bleiben Massstab und Raender stehen - sonst pumpt die Zeichnung mit jedem
        // Bild. Texte, die dabei ueber den Rand wandern, bleiben sichtbar (overflow).
        var held = keep && st.frame && st.frame.avail === avail && !printing ? st.frame : null;
        var frames = [];
        if (held) {
            scale = held.scale;
            bounds = [held.left, held.top, o.width * scale + held.right, o.height * scale + held.bottom];
        } else {
            frames = fit();
            st.frame = o.three ? { avail: avail, scale: scale, left: bounds[0], top: bounds[1], right: bounds[2] - o.width * scale, bottom: bounds[3] - o.height * scale } : null;
        }
        // shrinkText: ueberdecken sich Texte noch, darf die Schrift weiter sinken - aber nur,
        // solange das etwas aendert (die Schrift also an der Untergrenze haengt)
        while (st.shrink && st.minText > LEAST_TEXT && scale < o.fullScale && collisions(frames) > 0) {
            st.minText -= 1;
            frames = fit();
        }
        var width = Math.ceil(bounds[2] - bounds[0] + 2 * PAD);
        var height = Math.ceil(bounds[3] - bounds[1] + 2 * PAD);
        // Zoom (3D): der Rahmen bleibt, der Massstab waechst - Schrift und Linien nicht. Gedruckt
        // wird die ganze Zeichnung.
        var zoom = o.three && !printing && typeof three.place === "function" ? three.place(st, width, height) : null;
        var z = zoom ? zoom.z : 1;
        var shiftX = (PAD - bounds[0]) * z + (zoom ? zoom.x : 0);
        var shiftY = (PAD - bounds[1]) * z + (zoom ? zoom.y : 0);

        var svg = doc.createElementNS(NS, "svg");
        svg.setAttribute("class", "djs-draw__svg");
        svg.setAttribute("width", width);
        svg.setAttribute("height", height);
        svg.setAttribute("viewBox", "0 0 " + width + " " + height);
        svg.setAttribute("role", "img");
        if (o.title) svg.setAttribute("aria-label", o.title);
        else svg.setAttribute("aria-hidden", "true");
        svg.style.fontFamily = st.family;
        // gezoomt: abschneiden, was ueber den Rahmen ragt
        if (zoom) svg.style.overflow = "hidden";
        var group = doc.createElementNS(NS, "g");
        group.setAttribute("transform", "translate(" + round(shiftX) + " " + round(shiftY) + ")");
        svg.appendChild(group);
        run(
            st,
            context(
                st,
                scale * z,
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
        if (o.three) three.attach(st, link);
    }

    /* ---- Koerper im Raum: Zusatz djs-draw-3d.js ---------------------------------- */
    /** Leiste unter der Zeichnung (Speichern, Ansicht zuruecksetzen); null ohne eigenen Rahmen */
    function toolbar(st) {
        if (st.holder === st.plot) return null;
        if (!st.tools) {
            st.tools = doc.createElement("div");
            st.tools.className = "djs-draw__tools";
            st.tools.hidden = true;
            st.holder.appendChild(st.tools);
        }
        return st.tools;
    }

    function trimTools(st) {
        if (st.tools && !st.tools.firstChild) {
            st.tools.remove();
            st.tools = null;
        }
    }

    var link = {
        toolbar: toolbar,
        trim: trimTools,
        german: german,
        isPrinting: function () {
            return printing;
        },
        /** neue Blickrichtung: neu zeichnen, Massstab und Raender behalten */
        turn: function (st) {
            st.keep = true;
            schedule(st);
        },
        /** andere Ansicht ohne drehbaren Rahmen: neu einpassen */
        redraw: function (st) {
            schedule(st);
        },
    };

    function loadThree() {
        if (threeAsked) return;
        threeAsked = true;
        var url = window.djsDraw3dUrl || (self ? self.replace(/djs-draw\.js/, "djs-draw-3d.js") : "");
        if (!url) return;
        var script = doc.createElement("script");
        script.src = url;
        script.async = true;
        (doc.head || root).appendChild(script);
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

    /* Im nicht sichtbaren Tab ruht requestAnimationFrame - dort zeichnet ein Zeitgeber. st.raf
       haelt die Kennung: positiv = Bild, negativ = Zeitgeber. */
    function schedule(st) {
        if (st.raf) return;
        var run = function () {
            try {
                render(st);
            } catch (e) {
                st.raf = 0;
            }
        };
        st.raf = doc.hidden ? -window.setTimeout(run, 30) : window.requestAnimationFrame(run);
    }

    function unschedule(st) {
        if (st.raf > 0) window.cancelAnimationFrame(st.raf);
        else if (st.raf < 0) window.clearTimeout(-st.raf);
        st.raf = 0;
    }

    function redrawAll(now) {
        states = states.filter(function (st) {
            return st.plot.isConnected || !st.seen;
        });
        states.forEach(function (st) {
            if (now) {
                try {
                    unschedule(st);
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
        // gezoomt: gespeichert wird der Ausschnitt, wie er zu sehen ist
        var zoomed = st.opts.three && three && typeof three.place === "function" && !!three.place(st, 1, 1);
        if (st.opts.three && st.frame && !zoomed) {
            // gedrehte Ansicht: Raender passend zur Blickrichtung, sonst waeren Texte abgeschnitten
            try {
                unschedule(st);
                render(st);
            } catch (e) {
                st.raf = 0;
            }
        }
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
        // view schaltet auf Koerper im Raum um: die Ausdehnung ergibt sich dort aus den Koerpern
        var three = input.view !== undefined && input.view !== null && input.view !== false;
        return {
            ok: three || (width !== null && height !== null && width > 0 && height > 0),
            three: three,
            view: three ? input.view : null,
            rotate: three && !!input.rotate,
            views: three && input.views ? input.views : null,
            hidden: input.hidden === "dash" ? "dash" : input.hidden === "none" ? "none" : "",
            // Masse und Texte hinter einem Koerper: blass (faint), wie die anderen (show) oder weg (hide)
            behind: input.behind === "show" || input.behind === "hide" ? input.behind : "faint",
            shadow: three && !!input.shadow,
            // Knopf "Vollbild" bei drehbaren oder umschaltbaren Ansichten (fullscreen: false schaltet ihn ab)
            fullscreen: three && input.fullscreen !== false && (!!input.rotate || !!input.views),
            // Zoom bei drehbaren oder umschaltbaren Ansichten (zoom: false schaltet ihn ab)
            zoom: three && input.zoom !== false && (!!input.rotate || !!input.views),
            width: three ? 1 : width,
            height: three ? 1 : height,
            x: finite(input.x) || 0,
            y: finite(input.y) || 0,
            maxWidth: clamp(input.maxWidth, 80, 2400, 640),
            maxHeight: clamp(input.maxHeight, 40, 2400, 420),
            unit: clamp(input.unit, 4, 400, 0),
            shrinkText: !!input.shrinkText,
            yUp: !three && !!input.yUp,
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
                st = { plot: place.plot, holder: place.holder, items: [], notes: [], width: 0, raf: 0, seen: false, svg: null, tools: null, saveButton: null, flat: null, frame: null, keep: false, family: "sans-serif" };
                byPlot.set(place.plot, st);
                states.push(st);
                if (observer) observer.observe(place.plot);
            }
            st.opts = options(input, st.holder);
            st.ok = st.opts.ok;
            if (!st.opts.zoom) st.zoom = null; // sonst bleibt der Ausschnitt nach einem neuen Rechenlauf
            st.items = [];
            st.notes = [];
            st.frame = null;
            if (st.opts.save && !st.saveButton && toolbar(st)) {
                var button = doc.createElement("button");
                button.type = "button";
                button.className = "djs-draw__save";
                button.textContent = LABEL_SAVE;
                button.addEventListener("click", function () {
                    save(st);
                });
                st.tools.appendChild(button);
                st.saveButton = button;
            } else if (!st.opts.save && st.saveButton) {
                st.saveButton.remove();
                st.saveButton = null;
                trimTools(st);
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
        command("dim", 4, true);
        // Koerper im Raum (nur mit view, gezeichnet von djs-draw-3d.js)
        command("box", 6);
        command("cylinder", 5);
        command("sphere", 4);
        command("line3", 6);
        command("text3", 3, true);
        d.prism = function (points, opts) {
            return points_(points, opts, "prism");
        };
        d.face = function (points, opts) {
            try {
                if (!st.ok || !Array.isArray(points) || points.length < 3 || points.length > 2000) return d;
                var nums = [];
                for (var i = 0; i < points.length; i++) {
                    for (var k = 0; k < 3; k++) {
                        var value = finite(points[i] && points[i][k]);
                        if (value === null) return d;
                        nums.push(value);
                    }
                }
                push("face", nums, opts);
            } catch (e) {
                /* s. o. */
            }
            return d;
        };
        /** d.mesh(points, faces, opts): Netz aus Ecken [[x, y, z], ...] und Flaechen [[0, 1, 2], ...]
         *  (Dreiecke oder Vielecke, Nummern der Ecken) - ein Koerper statt vieler face() (STL).
         *  Gespeichert als [Eckenzahl, x, y, z, ..., Flaechenzahl, n, i1..in, ...]. */
        d.mesh = function (points, faces, opts) {
            try {
                if (!st.ok || !Array.isArray(points) || !Array.isArray(faces) || points.length < 3 || points.length > 30000 || !faces.length || faces.length > 30000) return d;
                var nums = [points.length];
                for (var i = 0; i < points.length; i++) {
                    for (var k = 0; k < 3; k++) {
                        var value = finite(points[i] && points[i][k]);
                        if (value === null) return d;
                        nums.push(value);
                    }
                }
                nums.push(faces.length);
                for (var f = 0; f < faces.length; f++) {
                    var face = faces[f];
                    if (!Array.isArray(face) || face.length < 3 || face.length > 64) return d;
                    nums.push(face.length);
                    for (var j = 0; j < face.length; j++) {
                        var at = finite(face[j]);
                        if (at === null || at < 0 || at >= points.length || at % 1) return d;
                        nums.push(at);
                    }
                }
                push("mesh", nums, opts);
            } catch (e) {
                /* s. o. */
            }
            return d;
        };
        /** d.dim3([x, y, z], [x, y, z], "Text", opts) oder d.dim3(x1, y1, z1, x2, y2, z2, "Text", opts) */
        d.dim3 = function (a, b) {
            try {
                if (!st.ok) return d;
                var flatArgs = Array.isArray(a) && Array.isArray(b) ? a.slice(0, 3).concat(b.slice(0, 3), [].slice.call(arguments, 2)) : [].slice.call(arguments);
                var nums = [];
                for (var i = 0; i < 6; i++) {
                    var value = finite(flatArgs[i]);
                    if (value === null) return d;
                    nums.push(value);
                }
                push("dim3", nums, flatArgs[7], String(flatArgs[6] == null ? "" : flatArgs[6]).slice(0, 200));
            } catch (e) {
                /* s. o. */
            }
            return d;
        };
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
            st.frame = null;
            d.full = false;
            schedule(st);
            return d;
        };
        /** sofort zeichnen (sonst im naechsten Bild) */
        d.render = function () {
            try {
                unschedule(st);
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
        // 3D: laufende Uebergaenge ans Ziel, Vollbild zurueck an seinen Platz - gedruckt wird die Seite
        if (three && typeof three.settle === "function") {
            try {
                three.settle();
            } catch (e) {
                /* dann eben, wie es gerade steht */
            }
        }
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
        /** Anmeldung des Zusatzes fuer Koerper im Raum (djs-draw-3d.js) */
        _three: function (module) {
            if (three || !module || typeof module.lower !== "function") return;
            three = module;
            redrawAll(false);
        },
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

/*
 * Bestehende SVG-Zeichnungen der Rechner uebernehmen. Benutzt nur die oeffentliche Schnittstelle
 * (djsDraw.create und die Zeichenbefehle).
 *
 *   djsDraw.adopt(svg, { maxWidth, maxHeight, title })
 *       Liest ein fertiges <svg> (rect, line, circle, ellipse, polygon, polyline, path, text, g mit
 *       translate) und zeichnet es in einer Zeichenflaeche neu. Die viewBox wird zum Motiv, die
 *       Schrift bekommt die feste Groesse der Zeichenflaeche. Rueckgabe: die Zeichenflaeche oder
 *       false - dann bleibt das alte <svg> unveraendert stehen (unbekanntes Element, Pfad aus
 *       mehreren Teilen, andere Drehung/Skalierung als translate).
 *
 *   Automatik: Jedes <svg> in .djs-sb__out, das nicht schon in einer Zeichenflaeche steckt, wird
 *   uebernommen - auch nach jedem neuen Rechenlauf. Abschalten:
 *       fuer die Seite   window.djsDrawAuto = false;
 *       fuer ein Bild    <svg data-djs-adopt="off">
 *
 * Nicht uebernommen wird ausserdem ein Bild mit eigenen Farben (alles ausser Textfarbe, Farben
 * des Themes und Weiss): dort traegt die Farbe Bedeutung, etwa die Ringe eines Widerstands.
 *
 * Geladen wird djs-draw.js dafuer auch auf Seiten, deren Inhalt "createElementNS" enthaelt
 * (includes/draw.php).
 */
(function () {
    "use strict";
    if (!window.djsDraw || window.djsDraw.adopt) return;

    function adopt(svg, opts) {
        opts = opts || {};
        if (!svg || !svg.parentNode) return false;
        var vb = (svg.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number);
        if (vb.length !== 4 || !(vb[2] > 0) || !(vb[3] > 0)) return false;
        // Hoechstbreite des alten Bildes in Pixeln (im Inhalt steht sie oft in rem)
        var own = svg.style.maxWidth ? parseFloat(getComputedStyle(svg).maxWidth) : 0;
        var maxW = own || opts.maxWidth || Math.round(vb[2] * 1.25);
        if (maxW < 160) maxW = 160;
        var maxH = opts.maxHeight || 352;
        // geschaetzter Massstab: Linienstaerken stehen im alten Bild in viewBox-Einheiten
        var est = Math.min(maxW / vb[2], maxH / vb[3]);
        var cmds = [], ok = true, fonts = [];

        function attr(e, n) {
            var v = e.getAttribute(n);
            if (v === null || v === "") v = e.style ? e.style.getPropertyValue(n) : "";
            return v === "" ? null : v;
        }
        function num(e, n) { var v = parseFloat(e.getAttribute(n)); return isNaN(v) ? 0 : v; }
        // Farben des alten Bildes -> Namen der Zeichenflaeche. Verglichen wird, was der Browser
        // aus der Angabe macht (currentColor, var(), rgb()). Eine Farbe, die keiner Themefarbe
        // entspricht, traegt Bedeutung (Farbringe eines Widerstands): dann wird nicht uebernommen.
        var probe = svg.ownerDocument.createElement("span");
        probe.style.display = "none";
        svg.parentNode.insertBefore(probe, svg);
        var seen = {};
        function rgb(v) {
            if (seen[v] === undefined) {
                probe.style.color = "";
                probe.style.color = v;
                var m = probe.style.color ? /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(getComputedStyle(probe).color) : null;
                seen[v] = m ? [Math.round(m[1]), Math.round(m[2]), Math.round(m[3])].join(",") : "";
            }
            return seen[v];
        }
        var THEME = [
            ["primary", rgb("var(--color-primary, #ff8a00)")],
            ["ink", rgb("currentColor")],
            ["surface", rgb("var(--color-base-100, Canvas)")],
            ["secondary", rgb("var(--color-secondary, #f47230)")],
            ["ink", "255,255,255"], // Weiss mit Deckkraft: Aufhellung in der Textfarbe
        ];
        function col(v, dflt) {
            if (v === null || v === undefined) return dflt;
            v = String(v).trim();
            if (v === "none" || v === "transparent") return "none";
            var value = rgb(v);
            for (var i = 0; value && i < THEME.length; i++) {
                if (THEME[i][1] === value) return THEME[i][0];
            }
            ok = false;
            return "ink";
        }
        function lvl(v) { v = parseFloat(v); if (isNaN(v)) return 4; return v <= 0.18 ? 1 : v <= 0.35 ? 2 : v <= 0.7 ? 3 : 4; }
        // Deckkraft, die in der Farbe selbst steckt: rgba(255,255,255,.08), rgb(0 0 0 / 20%), #rrggbbaa
        function alpha(v) {
            v = String(v || "");
            var m = /^(?:rgba|hsla)\(.*,\s*([\d.]+%?)\s*\)$/i.exec(v) || /\/\s*([\d.]+%?)\s*\)$/.exec(v);
            if (m) return /%$/.test(m[1]) ? parseFloat(m[1]) / 100 : parseFloat(m[1]);
            m = /^#(?:[0-9a-f]{3}([0-9a-f])|[0-9a-f]{6}([0-9a-f]{2}))$/i.exec(v);
            if (m) return parseInt(m[1] ? m[1] + m[1] : m[2], 16) / 255;
            return 1;
        }
        function look(e, shape) {
            var o = {}, f = col(attr(e, "fill"), shape ? "ink" : "none"), s = col(attr(e, "stroke"), "none");
            o.fill = f;
            if (f !== "none") {
                var fo = attr(e, "fill-opacity"), op = attr(e, "opacity");
                o.level = lvl((fo !== null ? parseFloat(fo) : (op !== null ? parseFloat(op) : 1)) * alpha(attr(e, "fill")));
            }
            o.stroke = s;
            if (s !== "none") {
                var w = parseFloat(attr(e, "stroke-width"));
                o.width = Math.max(0.6, Math.min(6, (isNaN(w) ? 1 : w) * est));
                var so = parseFloat(attr(e, "stroke-opacity"));
                if (isNaN(so)) so = 1;
                if (s === "ink" && so * alpha(attr(e, "stroke")) < 0.7) o.stroke = "muted";
                var da = attr(e, "stroke-dasharray");
                if (da && da !== "none") o.dash = true;
            }
            return o;
        }
        function pts(str, tx, ty) {
            var n = (str || "").trim().split(/[\s,]+/).map(Number), out = [];
            for (var i = 0; i + 1 < n.length; i += 2) out.push([n[i] + tx, n[i + 1] + ty]);
            return out;
        }
        // SVG fuellt auch einen offenen Linienzug (die Flaeche wird gedanklich geschlossen): hier
        // als geschlossene Flaeche ohne Rand plus offener Linienzug
        function filled(list, o, closed) {
            if (closed || o.fill === "none") {
                o.closed = closed;
                cmds.push(["poly", list, o]);
                return;
            }
            cmds.push(["poly", list, { closed: true, fill: o.fill, level: o.level, stroke: "none" }]);
            if (o.stroke !== "none") cmds.push(["poly", list, { closed: false, stroke: o.stroke, width: o.width, dash: o.dash }]);
        }
        function walk(node, tx, ty) {
            for (var i = 0; i < node.children.length && ok; i++) {
                var e = node.children[i], tag = e.tagName.toLowerCase(), tr = e.getAttribute("transform") || "";
                if (tag === "title" || tag === "desc") continue;
                if (tag === "g") {
                    var m = /^\s*translate\(\s*([-\d.eE]+)[\s,]*([-\d.eE]+)?\s*\)\s*$/.exec(tr);
                    if (tr && !m) { ok = false; break; }
                    walk(e, tx + (m ? +m[1] : 0), ty + (m && m[2] ? +m[2] : 0));
                    continue;
                }
                if (tag === "text") {
                    var r = /^\s*rotate\(\s*([-\d.eE]+)/.exec(tr);
                    if (tr && !r) { ok = false; break; }
                    var fs = parseFloat(attr(e, "font-size")) || 13;
                    fonts.push(fs);
                    cmds.push(["text", num(e, "x") + tx, num(e, "y") + ty, e.textContent, {
                        anchor: attr(e, "text-anchor") || "start",
                        valign: "bottom",
                        rotate: r ? -parseFloat(r[1]) : 0,
                        fill: col(attr(e, "fill"), "ink"),
                        bold: /bold|[6-9]00/.test(attr(e, "font-weight") || ""),
                        _fs: fs
                    }]);
                    continue;
                }
                if (tr) { ok = false; break; }
                if (tag === "rect") {
                    var ro = look(e, true);
                    if (num(e, "rx") > 0) ro.rx = Math.min(40, num(e, "rx") * est);
                    cmds.push(["rect", num(e, "x") + tx, num(e, "y") + ty, num(e, "width"), num(e, "height"), ro]);
                } else if (tag === "line") {
                    cmds.push(["line", num(e, "x1") + tx, num(e, "y1") + ty, num(e, "x2") + tx, num(e, "y2") + ty, look(e, false)]);
                } else if (tag === "circle") {
                    cmds.push(["circle", num(e, "cx") + tx, num(e, "cy") + ty, num(e, "r"), look(e, true)]);
                } else if (tag === "polygon" || tag === "polyline") {
                    filled(pts(e.getAttribute("points"), tx, ty), look(e, true), tag === "polygon");
                } else if (tag === "path" || tag === "ellipse") {
                    // Boegen und Kurven: als Linienzug mit 64 Stuetzstellen
                    var len = 0;
                    try { len = e.getTotalLength(); } catch (err) { len = 0; }
                    var dd = e.getAttribute("d") || "";
                    if (!(len > 0) || (tag === "path" && (dd.match(/[Mm]/g) || []).length !== 1)) { ok = false; break; }
                    var list = [], steps = 64;
                    for (var k = 0; k <= steps; k++) {
                        var p = e.getPointAtLength(len * k / steps);
                        list.push([p.x + tx, p.y + ty]);
                    }
                    filled(list, look(e, true), tag === "ellipse" || /[Zz]\s*$/.test(dd));
                } else {
                    ok = false;
                }
            }
        }

        walk(svg, 0, 0);
        probe.remove();
        if (!ok || !cmds.length) return false;

        var big = Math.max.apply(null, fonts.concat([0]));
        var wrap = svg.ownerDocument.createElement("div");
        svg.parentNode.insertBefore(wrap, svg);
        var d = window.djsDraw.create(wrap, {
            x: vb[0], y: vb[1], width: vb[2], height: vb[3],
            maxWidth: maxW, maxHeight: maxH,
            // alte Zeichnungen sind fuer mitschrumpfende Schrift angelegt: auf schmalen Flaechen
            // stiessen die Beschriftungen sonst aneinander
            shrinkText: opts.shrinkText !== false,
            title: svg.getAttribute("aria-label") || opts.title || ""
        });
        cmds.forEach(function (c) {
            var o = c[c.length - 1];
            if (c[0] === "text") { o.size = o._fs < big * 0.8 ? "s" : "m"; delete o._fs; }
            d[c[0]].apply(d, c.slice(1));
        });
        svg.parentNode.removeChild(svg);
        return d;
    }

    window.djsDraw.adopt = adopt;

    // Automatik: alte Zeichnungen in den Ergebniskarten uebernehmen, auch nach jedem Rechenlauf
    function scan() {
        [].slice.call(document.querySelectorAll(".djs-sb__out svg")).forEach(function (s) {
            if (s._djsTried || s.closest(".djs-draw") || s.getAttribute("data-djs-adopt") === "off") return;
            s._djsTried = true;
            try { adopt(s); } catch (e) { /* altes Bild bleibt stehen */ }
        });
    }
    var pending = false;
    function later() {
        if (pending) return;
        pending = true;
        Promise.resolve().then(function () {
            pending = false;
            if (window.djsDrawAuto !== false) scan();
        });
    }
    if (window.MutationObserver) {
        new MutationObserver(later).observe(document.documentElement, { childList: true, subtree: true });
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", later);
    else later();
})();

/*
 * Umschalter: mehrere Darstellungen am selben Platz, eine ist zu sehen - etwa die flache Skizze
 * und der Koerper im Raum. Ohne eigenes Skript, nur ueber Attribute:
 *
 *   <div data-djs-switch="treppe">
 *     <div data-djs-switch-label="2D"> ... Skizze ... </div>
 *     <div data-djs-switch-label="3D"> ... Zeichenflaeche mit view ... </div>
 *   </div>
 *
 * Ueber den Darstellungen erscheinen Knoepfe mit den Beschriftungen. Zu sehen ist zuerst die
 * Darstellung mit data-djs-switch-active, sonst die erste. Der Wert von data-djs-switch ist ein
 * Name: Die Wahl gilt fuer alle Umschalter dieses Namens auf der Seite und bleibt bestehen, wenn
 * der Rechner seine Ausgabe neu aufbaut (bis zum Verlassen der Seite). Mit nur einer Darstellung
 * gibt es keine Knoepfe. Gedruckt wird die sichtbare Darstellung.
 *
 * Neue Umschalter werden von selbst gefunden; djsDraw.switchViews(element) baut einen sofort.
 */
(function () {
    "use strict";
    if (!window.djsDraw || window.djsDraw.switchViews) return;

    var doc = document;
    var german = /^de/i.test(doc.documentElement.lang || "");
    var chosen = {}; // Name -> gewaehlte Beschriftung

    function panelsOf(box) {
        return [].filter.call(box.children, function (child) {
            return child.hasAttribute("data-djs-switch-label");
        });
    }

    function show(box, label) {
        var bar = box._djsSwitchBar;
        panelsOf(box).forEach(function (panel) {
            panel.hidden = panel.getAttribute("data-djs-switch-label") !== label;
        });
        if (bar) {
            [].forEach.call(bar.children, function (button) {
                button.setAttribute("aria-pressed", button.textContent === label ? "true" : "false");
            });
        }
    }

    function build(box) {
        if (!box || !box.hasAttribute || !box.hasAttribute("data-djs-switch")) return;
        var panels = panelsOf(box);
        var labels = panels.map(function (panel) {
            return panel.getAttribute("data-djs-switch-label");
        });
        var name = box.getAttribute("data-djs-switch") || "";
        var want = name && chosen[name] !== undefined && labels.indexOf(chosen[name]) >= 0 ? chosen[name] : null;
        var sign = labels.join("\n");
        if (box._djsSwitchSign === sign && (!box._djsSwitchBar || box._djsSwitchBar.parentNode === box)) {
            // schon gebaut: nur eine Wahl nachziehen, die an einem anderen Umschalter fiel
            if (want && box._djsSwitchShown !== want) {
                box._djsSwitchShown = want;
                show(box, want);
            }
            return;
        }
        if (box._djsSwitchBar) box._djsSwitchBar.remove();
        box._djsSwitchBar = null;
        box._djsSwitchSign = sign;
        if (panels.length < 2) {
            panels.forEach(function (panel) {
                panel.hidden = false;
            });
            return;
        }
        var bar = doc.createElement("div");
        bar.className = "djs-switch";
        bar.setAttribute("role", "group");
        bar.setAttribute("aria-label", german ? "Darstellung" : "View");
        labels.forEach(function (label) {
            var button = doc.createElement("button");
            button.type = "button";
            button.className = "djs-draw__view";
            button.textContent = label;
            button.addEventListener("click", function () {
                if (name) chosen[name] = label;
                box._djsSwitchShown = label;
                show(box, label);
                if (name) scan(); // die anderen Umschalter dieses Namens folgen
            });
            bar.appendChild(button);
        });
        box.insertBefore(bar, box.firstChild);
        box._djsSwitchBar = bar;
        var first = want;
        if (!first) {
            panels.forEach(function (panel) {
                if (!first && panel.hasAttribute("data-djs-switch-active")) first = panel.getAttribute("data-djs-switch-label");
            });
        }
        box._djsSwitchShown = first || labels[0];
        show(box, box._djsSwitchShown);
    }

    function scan() {
        [].forEach.call(doc.querySelectorAll("[data-djs-switch]"), function (box) {
            try {
                build(box);
            } catch (e) {
                /* ohne Umschalter bleiben alle Darstellungen stehen */
            }
        });
    }

    window.djsDraw.switchViews = function (box) {
        if (box) build(box);
        else scan();
    };

    var pending = false;
    function later() {
        if (pending) return;
        pending = true;
        Promise.resolve().then(function () {
            pending = false;
            scan();
        });
    }
    if (window.MutationObserver) {
        new MutationObserver(later).observe(doc.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-djs-switch", "data-djs-switch-label"] });
    }
    if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", later);
    else later();
})();
