// MobilePay codes: admin replaces the placeholder codes with two boxes and chooses which one the shop uses; the pay sheet follows.
import { chromium } from "playwright";
const base = process.env.BASE ?? "http://localhost:4173/";
const b = await chromium.launch({ executablePath: process.env.CHROME ?? "/opt/pw-browsers/chromium" });
const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
await p.addInitScript(() => { localStorage.setItem("llds_tour", JSON.stringify({ state: "done", at: Date.now() })); localStorage.setItem("llds_notif_asked", JSON.stringify({ at: Date.now() })); localStorage.setItem("llds_consent_later", JSON.stringify({ at: Date.now() })); localStorage.setItem("llds_welcome", new Date().toDateString()); });
const errors = []; p.on("pageerror", (e) => errors.push(e.message)); const out = {};
const login = async (email) => { await p.waitForSelector("#email"); await p.fill("#email", email); await p.click("form button.cta"); await p.fill("#code", "123456"); await p.click("form button.cta"); await p.waitForSelector("nav.tabbar"); };
await p.goto(base, { waitUntil: "networkidle" }); await p.evaluate(() => localStorage.removeItem("llds_mock")); await p.reload({ waitUntil: "networkidle" });
await login("admin@demo"); await p.click("nav.tabbar >> text=Admin"); await p.click("text=Betalinger"); await p.click("[data-testid=pay-codes]"); await p.waitForSelector("[data-testid=paycodes]");
out.dummyWarning = await p.locator("[data-testid=paycodes-dummy]").count() === 1;
out.startCodes = await p.locator("[data-testid=paycode]").count();
await p.locator("[data-testid=paycode-label]").nth(0).fill("Webshop (med moms)"); await p.locator("[data-testid=paycode-number]").nth(0).fill("11111");
await p.locator("[data-testid=paycode-label]").nth(1).fill("Workshops (uden moms)"); await p.locator("[data-testid=paycode-number]").nth(1).fill("22222");
out.warningGone = await p.locator("[data-testid=paycodes-dummy]").count() === 0;
// a third code without number or QR blocks saving until it is removed
await p.click("[data-testid=paycode-add]"); out.saveBlocked = await p.locator("[data-testid=paycodes-save]").isDisabled();
await p.locator("[data-testid=paycode-remove]").nth(2).click();
out.useShop = await p.$eval("[data-testid=paycode-use-shop]", (e) => e.selectedOptions[0].textContent);
await p.click("[data-testid=paycodes-save]"); await p.waitForTimeout(600);
await p.click("[data-testid=pay-codes]"); await p.waitForSelector("[data-testid=paycodes]");
out.persisted = await p.locator("[data-testid=paycode-number]").nth(1).inputValue() === "22222";
await p.click("[data-testid=sheet-close]");
// a parent buys a hoodie: the sheet shows the shop's box
await p.click("nav.tabbar >> text=Hjem"); await p.click("[data-testid=avatar]"); await p.click("[data-testid=menu-signout]"); await login("parent@demo");
await p.click("[data-testid=shop]"); await p.waitForSelector("[data-testid=product]"); await p.click("[data-testid=product] >> nth=0");
await p.click(".sheet .chip:has-text('M')"); await p.click("#add-to-cart"); await p.waitForTimeout(400); await p.click("[data-testid=shop-cart]"); await p.waitForSelector("[data-testid=cart]"); await p.click("#checkout");
await p.waitForSelector("[data-testid=pay-to]");
out.shopPayTo = await p.locator("[data-testid=pay-to]").innerText(); out.shopLink = await p.getAttribute("[data-testid=mp-link]", "href");
out.errors = errors; console.log(JSON.stringify(out, null, 1));
const ok = out.dummyWarning && out.startCodes === 2 && out.warningGone && out.saveBlocked && out.persisted && out.shopPayTo.includes("11111") && out.shopLink.includes("phone=11111") && errors.length === 0;
await b.close(); if (!ok) { console.log("Error: smoke28 failed"); process.exit(1); }
