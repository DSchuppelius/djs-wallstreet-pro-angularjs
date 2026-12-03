/*
 * Created on   : Thu Dec 03 2026
 * Author       : Daniel Jörg Schuppelius
 * Author Uri   : https://schuppelius.org
 * Filename     : djs-draw-3d.js
 * License      : GNU General Public License v3 or later
 * License Uri  : http://www.gnu.org/licenses/gpl.html
 *
 * Koerper im Raum fuer die Zeichenflaeche (djs-draw.js). Kein eigenes Zeichenbrett: die Koerper
 * werden fuer die Blickrichtung in flache Befehle (Vieleck, Linie, Text, Masslinie) uebersetzt,
 * die Zeichenflaeche zeichnet sie wie jede Skizze - mit festen Schriftgroessen, den Farben des
 * Themes, hell/dunkel, Druck und "Als Bild speichern".
 *
 *   var d = djsDraw.create(ziel, { view: "iso", rotate: true, maxWidth: 420, maxHeight: 320 });
 *   d.box(x, y, z, breite, tiefe, hoehe, { fill: "primary" });
 *   d.cylinder(x, y, z, r, hoehe, { axis: "z", r2: r });    // x, y, z = Mitte der Grundflaeche
 *       r2 = Halbmesser am anderen Ende (Kegelstumpf, 0 = Kegel), segments: 8-64 (sonst 32)
 *       to: [x, y, z] - statt axis und hoehe: schraeg bis zu diesem Punkt (Handlauf, Strebe)
 *   d.sphere(x, y, z, r, { fill: "secondary" });            // x, y, z = Mittelpunkt
 *   d.prism([[a, b], ...], { plane: "xz", from: 0, depth: 8 });
 *       Umriss in einer Ebene ("xy" Grundriss, "xz" Ansicht von vorn, "yz" Ansicht von der
 *       Seite), ausgezogen entlang der dritten Achse von from ueber depth (Dach, Profil, L-Form)
 *   d.face([[x, y, z], ...], { fill: "secondary" });        // freie ebene Flaeche, beidseitig
 *   d.line3(x1, y1, z1, x2, y2, z2, { dash: true });
 *   d.text3(x, y, z, "Text", { anchor: "middle" });
 *   d.dim3([x1, y1, z1], [x2, y2, z2], "6,00 m", { dir: "-y", offset: 0 });
 *       dir: wohin die Masslinie herausgerueckt wird - "x", "-x", "y", "-y", "z", "-z" oder
 *       [dx, dy, dz]; ohne Angabe von der Mitte der Zeichnung weg
 *
 * Achsen: x nach rechts, y nach hinten, z nach oben (Grundriss x/y plus Hoehe z). Die flachen
 * Befehle rect, line, poly und text liegen in 3D auf dem Boden (z = 0).
 *
 * Blick (view): "iso" (45° gedreht, 35° von oben), "dimetric", "front", "back", "side" (von
 * rechts), "left", "top" oder { yaw: 30, pitch: 20 } in Grad - yaw dreht um die Hochachse (0 =
 * von vorn, 90 = von rechts), pitch ist die Hoehe des Blicks (0 = waagerecht, 90 = von oben).
 * Gezeichnet wird parallel (ohne Fluchtpunkt): Laengen bleiben vergleichbar.
 *
 * views: true - unter der Zeichnung stehen Knoepfe zum Wechsel der Ansicht: "3D" (die Ansicht
 * aus view) und flach von vorn, von der Seite und von oben - dasselbe Modell, nur der Blick
 * wechselt. Eigene Auswahl als Liste: views: ["3d", "front", "top"] (Namen wie bei view). Geht
 * mit und ohne rotate; die gewaehlte Ansicht bleibt nach einem neuen Rechenlauf stehen.
 *
 * rotate: true - die Ansicht laesst sich drehen: ziehen mit der Maus (auf dem Handy waagerecht
 * wischen), Pfeiltasten, Pos1 oder Doppelklick setzt zurueck. Massstab und Rahmen bleiben beim
 * Drehen stehen. Gedruckt und gespeichert wird die eingestellte Ansicht.
 *
 * Optionen der Koerper: fill (Farbname, "none" = nur Kanten), level 1-4 (wie kraeftig die Farbe
 * ist - die Flaechen sind immer deckend und je nach Lage abgetoent), glass: true (durchsichtig),
 * stroke (Farbe der Kanten), width, edges: false (ohne Kanten), hidden: "dash" (verdeckte Kanten
 * gestrichelt; auch als Option von create fuer alle Koerper, "none" schaltet sie ab), order
 * (Zahl: hoehere Werte werden spaeter, also weiter vorn gezeichnet).
 *
 * Verdeckung: Rueckseiten entfallen, die Koerper werden von hinten nach vorn gezeichnet. Die
 * Reihenfolge stimmt fuer Koerper, die sich nicht durchdringen; wo sie nicht eindeutig ist
 * (verschraenkte oder ineinander gesteckte Koerper), hilft order. Ein Profil mit einspringenden
 * Ecken (gezackte Treppenwange, L-Form) wird dafuer von selbst in einfache Teile zerlegt.
 */
(function () {
    "use strict";

    var host = window.djsDraw;
    if (!host || typeof host._three !== "function" || host._threeLoaded) return;
    host._threeLoaded = true;

    var doc = document;
    var VIEWS = { iso: [45, 35.264], dimetric: [20.7, 19.47], front: [0, 0], back: [180, 0], side: [90, 0], right: [90, 0], left: [-90, 0], top: [0, 90] };
    var TONE = { 1: 0.14, 2: 0.3, 3: 0.55, 4: 1 }; // Anteil der Farbe an der deckenden Flaeche
    var SOFT = Math.cos((28 * Math.PI) / 180); // flachere Kanten gelten als Rundung
    var LIGHT = [-0.37, 0.66, 0.65]; // Licht von links oben vorn (rechts, oben, zum Betrachter)
    var STEP = 0.4; // Grad je Pixel beim Ziehen

    /* ---- Rechnen --------------------------------------------------------------- */
    function dot(a, b) {
        return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    }

    function num(value, fallback) {
        if (typeof value === "string" && value.trim() !== "") value = Number(value);
        return typeof value === "number" && isFinite(value) ? value : fallback;
    }

    function cross(a, b) {
        return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    }

    function mix(a, b, t) {
        return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    }

    /** Flaechennormale (Newell) - auch fuer nicht gewoelbte Vielecke */
    function normal(points) {
        var n = [0, 0, 0];
        for (var i = 0; i < points.length; i++) {
            var p = points[i];
            var q = points[(i + 1) % points.length];
            n[0] += (p[1] - q[1]) * (p[2] + q[2]);
            n[1] += (p[2] - q[2]) * (p[0] + q[0]);
            n[2] += (p[0] - q[0]) * (p[1] + q[1]);
        }
        var length = Math.sqrt(dot(n, n));
        return length > 1e-12 ? [n[0] / length, n[1] / length, n[2] / length] : null;
    }

    /* ---- Farben: jede Schreibweise ueber ein Pixel in [r, g, b] ------------------- */
    var pixel = null;
    var parsed = {};
    function rgb(color) {
        if (parsed[color]) return parsed[color];
        try {
            if (!pixel) {
                var canvas = doc.createElement("canvas");
                canvas.width = canvas.height = 1;
                pixel = canvas.getContext("2d", { willReadFrequently: true });
            }
            pixel.clearRect(0, 0, 1, 1);
            pixel.fillStyle = "#808080";
            pixel.fillStyle = color;
            pixel.fillRect(0, 0, 1, 1);
            var data = pixel.getImageData(0, 0, 1, 1).data;
            // durchscheinende Farbe: so, wie sie auf Weiss bzw. Schwarz stuende, ist nicht gemeint -
            // der reine Farbwert genuegt
            parsed[color] = data[3] ? [data[0], data[1], data[2]].map(function (v) { return Math.min(255, (v * 255) / data[3]); }) : [128, 128, 128];
        } catch (e) {
            parsed[color] = [128, 128, 128];
        }
        return parsed[color];
    }

    /* ---- Koerper bauen (unabhaengig vom Blick, einmal je Befehlsliste) -------------- */
    /** Koerper aus Ecken und Flaechen. faces: Listen von Ecken-Nummern; outward: Flaechen sind
     *  schon nach aussen gerichtet (sonst wird an der Mitte ausgerichtet - gewoelbte Koerper). */
    function solid(points, faces, o, outward) {
        // gleiche Ecken zusammenlegen (Kegelspitze)
        var index = {};
        var verts = [];
        var map = points.map(function (p) {
            var key = p[0].toPrecision(12) + "|" + p[1].toPrecision(12) + "|" + p[2].toPrecision(12);
            if (index[key] === undefined) {
                index[key] = verts.length;
                verts.push(p);
            }
            return index[key];
        });
        var c = [0, 0, 0];
        verts.forEach(function (p) {
            c[0] += p[0] / verts.length;
            c[1] += p[1] / verts.length;
            c[2] += p[2] / verts.length;
        });
        var out = [];
        faces.forEach(function (face) {
            var idx = [];
            face.forEach(function (i) {
                var v = map[i];
                if (idx.length && idx[idx.length - 1] === v) return;
                idx.push(v);
            });
            if (idx.length > 1 && idx[0] === idx[idx.length - 1]) idx.pop();
            if (idx.length < 3) return;
            var n = normal(idx.map(function (i) { return verts[i]; }));
            if (!n) return;
            if (!outward && dot(n, verts[idx[0]]) - dot(n, c) < 0) {
                idx.reverse();
                n = [-n[0], -n[1], -n[2]];
            }
            var m = [0, 0, 0];
            idx.forEach(function (i) {
                m[0] += verts[i][0] / idx.length;
                m[1] += verts[i][1] / idx.length;
                m[2] += verts[i][2] / idx.length;
            });
            out.push({ idx: idx, n: n, d: dot(n, verts[idx[0]]), m: m, last: !!face.last, tag: face.tag });
        });
        if (!out.length) return null;
        // Kanten mit ihren Flaechen
        var edges = {};
        out.forEach(function (face, f) {
            face.idx.forEach(function (a, i) {
                var b = face.idx[(i + 1) % face.idx.length];
                var key = a < b ? a + "-" + b : b + "-" + a;
                if (!edges[key]) edges[key] = { a: a, b: b, f: [] };
                edges[key].f.push(f);
            });
        });
        var list = Object.keys(edges).map(function (key) {
            var e = edges[key];
            e.soft = e.f.length === 2 && dot(out[e.f[0]].n, out[e.f[1]].n) > SOFT;
            return e;
        });
        var byTag = {};
        out.forEach(function (face, f) {
            if (face.tag !== undefined) byTag[face.tag] = f;
        });
        return finish({ kind: "solid", verts: verts, faces: out, edges: list, edgeAt: edges, byTag: byTag, map: map, o: o }, true);
    }

    /** Huelle, Mitte und die Ebenen, hinter denen der ganze Koerper liegt (zum Sortieren) */
    function finish(unit, closed) {
        var min = [Infinity, Infinity, Infinity];
        var max = [-Infinity, -Infinity, -Infinity];
        var c = [0, 0, 0];
        unit.verts.forEach(function (p) {
            for (var k = 0; k < 3; k++) {
                if (p[k] < min[k]) min[k] = p[k];
                if (p[k] > max[k]) max[k] = p[k];
                c[k] += p[k] / unit.verts.length;
            }
        });
        unit.min = min;
        unit.max = max;
        unit.c = c;
        var size = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2], 1e-9);
        unit.tol = size * 1e-7;
        unit.planes = [];
        (unit.faces || []).forEach(function (face) {
            var behind = true;
            var before = true;
            for (var i = 0; i < unit.verts.length; i++) {
                var s = dot(face.n, unit.verts[i]) - face.d;
                if (s > unit.tol) behind = false;
                if (s < -unit.tol) before = false;
            }
            if (behind) unit.planes.push({ n: face.n, d: face.d });
            // eine einzelne Flaeche trennt nach beiden Seiten
            if (!closed && before) unit.planes.push({ n: [-face.n[0], -face.n[1], -face.n[2]], d: -face.d });
        });
        var order = num(unit.o && unit.o.order, 0);
        unit.order = order;
        return unit;
    }

    function flatFace(points, o) {
        var n = normal(points);
        if (!n) return null;
        var idx = points.map(function (p, i) { return i; });
        return finish({ kind: "face", verts: points, faces: [{ idx: idx, n: n, d: dot(n, points[0]) }], o: o }, false);
    }

    function path(points, o, closed) {
        return finish({ kind: "line", verts: points, o: o, closed: !!closed }, false);
    }

    /** Vieleck in Dreiecke (Ohren abschneiden). null, wenn es keine einspringende Ecke hat oder
     *  sich nicht sauber zerlegen laesst (sich kreuzender Umriss). sign: Umlaufsinn. */
    function ears(outline, sign) {
        var count = outline.length;
        function turn(a, b, c) {
            return ((outline[b][0] - outline[a][0]) * (outline[c][1] - outline[a][1]) - (outline[b][1] - outline[a][1]) * (outline[c][0] - outline[a][0])) * sign;
        }
        var reflex = false;
        var scale = 0;
        outline.forEach(function (p, i) {
            var q = outline[(i + 1) % count];
            scale = Math.max(scale, Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1]));
        });
        var tiny = scale * scale * 1e-9;
        for (var i = 0; i < count; i++) {
            if (turn((i + count - 1) % count, i, (i + 1) % count) < -tiny) reflex = true;
        }
        if (!reflex) return null;
        var left = outline.map(function (p, k) { return k; });
        var out = [];
        var guard = count * count;
        while (left.length > 3 && guard-- > 0) {
            var cut = -1;
            // 1. Ohr ohne Ecke innen oder auf dem Rand (gleiche Stufen: die inneren Ecken liegen auf
            //    einer Linie), 2. nur innen frei, 3. Ecke auf einer Geraden entfernen. In dieser
            //    Reihenfolge, damit jede Umrisskante in einem Dreieck bleibt - sonst fehlt ihre Seite.
            for (var pass = 0; pass < 3 && cut < 0; pass++) {
                var limit = pass ? tiny : -tiny;
                for (var k = 0; k < left.length && cut < 0; k++) {
                    var a = left[(k + left.length - 1) % left.length], b = left[k], c = left[(k + 1) % left.length];
                    var bend = turn(a, b, c);
                    if (pass < 2 ? bend <= tiny : bend < -tiny) continue; // einspringend oder gerade: kein Ohr
                    var free = true;
                    for (var m = 0; m < left.length && free; m++) {
                        var p = left[m];
                        if (p === a || p === b || p === c) continue;
                        if (turn(a, b, p) > limit && turn(b, c, p) > limit && turn(c, a, p) > limit) free = false;
                    }
                    if (!free) continue;
                    if (bend > tiny) out.push([a, b, c]);
                    cut = k;
                }
            }
            if (cut < 0) return null;
            left.splice(cut, 1);
        }
        if (left.length === 3 && turn(left[0], left[1], left[2]) > tiny) out.push([left[0], left[1], left[2]]);
        return out.length ? out : null;
    }

    var PLANES = {
        xy: function (a, b, t) { return [a, b, t]; },
        xz: function (a, b, t) { return [a, t, b]; },
        yz: function (a, b, t) { return [t, a, b]; },
    };
    var AXES = { x: 0, y: 1, z: 2 };

    var BUILD = {
        box: function (n, o) {
            var x0 = Math.min(n[0], n[0] + n[3]), x1 = Math.max(n[0], n[0] + n[3]);
            var y0 = Math.min(n[1], n[1] + n[4]), y1 = Math.max(n[1], n[1] + n[4]);
            var z0 = Math.min(n[2], n[2] + n[5]), z1 = Math.max(n[2], n[2] + n[5]);
            if (x1 - x0 <= 0 || y1 - y0 <= 0 || z1 - z0 <= 0) {
                // ohne Dicke: eine Platte als einzelne Flaeche
                if ((x1 - x0 <= 0) + (y1 - y0 <= 0) + (z1 - z0 <= 0) > 1) return null;
                if (x1 - x0 <= 0) return flatFace([[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]], o);
                if (y1 - y0 <= 0) return flatFace([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], o);
                return flatFace([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], o);
            }
            var v = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
            return solid(v, [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], o);
        },
        cylinder: function (n, o) {
            var r1 = Math.abs(n[3]);
            var r2 = Math.abs(num(o.r2, r1));
            var h = n[4];
            // Achse w (Laenge h) und zwei Richtungen quer dazu
            var w = [0, 0, 0];
            w[AXES[o.axis] === undefined ? 2 : AXES[o.axis]] = 1;
            if (Array.isArray(o.to) && o.to.length === 3) {
                var t = [num(o.to[0], NaN) - n[0], num(o.to[1], NaN) - n[1], num(o.to[2], NaN) - n[2]];
                h = Math.sqrt(dot(t, t));
                if (!(h > 0)) return null;
                w = [t[0] / h, t[1] / h, t[2] / h];
            }
            if (!h || (r1 <= 0 && r2 <= 0)) return null;
            var least = Math.abs(w[0]) <= Math.abs(w[1]) && Math.abs(w[0]) <= Math.abs(w[2]) ? 0 : Math.abs(w[1]) <= Math.abs(w[2]) ? 1 : 2;
            var helper = [0, 0, 0];
            helper[least] = 1;
            var a = cross(w, helper);
            var al = Math.sqrt(dot(a, a));
            a = [a[0] / al, a[1] / al, a[2] / al];
            var b = cross(w, a);
            var count = Math.round(Math.min(64, Math.max(8, num(o.segments, 32))));
            var points = [];
            for (var end = 0; end < 2; end++) {
                for (var i = 0; i < count; i++) {
                    var angle = (2 * Math.PI * (i + 0.5)) / count;
                    var r = end ? r2 : r1;
                    var ca = r * Math.cos(angle), sa = r * Math.sin(angle), up = end ? h : 0;
                    points.push([n[0] + a[0] * ca + b[0] * sa + w[0] * up, n[1] + a[1] * ca + b[1] * sa + w[1] * up, n[2] + a[2] * ca + b[2] * sa + w[2] * up]);
                }
            }
            var faces = [[], []];
            for (var j = 0; j < count; j++) {
                faces[0].push(j);
                faces[1].push(count + j);
                faces.push([j, (j + 1) % count, count + ((j + 1) % count), count + j]);
            }
            return solid(points, faces, o);
        },
        sphere: function (n, o) {
            var r = Math.abs(n[3]);
            if (!r) return null;
            var points = [];
            for (var i = 0; i < 8; i++) points.push([n[0] + (i & 1 ? r : -r), n[1] + (i & 2 ? r : -r), n[2] + (i & 4 ? r : -r)]);
            var unit = finish({ kind: "sphere", verts: points, o: o }, false);
            unit.r = r;
            return unit;
        },
        prism: function (n, o) {
            var to3 = PLANES[o.plane] || PLANES.xy;
            var from = num(o.from, 0);
            var depth = num(o.depth, num(o.height, 0));
            var outline = [];
            for (var i = 0; i < n.length; i += 2) {
                // doppelte Punkte hintereinander (auch Anfang = Ende) entfallen
                var prev = outline[outline.length - 1];
                if (prev && Math.abs(prev[0] - n[i]) < 1e-12 && Math.abs(prev[1] - n[i + 1]) < 1e-12) continue;
                outline.push([n[i], n[i + 1]]);
            }
            if (outline.length > 1 && Math.abs(outline[0][0] - outline[outline.length - 1][0]) < 1e-12 && Math.abs(outline[0][1] - outline[outline.length - 1][1]) < 1e-12) outline.pop();
            if (outline.length < 3) return null;
            if (!depth) return flatFace(outline.map(function (p) { return to3(p[0], p[1], from); }), o);
            var count = outline.length;
            var points = outline.map(function (p) { return to3(p[0], p[1], from); }).concat(outline.map(function (p) { return to3(p[0], p[1], from + depth); }));
            // Flaechen nach aussen richten: Deckel weg vom anderen Deckel, Seiten weg vom Umriss
            var area = 0;
            outline.forEach(function (p, k) {
                var q = outline[(k + 1) % count];
                area += p[0] * q[1] - q[0] * p[1];
            });
            var sign = area >= 0 ? 1 : -1;
            var along = to3(0, 0, depth > 0 ? 1 : -1);
            var caps = [[], []];
            for (var j = 0; j < count; j++) {
                caps[0].push(j);
                caps[1].push(count + j);
            }
            var faces = [];
            caps.forEach(function (cap, end) {
                var cn = normal(cap.map(function (k) { return points[k]; }));
                if (!cn) return;
                if ((dot(cn, along) > 0) !== (end === 1)) cap.reverse();
                cap.last = true; // der vordere Deckel liegt ueber allen Seiten
                cap.tag = "cap" + end;
                faces.push(cap);
            });
            for (var s = 0; s < count; s++) {
                var t = (s + 1) % count;
                var quad = [s, t, count + t, count + s];
                var qn = normal(quad.map(function (k) { return points[k]; }));
                if (!qn) continue;
                var da = outline[t][0] - outline[s][0], db = outline[t][1] - outline[s][1];
                var outer = to3(db * sign, -da * sign, 0);
                if (dot(qn, outer) < 0) quad.reverse();
                quad.tag = s;
                faces.push(quad);
            }
            var whole = solid(points, faces, o, true);
            if (!whole || count < 4 || count > 400) return whole;
            // Umriss mit einspringenden Ecken: in Dreiecke zerlegen. Jedes Teil ist gewoelbt und
            // laesst sich sicher zwischen die anderen Koerper einordnen; gezeichnet werden die
            // Flaechen und Kanten des ganzen Koerpers, verteilt auf die Teile.
            var triangles = ears(outline, sign);
            if (!triangles) return whole;
            var parts = [];
            triangles.forEach(function (tri) {
                var six = tri.map(function (k) { return points[k]; }).concat(tri.map(function (k) { return points[count + k]; }));
                var part = solid(six, [[0, 1, 2], [3, 4, 5], [0, 1, 4, 3], [1, 2, 5, 4], [2, 0, 3, 5]], o);
                if (!part) return;
                part.kind = "part";
                part.whole = whole;
                part.tri = tri;
                part.count = count;
                part.sides = [];
                for (var e = 0; e < 3; e++) {
                    var p = tri[e], q = tri[(e + 1) % 3];
                    if ((p + 1) % count === q) part.sides.push(p);
                    else if ((q + 1) % count === p) part.sides.push(q);
                }
                parts.push(part);
            });
            return parts.length ? parts : whole;
        },
        face: function (n, o) {
            var points = [];
            for (var i = 0; i < n.length; i += 3) points.push([n[i], n[i + 1], n[i + 2]]);
            return flatFace(points, o);
        },
        line3: function (n, o) {
            return path([[n[0], n[1], n[2]], [n[3], n[4], n[5]]], o);
        },
        text3: function (n, o, text) {
            var unit = finish({ kind: "label", verts: [[n[0], n[1], n[2]]], o: o }, false);
            unit.text = text;
            return unit;
        },
        dim3: function (n, o, text) {
            var unit = finish({ kind: "dim", verts: [[n[0], n[1], n[2]], [n[3], n[4], n[5]]], o: o }, false);
            unit.text = text;
            return unit;
        },
        // flache Befehle liegen auf dem Boden
        rect: function (n, o) {
            return flatFace([[n[0], n[1], 0], [n[0] + n[2], n[1], 0], [n[0] + n[2], n[1] + n[3], 0], [n[0], n[1] + n[3], 0]], o);
        },
        line: function (n, o) {
            return path([[n[0], n[1], 0], [n[2], n[3], 0]], o);
        },
        poly: function (n, o) {
            var points = [];
            for (var i = 0; i < n.length; i += 2) points.push([n[i], n[i + 1], 0]);
            if (o.closed && points.length > 2 && o.fill && o.fill !== "none") return flatFace(points, o);
            return path(points, o, o.closed);
        },
        text: function (n, o, text) {
            var unit = finish({ kind: "label", verts: [[n[0], n[1], 0]], o: o }, false);
            unit.text = text;
            return unit;
        },
    };

    function geometry(st) {
        var geo = st.geo;
        if (geo && geo.items === st.items && geo.count === st.items.length) return geo;
        var units = [];
        st.items.forEach(function (item, i) {
            var build = BUILD[item[0]];
            if (!build) return;
            try {
                var built = build(item[1], item[2] || {}, item[3]);
                (Array.isArray(built) ? built : built ? [built] : []).forEach(function (unit) {
                    unit.seq = i;
                    units.push(unit);
                });
            } catch (e) {
                /* ein einzelner Koerper darf die Zeichnung nicht anhalten */
            }
        });
        // Ausdehnung fuer die drehbare Ansicht: Achse durch die Mitte, groesster Abstand davon
        var min = [Infinity, Infinity, Infinity];
        var max = [-Infinity, -Infinity, -Infinity];
        units.forEach(function (unit) {
            for (var k = 0; k < 3; k++) {
                if (unit.min[k] < min[k]) min[k] = unit.min[k];
                if (unit.max[k] > max[k]) max[k] = unit.max[k];
            }
        });
        var center = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
        var reach = 0;
        units.forEach(function (unit) {
            unit.verts.forEach(function (p) {
                var away = Math.sqrt((p[0] - center[0]) * (p[0] - center[0]) + (p[1] - center[1]) * (p[1] - center[1]));
                if (away > reach) reach = away;
            });
        });
        st.geo = { items: st.items, count: st.items.length, units: units, center: center, reach: reach, rise: units.length ? max[2] - min[2] : 0 };
        return st.geo;
    }

    /* ---- Blick ------------------------------------------------------------------- */
    function homeView(view) {
        var pair = typeof view === "string" ? VIEWS[view.toLowerCase()] : null;
        if (!pair && view && typeof view === "object") pair = [num(view.yaw, 45), num(view.pitch, 35.264)];
        if (!pair) pair = VIEWS.iso;
        return { yaw: pair[0], pitch: Math.max(-90, Math.min(90, pair[1])) };
    }

    function currentView(st) {
        var home = homeView(st.opts.view);
        var key = home.yaw + "/" + home.pitch;
        // dieselbe Ausgangsansicht nach einem neuen Rechenlauf: die gedrehte Ansicht bleibt
        if (st.viewKey !== key || !st.view || !(st.opts.rotate || st.opts.views)) {
            st.viewKey = key;
            st.view = { yaw: home.yaw, pitch: home.pitch };
            st.tight = false;
        }
        st.home = home;
        return st.view;
    }

    /* ---- Reihenfolge: von hinten nach vorn ----------------------------------------- */
    /** 1: a liegt hinter b (a zuerst zeichnen), -1: umgekehrt, 0: keine Aussage / egal */
    function behind(a, b, V) {
        var k, s, tol = Math.max(a.tol, b.tol);
        // Huellen entlang einer Achse getrennt
        for (k = 0; k < 3; k++) {
            if (a.max[k] <= b.min[k] + tol) {
                s = V[k];
                if (Math.abs(s) > 1e-6) return s > 0 ? 1 : -1;
            } else if (b.max[k] <= a.min[k] + tol) {
                s = V[k];
                if (Math.abs(s) > 1e-6) return s > 0 ? -1 : 1;
            }
        }
        // eine Flaeche des einen Koerpers trennt beide
        var found = split(a, b, V, tol);
        if (found) return found;
        found = split(b, a, V, tol);
        return found ? -found : 0;
    }

    function split(a, b, V, tol) {
        for (var i = 0; i < a.planes.length; i++) {
            var plane = a.planes[i];
            var apart = true;
            for (var j = 0; j < b.verts.length; j++) {
                if (dot(plane.n, b.verts[j]) - plane.d < -tol) {
                    apart = false;
                    break;
                }
            }
            if (!apart) continue;
            var s = dot(plane.n, V);
            if (Math.abs(s) > 1e-6) return s > 0 ? 1 : -1; // b auf der Seite des Betrachters: a dahinter
        }
        return 0;
    }

    function sorted(units, V) {
        var count = units.length;
        var after = []; // after[i] = Koerper, die erst nach i gezeichnet werden duerfen
        var waits = [];
        var i, j;
        for (i = 0; i < count; i++) {
            after.push([]);
            waits.push(0);
        }
        for (i = 0; i < count; i++) {
            for (j = i + 1; j < count; j++) {
                var a = units[i], b = units[j];
                if (a.order !== b.order) continue;
                // nur wo sich die Bilder ueberdecken
                if (a.box[0] >= b.box[2] || b.box[0] >= a.box[2] || a.box[1] >= b.box[3] || b.box[1] >= a.box[3]) continue;
                var rel = behind(a, b, V);
                if (rel > 0) {
                    after[i].push(j);
                    waits[j]++;
                } else if (rel < 0) {
                    after[j].push(i);
                    waits[i]++;
                }
            }
        }
        var done = [];
        var used = [];
        var out = [];
        for (var step = 0; step < count; step++) {
            var pick = -1;
            var blocked = -1;
            for (i = 0; i < count; i++) {
                if (used[i]) continue;
                var better = function (than) {
                    if (than < 0) return true;
                    var u = units[i], w = units[than];
                    if (u.order !== w.order) return u.order < w.order;
                    if (u.depth !== w.depth) return u.depth < w.depth;
                    return u.seq < w.seq;
                };
                // die niedrigste Ebene (order) zuerst, darin nur Koerper, auf die nichts mehr wartet
                if (!waits[i] && better(pick)) pick = i;
                if (better(blocked)) blocked = i;
            }
            // Kreis (verschraenkte Koerper) oder niedrigere Ebene: der hinterste freie bzw. ueberhaupt
            if (pick < 0 || units[blocked].order < units[pick].order) pick = blocked;
            used[pick] = true;
            done.push(pick);
            out.push(units[pick]);
            after[pick].forEach(function (k) {
                waits[k]--;
            });
        }
        return out;
    }

    /* ---- Uebersetzen: Koerper -> flache Befehle ------------------------------------- */
    function lower(st, env) {
        var geo = geometry(st);
        var o = st.opts;
        var view = currentView(st);
        var yaw = (view.yaw * Math.PI) / 180;
        var pitch = (view.pitch * Math.PI) / 180;
        var R = [Math.cos(yaw), Math.sin(yaw), 0]; // nach rechts
        var U = [-Math.sin(yaw) * Math.sin(pitch), Math.cos(yaw) * Math.sin(pitch), Math.cos(pitch)]; // nach oben
        var V = [Math.sin(yaw) * Math.cos(pitch), -Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch)]; // zum Betrachter
        var ink = rgb(env.ink);
        var surface = rgb(env.surface);
        var items = [];
        var bounds = [Infinity, Infinity, -Infinity, -Infinity];

        function flatten(p) {
            return [dot(p, R), -dot(p, U)];
        }

        function tone(unit) {
            var name = unit.o.fill;
            if (name === "none") return null;
            if (name === undefined || name === null || name === "") return mix(surface, ink, 0.1);
            if (name === "surface") return surface;
            var color = name === "ink" ? ink : name === "muted" ? mix(surface, ink, 0.55) : env.colors[name] ? rgb(env.colors[name]) : ink;
            return mix(surface, color, TONE[unit.o.level] || TONE[2]);
        }

        /** Abtoenung nach der Lage zum Licht: oben hell, von links heller als von rechts */
        function shade(color, n) {
            var b = dot(n, R) * LIGHT[0] + dot(n, U) * LIGHT[1] + dot(n, V) * LIGHT[2];
            var dark = Math.max(0, Math.min(0.3, (0.92 - b) * 0.19));
            return mix(color, [0, 0, 0], dark);
        }

        var stamp = {};
        geo.units.forEach(function (unit) {
            unit.flat = unit.verts.map(flatten);
            unit.depth = dot(unit.c, V);
            if (unit.whole && unit.whole.stamp !== stamp) {
                unit.whole.stamp = stamp;
                unit.whole.flat = unit.whole.verts.map(flatten);
                unit.whole.front = null;
            }
            var box = [Infinity, Infinity, -Infinity, -Infinity];
            unit.flat.forEach(function (p) {
                if (p[0] < box[0]) box[0] = p[0];
                if (p[1] < box[1]) box[1] = p[1];
                if (p[0] > box[2]) box[2] = p[0];
                if (p[1] > box[3]) box[3] = p[1];
            });
            if (unit.kind === "sphere") {
                var m = flatten(unit.c);
                box = [m[0] - unit.r, m[1] - unit.r, m[0] + unit.r, m[1] + unit.r];
            }
            unit.box = box;
            if (box[0] < bounds[0]) bounds[0] = box[0];
            if (box[1] < bounds[1]) bounds[1] = box[1];
            if (box[2] > bounds[2]) bounds[2] = box[2];
            if (box[3] > bounds[3]) bounds[3] = box[3];
        });

        function nums(unit, idx) {
            var out = [];
            idx.forEach(function (i) {
                out.push(unit.flat[i][0], unit.flat[i][1]);
            });
            return out;
        }

        function edgeStyle(unit) {
            return { stroke: unit.o.stroke === undefined ? "ink" : unit.o.stroke, width: num(unit.o.width, 1) };
        }

        function facing(unit) {
            return unit.faces.map(function (face) {
                return dot(face.n, V) > 1e-9;
            });
        }

        function hiddenMode(uo, base) {
            return uo.hidden === "dash" || uo.hidden === "none" ? uo.hidden : o.hidden || (base && !uo.glass ? "none" : "dash");
        }

        function fillStyle(color, glass) {
            // Rand in der Flaechenfarbe schliesst die Haarfugen zwischen den Flaechen
            return glass ? { closed: true, fill: color, alpha: 0.35, stroke: "none" } : { closed: true, fill: color, stroke: color, width: 0.75 };
        }

        /** Kante eines Koerpers: sichtbar (in visible sammeln), verdeckt (gestrichelt) oder keine */
        function edgeLine(unit, edge, front, hidden, style, visible) {
            var seen = 0;
            edge.f.forEach(function (f) {
                if (front[f]) seen++;
            });
            var line = [unit.flat[edge.a][0], unit.flat[edge.a][1], unit.flat[edge.b][0], unit.flat[edge.b][1]];
            if (!seen) {
                // verdeckt; innerhalb einer Rundung gibt es keine Kante
                if (hidden === "dash" && !edge.soft) items.push(["line", line, { stroke: style.stroke === "ink" ? "muted" : style.stroke, width: 0.75, dash: "3 3" }]);
                return;
            }
            // Rundung: nur der Umriss (eine Flaeche vorn, eine hinten) ist eine Kante
            if (edge.soft && seen === edge.f.length) return;
            visible.push(line);
        }

        var DRAW = {
            /** Teil eines zerlegten Profils: seine Dreiecke der Deckel, seine Seiten, deren Kanten */
            part: function (unit) {
                var whole = unit.whole;
                var uo = whole.o;
                var base = tone(whole);
                var glass = !!uo.glass && base;
                var hidden = hiddenMode(uo, base);
                var front = whole.front || (whole.front = facing(whole));
                var count = unit.count;
                if (base) {
                    for (var end = 0; end < 2; end++) {
                        var cap = whole.byTag["cap" + end];
                        if (cap === undefined || !front[cap]) continue;
                        items.push(["poly", nums(whole, unit.tri.map(function (k) { return whole.map[end * count + k]; })), fillStyle(shade(base, whole.faces[cap].n), glass)]);
                    }
                    unit.sides.forEach(function (s) {
                        var f = whole.byTag[s];
                        if (f === undefined || !front[f]) return;
                        items.push(["poly", nums(whole, whole.faces[f].idx), fillStyle(shade(base, whole.faces[f].n), glass)]);
                    });
                }
                if (uo.edges === false) return;
                var style = edgeStyle(whole);
                var visible = [];
                unit.sides.forEach(function (s) {
                    var t = (s + 1) % count;
                    [[s, t], [count + s, count + t], [s, count + s], [t, count + t]].forEach(function (pair) {
                        var a = whole.map[pair[0]], b = whole.map[pair[1]];
                        var edge = whole.edgeAt[a < b ? a + "-" + b : b + "-" + a];
                        if (edge) edgeLine(whole, edge, front, hidden, style, visible);
                    });
                });
                visible.forEach(function (line) {
                    items.push(["line", line, style]);
                });
            },
            solid: function (unit) {
                var uo = unit.o;
                var base = tone(unit);
                var glass = !!uo.glass && base;
                var hidden = hiddenMode(uo, base);
                var front = facing(unit);
                if (base) {
                    var order = [];
                    unit.faces.forEach(function (face, f) {
                        if (front[f]) order.push(f);
                    });
                    order.sort(function (a, b) {
                        var fa = unit.faces[a], fb = unit.faces[b];
                        if (fa.last !== fb.last) return fa.last ? 1 : -1;
                        return dot(fa.m, V) - dot(fb.m, V);
                    });
                    order.forEach(function (f) {
                        var face = unit.faces[f];
                        items.push(["poly", nums(unit, face.idx), fillStyle(shade(base, face.n), glass)]);
                    });
                }
                if (uo.edges === false) return;
                var style = edgeStyle(unit);
                var visible = [];
                unit.edges.forEach(function (edge) {
                    edgeLine(unit, edge, front, hidden, style, visible);
                });
                visible.forEach(function (line) {
                    items.push(["line", line, style]);
                });
            },
            face: function (unit) {
                var face = unit.faces[0];
                var base = tone(unit);
                var style = unit.o.edges === false ? { stroke: "none" } : edgeStyle(unit);
                if (!base) {
                    items.push(["poly", nums(unit, face.idx), { closed: true, stroke: style.stroke, width: style.width, dash: unit.o.dash }]);
                    return;
                }
                var n = dot(face.n, V) < 0 ? [-face.n[0], -face.n[1], -face.n[2]] : face.n;
                items.push(["poly", nums(unit, face.idx), { closed: true, fill: shade(base, n), alpha: unit.o.glass ? 0.35 : 1, stroke: style.stroke, width: style.width, dash: unit.o.dash }]);
            },
            line: function (unit) {
                var uo = unit.o;
                var style = { stroke: uo.stroke === undefined ? "ink" : uo.stroke, width: uo.width, dash: uo.dash, closed: unit.closed };
                var list = [];
                unit.flat.forEach(function (p) {
                    list.push(p[0], p[1]);
                });
                items.push([unit.verts.length === 2 ? "line" : "poly", list, style]);
            },
            sphere: function (unit) {
                var m = flatten(unit.c);
                var base = tone(unit);
                var style = unit.o.edges === false ? { stroke: "none" } : edgeStyle(unit);
                if (!base) {
                    items.push(["circle", [m[0], m[1], unit.r], { stroke: style.stroke, width: style.width }]);
                    return;
                }
                // Kugel: dunklerer Grund, zum Licht hin zwei hellere Scheiben
                items.push(["circle", [m[0], m[1], unit.r], { fill: mix(base, [0, 0, 0], 0.2), stroke: "none" }]);
                items.push(["circle", [m[0] - unit.r * 0.12, m[1] - unit.r * 0.14, unit.r * 0.8], { fill: mix(base, [0, 0, 0], 0.09), stroke: "none" }]);
                items.push(["circle", [m[0] - unit.r * 0.27, m[1] - unit.r * 0.3, unit.r * 0.5], { fill: base, stroke: "none" }]);
                items.push(["circle", [m[0], m[1], unit.r], { stroke: style.stroke, width: style.width }]);
            },
        };

        var bodies = [];
        var top = [];
        geo.units.forEach(function (unit) {
            (unit.kind === "label" || unit.kind === "dim" ? top : bodies).push(unit);
        });
        sorted(bodies, V).forEach(function (unit) {
            try {
                DRAW[unit.kind](unit);
            } catch (e) {
                /* s. o. */
            }
        });

        // Beschriftung liegt immer oben
        var middle = flatten(geo.center);
        top.forEach(function (unit) {
            if (unit.kind === "label") {
                items.push(["text", [unit.flat[0][0], unit.flat[0][1]], unit.o, unit.text]);
                return;
            }
            var a = unit.flat[0], b = unit.flat[1];
            var dir = null;
            var want = unit.o.dir;
            if (typeof want === "string") {
                var axis = AXES[want.replace("-", "").toLowerCase()];
                if (axis !== undefined) {
                    var v3 = [0, 0, 0];
                    v3[axis] = want.charAt(0) === "-" ? -1 : 1;
                    want = v3;
                }
            }
            if (Array.isArray(want) && want.length === 3) {
                var w = [num(want[0], 0), num(want[1], 0), num(want[2], 0)];
                var wl = Math.sqrt(dot(w, w));
                var flat2 = [dot(w, R), -dot(w, U)];
                // zeigt die Richtung auf den Betrachter, taugt sie nicht zum Herausruecken
                if (wl > 0 && Math.sqrt(flat2[0] * flat2[0] + flat2[1] * flat2[1]) / wl > 0.25) dir = flat2;
            }
            if (!dir) {
                // von der Mitte der Zeichnung weg, quer zur Strecke
                var ex = b[0] - a[0], ey = b[1] - a[1];
                var away = [(a[0] + b[0]) / 2 - middle[0], (a[1] + b[1]) / 2 - middle[1]];
                dir = [-ey, ex];
                if (dir[0] * away[0] + dir[1] * away[1] < 0) dir = [ey, -ex];
                else if (dir[0] * away[0] + dir[1] * away[1] === 0 && dir[1] < 0) dir = [ey, -ex];
            }
            items.push(["dim", [a[0], a[1], b[0], b[1]], { dir: dir, offset: unit.o.offset, size: unit.o.size }, unit.text]);
        });

        if (!items.length || bounds[0] === Infinity) return { items: [], x: 0, y: 0, width: 1, height: 1, tall: 0 };

        var x = bounds[0], y = bounds[1], width = bounds[2] - bounds[0], height = bounds[3] - bounds[1], tall = 0;
        // eine per Knopf gewaehlte flache Ansicht fuellt die Flaeche, bis wieder gedreht wird
        var tight = !!st.tight || !o.rotate;
        if (!tight) {
            // drehbar: Rahmen, der fuer jede Drehung um die Hochachse reicht
            var half = geo.reach * Math.abs(Math.sin(pitch)) + (geo.rise / 2) * Math.cos(pitch);
            x = middle[0] - geo.reach;
            width = 2 * geo.reach;
            y = middle[1] - half;
            height = 2 * half;
            tall = Math.sqrt(4 * geo.reach * geo.reach + geo.rise * geo.rise);
        }
        // ein Strich hat keine Flaeche - das Motiv braucht trotzdem eine Ausdehnung
        var least = Math.max(width, height, 1e-9) * 0.02;
        if (width < least) {
            x -= (least - width) / 2;
            width = least;
        }
        if (height < least) {
            y -= (least - height) / 2;
            height = least;
        }
        return { items: items, x: x, y: y, width: width, height: height, tall: tall, tight: tight };
    }

    /* ---- Drehen -------------------------------------------------------------------- */
    function turned(st) {
        return !!(st.view && st.home && (Math.abs(st.view.yaw - st.home.yaw) > 0.01 || Math.abs(st.view.pitch - st.home.pitch) > 0.01));
    }

    var LABELS = {
        "3d": ["3D", "3D"],
        iso: ["Iso", "Iso"],
        dimetric: ["Dimetrie", "Dimetric"],
        front: ["Vorn", "Front"],
        back: ["Hinten", "Back"],
        side: ["Seite", "Side"],
        right: ["Rechts", "Right"],
        left: ["Links", "Left"],
        top: ["Oben", "Top"],
    };

    /** Namen der Ansichten fuer die Knoepfe: true = 3D, vorn, Seite, oben */
    function viewList(views) {
        var list = views === true ? ["3d", "front", "side", "top"] : Array.isArray(views) ? views : [];
        var out = [];
        list.forEach(function (name) {
            name = String(name).toLowerCase();
            if (name === "home") name = "3d";
            if (LABELS[name] && out.indexOf(name) < 0 && out.length < 6) out.push(name);
        });
        return out.length > 1 ? out : [];
    }

    function same(view, target) {
        var yaw = Math.abs(((((view.yaw - target.yaw) % 360) + 540) % 360) - 180);
        // von oben gesehen zaehlt die Drehung mit, sonst stuende der Grundriss schief
        return yaw < 0.01 && Math.abs(view.pitch - target.pitch) < 0.01;
    }

    function attach(st, link) {
        var on = !!st.opts.rotate;
        var plot = st.plot;
        plot.classList.toggle("djs-draw__plot--rotate", on);
        if (on) {
            plot.tabIndex = 0;
            plot.setAttribute("role", "group");
            plot.setAttribute("aria-label", (st.opts.title ? st.opts.title + " - " : "") + (link.german ? "Ansicht mit den Pfeiltasten drehen, Pos1 setzt zurück" : "turn the view with the arrow keys, Home resets"));
        } else if (st.grip) {
            plot.removeAttribute("tabindex");
            plot.removeAttribute("role");
            plot.removeAttribute("aria-label");
        }

        // Leiste: Hinweis und "Ansicht zuruecksetzen"
        if (on && !st.turnTools && link.toolbar(st)) {
            var hint = doc.createElement("span");
            hint.className = "djs-draw__hint";
            hint.textContent = link.german ? "Zum Drehen ziehen" : "Drag to turn";
            var reset = doc.createElement("button");
            reset.type = "button";
            reset.className = "djs-draw__save djs-draw__reset";
            reset.textContent = link.german ? "Zurücksetzen" : "Reset";
            reset.addEventListener("click", function () {
                home();
            });
            st.tools.insertBefore(reset, st.tools.firstChild);
            st.tools.insertBefore(hint, reset);
            st.turnTools = [hint, reset];
        } else if (!on && st.turnTools) {
            st.turnTools.forEach(function (el) {
                el.remove();
            });
            st.turnTools = null;
            link.trim(st);
        }
        // Knoepfe zum Wechsel der Ansicht (views)
        var names = viewList(st.opts.views);
        var key = names.join(",");
        if (st.viewTools && (st.viewTools.key !== key || !key)) {
            st.viewTools.box.remove();
            st.viewTools = null;
            link.trim(st);
        }
        if (key && !st.viewTools && link.toolbar(st)) {
            var box = doc.createElement("span");
            box.className = "djs-draw__views";
            box.setAttribute("role", "group");
            box.setAttribute("aria-label", link.german ? "Ansicht" : "View");
            var buttons = names.map(function (name) {
                var button = doc.createElement("button");
                button.type = "button";
                button.className = "djs-draw__view";
                button.textContent = LABELS[name][link.german ? 0 : 1];
                button.addEventListener("click", function () {
                    var target = name === "3d" ? st.home : homeView(name);
                    if (!target) return;
                    st.view = { yaw: target.yaw, pitch: target.pitch };
                    st.tight = name !== "3d";
                    link.redraw(st);
                });
                box.appendChild(button);
                return button;
            });
            st.tools.insertBefore(box, st.tools.firstChild);
            st.viewTools = { key: key, box: box, names: names, buttons: buttons };
        }
        if (st.viewTools && st.view) {
            st.viewTools.names.forEach(function (name, i) {
                var target = name === "3d" ? st.home : homeView(name);
                st.viewTools.buttons[i].setAttribute("aria-pressed", target && same(st.view, target) ? "true" : "false");
            });
        }
        // "Zuruecksetzen" nur ohne die Knoepfe - dort fuehrt "3D" zurueck
        if (st.turnTools) st.turnTools[1].hidden = !turned(st) || !!st.viewTools;

        if (st.grip || !on) return;
        st.grip = true;

        function turn(yaw, pitch) {
            if (!st.opts.rotate || !st.view) return;
            st.view.yaw = ((((st.view.yaw + yaw + 180) % 360) + 360) % 360) - 180;
            st.view.pitch = Math.max(-90, Math.min(90, st.view.pitch + pitch));
            if (st.tight) {
                // aus der flachen Ansicht heraus gedreht: wieder der Rahmen zum Drehen
                st.tight = false;
                link.redraw(st);
            } else {
                link.turn(st);
            }
        }

        function home() {
            if (!st.opts.rotate || !st.home) return;
            st.view = { yaw: st.home.yaw, pitch: st.home.pitch };
            st.tight = false;
            link.redraw(st);
        }

        var drag = null;
        plot.addEventListener("pointerdown", function (event) {
            if (!st.opts.rotate || (event.pointerType === "mouse" && event.button !== 0)) return;
            drag = { id: event.pointerId, x: event.clientX, y: event.clientY, touch: event.pointerType === "touch" };
            try {
                plot.setPointerCapture(event.pointerId);
            } catch (e) {
                /* ohne Fang geht es auch */
            }
            plot.classList.add("is-turning");
        });
        plot.addEventListener("pointermove", function (event) {
            if (!drag || event.pointerId !== drag.id) return;
            var dx = event.clientX - drag.x, dy = event.clientY - drag.y;
            if (!dx && !dy) return;
            drag.x = event.clientX;
            drag.y = event.clientY;
            // mit dem Finger nur um die Hochachse: senkrechtes Wischen bleibt dem Blaettern der Seite
            turn(-dx * STEP, drag.touch ? 0 : dy * STEP);
        });
        var release = function (event) {
            if (!drag || event.pointerId !== drag.id) return;
            drag = null;
            plot.classList.remove("is-turning");
        };
        plot.addEventListener("pointerup", release);
        plot.addEventListener("pointercancel", release);
        plot.addEventListener("dblclick", function () {
            home();
        });
        plot.addEventListener("keydown", function (event) {
            if (!st.opts.rotate || event.altKey || event.ctrlKey || event.metaKey) return;
            var step = event.shiftKey ? 5 : 15;
            if (event.key === "ArrowLeft") turn(step, 0);
            else if (event.key === "ArrowRight") turn(-step, 0);
            else if (event.key === "ArrowUp") turn(0, step);
            else if (event.key === "ArrowDown") turn(0, -step);
            else if (event.key === "Home") home();
            else return;
            event.preventDefault();
        });
    }

    host._three({ lower: lower, attach: attach });
})();
