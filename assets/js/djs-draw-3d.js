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
 *   d.mesh([[x, y, z], ...], [[0, 1, 2], ...], { fill: "primary" });
 *       Netz aus Ecken und Flaechen (Nummern der Ecken, Dreiecke oder Vielecke), z. B. aus einer
 *       STL-Datei. Geschlossen (jede Kante einmal hin und einmal zurueck) wird es ein Koerper:
 *       Rueckseiten entfallen, Dreiecke einer ebenen Flaeche werden ein Vieleck ohne Fugen.
 *       Offen (Gelaende, Haut) ist es von beiden Seiten zu sehen. Bis 30.000 Ecken und Flaechen.
 *       Mehrere face() mit gleichen Optionen hintereinander, die eine geschlossene Huelle bilden
 *       (STL Dreieck fuer Dreieck), werden ebenso ein Koerper - schneller und ohne Diagonalen.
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
 * Wechsel der Ansicht (Knoepfe, Pfeiltasten, Zuruecksetzen) gleiten in etwa 0,3 s hinueber, der
 * Rahmen mit - ausser bei "Bewegung reduzieren" im System, dann springt die Ansicht.
 *
 * fullscreen - mit rotate oder views steht in der Leiste "Vollbild": die Zeichnung fuellt dann
 * den ganzen Bildschirm (auch ueber maxWidth/maxHeight hinaus), auf dem Handy laesst sie sich
 * dort mit dem Finger auch kippen. Esc oder "Schliessen" stellt sie zurueck. fullscreen: false
 * schaltet den Knopf ab.
 *
 * zoom - mit rotate oder views stehen in der Leiste "−", die Stufe ("100 %", zurueck auf die ganze
 * Zeichnung) und "+". Ausserdem: Strg + Mausrad oder zwei Finger auf dem Trackpad (im Vollbild das
 * Mausrad allein), zwei Finger auf dem Bildschirm, Tasten + und − (0 = ganze Zeichnung). Der Zoom
 * vergroessert den Massstab - Schrift und Linien bleiben so gross wie sonst, der Rahmen bleibt
 * stehen und schneidet ab, was hinausragt. Verschieben: Umschalt + ziehen (drehbar) bzw. ziehen
 * (nicht drehbar), mittlere Maustaste, zwei Finger, Strg + Pfeiltasten (nicht drehbar: die
 * Pfeiltasten). Bis 800 %. Der Ausschnitt bleibt beim Drehen, im Vollbild und nach einem neuen
 * Rechenlauf; die Knoepfe der Ansichten, Zuruecksetzen, Pos1 und Doppelklick zeigen wieder alles.
 * Gespeichert wird der Ausschnitt, gedruckt die ganze Zeichnung. zoom: false schaltet ihn ab.
 *
 * shadow: true - Schatten auf dem Boden (Licht fest im Raum, von links vorn oben). Was flach auf
 * dem Boden liegt, liegt unter dem Schatten; Glas und Koerper mit shadow: false werfen keinen.
 *
 * behind - Masse (dim3) und Texte (text3, text), die hinter einem Koerper liegen: "faint" (blass,
 * Vorgabe), "show" (wie die anderen) oder "hide" (weg). Auch je Mass oder Text als Option. Ein
 * Text in einem Koerper gehoert zu ihm und bleibt sichtbar.
 *
 * Optionen der Koerper: fill (Farbname, "none" = nur Kanten), level 1-4 (wie kraeftig die Farbe
 * ist - die Flaechen sind immer deckend und je nach Lage abgetoent), glass: true (durchsichtig),
 * stroke (Farbe der Kanten), width, edges: false (ohne Kanten), hidden: "dash" (verdeckte Kanten
 * gestrichelt; auch als Option von create fuer alle Koerper, "none" schaltet sie ab), order
 * (Zahl: hoehere Werte werden spaeter, also weiter vorn gezeichnet), shadow: false (wirft keinen
 * Schatten).
 *
 * Verdeckung: Rueckseiten entfallen, die Koerper werden von hinten nach vorn gezeichnet. Dafuer
 * wird ein Profil mit einspringenden Ecken (gezackte Treppenwange, L-Form) von selbst in einfache
 * Teile zerlegt, und Koerper, die ineinander stecken (Pfette im Sparren, gekreuzte Balken), werden
 * an den Flaechen des anderen geschnitten. Durchsichtige Koerper (glass) bleiben ganz. Was auch
 * damit nicht eindeutig ist (Koerper ganz in einem anderen), regelt order.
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
     *  schon nach aussen gerichtet (sonst wird an der Mitte ausgerichtet - gewoelbte Koerper);
     *  open: offene Haut (Netz ohne Innen), von beiden Seiten zu sehen. */
    function solid(points, faces, o, outward, open) {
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
        var unit = finish({ kind: "solid", verts: verts, faces: out, edges: list, edgeAt: edges, byTag: byTag, map: map, o: o }, !open);
        if (open) unit.twoSided = true;
        return unit;
    }

    /** Netz aus Ecken und Flaechen (mesh, STL) als ein Koerper. Geschlossen und einheitlich
     *  umlaufend - jede Kante genau einmal in jeder Richtung -, wird es ein Koerper, dessen
     *  Rueckseiten entfallen; sonst eine Haut, die von beiden Seiten zu sehen ist. Kanten in einer
     *  Ebene (Diagonalen der Dreiecke) zeichnet solid() nicht. closedOnly: offene Netze ablehnen. */
    function meshUnit(points, faces, o, closedOnly) {
        // gleiche Ecken zusammenlegen: eine STL-Datei nennt jede Ecke je Dreieck neu. Gerundet
        // relativ zur Groesse - berechnete Netze treffen sich sonst an der Naht nicht (sin 2π ≠ 0).
        var size = 1e-9;
        points.forEach(function (p) {
            size = Math.max(size, Math.abs(p[0]), Math.abs(p[1]), Math.abs(p[2]));
        });
        var grid = size * 1e-9;
        var index = {};
        var verts = [];
        var map = points.map(function (p) {
            var key = Math.round(p[0] / grid) + "|" + Math.round(p[1] / grid) + "|" + Math.round(p[2] / grid);
            if (index[key] === undefined) {
                index[key] = verts.length;
                verts.push(p);
            }
            return index[key];
        });
        var list = [];
        faces.forEach(function (face) {
            var idx = [];
            face.forEach(function (i) {
                var v = map[i];
                if (v === undefined || (idx.length && idx[idx.length - 1] === v)) return;
                idx.push(v);
            });
            if (idx.length > 1 && idx[0] === idx[idx.length - 1]) idx.pop();
            if (idx.length >= 3 && normal(idx.map(function (i) { return verts[i]; }))) list.push(idx);
        });
        if (!list.length) return null;
        var directed = {};
        var closed = true;
        list.forEach(function (idx) {
            idx.forEach(function (a, k) {
                var key = a + ">" + idx[(k + 1) % idx.length];
                if (directed[key]) closed = false;
                directed[key] = true;
            });
        });
        if (closed) {
            for (var key in directed) {
                var ends = key.split(">");
                if (!directed[ends[1] + ">" + ends[0]]) {
                    closed = false;
                    break;
                }
            }
        }
        if (!closed && closedOnly) return null;
        if (closed) {
            // nach aussen richten: der Rauminhalt (Spatprodukte) muss positiv sein
            var volume6 = 0;
            list.forEach(function (idx) {
                var a = verts[idx[0]];
                for (var i = 2; i < idx.length; i++) volume6 += dot(a, cross(verts[idx[i - 1]], verts[idx[i]]));
            });
            if (volume6 < 0) {
                list.forEach(function (idx) {
                    idx.reverse();
                });
            }
            list = coplanar(verts, list);
        }
        return solid(verts, list, o, true, !closed);
    }

    /** Dreiecke einer ebenen Flaeche (Wuerfelseite aus zwei Dreiecken) zu einem Vieleck: keine
     *  Fugen zwischen ihnen und weniger zu zeichnen. Nur wo der Rand ein einziger Umlauf ist. */
    function coplanar(verts, list) {
        var planes = list.map(function (idx) {
            var n = normal(idx.map(function (i) { return verts[i]; }));
            return { n: n, d: dot(n, verts[idx[0]]) };
        });
        var size = 1e-9;
        verts.forEach(function (p) {
            size = Math.max(size, Math.abs(p[0]), Math.abs(p[1]), Math.abs(p[2]));
        });
        var tol = size * 1e-6; // STL: Koordinaten mit float32-Genauigkeit
        var parent = list.map(function (idx, f) { return f; });
        function root(f) {
            while (parent[f] !== f) f = parent[f] = parent[parent[f]];
            return f;
        }
        var owner = {};
        list.forEach(function (idx, f) {
            idx.forEach(function (a, k) {
                owner[a + ">" + idx[(k + 1) % idx.length]] = f;
            });
        });
        var joined = false;
        list.forEach(function (idx, f) {
            idx.forEach(function (a, k) {
                var g = owner[idx[(k + 1) % idx.length] + ">" + a];
                if (g === undefined || g <= f) return;
                var p = planes[f], q = planes[g];
                if (dot(p.n, q.n) > 1 - 1e-9 && Math.abs(p.d - q.d) <= tol) {
                    parent[root(g)] = root(f);
                    joined = true;
                }
            });
        });
        if (!joined) return list;
        var groups = {};
        list.forEach(function (idx, f) {
            var r = root(f);
            (groups[r] || (groups[r] = [])).push(f);
        });
        var out = [];
        Object.keys(groups).forEach(function (r) {
            var members = groups[r];
            if (members.length === 1) {
                out.push(list[members[0]]);
                return;
            }
            // Rand: Kanten, deren Gegenstueck nicht in der Gruppe liegt
            var mine = {};
            members.forEach(function (f) {
                mine[f] = true;
            });
            var next = {};
            var count = 0;
            var clean = true;
            members.forEach(function (f) {
                var idx = list[f];
                idx.forEach(function (a, k) {
                    var b = idx[(k + 1) % idx.length];
                    if (mine[owner[b + ">" + a]]) return;
                    if (next[a] !== undefined) clean = false;
                    next[a] = b;
                    count++;
                });
            });
            var loop = [];
            if (clean && count) {
                var start = +Object.keys(next)[0];
                var at = start;
                do {
                    loop.push(at);
                    at = next[at];
                } while (at !== undefined && at !== start && loop.length <= count);
                if (at !== start || loop.length !== count) clean = false;
            }
            if (clean && loop.length >= 3) out.push(loop);
            else
                members.forEach(function (f) {
                    out.push(list[f]);
                });
        });
        return out;
    }

    /** Folge von face() mit gleichen Optionen, die zusammen eine geschlossene Huelle bilden (STL
     *  Dreieck fuer Dreieck): ein Koerper statt vieler Flaechen - schneller und ohne die Kanten
     *  zwischen den Dreiecken einer Flaeche. Offen bleiben die Flaechen einzeln (null), ausser bei
     *  sehr vielen: dann eine Haut, sonst dauert das Sortieren zu lange. */
    function mergeFaces(run) {
        var points = [];
        var faces = [];
        run.forEach(function (item) {
            var n = item[1];
            var face = [];
            for (var i = 0; i + 2 < n.length; i += 3) face.push(points.push([n[i], n[i + 1], n[i + 2]]) - 1);
            faces.push(face);
        });
        return meshUnit(points, faces, run[0][2] || {}, run.length < 200);
    }

    function optionKey(o) {
        try {
            return JSON.stringify(o || {});
        } catch (e) {
            return null;
        }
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
        var faces = unit.faces || [];
        if (faces.length * unit.verts.length > 4e6) {
            // grosses Netz: jede Flaeche gegen jede Ecke waere zu langsam - die Huelle trennt auch
            for (var k = 0; k < 3; k++) {
                var n = [0, 0, 0];
                n[k] = 1;
                unit.planes.push({ n: n, d: max[k] });
                unit.planes.push({ n: [-n[0], -n[1], -n[2]], d: -min[k] });
            }
            faces = [];
        }
        faces.forEach(function (face) {
            var behind = true;
            var before = !closed;
            for (var i = 0; i < unit.verts.length && (behind || before); i++) {
                var s = dot(face.n, unit.verts[i]) - face.d;
                if (s > unit.tol) behind = false;
                if (s < -unit.tol) before = false;
            }
            if (behind) unit.planes.push({ n: face.n, d: face.d });
            // eine einzelne Flaeche trennt nach beiden Seiten
            if (before) unit.planes.push({ n: [-face.n[0], -face.n[1], -face.n[2]], d: -face.d });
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
        // [Eckenzahl, x, y, z, ..., Flaechenzahl, n, i1..in, ...] (djs-draw.js d.mesh)
        mesh: function (n, o) {
            var at = 0;
            var count = n[at++];
            var points = [];
            for (var i = 0; i < count; i++, at += 3) points.push([n[at], n[at + 1], n[at + 2]]);
            var total = n[at++];
            var faces = [];
            for (var f = 0; f < total && at < n.length; f++) {
                var k = n[at++];
                faces.push(n.slice(at, at + k));
                at += k;
            }
            return meshUnit(points, faces, o, false);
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

    /* ---- Durchdringungen aufloesen --------------------------------------------------- */
    /** Gewoelbter Koerper als Zelle: Flaechen mit Herkunft (f: Flaeche des ganzen Koerpers, -1:
     *  Schnittflaeche, wird nie gezeichnet) und die Kanten als Strecken. null: nicht gewoelbt. */
    function cell(unit) {
        var whole = unit.whole || unit;
        var faces = [], segs = [];
        function seg(edge) {
            if (edge) segs.push({ p: whole.verts[edge.a], q: whole.verts[edge.b], edge: edge });
        }
        if (unit.kind === "solid") {
            if (unit.planes.length !== unit.faces.length) return null;
            faces = unit.faces.map(function (face, f) {
                return { pts: face.idx.map(function (i) { return unit.verts[i]; }), n: face.n, f: f };
            });
            unit.edges.forEach(seg);
        } else {
            var own = ["cap0", "cap1"].concat(unit.sides);
            faces = unit.faces.map(function (face) {
                var f = -1;
                own.forEach(function (tag) {
                    var w = whole.faces[whole.byTag[tag]];
                    if (w && dot(w.n, face.n) > 1 - 1e-9 && Math.abs(w.d - face.d) <= whole.tol * 10) f = whole.byTag[tag];
                });
                return { pts: face.idx.map(function (i) { return unit.verts[i]; }), n: face.n, f: f };
            });
            unit.sides.forEach(function (s) {
                var t = (s + 1) % unit.count, count = unit.count;
                [[s, t], [count + s, count + t], [s, count + s], [t, count + t]].forEach(function (pair) {
                    var a = whole.map[pair[0]], b = whole.map[pair[1]];
                    seg(whole.edgeAt[a < b ? a + "-" + b : b + "-" + a]);
                });
            });
        }
        return shape(faces, segs, whole, unit.seq);
    }

    function shape(faces, segs, whole, seq) {
        var verts = [];
        var list = faces.map(function (face) {
            var idx = face.pts.map(function (p) { return verts.push(p) - 1; });
            return { idx: idx, n: face.n, d: dot(face.n, face.pts[0]), f: face.f };
        });
        var unit = finish({ kind: "cell", verts: verts, faces: list, segs: segs, whole: whole, o: whole.o }, true);
        unit.seq = seq;
        return unit;
    }

    function volume(unit) {
        var sum = 0;
        unit.faces.forEach(function (face) {
            var a = unit.verts[face.idx[0]];
            for (var i = 2; i < face.idx.length; i++) {
                var b = unit.verts[face.idx[i - 1]], c = unit.verts[face.idx[i]];
                var n = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]);
                sum += Math.abs(dot(n, [a[0] - unit.c[0], a[1] - unit.c[1], a[2] - unit.c[2]])) / 6;
            }
        });
        return sum;
    }

    /** Zelle an einer Ebene zerschneiden: [innen, aussen] oder null (Ebene geht vorbei) */
    function cut(unit, plane) {
        var eps = unit.tol * 4;
        var lo = Infinity, hi = -Infinity;
        unit.verts.forEach(function (p) {
            var s = dot(plane.n, p) - plane.d;
            if (s < lo) lo = s;
            if (s > hi) hi = s;
        });
        if (lo > -eps || hi < eps) return null;
        var halves = [[], []];
        var rim = [];
        unit.faces.forEach(function (face) {
            var both = [[], []];
            face.idx.forEach(function (i, k) {
                var p = unit.verts[i], q = unit.verts[face.idx[(k + 1) % face.idx.length]];
                var s = dot(plane.n, p) - plane.d, t = dot(plane.n, q) - plane.d;
                if (Math.abs(s) <= eps) {
                    both[0].push(p);
                    both[1].push(p);
                    rim.push(p);
                } else both[s < 0 ? 0 : 1].push(p);
                if ((s < -eps && t > eps) || (s > eps && t < -eps)) {
                    var x = mix(p, q, s / (s - t));
                    both[0].push(x);
                    both[1].push(x);
                    rim.push(x);
                }
            });
            both.forEach(function (pts, side) {
                if (pts.length > 2 && normal(pts)) halves[side].push({ pts: pts, n: face.n, f: face.f });
            });
        });
        // Schnittflaeche: Randpunkte im Kreis geordnet
        var pts = [];
        rim.forEach(function (p) {
            var fresh = pts.every(function (q) {
                return Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) > eps;
            });
            if (fresh) pts.push(p);
        });
        if (pts.length < 3) return null;
        var m = [0, 0, 0];
        pts.forEach(function (p) {
            for (var k = 0; k < 3; k++) m[k] += p[k] / pts.length;
        });
        var e = cross(plane.n, Math.abs(plane.n[0]) < 0.7 ? [1, 0, 0] : [0, 1, 0]);
        var g = cross(plane.n, e);
        pts.sort(function (p, q) {
            var a = [p[0] - m[0], p[1] - m[1], p[2] - m[2]], b = [q[0] - m[0], q[1] - m[1], q[2] - m[2]];
            return Math.atan2(dot(a, g), dot(a, e)) - Math.atan2(dot(b, g), dot(b, e));
        });
        halves[0].push({ pts: pts, n: plane.n, f: -1 });
        halves[1].push({ pts: pts.slice().reverse(), n: [-plane.n[0], -plane.n[1], -plane.n[2]], f: -1 });
        var lines = [[], []];
        unit.segs.forEach(function (line) {
            var s = dot(plane.n, line.p) - plane.d, t = dot(plane.n, line.q) - plane.d;
            if (s <= eps && t <= eps) lines[0].push(line);
            if (s >= -eps && t >= -eps) lines[1].push(line);
            if ((s < -eps && t > eps) || (s > eps && t < -eps)) {
                var x = mix(line.p, line.q, s / (s - t));
                lines[s < 0 ? 0 : 1].push({ p: line.p, q: x, edge: line.edge });
                lines[s < 0 ? 1 : 0].push({ p: x, q: line.q, edge: line.edge });
            }
        });
        if (halves[0].length < 4 || halves[1].length < 4) return null;
        return [shape(halves[0], lines[0], unit.whole, unit.seq), shape(halves[1], lines[1], unit.whole, unit.seq)];
    }

    function within(a, b) {
        return a.verts.every(function (p) {
            return b.planes.every(function (plane) { return dot(plane.n, p) - plane.d <= b.tol * 10; });
        });
    }

    /** Koerper, die ineinander stecken, so zerschneiden, dass sich keine zwei mehr durchdringen */
    function resolve(units) {
        var size = 0;
        units.forEach(function (unit) {
            for (var k = 0; k < 3; k++) size = Math.max(size, unit.max[k] - unit.min[k]);
        });
        var least = size * 5e-3; // flacher ineinander: die Richtung genuegt (nearly)
        var no = 0;
        units.forEach(function (unit) { unit.no = no++; });
        var groups = units.map(function (unit) { return [unit]; });
        function able(unit) {
            return (unit.kind === "solid" || unit.kind === "part") && !unit.twoSided && !unit.o.glass && unit.o.fill !== "none";
        }
        function apart(a, b) {
            for (var k = 0; k < 3; k++) {
                if (a.max[k] <= b.min[k] + least || b.max[k] <= a.min[k] + least) return true;
            }
            return gaps(a, b)[0].gap >= -least;
        }
        function extent(unit) {
            return Math.max(unit.max[0] - unit.min[0], unit.max[1] - unit.min[1], unit.max[2] - unit.min[2]);
        }
        // kurze Stuecke an einer Kreuzung: auch hier genuegt die Richtung
        function enough(a, b) {
            var best = gaps(a, b)[0];
            return best.part <= 0.65 && Math.min(extent(a), extent(b)) <= -best.gap * 5;
        }
        var budget = 900;
        for (var i = 0; i < units.length; i++) {
            if (!able(units[i])) continue;
            for (var j = i + 1; j < units.length; j++) {
                if (!able(units[j]) || units[i].order !== units[j].order) continue;
                if (units[i].whole && units[i].whole === units[j].whole) continue;
                if (apart(units[i], units[j])) continue;
                separate(i, j);
            }
        }
        function separate(i, j) {
            var todo = [];
            groups[i].forEach(function (a) {
                groups[j].forEach(function (b) { todo.push([a, b]); });
            });
            var rounds = 60;
            var cuts = 3;
            while (todo.length && budget > 0 && rounds-- > 0) {
                var pair = todo.shift();
                var a = pair[0], b = pair[1];
                if (groups[i].indexOf(a) < 0 || groups[j].indexOf(b) < 0 || apart(a, b) || enough(a, b)) continue;
                var ca = a.kind === "cell" ? a : cell(a), cb = b.kind === "cell" ? b : cell(b);
                if (!ca || !cb) continue;
                if (within(ca, cb)) {
                    groups[i].splice(groups[i].indexOf(a), 1);
                    continue;
                }
                if (within(cb, ca)) {
                    groups[j].splice(groups[j].indexOf(b), 1);
                    continue;
                }
                var best = null;
                [[ca, cb, i], [cb, ca, j]].forEach(function (way) {
                    var all = volume(way[0]);
                    way[1].planes.forEach(function (plane) {
                        var two = cut(way[0], plane);
                        if (!two) return;
                        var rest = all > 0 ? volume(two[0]) / all : 1;
                        if (!best || rest < best.rest) best = { rest: rest, two: two, group: way[2] };
                    });
                });
                if (!best || best.rest > 0.7) continue;
                if (--cuts < 0) return;
                budget--;
                var group = groups[best.group], old = best.group === i ? a : b, other = best.group === i ? b : a;
                best.two.forEach(function (unit) { unit.no = no++; });
                group.splice(group.indexOf(old), 1, best.two[0], best.two[1]);
                todo.forEach(function (later) {
                    if (later[0] === old || later[1] === old) later.stale = true;
                });
                // die Teile gegen alle, gegen die das Stueck noch zu pruefen war
                var rest = todo.filter(function (later) { return !later.stale; });
                todo.forEach(function (later) {
                    if (!later.stale) return;
                    best.two.forEach(function (unit) { rest.push(best.group === i ? [unit, later[1]] : [later[0], unit]); });
                });
                todo = rest;
                todo.unshift(best.group === i ? [best.two[0], other] : [other, best.two[0]]);
            }
        }
        var out = [];
        groups.forEach(function (group) {
            group.forEach(function (unit) { out.push(unit); });
        });
        return out;
    }

    function geometry(st) {
        var geo = st.geo;
        var shadowed = !!st.opts.shadow;
        if (geo && geo.items === st.items && geo.count === st.items.length && geo.shadowed === shadowed) return geo;
        var units = [];
        var items = st.items;
        var tried = 0;
        function add(built, i) {
            (Array.isArray(built) ? built : built ? [built] : []).forEach(function (unit) {
                unit.seq = i;
                unit.no = units.length;
                units.push(unit);
            });
        }
        for (var i = 0; i < items.length; i++) {
            var item = items[i];
            var build = BUILD[item[0]];
            if (!build) continue;
            // eine Folge von face() mit gleichen Optionen (STL Dreieck fuer Dreieck): als ein Koerper
            if (item[0] === "face" && i >= tried) {
                var key = optionKey(item[2]);
                var end = i + 1;
                while (key !== null && end < items.length && items[end][0] === "face" && optionKey(items[end][2]) === key) end++;
                if (end - i >= 4) {
                    var merged = null;
                    try {
                        merged = mergeFaces(items.slice(i, end));
                    } catch (e) {
                        merged = null;
                    }
                    if (merged) {
                        add(merged, i);
                        i = end - 1;
                        continue;
                    }
                }
                tried = end; // die Flaechen dieser Folge bleiben einzeln
            }
            try {
                add(build(item[1], item[2] || {}, item[3]), i);
            } catch (e) {
                /* ein einzelner Koerper darf die Zeichnung nicht anhalten */
            }
        }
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
        try {
            units = resolve(units);
        } catch (e) {
            /* dann bleibt es bei den ganzen Koerpern */
        }
        var shadow = shadowed ? drops(units) : null;
        (shadow || []).forEach(function (ring) {
            ring.forEach(function (p) {
                var away = Math.sqrt((p[0] - center[0]) * (p[0] - center[0]) + (p[1] - center[1]) * (p[1] - center[1]));
                if (away > reach) reach = away;
            });
        });
        st.geo = { items: st.items, count: st.items.length, units: units, center: center, reach: reach, rise: units.length ? max[2] - min[2] : 0, shadowed: shadowed, shadow: shadow };
        return st.geo;
    }

    /** Schatten auf dem Boden (die tiefste Stelle der Koerper), Licht von links vorn oben und fest
     *  im Raum: je Koerper die Huelle seiner Ecken, entlang des Lichts auf den Boden gelegt. Was
     *  flach auf dem Boden liegt, bekommt ground - es wird vor dem Schatten gezeichnet. */
    function drops(units) {
        var floor = Infinity;
        var span = 1e-9;
        units.forEach(function (unit) {
            if (unit.kind === "label" || unit.kind === "dim") return;
            if (unit.min[2] < floor) floor = unit.min[2];
            for (var k = 0; k < 3; k++) span = Math.max(span, unit.max[k] - unit.min[k]);
        });
        var rings = [];
        if (floor === Infinity) return rings;
        var SUN = [0.35, 0.25]; // Versatz des Schattens je Hoehe ueber dem Boden
        var toLight = [-SUN[0], -SUN[1], 1];
        var tl = Math.sqrt(dot(toLight, toLight));
        toLight = [toLight[0] / tl, toLight[1] / tl, toLight[2] / tl];
        var e1 = cross(toLight, [0, 0, 1]);
        var el = Math.sqrt(dot(e1, e1));
        e1 = [e1[0] / el, e1[1] / el, e1[2] / el];
        var e2 = cross(toLight, e1);
        units.forEach(function (unit) {
            if (unit.kind === "label" || unit.kind === "dim") return;
            if (unit.max[2] - floor <= span * 1e-6) {
                unit.ground = true;
                return;
            }
            var uo = (unit.whole || unit).o;
            if (unit.kind === "line" || uo.glass || uo.shadow === false || uo.fill === "none") return;
            var pts = unit.verts;
            if (unit.kind === "sphere") {
                // Kugel: der Kreis quer zum Licht wirft den Schatten
                pts = [];
                for (var i = 0; i < 24; i++) {
                    var a = (2 * Math.PI * i) / 24, ca = Math.cos(a) * unit.r, sa = Math.sin(a) * unit.r;
                    pts.push([unit.c[0] + e1[0] * ca + e2[0] * sa, unit.c[1] + e1[1] * ca + e2[1] * sa, unit.c[2] + e1[2] * ca + e2[2] * sa]);
                }
            }
            var ring = hull(
                pts.map(function (p) {
                    var h = p[2] - floor;
                    return [p[0] + SUN[0] * h, p[1] + SUN[1] * h];
                })
            );
            if (ring.length > 2) {
                rings.push(
                    ring.map(function (q) {
                        return [q[0], q[1], floor];
                    })
                );
            }
        });
        return rings;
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
            if (st.motion) st.motion.stop();
            st.viewKey = key;
            st.view = { yaw: home.yaw, pitch: home.pitch };
            st.tight = false;
            st.zoom = null; // eine andere Ausgangsansicht zeigt wieder alles
        }
        st.home = home;
        return st.view;
    }

    /* ---- Reihenfolge: von hinten nach vorn ----------------------------------------- */
    /** 1: a liegt hinter b (a zuerst zeichnen), -1: umgekehrt, 0: keine Aussage / egal */
    function behind(a, b, V) {
        var tol = Math.max(a.tol, b.tol);
        // Huellen entlang einer Achse getrennt
        for (var k = 0; k < 3; k++) {
            if (Math.abs(V[k]) <= 1e-6) continue;
            if (a.max[k] <= b.min[k] + tol) return V[k] > 0 ? 1 : -1;
            if (b.max[k] <= a.min[k] + tol) return V[k] > 0 ? -1 : 1;
        }
        // eine Flaeche des einen Koerpers trennt beide
        var list = parting(a, b, tol);
        for (var i = 0; i < list.length; i++) {
            var s = dot(list[i], V);
            if (Math.abs(s) > 1e-6) return s > 0 ? 1 : -1; // b auf der Seite des Betrachters: a dahinter
        }
        return nearly(a, b, V, tol);
    }

    /** Normalen der Flaechen, die zwei Koerper sauber trennen (von a nach b). Haengt nicht vom Blick
     *  ab - wird je Paar gemerkt. */
    function parting(a, b, tol) {
        var memo = a.parting || (a.parting = {});
        if (memo[b.no]) return memo[b.no];
        var list = [];
        function split(from, other, sign) {
            from.planes.forEach(function (plane) {
                for (var j = 0; j < other.verts.length; j++) {
                    if (dot(plane.n, other.verts[j]) - plane.d < -tol) return;
                }
                list.push([plane.n[0] * sign, plane.n[1] * sign, plane.n[2] * sign]);
            });
        }
        split(a, b, 1);
        split(b, a, -1);
        return (memo[b.no] = list);
    }

    /** Richtungen der laengsten Kanten (hoechstens sechs) */
    function directions(unit) {
        if (unit.dirs) return unit.dirs;
        var list = [];
        (unit.faces || []).forEach(function (face) {
            face.idx.forEach(function (i, k) {
                var p = unit.verts[i], q = unit.verts[face.idx[(k + 1) % face.idx.length]];
                var d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
                var l = Math.sqrt(dot(d, d));
                if (l > 0) list.push([[d[0] / l, d[1] / l, d[2] / l], l]);
            });
        });
        list.sort(function (x, y) { return y[1] - x[1]; });
        unit.dirs = [];
        for (var i = 0; i < list.length && unit.dirs.length < 6; i++) {
            var fresh = unit.dirs.every(function (d) { return Math.abs(dot(d, list[i][0])) < 0.999; });
            if (fresh) unit.dirs.push(list[i][0]);
        }
        return unit.dirs;
    }

    /** Die Richtungen, in denen sich zwei Koerper am wenigsten ueberdecken, beste zuerst:
     *  { n: zeigt von a nach b, gap: Luft (negativ: so tief stecken sie ineinander), part: Anteil
     *  daran an der Dicke des duenneren }. Haengt nicht vom Blick ab - wird je Paar gemerkt. */
    function gaps(a, b) {
        var memo = a.gaps || (a.gaps = {});
        if (memo[b.no]) return memo[b.no];
        var list = [];
        function span(unit, n) {
            var lo = Infinity, hi = -Infinity;
            unit.verts.forEach(function (p) {
                var v = dot(n, p);
                if (v < lo) lo = v;
                if (v > hi) hi = v;
            });
            return unit.r && unit.kind === "sphere" ? [dot(n, unit.c) - unit.r, dot(n, unit.c) + unit.r] : [lo, hi];
        }
        function test(n) {
            var p = span(a, n), q = span(b, n);
            var ahead = q[0] - p[1], back = p[0] - q[1];
            var gap = Math.max(ahead, back);
            var thin = Math.min(p[1] - p[0], q[1] - q[0]);
            if (thin < a.tol + b.tol) thin = Math.max(p[1] - p[0], q[1] - q[0]); // freie Flaeche
            list.push({ n: ahead >= back ? n : [-n[0], -n[1], -n[2]], gap: gap, part: gap >= 0 ? 0 : thin > 0 ? -gap / thin : 1 });
        }
        test([1, 0, 0]);
        test([0, 1, 0]);
        test([0, 0, 1]);
        [a, b].forEach(function (unit) {
            unit.planes.forEach(function (plane) { test(plane.n); });
        });
        directions(a).forEach(function (d) {
            directions(b).forEach(function (e) {
                var n = cross(d, e);
                var l = Math.sqrt(dot(n, n));
                if (l > 0.02) test([n[0] / l, n[1] / l, n[2] / l]);
            });
        });
        list.sort(function (x, y) { return y.gap - x.gap; });
        return (memo[b.no] = list.slice(0, 12));
    }

    /** Koerper, die nur ueber Kanten getrennt sind oder leicht ineinander stecken (Sparren auf der
     *  Wand, gekreuzte Balken): die Richtung mit der geringsten Ueberdeckung entscheidet. */
    function nearly(a, b, V, tol) {
        if (a.kind === "line" || b.kind === "line") return 0;
        var list = gaps(a, b);
        for (var i = 0; i < list.length; i++) {
            var s = dot(list[i].n, V);
            // sauber getrennt und von der Seite gesehen: die Bilder liegen nebeneinander
            if (Math.abs(s) < 1e-3) {
                if (list[i].gap >= -tol) return 0;
                continue;
            }
            if (list[i].part > 0.75) return 0;
            return s > 0 ? 1 : -1; // b liegt zum Betrachter hin: a dahinter
        }
        return 0;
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

    /** Umriss eines Koerpers im Bild (gewoelbte Huelle, gegen den Uhrzeigersinn) */
    function outline(unit) {
        return hull(unit.flat);
    }

    /** gewoelbte Huelle von Punkten in der Ebene, gegen den Uhrzeigersinn */
    function hull(points) {
        var pts = points.slice().sort(function (p, q) { return p[0] - q[0] || p[1] - q[1]; });
        if (pts.length < 3) return pts;
        function half(list) {
            var out = [];
            list.forEach(function (p) {
                while (out.length > 1) {
                    var a = out[out.length - 2], b = out[out.length - 1];
                    if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
                    out.pop();
                }
                out.push(p);
            });
            out.pop();
            return out;
        }
        return half(pts).concat(half(pts.reverse()));
    }

    /** Ueberdecken sich zwei Umrisse wirklich? Nur die Rechtecke zu vergleichen, ergibt bei schraegen
     *  Teilen (Sparren, Wangen) Reihenfolgen, die es nicht gibt - und daraus Kreise. */
    function covers(a, b) {
        if (a.kind === "sphere" || b.kind === "sphere") return true;
        var p = a.outline, q = b.outline;
        var eps = Math.min(Math.max(a.box[2] - a.box[0], a.box[3] - a.box[1]), Math.max(b.box[2] - b.box[0], b.box[3] - b.box[1])) * 1e-6;
        function parted(list, other) {
            for (var i = 0; i < list.length; i++) {
                var s = list[i], t = list[(i + 1) % list.length];
                var nx = t[1] - s[1], ny = s[0] - t[0];
                var l = Math.sqrt(nx * nx + ny * ny);
                if (l < 1e-12) continue;
                var min = Infinity, max = -Infinity;
                for (var k = 0; k < other.length; k++) {
                    var v = ((other[k][0] - s[0]) * nx + (other[k][1] - s[1]) * ny) / l;
                    if (v < min) min = v;
                    if (v > max) max = v;
                }
                if (min >= -eps || (list.length === 2 && max <= eps)) return true;
            }
            return false;
        }
        return !parted(p, q) && !parted(q, p);
    }

    function sorted(units, V) {
        var count = units.length;
        var after = []; // after[i] = Koerper, die erst nach i gezeichnet werden duerfen
        var ahead = []; // ahead[i] = Koerper, die vor i gezeichnet sein muessen
        var waits = [];
        var i, j;
        for (i = 0; i < count; i++) {
            units[i].outline = units[i].kind === "sphere" ? null : outline(units[i]);
            after.push([]);
            ahead.push([]);
            waits.push(0);
        }
        for (i = 0; i < count; i++) {
            for (j = i + 1; j < count; j++) {
                var a = units[i], b = units[j];
                if (a.order !== b.order) continue;
                // nur wo sich die Bilder ueberdecken
                if (a.box[0] >= b.box[2] || b.box[0] >= a.box[2] || a.box[1] >= b.box[3] || b.box[1] >= a.box[3]) continue;
                if (!covers(a, b)) continue;
                var rel = behind(a, b, V);
                if (rel > 0) {
                    after[i].push(j);
                    ahead[j].push(i);
                    waits[j]++;
                } else if (rel < 0) {
                    after[j].push(i);
                    ahead[i].push(j);
                    waits[i]++;
                }
            }
        }
        var used = [];
        var out = [];
        // Kreis (verschraenkte Koerper): den Vorgaengern nachgehen, bis er geschlossen ist, und daraus
        // den hintersten nehmen
        function loosen(at) {
            var way = [];
            while (way.indexOf(at) < 0) {
                way.push(at);
                var back = -1;
                ahead[at].forEach(function (k) {
                    if (!used[k] && (back < 0 || units[k].depth < units[back].depth)) back = k;
                });
                if (back < 0) return at;
                at = back;
            }
            var first = at;
            way.slice(way.indexOf(at)).forEach(function (k) {
                if (units[k].depth < units[first].depth) first = k;
            });
            return first;
        }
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
            if (pick < 0 || units[blocked].order < units[pick].order) pick = loosen(blocked);
            used[pick] = true;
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
        function edgeLine(unit, edge, front, hidden, style, visible, from, to) {
            var seen = 0;
            edge.f.forEach(function (f) {
                if (front[f]) seen++;
            });
            var start = from || unit.flat[edge.a], stop = to || unit.flat[edge.b];
            var line = [start[0], start[1], stop[0], stop[1]];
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
            /** Stueck eines zerschnittenen Koerpers: was von dessen Flaechen und Kanten uebrig ist */
            cell: function (unit) {
                var whole = unit.whole;
                var uo = whole.o;
                var base = tone(whole);
                var hidden = hiddenMode(uo, base);
                var front = whole.front || (whole.front = facing(whole));
                unit.faces.forEach(function (face) {
                    if (base && front[face.f]) items.push(["poly", nums(unit, face.idx), fillStyle(shade(base, whole.faces[face.f].n), false)]);
                });
                if (uo.edges === false) return;
                var style = edgeStyle(whole);
                var visible = [];
                unit.segs.forEach(function (seg) {
                    edgeLine(whole, seg.edge, front, hidden, style, visible, flatten(seg.p), flatten(seg.q));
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
                // offene Haut (Netz): jede Flaeche ist von vorn oder hinten zu sehen
                var front = unit.twoSided
                    ? unit.faces.map(function () {
                          return true;
                      })
                    : facing(unit);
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
                        var n = unit.twoSided && dot(face.n, V) < 0 ? [-face.n[0], -face.n[1], -face.n[2]] : face.n;
                        items.push(["poly", nums(unit, face.idx), fillStyle(shade(base, n), glass)]);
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
        function paint(unit) {
            try {
                DRAW[unit.kind](unit);
            } catch (e) {
                /* s. o. */
            }
        }
        // Schatten auf dem Boden: nur von oben gesehen. Was flach auf dem Boden liegt, kommt zuerst,
        // dann der Schatten, dann der Rest - so faellt er auf den Boden, nie auf einen Koerper.
        var shadow = o.shadow && view.pitch > 0.5 && geo.shadow && geo.shadow.length ? geo.shadow : null;
        var later = [];
        sorted(bodies, V).forEach(function (unit) {
            if (shadow && !unit.ground) later.push(unit);
            else paint(unit);
        });
        if (shadow) {
            var ring = [];
            var counts = [];
            shadow.forEach(function (list) {
                list.forEach(function (p) {
                    var f = flatten(p);
                    ring.push(f[0], f[1]);
                    if (f[0] < bounds[0]) bounds[0] = f[0];
                    if (f[1] < bounds[1]) bounds[1] = f[1];
                    if (f[0] > bounds[2]) bounds[2] = f[0];
                    if (f[1] > bounds[3]) bounds[3] = f[1];
                });
                counts.push(list.length);
            });
            var light = (0.2126 * surface[0] + 0.7152 * surface[1] + 0.0722 * surface[2]) / 255;
            items.push(["shape", ring, { rings: counts, fill: [0, 0, 0], alpha: light > 0.5 ? 0.12 : 0.3 }]);
            later.forEach(paint);
        }

        /* Masse und Texte hinter einem Koerper: blass (behind: "faint"), wie sonst ("show") oder
           gar nicht ("hide"). Verdecken koennen die deckenden Koerper als Ganzes (nicht ihre Stuecke),
           Flaechen und Kugeln. Ein Punkt in einem Koerper gehoert zu ihm und bleibt sichtbar. */
        var screens = null;
        var gap = Math.max(geo.reach, geo.rise, 1e-9) * 1e-4;
        function occluders() {
            if (screens) return screens;
            screens = [];
            var mark = {};
            geo.units.forEach(function (unit) {
                var body = unit.whole || unit;
                if (body.screened === mark || unit.kind === "line" || unit.kind === "label" || unit.kind === "dim") return;
                body.screened = mark;
                if (body.o.glass || !tone(body)) return;
                if (body.kind === "sphere") {
                    screens.push({ sphere: true, c: body.c, r: body.r });
                    return;
                }
                var flat = body.flat || unit.flat;
                var list = [];
                body.faces.forEach(function (face) {
                    var c = dot(face.n, V);
                    if (Math.abs(c) < 1e-9) return;
                    var pts = face.idx.map(function (i) { return flat[i]; });
                    var box = [Infinity, Infinity, -Infinity, -Infinity];
                    pts.forEach(function (p) {
                        if (p[0] < box[0]) box[0] = p[0];
                        if (p[1] < box[1]) box[1] = p[1];
                        if (p[0] > box[2]) box[2] = p[0];
                        if (p[1] > box[3]) box[3] = p[1];
                    });
                    list.push({ pts: pts, box: box, n: face.n, d: face.d, c: c });
                });
                screens.push({ closed: body.kind === "solid" && !body.twoSided, faces: list });
            });
            return screens;
        }
        function inside(q, pts) {
            var hit = false;
            for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
                var a = pts[i], b = pts[j];
                if (a[1] > q[1] !== b[1] > q[1] && q[0] < ((b[0] - a[0]) * (q[1] - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit;
            }
            return hit;
        }
        /** liegt zwischen dem Punkt und dem Betrachter ein Koerper? */
        function covered(p) {
            var q = flatten(p);
            var list = occluders();
            for (var k = 0; k < list.length; k++) {
                var body = list[k];
                if (body.sphere) {
                    var w = [p[0] - body.c[0], p[1] - body.c[1], p[2] - body.c[2]];
                    var along = dot(w, V), rest = dot(w, w) - body.r * body.r;
                    if (rest > gap * body.r && along < 0 && along * along > rest) return true;
                    continue;
                }
                var front = 0, back = 0;
                body.faces.forEach(function (face) {
                    if (q[0] < face.box[0] || q[0] > face.box[2] || q[1] < face.box[1] || q[1] > face.box[3]) return;
                    if ((face.d - dot(face.n, p)) / face.c <= gap || !inside(q, face.pts)) return;
                    if (face.c > 0) front++;
                    else back++;
                });
                // geschlossen: hinein (Rueckseite) und wieder hinaus; mehr hinaus = der Punkt liegt darin
                if (body.closed ? back > 0 && back >= front : front + back > 0) return true;
            }
            return false;
        }
        function behindMode(uo) {
            return uo.behind === "show" || uo.behind === "hide" || uo.behind === "faint" ? uo.behind : o.behind || "faint";
        }
        function faint(uo) {
            var copy = {};
            for (var key in uo) copy[key] = uo[key];
            copy.faint = true;
            return copy;
        }

        // Beschriftung liegt oben
        var middle = flatten(geo.center);
        top.forEach(function (unit) {
            var mode = behindMode(unit.o);
            var hidden = false;
            if (mode !== "show") {
                if (unit.kind === "label") hidden = covered(unit.verts[0]);
                else {
                    // die gemessene Strecke: an fuenf Stellen geprueft, die Mehrheit entscheidet
                    var count = 0;
                    [0.1, 0.3, 0.5, 0.7, 0.9].forEach(function (t) {
                        if (covered(mix(unit.verts[0], unit.verts[1], t))) count++;
                    });
                    hidden = count >= 3;
                }
                if (hidden && mode === "hide") return;
            }
            if (unit.kind === "label") {
                items.push(["text", [unit.flat[0][0], unit.flat[0][1]], hidden ? faint(unit.o) : unit.o, unit.text]);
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
            var style = { dir: dir, offset: unit.o.offset, size: unit.o.size };
            if (hidden) style.faint = true;
            items.push(["dim", [a[0], a[1], b[0], b[1]], style, unit.text]);
        });

        if (!items.length || bounds[0] === Infinity) return { items: [], x: 0, y: 0, width: 1, height: 1, tall: 0 };

        // Rahmen: knapp um das Bild (flache Ansicht, nicht drehbar) oder einer, der fuer jede
        // Drehung um die Hochachse reicht. Beim Wechsel gleitet er von einem zum anderen (fit).
        var fit = !o.rotate ? 1 : st.anim ? Math.max(0, Math.min(1, st.anim.fit)) : st.tight ? 1 : 0;
        var x = bounds[0], y = bounds[1], width = bounds[2] - bounds[0], height = bounds[3] - bounds[1], tall = 0;
        if (fit < 1) {
            var half = geo.reach * Math.abs(Math.sin(pitch)) + (geo.rise / 2) * Math.cos(pitch);
            var free = [middle[0] - geo.reach, middle[1] - half, 2 * geo.reach, 2 * half];
            var reachUp = Math.max(Math.sqrt(4 * geo.reach * geo.reach + geo.rise * geo.rise), free[3]);
            tall = reachUp + (height - reachUp) * fit;
            x = free[0] + (x - free[0]) * fit;
            y = free[1] + (y - free[1]) * fit;
            width = free[2] + (width - free[2]) * fit;
            height = free[3] + (height - free[3]) * fit;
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
        return { items: items, x: x, y: y, width: width, height: height, tall: tall, tight: fit >= 1, room: 1 - fit };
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

    /* ---- Uebergaenge --------------------------------------------------------------- */
    var GLIDE = 320; // ms fuer den Wechsel der Ansicht
    var settle = []; // laufende Uebergaenge und offene Vollbilder - vor dem Druck beenden (s. u.)

    function quiet() {
        return doc.hidden || !window.requestAnimationFrame || !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    }

    function wrap(yaw) {
        return ((((yaw + 180) % 360) + 360) % 360) - 180;
    }

    function ease(t) {
        return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    }

    /* ---- Zoom ---------------------------------------------------------------------- */
    /* Der Zoom vergroessert den Massstab; Schrift und Linien bleiben so gross wie bei jeder Breite
       der Zeichenflaeche. Der Rahmen bleibt stehen und schneidet ab, was hinausragt.
       st.zoom = { z, u, v }: z = Faktor (1 bis ZOOM_MAX), u, v = Verschiebung als Anteil von Breite
       und Hoehe des Bildes - so bleibt der Ausschnitt nach Vollbild, Groessenaenderung und neuem
       Rechenlauf derselbe. Ein Punkt p des ganzen Bildes (Pixel, Zoom 1) liegt gezoomt bei
       C + (p - C) * z + (u * Breite, v * Hoehe), C = Mitte des Bildes. */
    var ZOOM_MAX = 8;
    var ZOOM_STEP = 1.5; // je Knopfdruck und Taste
    var ZOOM_WHEEL = 0.01; // je Pixel des Mausrads - so folgt der Zoom zwei Fingern auf dem Trackpad
    var ZOOM_NOTCH = 40; // eine Raste des Mausrads zaehlt hoechstens so viel (etwa ein Knopfdruck)
    var ONE = { z: 1, u: 0, v: 0 };

    /** z auf 1 bis ZOOM_MAX, die Verschiebung so, dass der Ausschnitt den Rahmen ganz fuellt */
    function fitZoom(z, u, v) {
        z = Math.max(1, Math.min(ZOOM_MAX, num(z, 1)));
        if (z < 1.001) return { z: 1, u: 0, v: 0 };
        var room = (z - 1) / 2;
        return { z: z, u: Math.max(-room, Math.min(room, num(u, 0))), v: Math.max(-room, Math.min(room, num(v, 0))) };
    }

    function zoomOf(st) {
        return st.opts.zoom && st.zoom && st.zoom.z > 1 ? st.zoom : null;
    }

    function sameZoom(a, b) {
        return Math.abs(a.z - b.z) < 0.001 && Math.abs(a.u - b.u) < 0.0001 && Math.abs(a.v - b.v) < 0.0001;
    }

    /** Zoom z: der Punkt der Zeichnung, der bei (fx, fy) lag, liegt danach bei (tx, ty). Mausrad und
     *  Knoepfe: derselbe Punkt; zwei Finger: er folgt ihrer Mitte. Pixel im Bild width x height. */
    function zoomFrom(zoom, z, fx, fy, tx, ty, width, height) {
        zoom = fitZoom(zoom.z, zoom.u, zoom.v);
        var cx = width / 2, cy = height / 2;
        // der Punkt des ganzen Bildes unter (fx, fy)
        var x1 = cx + (fx - cx - zoom.u * width) / zoom.z;
        var y1 = cy + (fy - cy - zoom.v * height) / zoom.z;
        z = Math.max(1, Math.min(ZOOM_MAX, num(z, 1)));
        return fitZoom(z, (tx - cx - (x1 - cx) * z) / width, (ty - cy - (y1 - cy) * z) / height);
    }

    /** Ausschnitt um dx, dy Pixel des Bildes verschieben */
    function panZoom(zoom, dx, dy, width, height) {
        return fitZoom(zoom.z, zoom.u + dx / width, zoom.v + dy / height);
    }

    /** Faktor fuer ein Ereignis des Mausrads (Zeilen und Seiten in Pixel umgerechnet) */
    function wheelZoom(event, height) {
        var mode = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height || 400 : 1;
        var delta = num(event.deltaY, 0) * mode;
        return Math.exp(-Math.max(-ZOOM_NOTCH, Math.min(ZOOM_NOTCH, delta)) * ZOOM_WHEEL);
    }

    function mixZoom(a, b, t) {
        return fitZoom(a.z * Math.pow(b.z / a.z, t), a.u + (b.u - a.u) * t, a.v + (b.v - a.v) * t);
    }

    /** Fuer die Zeichenflaeche: der gezoomte Punkt liegt bei p * z + (x, y); null ohne Zoom */
    function zoomPlace(st, width, height) {
        var zoom = zoomOf(st);
        if (!zoom || !(width > 0) || !(height > 0)) return null;
        return { z: zoom.z, x: (width / 2) * (1 - zoom.z) + zoom.u * width, y: (height / 2) * (1 - zoom.z) + zoom.v * height };
    }

    /** Blick, Rahmen und Zoom gleiten lassen. Solange es laeuft, steht in st.anim.fit, wie weit der
     *  Rahmen schon knapp ist (0 = Rahmen zum Drehen, 1 = knapp um das Bild) - lower() liest das. */
    function motion(st, link) {
        var job = null;
        var raf = 0;
        function fitNow() {
            if (!st.opts.rotate) return 1;
            return st.anim ? st.anim.fit : st.tight ? 1 : 0;
        }
        function zoomNow() {
            return st.zoom ? fitZoom(st.zoom.z, st.zoom.u, st.zoom.v) : ONE;
        }
        /** hold: Massstab und Rahmen bleiben stehen - nur das Bild neu */
        function show(hold) {
            if (hold) link.turn(st);
            else link.redraw(st);
        }
        function stop() {
            if (raf) window.cancelAnimationFrame(raf);
            raf = 0;
            job = null;
            st.anim = null;
            var at = settle.indexOf(finish);
            if (at >= 0) settle.splice(at, 1);
        }
        /** sofort ans Ziel (Druck) */
        function finish() {
            var j = job;
            stop();
            if (!j) return;
            if (j.to && st.view) {
                st.view.yaw = j.to.yaw;
                st.view.pitch = j.to.pitch;
            }
            if (j.zoom) st.zoom = j.zoom.to;
            st.tight = j.tight;
        }
        function tick(now) {
            raf = 0;
            var j = job;
            if (!j) return;
            if (!st.plot.isConnected || !st.view) {
                stop();
                return;
            }
            if (j.start === null) j.start = now;
            var t = j.ms > 0 ? Math.min(1, (now - j.start) / j.ms) : 1;
            var e = ease(t);
            if (j.to) {
                st.view.yaw = wrap(j.from.yaw + j.yaw * e);
                st.view.pitch = j.from.pitch + j.pitch * e;
            }
            if (j.zoom) st.zoom = mixZoom(j.zoom.from, j.zoom.to, e);
            // der Rahmen bleibt, solange er sich nicht aendert: Drehen im Rahmen zum Drehen, Zoom allein
            var hold = j.fit0 === j.fit1 && (!j.to || (!!st.opts.rotate && !j.fit0));
            if (t >= 1) {
                finish();
            } else {
                st.anim = { fit: j.fit0 + (j.fit1 - j.fit0) * e };
                raf = window.requestAnimationFrame(tick);
            }
            show(hold);
        }
        function begin(j) {
            j.start = null;
            job = j;
            st.anim = { fit: j.fit0 };
            if (settle.indexOf(finish) < 0) settle.push(finish);
            raf = window.requestAnimationFrame(tick);
        }
        /** zu einer Ansicht gleiten; tight: am Ende der knappe Rahmen (flache Ansicht per Knopf);
         *  zoom: Ziel des Zooms (ONE = ganze Zeichnung), sonst bleibt er */
        function go(to, tight, ms, zoom) {
            if (!st.view || !to) return;
            if (!zoom && job && job.zoom) zoom = job.zoom.to; // ein laufender Zoom kommt ans Ziel
            var fit0 = fitNow();
            var fit1 = !st.opts.rotate || tight ? 1 : 0;
            var from = { yaw: st.view.yaw, pitch: st.view.pitch };
            var target = { yaw: wrap(to.yaw), pitch: Math.max(-90, Math.min(90, to.pitch)) };
            var yaw = wrap(target.yaw - from.yaw);
            var pitch = target.pitch - from.pitch;
            var zoom0 = zoomNow();
            var zoom1 = zoom ? fitZoom(zoom.z, zoom.u, zoom.v) : null;
            var still = !zoom1 || sameZoom(zoom0, zoom1);
            stop();
            if (quiet() || (Math.abs(yaw) < 0.01 && Math.abs(pitch) < 0.01 && Math.abs(fit1 - fit0) < 0.001 && still)) {
                st.view.yaw = target.yaw;
                st.view.pitch = target.pitch;
                st.tight = !!tight;
                if (zoom1) st.zoom = zoom1;
                show(!!st.opts.rotate && !fit0 && !fit1);
                return;
            }
            begin({ from: from, to: target, yaw: yaw, pitch: pitch, fit0: fit0, fit1: fit1, tight: !!tight, ms: ms || GLIDE, zoom: still ? null : { from: zoom0, to: zoom1 } });
        }
        /** Pfeiltasten: Schritte sammeln sich, wenn schneller gedrueckt als gedreht wird */
        function by(yaw, pitch) {
            if (!st.view) return;
            var base = job && job.to ? job.to : st.view;
            go({ yaw: base.yaw + yaw, pitch: base.pitch + pitch }, false, 160);
        }
        /** Ziehen: der Blick folgt sofort; aus der flachen Ansicht heraus weitet sich der Rahmen */
        function drag(yaw, pitch) {
            if (!st.view) return;
            var fit0 = fitNow();
            if (job && job.zoom) st.zoom = job.zoom.to; // ein laufender Zoom ist gleich am Ziel
            if (job && (job.to || job.zoom)) stop(); // die Hand uebernimmt
            st.view.yaw = wrap(st.view.yaw + yaw);
            st.view.pitch = Math.max(-90, Math.min(90, st.view.pitch + pitch));
            st.tight = false;
            if (job) {
                link.redraw(st); // der Rahmen gleitet noch
            } else if (fit0 > 0.001 && !quiet()) {
                begin({ from: null, to: null, yaw: 0, pitch: 0, fit0: fit0, fit1: 0, tight: false, ms: 260 });
                link.redraw(st);
            } else {
                st.anim = null;
                show(!!st.opts.rotate && fit0 <= 0.001);
            }
        }
        /** Ziel eines laufenden Zooms, sonst der jetzige - Tasten sammeln sich wie beim Drehen */
        function zoomTarget() {
            return job && job.zoom ? job.zoom.to : zoomNow();
        }
        /** zoomen: ms > 0 gleitet, sonst sofort (Mausrad, Finger). Laeuft gerade ein Wechsel der
         *  Ansicht, kommt der Zoom dort mit. */
        function zoomTo(target, ms) {
            target = fitZoom(target.z, target.u, target.v);
            if (job && (job.to || !job.zoom)) {
                if (job.zoom) job.zoom.to = target;
                else st.zoom = target;
                return;
            }
            var from = zoomNow();
            stop();
            if (!ms || quiet() || sameZoom(from, target)) {
                st.zoom = target;
                show(true);
                return;
            }
            var fit = fitNow();
            begin({ from: null, to: null, yaw: 0, pitch: 0, fit0: fit, fit1: fit, tight: !!st.tight, ms: ms, zoom: { from: from, to: target } });
        }
        return { go: go, by: by, drag: drag, stop: stop, zoom: zoomTo, zoomTarget: zoomTarget };
    }

    /* ---- Vollbild ------------------------------------------------------------------ */
    /** Die Zeichnung zieht in einen Dialog ueber der ganzen Seite und nutzt dort die ganze Flaeche
     *  (auch ueber maxWidth/maxHeight hinaus); Schliessen (Knopf, Esc) stellt sie zurueck an ihren
     *  Platz. Mit dem Finger laesst sie sich dort auch kippen - die Seite blaettert ja nicht. */
    function fullView(st, link) {
        var dialog = null;
        var mark = null;
        var modal = false;
        var button = doc.createElement("button");
        button.type = "button";
        button.className = "djs-draw__save djs-draw__full";
        function label() {
            button.textContent = st.fullscreen ? (link.german ? "Schließen" : "Close") : link.german ? "Vollbild" : "Full screen";
            button.setAttribute("aria-expanded", st.fullscreen ? "true" : "false");
        }
        function resized() {
            link.redraw(st);
        }
        function focus(el) {
            try {
                el.focus({ preventScroll: true });
            } catch (e) {
                /* ohne Fokus geht es auch */
            }
        }
        function open() {
            if (st.fullscreen || !st.holder.parentNode || !doc.body) return;
            dialog = doc.createElement("dialog");
            dialog.className = "djs-draw__dialog";
            dialog.setAttribute("aria-label", st.opts.title || (link.german ? "Zeichnung" : "Drawing"));
            mark = doc.createComment("djs-draw");
            st.holder.parentNode.insertBefore(mark, st.holder);
            dialog.appendChild(st.holder);
            doc.body.appendChild(dialog);
            st.fullscreen = true;
            st.holder.classList.add("djs-draw--full");
            doc.documentElement.classList.add("djs-draw-locked");
            dialog.addEventListener("close", close);
            dialog.addEventListener("keydown", function (event) {
                // ohne showModal schliesst Esc nicht von selbst
                if (event.key === "Escape" && !modal) close();
            });
            try {
                dialog.showModal();
                modal = true;
            } catch (e) {
                modal = false;
                dialog.setAttribute("open", "");
            }
            window.addEventListener("resize", resized);
            settle.push(close);
            label();
            focus(st.opts.rotate ? st.plot : button);
            link.redraw(st);
        }
        function close() {
            if (!st.fullscreen) return;
            st.fullscreen = false;
            st.holder.classList.remove("djs-draw--full");
            if (mark && mark.parentNode) mark.parentNode.replaceChild(st.holder, mark);
            else st.holder.remove(); // die Seite hat den Platz inzwischen neu gebaut
            mark = null;
            var box = dialog;
            dialog = null;
            if (box) {
                try {
                    if (box.open) box.close();
                } catch (e) {
                    /* s. u. */
                }
                box.remove();
            }
            window.removeEventListener("resize", resized);
            var at = settle.indexOf(close);
            if (at >= 0) settle.splice(at, 1);
            if (!doc.querySelector(".djs-draw__dialog")) doc.documentElement.classList.remove("djs-draw-locked");
            label();
            if (st.holder.isConnected) focus(button);
            link.redraw(st);
        }
        button.addEventListener("click", function () {
            if (st.fullscreen) close();
            else open();
        });
        label();
        return { button: button, close: close };
    }

    /* ---- Leiste und Bedienung -------------------------------------------------------- */
    var ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }; // Blickrichtung

    /** Stufe als Prozent in der Schreibweise der Seite */
    var percentFormat = null;
    function percent(z) {
        try {
            if (!percentFormat) percentFormat = new Intl.NumberFormat(doc.documentElement.lang || undefined, { style: "percent", maximumFractionDigits: 0 });
            return percentFormat.format(z);
        } catch (e) {
            return Math.round(z * 100) + " %";
        }
    }

    /** Zoom ueber die Bewegung: gleitet mit den Wechseln der Ansicht und vor dem Druck ans Ziel */
    function zoomer(st) {
        function size() {
            var svg = st.svg;
            return svg ? [num(svg.getAttribute("width"), 0), num(svg.getAttribute("height"), 0)] : [0, 0];
        }
        return {
            size: size,
            /** um factor; der Punkt (x, y) des Bildes bleibt stehen (ohne Angabe die Mitte) */
            by: function (factor, x, y, ms) {
                var s = size();
                if (!s[0] || !s[1]) return;
                var base = st.motion.zoomTarget();
                if (x === undefined || y === undefined) {
                    x = s[0] / 2;
                    y = s[1] / 2;
                }
                st.motion.zoom(zoomFrom(base, base.z * factor, x, y, x, y, s[0], s[1]), ms);
            },
            /** Ausschnitt um dx, dy Pixel des Bildes verschieben */
            pan: function (dx, dy) {
                var s = size();
                if (s[0] && s[1]) st.motion.zoom(panZoom(st.motion.zoomTarget(), dx, dy, s[0], s[1]), 0);
            },
            /** zwei Finger: vom Zoom start aus auf z, der Punkt unter (fx, fy) folgt nach (tx, ty) */
            pinch: function (start, z, fx, fy, tx, ty) {
                var s = size();
                if (s[0] && s[1]) st.motion.zoom(zoomFrom(start, z, fx, fy, tx, ty, s[0], s[1]), 0);
            },
            reset: function (ms) {
                st.motion.zoom(ONE, ms);
            },
        };
    }

    /** Pos1, Doppelklick, "Zuruecksetzen": Ausgangsansicht und ganze Zeichnung */
    function goHome(st) {
        if (st.opts.rotate && st.home) st.motion.go(st.home, false, 0, ONE);
        else st.zoomer.reset(GLIDE);
    }

    /** Leiste: "−", Stufe (zurueck auf die ganze Zeichnung), "+" */
    function zoomTools(st, link) {
        var german = link.german;
        var box = doc.createElement("span");
        box.className = "djs-draw__zoom";
        box.setAttribute("role", "group");
        box.setAttribute("aria-label", "Zoom");
        function make(text, name, title, action) {
            var button = doc.createElement("button");
            button.type = "button";
            button.className = "djs-draw__view djs-draw__zoom-step";
            button.textContent = text;
            if (name) button.setAttribute("aria-label", name);
            button.title = title;
            button.addEventListener("click", function () {
                if (button.getAttribute("aria-disabled") !== "true") action();
            });
            box.appendChild(button);
            return button;
        }
        var out = make("−", german ? "Verkleinern" : "Zoom out", german ? "Verkleinern (−)" : "Zoom out (−)", function () {
            st.zoomer.by(1 / ZOOM_STEP, undefined, undefined, 160);
        });
        var level = make("", "", german ? "Ganze Zeichnung zeigen (0)" : "Show the whole drawing (0)", function () {
            st.zoomer.reset(GLIDE);
        });
        level.classList.add("djs-draw__zoom-level");
        var into = make("+", german ? "Vergrößern" : "Zoom in", german ? "Vergrößern (+, Strg + Mausrad, zwei Finger)" : "Zoom in (+, Ctrl + wheel, two fingers)", function () {
            st.zoomer.by(ZOOM_STEP, undefined, undefined, 160);
        });
        return { box: box, out: out, level: level, into: into };
    }

    function showZoom(tools, zoom, german) {
        var z = zoom ? zoom.z : 1;
        var text = percent(z);
        if (tools.level.textContent !== text) tools.level.textContent = text;
        tools.level.setAttribute("aria-label", text + " - " + (german ? "ganze Zeichnung zeigen" : "show the whole drawing"));
        // aria-disabled statt disabled: der Fokus bleibt auf dem Knopf
        tools.out.setAttribute("aria-disabled", z > 1 ? "false" : "true");
        tools.level.setAttribute("aria-disabled", z > 1 ? "false" : "true");
        tools.into.setAttribute("aria-disabled", z < ZOOM_MAX - 0.001 ? "false" : "true");
    }

    function keysLabel(turn, zoom, german) {
        if (turn && zoom) return german ? "Ansicht mit den Pfeiltasten drehen, mit Plus und Minus zoomen, Strg + Pfeiltasten verschieben, Pos1 setzt zurück" : "turn the view with the arrow keys, zoom with plus and minus, Ctrl + arrow keys move, Home resets";
        if (turn) return german ? "Ansicht mit den Pfeiltasten drehen, Pos1 setzt zurück" : "turn the view with the arrow keys, Home resets";
        return german ? "mit Plus und Minus zoomen, Pfeiltasten verschieben den Ausschnitt, Pos1 setzt zurück" : "zoom with plus and minus, arrow keys move the detail, Home resets";
    }

    function hintText(st, turn, zoomed, german) {
        if (!zoomed) return turn ? (german ? "Zum Drehen ziehen" : "Drag to turn") : "";
        var coarse = !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
        if (turn) return coarse ? (german ? "Ein Finger dreht, zwei verschieben" : "One finger turns, two move") : german ? "Umschalt + Ziehen verschiebt" : "Shift + drag moves";
        return coarse && !st.fullscreen ? (german ? "Mit zwei Fingern verschieben" : "Move with two fingers") : german ? "Zum Verschieben ziehen" : "Drag to move";
    }

    function attach(st, link) {
        var on = !!st.opts.rotate;
        var zoomable = !!st.opts.zoom;
        var plot = st.plot;
        if (!st.motion) st.motion = motion(st, link);
        if (!st.zoomer) st.zoomer = zoomer(st);
        var move = st.motion;
        var zoomed = !!zoomOf(st);
        plot.classList.toggle("djs-draw__plot--rotate", on);
        plot.classList.toggle("djs-draw__plot--zoom", zoomable && !on);
        plot.classList.toggle("is-zoomed", zoomed);
        if (on || zoomable) {
            plot.tabIndex = 0;
            plot.setAttribute("role", "group");
            plot.setAttribute("aria-label", (st.opts.title ? st.opts.title + " - " : "") + keysLabel(on, zoomable, link.german));
        } else if (st.grip) {
            plot.removeAttribute("tabindex");
            plot.removeAttribute("role");
            plot.removeAttribute("aria-label");
        }

        // Leiste: Hinweis und "Ansicht zuruecksetzen"
        if ((on || zoomable) && !st.turnTools && link.toolbar(st)) {
            var hint = doc.createElement("span");
            hint.className = "djs-draw__hint";
            var reset = doc.createElement("button");
            reset.type = "button";
            reset.className = "djs-draw__save djs-draw__reset";
            reset.textContent = link.german ? "Zurücksetzen" : "Reset";
            reset.addEventListener("click", function () {
                goHome(st);
            });
            st.tools.insertBefore(reset, st.tools.firstChild);
            st.tools.insertBefore(hint, reset);
            st.turnTools = [hint, reset];
        } else if (!(on || zoomable) && st.turnTools) {
            st.turnTools.forEach(function (el) {
                el.remove();
            });
            st.turnTools = null;
            link.trim(st);
        }
        if (st.turnTools) {
            var text = hintText(st, on, zoomed, link.german);
            if (st.turnTools[0].textContent !== text) st.turnTools[0].textContent = text;
            st.turnTools[0].hidden = !text;
        }
        // Knoepfe zum Wechsel der Ansicht (views) - sie zeigen wieder die ganze Zeichnung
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
                    if (target) move.go(target, name !== "3d", 0, ONE);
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
        // Zoom: "−", Stufe, "+" hinter den Ansichten (zoom: false schaltet ihn ab)
        if (zoomable && !st.zoomTools && link.toolbar(st)) {
            st.zoomTools = zoomTools(st, link);
            st.tools.insertBefore(st.zoomTools.box, st.viewTools ? st.viewTools.box.nextSibling : st.tools.firstChild);
        } else if (!zoomable && st.zoomTools) {
            st.zoomTools.box.remove();
            st.zoomTools = null;
            link.trim(st);
        }
        if (st.zoomTools) showZoom(st.zoomTools, zoomOf(st), link.german);
        // "Zuruecksetzen" nur ohne die Knoepfe der Ansichten - dort fuehren "3D" und die Stufe zurueck
        if (st.turnTools) st.turnTools[1].hidden = !(turned(st) || zoomed) || !!st.viewTools;

        // Vollbild (fullscreen: false schaltet den Knopf ab)
        if (st.opts.fullscreen && !st.screen && link.toolbar(st)) {
            st.screen = fullView(st, link);
            var save = st.saveButton && st.saveButton.parentNode === st.tools ? st.saveButton : null;
            st.tools.insertBefore(st.screen.button, save);
        } else if (!st.opts.fullscreen && st.screen) {
            st.screen.close();
            st.screen.button.remove();
            st.screen = null;
            link.trim(st);
        }

        if (st.grip || !(on || zoomable)) return;
        st.grip = true;
        grip(st);
    }

    /** Maus, Finger, Tasten und Mausrad auf der Zeichnung - einmal je Flaeche; was gilt, steht in
     *  den Optionen des letzten Rechenlaufs */
    function grip(st) {
        var plot = st.plot;
        var move = st.motion;
        var zoom = st.zoomer;
        var touches = {}; // Finger auf der Zeichnung: id -> [x, y] (Bildschirm)
        var drag = null; // ein Zeiger dreht oder verschiebt: { id, x, y, touch, pan }
        var pinch = null; // zwei Finger: { ids, dist, at (Bild), zoom (beim Aufsetzen) }
        var gesture = null; // Safari: zwei Finger auf dem Trackpad

        /** Bildschirm -> Pixel des Bildes */
        function local(x, y) {
            var svg = st.svg;
            var s = zoom.size();
            if (!svg || !s[0]) return null;
            var box = svg.getBoundingClientRect();
            if (!box.width || !box.height) return null;
            return [((x - box.left) * s[0]) / box.width, ((y - box.top) * s[1]) / box.height];
        }
        function ratio() {
            var svg = st.svg;
            var box = svg ? svg.getBoundingClientRect() : null;
            return box && box.width ? zoom.size()[0] / box.width : 1;
        }
        function fingers() {
            return Object.keys(touches);
        }
        function capture(id) {
            try {
                plot.setPointerCapture(id);
            } catch (e) {
                /* ohne Fang geht es auch */
            }
        }
        function letGo() {
            drag = null;
            plot.classList.remove("is-turning", "is-panning");
        }
        function startPinch() {
            letGo();
            var ids = fingers();
            var a = touches[ids[0]], b = touches[ids[1]];
            var at = local((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
            if (!at) return;
            pinch = { ids: ids, dist: Math.max(8, Math.hypot(a[0] - b[0], a[1] - b[1])), at: at, zoom: move.zoomTarget() };
            plot.classList.add("is-panning");
        }
        function movePinch() {
            var a = touches[pinch.ids[0]], b = touches[pinch.ids[1]];
            if (!a || !b) return;
            var at = local((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
            if (!at) return;
            var dist = Math.max(8, Math.hypot(a[0] - b[0], a[1] - b[1]));
            zoom.pinch(pinch.zoom, (pinch.zoom.z * dist) / pinch.dist, pinch.at[0], pinch.at[1], at[0], at[1]);
        }

        plot.addEventListener("pointerdown", function (event) {
            var turn = !!st.opts.rotate;
            var touch = event.pointerType === "touch";
            if (touch && st.opts.zoom) {
                touches[event.pointerId] = [event.clientX, event.clientY];
                capture(event.pointerId);
                if (fingers().length === 2) {
                    startPinch();
                    return;
                }
                if (fingers().length > 2) return;
            }
            if (drag || pinch) return;
            if (!touch && event.button !== 0 && event.button !== 1) return;
            // verschieben: gezoomt mit Umschalt, mit der mittleren Taste oder - nicht drehbar - einfach ziehen
            var pan = !!zoomOf(st) && (event.shiftKey || event.button === 1 || !turn);
            if (!pan && (!turn || event.button !== 0)) return;
            // ein Finger, der nicht dreht, blaettert die Seite - nur im Vollbild verschiebt er
            if (pan && touch && !st.fullscreen) return;
            if (event.button === 1) event.preventDefault(); // kein Rollen mit der mittleren Taste
            drag = { id: event.pointerId, x: event.clientX, y: event.clientY, touch: touch, pan: pan };
            capture(event.pointerId);
            plot.classList.add(pan ? "is-panning" : "is-turning");
        });
        plot.addEventListener("pointermove", function (event) {
            var id = event.pointerId;
            if (touches[id]) touches[id] = [event.clientX, event.clientY];
            if (pinch) {
                if (pinch.ids.indexOf(String(id)) >= 0) movePinch();
                return;
            }
            if (!drag || id !== drag.id) return;
            var dx = event.clientX - drag.x, dy = event.clientY - drag.y;
            if (!dx && !dy) return;
            drag.x = event.clientX;
            drag.y = event.clientY;
            if (drag.pan) {
                var r = ratio();
                zoom.pan(dx * r, dy * r);
            } else if (st.opts.rotate) {
                // mit dem Finger nur um die Hochachse: senkrechtes Wischen bleibt dem Blaettern der Seite -
                // ausser im Vollbild, dort blaettert nichts
                move.drag(-dx * STEP, drag.touch && !st.fullscreen ? 0 : dy * STEP);
            }
        });
        var release = function (event) {
            var id = event.pointerId;
            delete touches[id];
            if (pinch && pinch.ids.indexOf(String(id)) >= 0) {
                // der andere Finger dreht nicht weiter - er hat eben noch gezoomt
                pinch = null;
                plot.classList.remove("is-panning");
            }
            if (drag && id === drag.id) letGo();
        };
        plot.addEventListener("pointerup", release);
        plot.addEventListener("pointercancel", release);
        plot.addEventListener("mousedown", function (event) {
            if (event.button === 1 && zoomOf(st)) event.preventDefault(); // kein Rollen mit der mittleren Taste
        });
        plot.addEventListener("dblclick", function () {
            if (st.opts.rotate || zoomOf(st)) goHome(st);
        });
        // Mausrad: auf der Seite nur mit Strg (Trackpad: zwei Finger) - sonst blaettert es die Seite
        plot.addEventListener(
            "wheel",
            function (event) {
                if (!st.opts.zoom || (!event.ctrlKey && !event.metaKey && !st.fullscreen)) return;
                var at = local(event.clientX, event.clientY);
                if (!at) return;
                event.preventDefault();
                zoom.by(wheelZoom(event, zoom.size()[1]), at[0], at[1], 0);
            },
            { passive: false }
        );
        // zwei Finger auf der Zeichnung: die Seite blaettert und zoomt nicht mit
        plot.addEventListener(
            "touchmove",
            function (event) {
                if (st.opts.zoom && event.touches && event.touches.length > 1 && event.cancelable) event.preventDefault();
            },
            { passive: false }
        );
        // Safari meldet zwei Finger auf dem Trackpad als Geste (statt Strg + Mausrad)
        plot.addEventListener("gesturestart", function (event) {
            if (!st.opts.zoom) return;
            event.preventDefault();
            var at = local(event.clientX, event.clientY);
            gesture = at ? { at: at, zoom: move.zoomTarget() } : null;
        });
        plot.addEventListener("gesturechange", function (event) {
            if (!st.opts.zoom) return;
            event.preventDefault();
            // Finger auf dem Bildschirm zoomen schon selbst (pinch)
            if (!gesture || pinch || fingers().length) return;
            zoom.pinch(gesture.zoom, gesture.zoom.z * num(event.scale, 1), gesture.at[0], gesture.at[1], gesture.at[0], gesture.at[1]);
        });
        plot.addEventListener("gestureend", function (event) {
            if (st.opts.zoom) event.preventDefault();
            gesture = null;
        });
        plot.addEventListener("keydown", function (event) {
            if (event.altKey || event.metaKey) return;
            var turn = !!st.opts.rotate;
            var can = !!st.opts.zoom && !event.ctrlKey;
            var key = event.key;
            var look = ARROWS[key];
            if (can && (key === "+" || key === "=" || key === "Add")) zoom.by(ZOOM_STEP, undefined, undefined, 160);
            else if (can && (key === "-" || key === "−" || key === "Subtract")) zoom.by(1 / ZOOM_STEP, undefined, undefined, 160);
            else if (can && key === "0") zoom.reset(160);
            else if (look && zoomOf(st) && (event.ctrlKey || !turn)) {
                // Ausschnitt verschieben: dorthin schauen, wohin der Pfeil zeigt
                var s = zoom.size();
                var part = event.shiftKey ? 0.02 : 0.1;
                zoom.pan(-look[0] * s[0] * part, -look[1] * s[1] * part);
            } else if (look && turn && !event.ctrlKey) {
                var step = event.shiftKey ? 5 : 15;
                move.by(-look[0] * step, -look[1] * step);
            } else if (key === "Home" && !event.ctrlKey && (turn || zoomOf(st))) goHome(st);
            else return;
            event.preventDefault();
        });
    }

    host._three({
        lower: lower,
        attach: attach,
        /** Lage des gezoomten Ausschnitts (Zeichenflaeche) */
        place: zoomPlace,
        /** fuer die Tests (tests/djs-draw-zoom.test.js): Rechnen des Zooms und die Uebergaenge */
        zoom: { fit: fitZoom, from: zoomFrom, pan: panZoom, wheel: wheelZoom, mix: mixZoom, MAX: ZOOM_MAX, STEP: ZOOM_STEP },
        motion: motion,
        /** vor dem Druck (die Zeichenflaeche ruft das vor dem Neuzeichnen) */
        settle: function () {
            settle.slice().forEach(function (done) {
                done();
            });
        },
    });
})();
