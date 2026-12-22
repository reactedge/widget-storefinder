import assert from "node:assert/strict";
import test from "node:test";
import stores from "../public/default.json" with {type: "json"};
import {readPreviewConfig, readWidgetConfig} from "../src/bootstrap/config/Config.ts";
import {renderHtml} from "../src/bootstrap/ssr/render.tsx";

const contract = {...stores, translations: {"Find a store": "Trouver un magasin"}};
const runtime = {integrations: {googleMaps: {apiKey: " test-key ", placeId: "unused"}, unrelated: {}}};

test("preview and browser preserve the frozen contract and only the browser resolves the Maps key", () => {
    const preview = readPreviewConfig(contract);
    const browser = readWidgetConfig(contract, runtime);
    assert.ok(Object.isFrozen(preview) && Object.isFrozen(browser));
    assert.deepEqual(preview, contract);
    assert.equal("integrations" in preview, false);
    assert.deepEqual(browser, {...preview, integrations: {googleMaps: {apiKey: "test-key"}}});
});

test("both readers reject invalid store data and require exactly one Google Maps declaration", () => {
    const declarations = [undefined, [], ["other"], ["googleMaps", "googleMaps"]];
    const invalid = declarations.map(requires => ({...contract, integration: {requires}}));
    for (const input of [...invalid, {...contract, integration: undefined}, {...contract, data: {...stores.data, stores: []}}]) {
        assert.throws(() => readPreviewConfig(input));
        assert.throws(() => readWidgetConfig(input, runtime));
    }
});

test("the browser rejects missing integrations and invalid Maps keys", () => {
    assert.throws(() => readWidgetConfig(contract, undefined));
    assert.throws(() => readWidgetConfig(contract, {integrations: {}}));
    for (const apiKey of [undefined, "", "  ", 42]) {
        assert.throws(() => readWidgetConfig(contract, {integrations: {googleMaps: {apiKey}}}));
    }
});

test("SSR translates the heading and accessible name without losing the store list or requiring Maps", () => {
    const html = renderHtml(contract);
    assert.match(html, /aria-label="Trouver un magasin"/);
    assert.match(html, /<h2>Trouver un magasin<\/h2>/);
    assert.equal(html.match(/<li>/g)?.length, stores.data.stores.length);
    assert.match(html, /London Central/);
    assert.match(html, /Mon–Sat: 9am–6pm/);
    assert.doesNotMatch(html, /<script|apiKey|maps\.googleapis\.com/);
    assert.match(renderHtml({...stores, translations: {Search: "Rechercher"}}), /<h2>Find a store<\/h2>/);
});
