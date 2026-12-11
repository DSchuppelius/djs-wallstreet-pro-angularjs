/*
 * Created on   : Fri Dec 11 2026
 * Author       : Daniel Jörg Schuppelius
 * Author Uri   : https://schuppelius.org
 * Filename     : djs-draw-zoom.test.js
 * License      : GNU General Public License v3 or later
 * License Uri  : http://www.gnu.org/licenses/gpl.html
 *
 * Tests fuer den Zoom der Koerper im Raum (assets/js/djs-draw-3d.js): node --test "tests/*.test.js"
 *
 * 1. Rechnen: Grenzen (1 bis 800 %, der Ausschnitt fuellt den Rahmen), der Punkt unter Maus oder
 *    Fingern bleibt stehen, Mausrad und Trackpad, Lage fuer die Zeichenflaeche.
 * 2. Uebergaenge: der Zoom gleitet, Tasten sammeln sich, ein Wechsel der Ansicht nimmt einen
 *    laufenden Zoom mit, Ziehen uebernimmt, der Druck beendet alles, "Bewegung reduzieren" springt.
 *
 * Die Datei laeuft in einem eigenen Kontext mit einer nachgebauten Zeichenflaeche (djsDraw._three)
 * und einer Uhr fuer requestAnimationFrame - ohne Browser.
 */
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const SOURCE = fs.readFileSync(path.join(__dirname, "..", "assets", "js", "djs-draw-3d.js"), "utf8");

/** Laedt djs-draw-3d.js; reduce: "Bewegung reduzieren" im System */
function load(reduce) {
    let module = null;
    const queue = new Map();
    let next = 1;
    const clock = { now: 0 };
    const context = {
        document: { hidden: false, documentElement: { lang: "de-DE" } },
        djsDraw: {
            _three(m) {
                module = m;
            },
        },
        requestAnimationFrame(fn) {
            queue.set(next, fn);
            return next++;
        },
        cancelAnimationFrame(id) {
            queue.delete(id);
        },
        matchMedia(query) {
            return { matches: !!reduce && /reduce/.test(query) };
        },
    };
    context.window = context;
    vm.createContext(context);
    vm.runInContext(SOURCE, context);
    assert.ok(module, "djs-draw-3d.js meldet sich bei der Zeichenflaeche an");
    /** Zeit vergehen lassen: Bild fuer Bild (16 ms) */
    module.run = (ms) => {
        const end = clock.now + ms;
        while (clock.now < end) {
            clock.now += 16;
            const due = [...queue.values()];
            queue.clear();
            due.forEach((fn) => fn(clock.now));
        }
    };
    return module;
}

/** eine drehbare Zeichnung (Ansicht iso) mit Zaehlern fuer das Neuzeichnen */
function drawing(three, opts) {
    const st = {
        opts: Object.assign({ rotate: true, zoom: true }, opts),
        plot: { isConnected: true },
        view: { yaw: 45, pitch: 35.264 },
        home: { yaw: 45, pitch: 35.264 },
        tight: false,
        zoom: null,
    };
    const link = {
        turns: 0,
        redraws: 0,
        turn() {
            this.turns++;
        },
        redraw() {
            this.redraws++;
        },
    };
    st.motion = three.motion(st, link);
    return { st, link, move: st.motion };
}

const near = (actual, expected, label, tol = 1e-6) => assert.ok(Math.abs(actual - expected) <= tol, `${label}: ${actual} statt ${expected}`);
const plain = (zoom) => (zoom ? { z: zoom.z, u: zoom.u, v: zoom.v } : null);

/** wohin ein Punkt p des ganzen Bildes gezoomt faellt */
function project(zoom, p, width, height) {
    return [width / 2 + (p[0] - width / 2) * zoom.z + zoom.u * width, height / 2 + (p[1] - height / 2) * zoom.z + zoom.v * height];
}

test("Grenzen: 100 bis 800 %, der Ausschnitt fuellt den Rahmen", () => {
    const { zoom } = load();
    assert.deepEqual(plain(zoom.fit(0.5, 0.3, -0.2)), { z: 1, u: 0, v: 0 }, "unter 100 %: ganze Zeichnung, keine Verschiebung");
    assert.deepEqual(plain(zoom.fit(1.0005, 0.1, 0.1)), { z: 1, u: 0, v: 0 }, "praktisch 100 %");
    assert.equal(zoom.fit(20, 0, 0).z, zoom.MAX, "hoechstens ZOOM_MAX");
    assert.equal(zoom.MAX, 8);
    // bei 300 % darf der Ausschnitt um eine Bildbreite wandern - nicht weiter
    assert.deepEqual(plain(zoom.fit(3, 5, -5)), { z: 3, u: 1, v: -1 });
    assert.deepEqual(plain(zoom.fit("2", "0.2", null)), { z: 2, u: 0.2, v: 0 }, "Texte und Leeres werden gelesen");
    assert.deepEqual(plain(zoom.fit(NaN, NaN, NaN)), { z: 1, u: 0, v: 0 });
    // der Rahmen bleibt gefuellt: die Ecken des ganzen Bildes liegen ausserhalb oder auf dem Rahmen
    for (const [z, u, v] of [[2, 9, 9], [2, -9, -9], [5, 3, -1], [1.5, 0.1, 0.4]]) {
        const fitted = zoom.fit(z, u, v);
        const a = project(fitted, [0, 0], 600, 400);
        const b = project(fitted, [600, 400], 600, 400);
        assert.ok(a[0] <= 1e-9 && a[1] <= 1e-9 && b[0] >= 600 - 1e-9 && b[1] >= 400 - 1e-9, `Rahmen gefuellt bei ${z}/${u}/${v}`);
    }
});

test("Mausrad und Knoepfe: der Punkt unter dem Zeiger bleibt stehen", () => {
    const { zoom } = load();
    const W = 591, H = 662;
    let state = zoom.fit(1, 0, 0);
    for (const [factor, x, y] of [[1.5, 200, 300], [1.5, 420, 120], [1.2, 300, 331], [0.8, 100, 600], [1.5, 590, 10]]) {
        const before = state;
        // der Punkt des ganzen Bildes unter (x, y)
        const p = [W / 2 + (x - W / 2 - before.u * W) / before.z, H / 2 + (y - H / 2 - before.v * H) / before.z];
        state = zoom.from(before, before.z * factor, x, y, x, y, W, H);
        const room = (state.z - 1) / 2;
        // stoesst der Ausschnitt an den Rand, gibt der Rahmen nach - sonst bleibt der Punkt genau stehen
        if (Math.abs(state.u) < room - 1e-9 && Math.abs(state.v) < room - 1e-9) {
            const q = project(state, p, W, H);
            near(q[0], x, "x bleibt");
            near(q[1], y, "y bleibt");
        }
    }
    // hinein und wieder heraus am selben Punkt: zurueck zum Anfang
    const a = zoom.fit(2, 0.1, -0.2);
    const b = zoom.from(zoom.from(a, 3, 250, 200, 250, 200, W, H), 2, 250, 200, 250, 200, W, H);
    near(b.z, 2, "z");
    near(b.u, 0.1, "u");
    near(b.v, -0.2, "v");
    // ganz heraus: wieder die ganze Zeichnung
    assert.deepEqual(plain(zoom.from(a, 0.5, 10, 10, 10, 10, W, H)), { z: 1, u: 0, v: 0 });
});

test("zwei Finger: der Punkt unter ihrer Mitte folgt ihr", () => {
    const { zoom } = load();
    const W = 500, H = 400;
    const start = zoom.fit(1.5, 0, 0);
    const from = [240, 180], to = [270, 200];
    const p = [W / 2 + (from[0] - W / 2 - start.u * W) / start.z, H / 2 + (from[1] - H / 2 - start.v * H) / start.z];
    const after = zoom.from(start, 3, from[0], from[1], to[0], to[1], W, H);
    assert.equal(after.z, 3);
    const q = project(after, p, W, H);
    near(q[0], to[0], "x folgt");
    near(q[1], to[1], "y folgt");
});

test("verschieben: in Pixeln, begrenzt; ohne Zoom nichts", () => {
    const { zoom } = load();
    const moved = zoom.pan(zoom.fit(2, 0, 0), 50, -20, 500, 400);
    near(moved.u, 0.1, "u");
    near(moved.v, -0.05, "v");
    assert.deepEqual(plain(zoom.pan(zoom.fit(2, 0, 0), 5000, 5000, 500, 400)), { z: 2, u: 0.5, v: 0.5 });
    assert.deepEqual(plain(zoom.pan(zoom.fit(1, 0, 0), 80, 80, 500, 400)), { z: 1, u: 0, v: 0 });
});

test("Mausrad: eine Raste etwa ein Knopfdruck, Trackpad fein, Zeilen und Seiten umgerechnet", () => {
    const { zoom } = load();
    const notch = zoom.wheel({ deltaY: -100, deltaMode: 0 }, 400);
    near(notch, Math.exp(0.4), "Raste hinein");
    near(zoom.wheel({ deltaY: 100, deltaMode: 0 }, 400), 1 / notch, "Raste heraus");
    near(zoom.wheel({ deltaY: -120, deltaMode: 0 }, 400), notch, "Windows: 120 je Raste, gleich begrenzt");
    near(zoom.wheel({ deltaY: -3, deltaMode: 1 }, 400), notch, "Firefox: drei Zeilen");
    near(zoom.wheel({ deltaY: -1, deltaMode: 2 }, 400), notch, "eine Seite");
    // Trackpad (Strg + Rad aus zwei Fingern): kleine Schritte, die der Bewegung folgen
    near(zoom.wheel({ deltaY: -5, deltaMode: 0 }, 400), Math.exp(0.05), "Trackpad");
    assert.equal(zoom.wheel({ deltaY: 0, deltaMode: 0 }, 400), 1);
    assert.equal(zoom.wheel({}, 400), 1, "ohne Angabe");
    assert.ok(Math.abs(Math.log(notch) - Math.log(zoom.STEP)) < 0.03, "eine Raste wie ein Knopfdruck (Faktor 1,5)");
});

test("Lage fuer die Zeichenflaeche: Mitte bleibt Mitte, ohne Zoom nichts", () => {
    const three = load();
    const st = { opts: { zoom: true }, zoom: null };
    assert.equal(three.place(st, 600, 400), null, "ohne Zoom");
    st.zoom = three.zoom.fit(2, 0, 0);
    const at = three.place(st, 600, 400);
    assert.equal(at.z, 2);
    // ein Punkt p liegt bei p * z + (x, y): die Mitte bleibt
    near(300 * at.z + at.x, 300, "Mitte x");
    near(200 * at.z + at.y, 200, "Mitte y");
    st.zoom = three.zoom.fit(2, 0.25, -0.1);
    const moved = three.place(st, 600, 400);
    near(300 * moved.z + moved.x, 300 + 0.25 * 600, "verschoben x");
    near(200 * moved.z + moved.y, 200 - 0.1 * 400, "verschoben y");
    st.opts.zoom = false;
    assert.equal(three.place(st, 600, 400), null, "zoom: false");
    st.opts.zoom = true;
    assert.equal(three.place(st, 0, 400), null, "noch ohne Groesse");
});

test("Zoom gleitet; der Rahmen bleibt dabei stehen", () => {
    const three = load();
    const { st, link, move } = drawing(three);
    move.zoom(three.zoom.fit(2, 0.1, 0), 160);
    three.run(64);
    assert.ok(st.zoom.z > 1 && st.zoom.z < 2, "unterwegs: " + st.zoom.z);
    three.run(200);
    assert.deepEqual(plain(st.zoom), { z: 2, u: 0.1, v: 0 });
    assert.ok(link.turns > 0, "Bild neu mit festem Rahmen");
    assert.equal(link.redraws, 0, "der Rahmen wird nicht neu eingepasst");
    assert.equal(st.anim, null, "fertig");
    // ohne ms sofort (Mausrad, Finger)
    move.zoom(three.zoom.fit(3, 0, 0), 0);
    assert.equal(st.zoom.z, 3);
    // nicht drehbar (nur views): auch dort bleibt der Rahmen
    const flat = drawing(three, { rotate: false });
    flat.move.zoom(three.zoom.fit(2, 0, 0), 0);
    assert.equal(flat.link.turns, 1);
    flat.move.zoom(three.zoom.fit(3, 0, 0), 160);
    three.run(300);
    assert.equal(flat.st.zoom.z, 3);
    assert.ok(flat.link.turns > 1, "gleitet mit festem Rahmen");
    assert.equal(flat.link.redraws, 0, "auch gleitend nicht neu eingepasst");
});

test("Tasten sammeln sich: das naechste Ziel baut auf dem laufenden auf", () => {
    const three = load();
    const { st, move } = drawing(three);
    move.zoom(three.zoom.fit(1.5, 0, 0), 160);
    three.run(32);
    assert.equal(move.zoomTarget().z, 1.5, "Ziel des laufenden Zooms");
    move.zoom(three.zoom.fit(move.zoomTarget().z * 1.5, 0, 0), 160);
    three.run(300);
    near(st.zoom.z, 2.25, "zweimal 150 %");
});

test("Wechsel der Ansicht: Zoom gleitet mit zurueck auf die ganze Zeichnung", () => {
    const three = load();
    const { st, move } = drawing(three);
    st.zoom = three.zoom.fit(3, 0.4, -0.3);
    move.go({ yaw: 0, pitch: 0 }, true, 0, { z: 1, u: 0, v: 0 });
    three.run(100);
    assert.ok(st.zoom.z > 1 && st.zoom.z < 3, "unterwegs: " + st.zoom.z);
    three.run(400);
    assert.deepEqual(plain(st.zoom), { z: 1, u: 0, v: 0 });
    assert.deepEqual({ yaw: st.view.yaw, pitch: st.view.pitch }, { yaw: 0, pitch: 0 });
    assert.equal(st.tight, true, "flache Ansicht: knapper Rahmen");
});

test("Drehen mit den Pfeiltasten nimmt einen laufenden Zoom mit ans Ziel", () => {
    const three = load();
    const { st, move } = drawing(three);
    move.zoom(three.zoom.fit(2, 0, 0), 160);
    three.run(32);
    move.by(15, 0); // Pfeiltaste waehrend des Zooms
    three.run(400);
    assert.equal(st.zoom.z, 2, "der Zoom kommt an");
    near(st.view.yaw, 60, "und die Drehung");
});

test("Zoom waehrend eines Wechsels der Ansicht: der Wechsel laeuft weiter", () => {
    const three = load();
    const { st, move } = drawing(three);
    move.go({ yaw: 90, pitch: 0 }, false, 0);
    three.run(64);
    move.zoom(three.zoom.fit(2, 0, 0), 160);
    three.run(400);
    near(st.view.yaw, 90, "Ansicht am Ziel");
    assert.equal(st.zoom.z, 2, "Zoom gesetzt");
});

test("Ziehen uebernimmt: ein laufender Zoom ist sofort am Ziel", () => {
    const three = load();
    const { st, move } = drawing(three);
    move.zoom(three.zoom.fit(2.5, 0.2, 0), 160);
    three.run(32);
    move.drag(-10, 0);
    assert.deepEqual(plain(st.zoom), { z: 2.5, u: 0.2, v: 0 });
    near(st.view.yaw, 35, "gedreht");
    three.run(200);
    assert.deepEqual(plain(st.zoom), { z: 2.5, u: 0.2, v: 0 }, "nichts gleitet weiter");
});

test("Druck: laufende Uebergaenge sind sofort am Ziel", () => {
    const three = load();
    const { st, move } = drawing(three);
    move.zoom(three.zoom.fit(4, 0, 0), 160);
    three.run(32);
    three.settle();
    assert.equal(st.zoom.z, 4);
    assert.equal(st.anim, null);
});

test("Bewegung reduzieren: der Zoom springt", () => {
    const three = load(true);
    const { st, move } = drawing(three);
    move.zoom(three.zoom.fit(2, 0, 0), 160);
    assert.equal(st.zoom.z, 2, "sofort");
    move.go(st.home, false, 0, { z: 1, u: 0, v: 0 });
    assert.equal(st.zoom.z, 1, "Zuruecksetzen springt ebenso");
});
