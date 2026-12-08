import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createWebServer } from "../serve.js";

let browser;
let server;
let baseURL;
let hits = 0;
let responseGate = null;

before(async () => {
  server = createWebServer({
    apiHandler: async () => {
      hits++;
      if (responseGate) await responseGate;
      return { status: 200, body: JSON.stringify({ answer: "Done" }) };
    }
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.removeListener("error", reject);
      resolve();
    });
  });
  baseURL = "http://127.0.0.1:" + server.address().port;
  browser = await chromium.launch({ headless: true });
});
after(async () => {
  if (browser) await browser.close();
  if (server) await new Promise(resolve => server.close(resolve));
});
async function newPage() {
  const page = await browser.newPage();
  await page.goto(baseURL);
  return page;
}

test("website loads the QUANTUM AI chat interface", async () => {
  const page = await newPage();
  try {
    await page.getByLabel("Your question").waitFor({ state: "visible" });
    await page.getByRole("button", { name: "Send" }).waitFor({ state: "visible" });
    assert.match(await page.title(), /QUANTUM AI/i);
  } finally { await page.close(); }
});
test("rejects whitespace-only input", async () => {
  const page = await newPage();
  try {
    await page.getByLabel("Your question").fill("   ");
    await page.getByRole("button", { name: "Send" }).click();
    await page.getByText("Please type a question first.").waitFor({ state: "visible" });
  } finally { await page.close(); }
});
test("sends a question and displays the answer", async () => {
  const page = await newPage();
  try {
    await page.getByLabel("Your question").fill("Hello");
    await page.getByRole("button", { name: "Send" }).click();
    await page.getByText("Done").waitFor({ state: "visible" });
  } finally { await page.close(); }
});
test("prevents duplicate submissions while processing", async () => {
  const page = await newPage();
  let release;
  responseGate = new Promise(resolve => { release = resolve; });
  const startHits = hits;
  try {
    await page.getByLabel("Your question").fill("Hello");
    await page.getByRole("button", { name: "Send" }).click();
    await page.waitForFunction(() => document.getElementById("sendButton").disabled);
    await page.locator("#chatForm").evaluate(form => form.requestSubmit());
    release();
    await page.getByText("Done").waitFor({ state: "visible" });
    assert.equal(hits - startHits, 1);
  } finally {
    release?.();
    responseGate = null;
    await page.close();
  }
});
