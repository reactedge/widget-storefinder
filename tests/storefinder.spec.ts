import {expect, test, type Locator, type Page} from "@playwright/test";
import contract from "../public/default.json" with {type: "json"};

const london = {lat: 51.5, lng: -0.12};
const paris = {lat: 48.86, lng: 2.35};
const initial = {lat: 52.3, lng: -1.6};
const zoom = 9;

// Deliberately unsorted. Latitude offsets of 0.05, 0.10 and 0.30 degrees
// put the stores about 5.56, 11.12 and 33.36 km from the search location.
function storesAt(origin: typeof london) {
    return [
        {name: "North Branch", hours: "Mon–Sat 10–18", lat: origin.lat + 0.30, lng: origin.lng},
        {name: "Market Square", hours: "Daily 9–17", lat: origin.lat + 0.10, lng: origin.lng},
        {name: "Station Road", hours: "Mon–Fri 8–16", lat: origin.lat + 0.05, lng: origin.lng},
    ];
}

const stores = storesAt(london);
const nearby = ["Station Road", "Market Square"];
const translations = {
    "Enter postcode": "Code postal",
    "Search": "Rechercher",
    "%1 stores found": "%1 magasins trouvés",
    "%1 store found": "%1 magasin trouvé",
    "Postcode not found": "Code postal introuvable",
};

// Record the positions and content supplied by the widget. Filtering, sorting,
// distance calculations and marker click handlers all run in Store Finder.
const mapsScript = `
    const locations = {
        "SW1A 1AA": ${JSON.stringify(london)},
        "75001": ${JSON.stringify(paris)},
        "EH1 1AA": {lat: 55.95, lng: -3.19}
    };
    window.google = {maps: {
        Map: class {
            constructor(element) {
                this.element = element;
                element.dataset.map = "ready";
            }
            setCenter(center) { this.element.dataset.center = JSON.stringify(center); }
            setZoom(value) { this.element.dataset.zoom = String(value); }
            setOptions() {}
        },
        Marker: class {
            constructor({map, position}) {
                this.pin = document.createElement("button");
                this.pin.textContent = "Marker";
                this.setPosition(position);
                this.setMap(map);
            }
            setPosition(position) { this.pin.dataset.position = JSON.stringify(position); }
            setMap(map) {
                if (map) map.element.append(this.pin);
                else this.pin.remove();
            }
            setOptions() {}
        },
        InfoWindow: class {
            setPosition(value) { this.position = value; }
            getPosition() { return this.position; }
            setContent(content) { this.content = content; }
            open(map) {
                this.content.dataset.info = "open";
                map.element.append(this.content);
            }
            close() { this.content.remove(); }
        },
        event: {
            addListener(target, name, handler) {
                target.pin?.addEventListener(name, handler);
                return {remove: () => target.pin?.removeEventListener(name, handler)};
            },
            removeListener(listener) { listener.remove(); }
        },
        GeocoderStatus: {OK: "OK"},
        Geocoder: class {
            geocode(request, done) {
                document.body.dataset.lookup = JSON.stringify(request);
                const point = locations[request.address];
                if (!point) return done([], "ZERO_RESULTS");
                const location = {lat: () => point.lat, lng: () => point.lng};
                done([{geometry: {location}}], "OK");
            }
        }
    }};
    window.initMap();
`;

let widget: Locator;
let map: Locator;
let markers: Locator;
let cards: Locator;
let names: Locator;
let postcode: Locator;
let radius: Locator;
let count: Locator;

async function load(page: Page, country = "gb", labels?: Record<string, string>) {
    const data = {stores: storesAt(country === "gb" ? london : paris), defaultCenter: initial, zoom, country};
    await page.route("**/default.json*", route => route.fulfill({
        json: {...contract, data, translations: labels},
    }), {times: 1});
    await page.goto("/?reactedge_debug=eager");
    await expect(map).toBeVisible();
}

test.beforeEach(async ({page}) => {
    await page.route("**/reactedge-runtime.json*", route => route.fulfill({
        json: {integrations: {googleMaps: {apiKey: "test-only"}}},
    }));
    await page.route("https://maps.googleapis.com/**", route => route.fulfill({
        contentType: "application/javascript", body: mapsScript,
    }));
    widget = page.locator("storefinder-widget").first();
    map = widget.locator("[data-map]");
    markers = map.locator("[data-position]");
    cards = widget.locator("[data-store-card]");
    names = cards.getByRole("heading");
    postcode = widget.getByRole("textbox");
    radius = widget.getByRole("combobox");
    count = widget.locator(".storeMap__title");
    await load(page);
});

async function search(address = "SW1A 1AA", distance = "10") {
    await postcode.fill(address);
    await radius.selectOption(distance);
    await widget.locator("form").getByRole("button").click();
}

function coordinates({lat, lng}: typeof london) {
    return JSON.stringify({lat, lng});
}

async function checkMarkers(expected: typeof stores) {
    await expect(markers).toHaveCount(expected.length);
    for (const store of expected) {
        await expect(map.locator(`[data-position='${coordinates(store)}']`)).toBeVisible();
    }
}

test("Display all stores defined in the contract at their geographical locations on Google Maps.", async () => {
    await checkMarkers(stores);
});

test("Apply the initial map centre and zoom level defined in the contract.", async () => {
    await expect(map).toHaveAttribute("data-center", coordinates(initial));
    await expect(map).toHaveAttribute("data-zoom", String(zoom));
});

test("Display each store's name and opening hours as defined in the contract.", async () => {
    await expect(cards).toHaveCount(stores.length);
    for (const store of stores) {
        const card = cards.filter({hasText: store.name});
        await expect(card.getByRole("heading")).toHaveText(store.name);
        await expect(card.getByText(store.hours)).toBeVisible();
    }
});

test("Allow visitors to select a map marker to view the corresponding store's name and opening hours.", async () => {
    const popup = map.locator("[data-info]");
    await expect(popup).toHaveCount(0);
    for (const store of stores) {
        await map.locator(`[data-position='${coordinates(store)}']`).click();
        await expect(popup.getByRole("heading")).toHaveText(store.name);
        await expect(popup.getByText(store.hours)).toBeVisible();
    }
});

test("Allow visitors to search for stores by postcode within the country defined in the contract.", async ({page}) => {
    await search();
    await expect(page.locator("body")).toHaveAttribute("data-lookup", JSON.stringify({
        address: "SW1A 1AA", componentRestrictions: {country: "gb"},
    }));
    await load(page, "fr");
    await search("75001");
    await expect(page.locator("body")).toHaveAttribute("data-lookup", JSON.stringify({
        address: "75001", componentRestrictions: {country: "fr"},
    }));
    await expect(names).toHaveText(["Station Road"]);
});

test("Allow visitors to select a search radius in miles for the UK or kilometres for other countries.", async ({page}) => {
    await radius.selectOption({label: "30 mi"});
    await expect(radius).toHaveValue("30");
    await load(page, "fr");
    await radius.selectOption({label: "50 km"});
    await expect(radius).toHaveValue("50");
});

test("Centre the map on the geographical location corresponding to the searched postcode.", async () => {
    await expect(map).toHaveAttribute("data-center", coordinates(initial));
    await search();
    await expect(map).toHaveAttribute("data-center", coordinates(london));
});

test("Display only stores within the selected search radius.", async ({page}) => {
    await search();
    await expect(cards).toHaveCount(2);
    for (const name of nearby) await expect(cards.getByRole("heading", {name})).toBeVisible();
    await search("SW1A 1AA", "30");
    await expect(cards).toHaveCount(3);
    await load(page, "fr");
    await search("75001");
    await expect(names).toHaveText(["Station Road"]);
});

test("Order matching stores by proximity to the searched postcode.", async () => {
    await search("SW1A 1AA", "30");
    await expect(names).toHaveText([...nearby, "North Branch"]);
});

test("Display the distance between each matching store and the searched postcode.", async ({page}) => {
    await load(page, "fr");
    await search("75001", "50");
    await expect(cards.locator(".storeCard__distance")).toHaveText([
        "Distance: 5.6 km", "Distance: 11.1 km", "Distance: 33.4 km",
    ]);
    await load(page);
    await search();
    await expect(cards.locator(".storeCard__distance")).toHaveText([
        "Distance: 3.5 miles", "Distance: 6.9 miles",
    ]);
});

test("Update the map markers and store listing to reflect the same search results.", async () => {
    await search();
    await expect(names).toHaveText(nearby);
    await checkMarkers(stores.filter(store => nearby.includes(store.name)));
    await search("SW1A 1AA", "30");
    await expect(cards).toHaveCount(stores.length);
    await checkMarkers(stores);
});

test("Indicate the number of matching stores.", async ({page}) => {
    await expect(count).toHaveText("3 stores found");
    await search();
    await expect(count).toHaveText("2 stores found");
    await load(page, "fr");
    await search("75001");
    await expect(count).toHaveText("1 store found");
});

test("Inform visitors when no stores are found within the selected radius.", async () => {
    await search("EH1 1AA");
    await expect(widget.getByText("No stores found within the selected distance.")).toBeVisible();
    await expect(cards).toHaveCount(0);
    await expect(markers).toHaveCount(0);
});

test("Inform visitors when their postcode cannot be located.", async () => {
    await search("ZZ99 9ZZ");
    await expect(widget.getByText("Postcode not found")).toBeVisible();
});

test("Display translated interface labels when translations are provided in the contract.", async ({page}) => {
    await load(page, "fr", translations);
    await expect(widget.getByPlaceholder("Code postal")).toBeVisible();
    await expect(widget.getByRole("button", {name: "Rechercher"})).toBeVisible();
    await expect(count).toHaveText("3 magasins trouvés");
    await search("75001");
    await expect(count).toHaveText("1 magasin trouvé");
    await search("99999");
    await expect(widget.getByText("Code postal introuvable")).toBeVisible();
});
