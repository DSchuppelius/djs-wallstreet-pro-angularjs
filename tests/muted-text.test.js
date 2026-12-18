/*
 * Created on   : Fri Dec 18 2026
 * Author       : Daniel Jörg Schuppelius
 * Author Uri   : https://schuppelius.org
 * Filename     : muted-text.test.js
 * License      : GNU General Public License v3 or later
 * License Uri  : http://www.gnu.org/licenses/gpl.html
 *
 * Gedaempfte Schrift in assets/css (Zeichnungen, Diagramme): node --test "tests/*.test.js"
 *
 * Schrift wird mit dem Token des Themes gedaempft (var(--text-muted-share, 92%)) - ein fester Wert
 * darunter hielt auf der Flaeche des dunklen Schemas die 4,5:1 nicht. Feste Werte unter 92 % nur
 * fuer die Liste AUSNAHMEN (deaktiviert oder keine Schrift), je mit Grund; eine Ausnahme, die keine
 * Regel mehr trifft, faellt auf.
 */
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const DIR = path.join(__dirname, "..", "assets", "css");
const GRENZE = 0.92;
const TOKEN = "var(--text-muted-share, 92%)";
const AUSNAHMEN = [
    { muster: /\[aria-disabled="true"\]/, grund: "deaktivierter Zoom-Knopf" },
    { muster: /^\.djs-chart\.is-loading \.djs-chart__plot$/, grund: "Zeichenflaeche waehrend des Ladens, keine Schrift" },
];
const GEDAEMPFT = [".djs-draw__note", ".djs-draw__save", ".djs-draw__hint", ".djs-draw__view", ".djs-chart__note"];

/** Deklarationen je Regel: Datei, Zeile, Selektor, Eigenschaft, Wert (ohne @keyframes) */
function deklarationen() {
    const aus = [];
    for (const datei of fs.readdirSync(DIR).filter((d) => d.endsWith(".css"))) {
        const css = fs.readFileSync(path.join(DIR, datei), "utf8").replace(/\/\*[\s\S]*?\*\//g, (k) => k.replace(/[^\n]/g, " "));
        const stapel = [];
        let anfang = 0;
        for (let i = 0; i < css.length; i++) {
            if (css[i] === "{") {
                stapel.push(css.slice(anfang, i).replace(/\s+/g, " ").trim());
                anfang = i + 1;
            } else if (css[i] === "}" || css[i] === ";") {
                const text = css.slice(anfang, i);
                const doppelpunkt = text.indexOf(":");
                if (doppelpunkt > 0 && stapel.length && !stapel.some((s) => s.startsWith("@keyframes"))) {
                    aus.push({
                        ort: datei + ":" + css.slice(0, anfang + text.search(/\S/)).split("\n").length,
                        selektor: stapel[stapel.length - 1],
                        eigenschaft: text.slice(0, doppelpunkt).trim(),
                        wert: text.slice(doppelpunkt + 1).trim(),
                    });
                }
                if (css[i] === "}") stapel.pop();
                anfang = i + 1;
            }
        }
    }
    return aus;
}

test("keine feste Daempfung unter 92 % ausser den Ausnahmen", () => {
    const benutzt = new Set();
    const funde = [];
    for (const d of deklarationen()) {
        const werte = [];
        if (d.eigenschaft === "opacity" && /^\d*\.?\d+%?$/.test(d.wert)) {
            werte.push(d.wert.endsWith("%") ? parseFloat(d.wert) / 100 : parseFloat(d.wert));
        }
        if (d.eigenschaft === "color") {
            for (const m of d.wert.matchAll(/(\d*\.?\d+)%\s*,\s*transparent\s*\)/g)) werte.push(parseFloat(m[1]) / 100);
        }
        if (!werte.some((w) => w > 0 && w < GRENZE)) continue;
        const a = AUSNAHMEN.find((x) => x.muster.test(d.selektor));
        if (a) benutzt.add(a);
        else funde.push(`${d.ort} ${d.selektor} { ${d.eigenschaft}: ${d.wert} }`);
    }
    assert.deepEqual(funde, [], "gedaempfte Schrift mit " + TOKEN);
    assert.deepEqual(AUSNAHMEN.filter((a) => !benutzt.has(a)).map((a) => a.grund), [], "veraltete Ausnahmen");
});

test("gedaempfte Texte nehmen das Token mit Rueckfall 92 %", () => {
    const alle = deklarationen();
    for (const sel of GEDAEMPFT) {
        const regel = alle.filter((d) => d.selektor === sel && d.eigenschaft === "opacity");
        assert.equal(regel.length, 1, sel + ": eine opacity");
        assert.equal(regel[0].wert, TOKEN, sel);
    }
});
