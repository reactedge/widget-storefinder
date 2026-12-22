import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { checkNpmPackage } from "../../../packages/widget-build/shared-resources/widget-preset/testNpmPackage.mjs";
import { WidgetComponent } from "../dist/npm/ssr.js";

const id = checkNpmPackage({ css: false });
const contract = JSON.parse(readFileSync("public/default.json", "utf8"));
const html = renderToStaticMarkup(createElement(WidgetComponent, { contract }));
assert.ok(html.includes(`reactedge-${id}`));
assert.ok(html.includes("London Central"));

const preview = translations => renderToStaticMarkup(createElement(WidgetComponent, {
    contract: {...contract, translations},
}));
const translated = preview({"Find a store": "Trouver un magasin"});
assert.match(translated, /aria-label="Trouver un magasin"/);
assert.match(translated, /<h2>Trouver un magasin<\/h2>/);
assert.equal(translated.match(/<li>/g)?.length, contract.data.stores.length);
assert.match(translated, /London Central/);
assert.match(translated, /Mon–Sat: 9am–6pm/);
assert.match(preview({Search: "Rechercher"}), /<h2>Find a store<\/h2>/);
