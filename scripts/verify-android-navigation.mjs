import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

// Navigation lives in the extracted AstraApp screen; the activity only owns the
// lifecycle and security gate. Read both so the check follows the real layout.
const screenSource = await readFile(
  new URL("../app/src/main/java/com/bittupandit/astraquantumai/AstraAppScreen.kt", import.meta.url),
  "utf8"
);
const activitySource = await readFile(
  new URL("../app/src/main/java/com/bittupandit/astraquantumai/MainActivity.kt", import.meta.url),
  "utf8"
);
const source = screenSource;

const navigationStart = source.indexOf("Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState())");
assert.ok(navigationStart >= 0, "Top-level horizontal navigation row must be present");
const navigationSource = source.slice(navigationStart, navigationStart + 2200);
const navigationBlock = navigationSource.match(/listOf\(([^)]*)\)/);
assert.ok(navigationBlock, "Top-level navigation list must be present");
const navigation = [...navigationBlock[1].matchAll(/"([^"]+)"/g)].map(match => match[1]);
// Phase 1 is intentionally added only by the Debug-build conditional expression.
if (navigationSource.includes("BuildConfig.DEBUG") && navigationSource.includes('listOf("Phase 1")')) {
  navigation.push("Phase 1");
}
assert.ok(navigationSource.includes(".forEach { item ->"), "Navigation items must be rendered");
assert.ok(navigation.length > 0, "Navigation list must not be empty");
assert.equal(new Set(navigation).size, navigation.length, "Navigation labels must be unique");

const routes = [...source.matchAll(/^ {12}"([^"]+)"\s*->/gm)].map(match => match[1]);
assert.ok(routes.length > 0, "Top-level page route cases must be present");
assert.equal(new Set(routes).size, routes.length, "Page route cases must be unique");

const missingRoutes = navigation.filter(label => !routes.includes(label));
assert.deepEqual(missingRoutes, [], "Every visible navigation item must have a route: " + missingRoutes.join(", "));

const unlinkedRoutes = routes.filter(label => !navigation.includes(label));
assert.deepEqual(unlinkedRoutes, [], "Every page route must be reachable from top-level navigation: " + unlinkedRoutes.join(", "));

const combined = screenSource + activitySource;
assert.ok(combined.includes("Creator by Bittu Pandit"), "Creator credit must remain visible");
assert.ok(combined.includes("QUANTUM AI"), "Current product name must remain visible");

console.log("PASS Android navigation: " + navigation.length + " unique items, all routes reachable, creator credit and product branding present.");
