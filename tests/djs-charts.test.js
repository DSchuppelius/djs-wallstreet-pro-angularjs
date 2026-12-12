/*
 * Created on   : Thu Dec 10 2026
 * Author       : Daniel Jörg Schuppelius
 * Author Uri   : https://schuppelius.org
 * Filename     : djs-charts.test.js
 * License      : GNU General Public License v3 or later
 * License Uri  : http://www.gnu.org/licenses/gpl.html
 *
 * Tests fuer das Lesen von Zahlen in assets/js/djs-charts.js (num): node --test "tests/*.test.js"
 *
 * 1. Ohne den Zahlen-Baustein (window.djsNumber) liest num genau wie vorher.
 * 2. Technische Werte (Attribute, JSON) liest num auch mit dem Baustein wie vorher.
 * 3. Text fuer Leser (Tabellenzellen, Beschriftungen) liest num mit dem Baustein in der Schreibweise
 *    der Seite. Dafuer laedt der Test djs-number.js aus dem Post-Types-Plugin daneben; fehlt es, wird
 *    dieser Teil uebersprungen.
 */
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const SOURCE = fs.readFileSync(path.join(__dirname, "..", "assets", "js", "djs-charts.js"), "utf8");
const NUMBER_FILE = path.join(__dirname, "..", "..", "djs-wallstreet-pro-post-types", "assets", "js", "djs-number.js");
const HAS_MODULE = fs.existsSync(NUMBER_FILE);
const BLOCK = SOURCE.slice(SOURCE.indexOf("var commaDecimal"), SOURCE.indexOf("function fromAttributes"));
const LOCALES = ["de-DE", "en-US", "en-GB", "fr-FR", "es-ES", "it-IT", "nl-NL", "pt-PT", "da-DK", "sv-SE", "pl-PL", "tr-TR", "de-CH", "de-AT"];

// num aus djs-charts.js, so wie es die Seite in der Sprache lang ausfuehrt
function reader(lang, withModule) {
    const context = { document: { documentElement: { lang } } };
    context.window = context;
    vm.createContext(context);
    if (withModule) vm.runInContext(fs.readFileSync(NUMBER_FILE, "utf8"), context);
    vm.runInContext(
        "var digits = new Intl.NumberFormat(" + JSON.stringify(lang) + ", { maximumFractionDigits: 2 });" +
            "var number = { format: function (v) { return digits.format(v); } };" +
            BLOCK +
            "window.num = num;",
        context
    );
    return context.num;
}

// num vor dem Zahlen-Baustein
function before(lang) {
    const commaDecimal = new Intl.NumberFormat(lang, { maximumFractionDigits: 2 }).format(1.5).indexOf(",") >= 0;
    return (value, localized) => {
        if (typeof value === "number") return value;
        let text = String(value == null ? "" : value).trim().replace(/[^\d.,eE+-]/g, "");
        const comma = text.lastIndexOf(",");
        const dot = text.lastIndexOf(".");
        if (comma > dot || (localized && commaDecimal)) text = text.replace(/\./g, "").replace(",", ".");
        else if (comma >= 0) text = text.replace(/,/g, "");
        const n = parseFloat(text);
        return isFinite(n) ? n : null;
    };
}

// Feste Zufallsfolge, damit ein Fehler wiederholbar ist
function random(seed) {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

function samples() {
    const list = ["1.234,5", "1,234.5", "1.100", "1.5", "12,5 %", "\u22125", "-5", "€ 1.234,50", "ca. 3", "", "\u2014", "n/a", "1e5", "2020", "12 / 15", ".5", "1 234,5"];
    const parts = ["1", "2", "0", "9", "005", ".", ",", " ", "-", "\u2212", "e", "%", "€", "ca. ", "\u00a0", "\u202f", "x"];
    const next = random(11);
    for (let i = 0; i < 3000; i++) {
        let text = "";
        const n = 1 + Math.floor(next() * 9);
        for (let k = 0; k < n; k++) text += parts[Math.floor(next() * parts.length)];
        list.push(text);
    }
    return list;
}

// chosen aus djs-charts.js: welche Reihen nennt eine Angabe (lines, dashed)?
function chosenOf(wanted, names) {
    const source = SOURCE.slice(SOURCE.indexOf("function chosen("), SOURCE.indexOf("// Schreibt die Sprache der Seite"));
    const context = {};
    vm.createContext(context);
    vm.runInContext(source + "; this.chosen = chosen;", context);
    return Object.keys(context.chosen(wanted, names.map((name) => ({ name })))).map(Number);
}

test("Reihen nach Nummer oder Name (lines, dashed)", () => {
    const names = ["Besucher", "Seitenaufrufe", "Mögliche Bots (Seitenaufrufe)"];
    assert.deepEqual(chosenOf(["3"], names), [2]);
    assert.deepEqual(chosenOf([3, "Besucher"], names), [0, 2]);
    assert.deepEqual(chosenOf(["Mögliche Bots (Seitenaufrufe)"], names), [2]);
    assert.deepEqual(chosenOf([], names), []);
    assert.deepEqual(chosenOf(["0", "4", "Bots"], names), []);
});

test("Ohne den Zahlen-Baustein liest num wie vorher", () => {
    for (const lang of ["de-DE", "en-US", "fr-FR"]) {
        const num = reader(lang, false), old = before(lang);
        for (const text of samples()) {
            assert.equal(num(text, true), old(text, true), lang + " Text " + JSON.stringify(text));
            assert.equal(num(text, false), old(text, false), lang + " technisch " + JSON.stringify(text));
        }
    }
});

test("Technische Werte liest num auch mit dem Baustein wie vorher", { skip: !HAS_MODULE && "djs-number.js fehlt" }, () => {
    for (const lang of ["de-DE", "en-US", "fr-FR"]) {
        const num = reader(lang, true), old = before(lang);
        for (const text of samples()) assert.equal(num(text, false), old(text, false), lang + " " + JSON.stringify(text));
    }
});

test("Tabellen und Beschriftungen in der Schreibweise der Seite", { skip: !HAS_MODULE && "djs-number.js fehlt" }, () => {
    const de = reader("de-DE", true), en = reader("en-US", true);
    const cases = [
        [de, "1.234,5", 1234.5], [de, "1.100", 1100], [de, "1.5", 1.5], [de, "\u22125 %", -5], [de, "€ 1.234,50", 1234.5],
        [de, "ca. 3", 3], [de, "", null], [de, "\u2014", null], [de, "n/a", null], [de, "12,5 %", 12.5],
        [en, "1,234", 1234], [en, "1,234.5", 1234.5], [en, "12.5", 12.5], [en, "$1,234.50", 1234.5], [en, "\u22121,000", -1000],
    ];
    for (const [num, text, want] of cases) assert.equal(num(text, true), want, JSON.stringify(text));
    // Was toLocaleString in der Sprache der Seite schreibt, liest num als denselben Wert - auch mit Einheit dahinter
    const next = random(5);
    for (const lang of LOCALES) {
        const num = reader(lang, true);
        for (let i = 0; i < 300; i++) {
            const value = Math.round((next() - 0.3) * 10 ** Math.floor(next() * 8) * 100) / 100;
            const text = value.toLocaleString(lang, { maximumFractionDigits: 2 });
            assert.equal(num(text, true), value, lang + " " + JSON.stringify(text));
            assert.equal(num(text + " kg", true), value, lang + " " + JSON.stringify(text + " kg"));
        }
    }
});
