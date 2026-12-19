// Calendar keeps a usable grid when a holiday notice and an event sit above it (phone, week + room view)
import { chromium } from "playwright";
const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" });
for (const [w,h] of [[390,560],[390,640],[390,844]]) {
  const p = await (await b.newContext({ viewport: { width: w, height: h } })).newPage();
  await p.addInitScript(() => { localStorage.setItem("llds_tour", JSON.stringify({ state: "done", at: Date.now() })); localStorage.setItem("llds_notif_asked", "1"); localStorage.setItem("llds_consent_later", JSON.stringify({ at: Date.now() })); localStorage.setItem("llds_welcome", new Date().toDateString()); localStorage.setItem("llds_cal_view", "week"); });
  await p.goto("http://localhost:4173/", { waitUntil: "networkidle" });
  await p.fill("#email", "admin@demo"); await p.click("form button.cta"); await p.fill("#code", "123456"); await p.click("form button.cta"); await p.waitForSelector("nav.tabbar");
  // a holiday notice on today, so the day has a banner above the grid (events in the mock give the strip)
  await p.evaluate(() => { const st = JSON.parse(localStorage.getItem("llds_mock")); const d = new Date(); const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; (st.S.closures ??= []).push({ id: "c-test", name: "Juleferie", from_date: iso, to_date: iso, team_ids: null, removed: [] }); const e = { ...st.Y.events[0], id: "e-test", title: "Julebal" }; const t0 = new Date(); t0.setHours(19, 0, 0, 0); e.starts_at = t0.toISOString(); e.ends_at = null; st.Y.events.push(e); localStorage.setItem("llds_mock", JSON.stringify(st)); });
  await p.reload({ waitUntil: "networkidle" }); await p.waitForSelector("nav.tabbar");
  await p.click("nav.tabbar >> text=/kalender/i"); await p.waitForSelector("[data-testid=cal-weekview]"); await p.waitForTimeout(600);
  const m = await p.evaluate(() => { const w = document.querySelector("[data-testid=cal-weekview]"), s = document.querySelector(".screen.rooms"); return { grid: Math.round(w.getBoundingClientRect().height), screenScrolls: s.scrollHeight > s.clientHeight, banner: !!document.querySelector("[data-testid=day-closure]"), strip: !!document.querySelector(".evstrip") }; });
  if (!m.banner || !m.strip) throw new Error(`setup: banner/strip missing at ${h}`);
  if (m.grid < 300) throw new Error(`calendar grid only ${m.grid}px at ${w}x${h}`);
  const weird = await p.evaluate(() => /\/\*|\*\//.test(document.body.innerText)); if (weird) throw new Error("code comment visible");
}
await b.close();
console.log("smoke30 ok");
