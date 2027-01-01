/*
 * Created on   : Fri Dec 18 2026
 * Author       : Daniel Jörg Schuppelius
 * Author Uri   : https://schuppelius.org
 * Filename     : djs-charts-repaint.test.js
 * License      : GNU General Public License v3 or later
 * License Uri  : http://www.gnu.org/licenses/gpl.html
 *
 * Tests fuer den Wechsel hell/dunkel in assets/js/djs-charts.js: node --test "tests/*.test.js"
 *
 * Das ganze Skript laeuft in einer nachgebildeten Seite (Chart.js, Stile, Beobachter, Uhr). Gezaehlt
 * wird, wie oft es Farben ueber Hilfselemente aufloest (readTheme) und Diagramme neu zeichnet.
 * 1. Klassen und Stile am <html>, die das Aussehen nicht aendern (Ladeblende, Navigation):
 *    nichts aufloesen, nichts neu zeichnen.
 * 2. Schema-Wechsel (data-theme), Systemeinstellung (auch mit light-dark()-Variablen, deren Text
 *    gleich bleibt), andere Schrift und Ausdruck: neu lesen und neu zeichnen.
 * 3. Ausdruck: Kasten hoechstens 660 px breit und 240 px hoch, danach wieder wie vorher. Liegende
 *    Balken mit mehr als sechs Zeilen und Diagramme mit festem Seitenverhaeltnis behalten ihre Hoehe.
 */
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const SOURCE = fs.readFileSync(path.join(__dirname, "..", "assets", "js", "djs-charts.js"), "utf8");

function page(extra = []) {
    const counts = { spans: 0, updates: 0 };
    const style = {
        root: { colorScheme: "light dark" },
        body: {
            color: "rgb(30, 30, 30)",
            fontFamily: "SiteFont, sans-serif",
            colorScheme: "",
            "--color-base-content": " light-dark(#1e1e1e, #eee)",
            "--color-base-100": " light-dark(#fff, #24262d)",
            "--color-primary": " #257de0",
            "--link-color": "",
        },
    };
    let timers = [];
    let observer = null;
    const windowListeners = {};
    const darkListeners = [];
    const dark = { matches: false, addEventListener: (type, fn) => darkListeners.push(fn) };

    const computed = (values) => ({
        ...values,
        getPropertyValue: (name) => values[name] ?? "",
    });
    const element = (tag) => ({
        tagName: tag.toUpperCase(),
        style: {},
        width: 0,
        height: 0,
        remove() {},
        getContext: () => ({
            clearRect() {},
            fillRect() {},
            getImageData: () => ({ data: [10, 20, 30, 255] }),
        }),
    });
    const root = {
        lang: "de-DE",
        attributes: {},
        setAttribute(name, value) {
            this.attributes[name] = value;
            if (observer) observer();
        },
    };
    const body = { appendChild() {} };
    const document = {
        readyState: "interactive",
        documentElement: root,
        body,
        createElement(tag) {
            if (tag === "span") counts.spans++;
            return element(tag);
        },
        querySelectorAll: () => [],
        addEventListener() {},
    };
    const chart = {
        config: { type: "line", options: { scales: {} } },
        data: { datasets: [], labels: [] },
        options: {},
        update(mode) {
            assert.equal(mode, "none");
            counts.updates++;
        },
        resize() {},
        draw() {},
    };
    const Chart = {
        defaults: {
            font: {},
            plugins: { legend: { labels: {} }, tooltip: {} },
            elements: { bar: {}, line: {}, point: {}, arc: {} },
            datasets: {},
        },
        instances: Object.assign({ 0: chart }, ...extra.map((c, i) => ({ [i + 1]: c }))),
        register() {},
    };
    const context = {
        Chart,
        document,
        Intl,
        getComputedStyle: (el) => computed(el === root ? style.root : style.body),
        matchMedia: () => dark,
        MutationObserver: function (callback) {
            this.observe = (target, options) => {
                assert.equal(target, root);
                assert.ok(options.attributes);
                observer = () => callback([]);
            };
        },
        addEventListener: (type, fn) => {
            windowListeners[type] = fn;
        },
        setTimeout: (fn) => {
            timers.push(fn);
            return timers.length;
        },
        clearTimeout: (id) => {
            if (id) timers[id - 1] = null;
        },
    };
    context.window = context;
    vm.createContext(context);
    vm.runInContext(SOURCE, context);

    const flush = () => {
        const due = timers;
        timers = [];
        due.forEach((fn) => fn && fn());
    };
    return {
        counts,
        style,
        root,
        flush,
        mutate: () => observer(),
        systemDark(on) {
            dark.matches = on;
            darkListeners.forEach((fn) => fn());
        },
        print: (type) => windowListeners[type](),
        reset() {
            counts.spans = 0;
            counts.updates = 0;
        },
    };
}

test("Beim Laden: Vorgaben einmal gelesen", () => {
    const p = page();
    assert.ok(p.counts.spans > 0, "readTheme beim Laden");
    assert.equal(p.counts.updates, 0);
});

test("Klassen und Stile ohne Wirkung auf das Aussehen: nichts aufloesen, nichts neu zeichnen", () => {
    const p = page();
    p.reset();
    for (let i = 0; i < 20; i++) {
        p.mutate(); // fader-continue, nav-compact, --fader-from ...
        p.flush();
    }
    assert.deepEqual(p.counts, { spans: 0, updates: 0 });
});

test("Schema-Wechsel am <html>: neu lesen und neu zeichnen", () => {
    const p = page();
    p.reset();
    p.style.root.colorScheme = "dark";
    p.style.body["--color-base-100"] = " #24262d";
    p.root.setAttribute("data-theme", "wallstreet-dark");
    p.flush();
    assert.ok(p.counts.spans > 0);
    assert.equal(p.counts.updates, 1);
    // gleich danach noch eine Klasse: kein zweites Mal
    p.reset();
    p.mutate();
    p.flush();
    assert.deepEqual(p.counts, { spans: 0, updates: 0 });
});

test("Systemeinstellung bei light-dark()-Variablen (Text der Variablen bleibt gleich)", () => {
    const p = page();
    p.reset();
    p.systemDark(true);
    p.flush();
    assert.ok(p.counts.spans > 0);
    assert.equal(p.counts.updates, 1);
});

test("Andere Schrift oder Textfarbe: neu zeichnen", () => {
    const p = page();
    p.reset();
    p.style.body.fontFamily = "Other, serif";
    p.mutate();
    p.flush();
    assert.equal(p.counts.updates, 1);
    p.reset();
    p.style.body.color = "rgb(240, 240, 240)";
    p.mutate();
    p.flush();
    assert.equal(p.counts.updates, 1);
});

test("Ausdruck: vorher und nachher neu zeichnen", () => {
    const p = page();
    p.reset();
    p.print("beforeprint");
    assert.ok(p.counts.updates >= 1, "vor dem Druck");
    const during = p.counts.updates;
    p.mutate();
    p.flush();
    assert.equal(p.counts.updates, during, "waehrend des Drucks keine weitere Neuzeichnung ohne Aenderung");
    p.print("afterprint");
    assert.ok(p.counts.updates > during, "nach dem Druck");
});

// Diagramm mit Kasten fuer den Ausdruck: Breite und Hoehe am Bildschirm, Groesse beim Neuzeichnen
function plotted({ width = 800, height = 352, style = {}, options = {}, labels = [] } = {}) {
    const box = { clientWidth: width, clientHeight: height, style: { ...style } };
    const chart = {
        canvas: { parentNode: box },
        config: { type: "bar", options: { scales: {} } },
        data: { datasets: [], labels },
        options: { maintainAspectRatio: false, ...options },
        sizes: [],
        update() {},
        resize() {
            this.sizes.push([box.style.width || "", box.style.height || ""]);
        },
        draw() {},
    };
    return { box, chart };
}

test("Ausdruck: Kasten hoechstens 660 px breit und 240 px hoch, danach wie vorher", () => {
    const d = plotted();
    const p = page([d.chart]);
    p.print("beforeprint");
    assert.deepEqual(d.chart.sizes.at(-1), ["660px", "240px"], "gezeichnet in der Groesse des Papiers");
    p.print("afterprint");
    assert.deepEqual(d.chart.sizes.at(-1), ["", ""], "danach wieder die Masse des Bildschirms");
});

test("Ausdruck: eigene Masse am Kasten kommen danach zurueck", () => {
    const d = plotted({ style: { width: "90%", height: "30rem" } });
    const p = page([d.chart]);
    p.print("beforeprint");
    assert.equal(d.box.style.height, "240px");
    p.print("afterprint");
    assert.deepEqual([d.box.style.width, d.box.style.height], ["90%", "30rem"]);
});

test("Ausdruck: niedriger Kasten bleibt, wie er ist", () => {
    const d = plotted({ width: 500, height: 200 });
    const p = page([d.chart]);
    p.print("beforeprint");
    assert.deepEqual(d.chart.sizes.at(-1), ["", ""]);
});

test("Ausdruck: liegende Balken behalten ihre Hoehe ab sieben Zeilen", () => {
    const labels = (n) => Array.from({ length: n }, (_, i) => "Zeile " + i);
    const viele = plotted({ options: { indexAxis: "y" }, labels: labels(7) });
    const wenige = plotted({ options: { indexAxis: "y" }, labels: labels(6) });
    const p = page([viele.chart, wenige.chart]);
    p.print("beforeprint");
    assert.equal(viele.box.style.height || "", "", "jede Zeile braucht Platz fuer ihre Beschriftung");
    assert.equal(wenige.box.style.height, "240px");
});

test("Ausdruck: festes Seitenverhaeltnis bestimmt die Hoehe selbst", () => {
    const d = plotted({ options: { maintainAspectRatio: true } });
    const p = page([d.chart]);
    p.print("beforeprint");
    assert.equal(d.box.style.height || "", "");
    assert.equal(d.box.style.width, "660px", "die Breite wird weiter begrenzt");
});
