import { test, expect, Page, Locator } from "@playwright/test";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5001/api";
const daysAgo = (n: number) =>
  new Date(Date.now() - n * 86_400_000).toISOString();

const LONG200 = (c: string) => c.repeat(200);
const U_TITLE = LONG200("T");
const U_COMPANY = LONG200("C");
const U_URL = "https://example.com/" + LONG200("u");
const U_REASON = LONG200("R");
const U_QUESTION = LONG200("Q");
const U_ANSWER = LONG200("A");
const U_CHAT = LONG200("M");

const LONG_REPLY = Array.from(
  { length: 8 },
  (_, i) =>
    `Paragraph ${i + 1}. ` +
    "This is a long, multi-sentence generated paragraph that should take up several lines on a phone screen so that the new item starts below the fold. ".repeat(
      4
    )
).join("\n\n");

const USER = {
  id: "user-fixture-001",
  name: "Alex Rivera",
  email: "alex@example.com",
  phone: null,
  currentLocation: "Remote",
  createdAt: new Date("2026-01-01").toISOString(),
  isVerified: true,
  resume: {
    summary: "Full-stack engineer with 6 years building React/Node.js products.",
    skills: ["React", "TypeScript"],
    experience: ["Senior Engineer at Acme Corp (2022-present)"],
    education: ["BS Computer Science"],
    projects: ["Internal analytics dashboard"],
    certifications: [],
    languages: ["English"],
    achievements: [],
    volunteerExperience: [],
    interests: [],
  },
  preferences: {
    jobTypes: ["full-time"],
    industries: ["technology"],
    location: ["Remote"],
    remoteOnly: true,
    minSalary: 80000,
    minScore: 0,
    matchingEnabled: true,
  },
  answeredQuestionsCount: 5,
};

const LONG_DESC =
  Array.from({ length: 60 }, (_, i) => `Line ${i} of a very long job description.`).join(
    "\n"
  ) +
  "\n" +
  LONG200("D");

function mkJob(id: string, long: boolean) {
  return {
    _id: id,
    title: long ? U_TITLE : "Senior TypeScript Developer",
    company: long ? U_COMPANY : "CloudScale Inc",
    location: ["Remote"],
    salary: { min: 140000, max: 180000, currency: "USD", estimated: false },
    tags: ["TypeScript", "React"],
    source: "greenhouse",
    description: LONG_DESC,
    url: long ? U_URL : "https://example.com/jobs/strong-001",
    createdAt: daysAgo(0),
    updatedAt: daysAgo(0),
    postedDate: daysAgo(0),
    scrapedDate: daysAgo(0),
  };
}

const MATCH = (long: boolean) => ({
  _id: "match-strong-001",
  userId: "user-fixture-001",
  jobId: "job-strong-001",
  matchScore: 91,
  verdict: "Strong match",
  reasoning: long
    ? U_REASON
    : "Excellent alignment: TypeScript, React and distributed systems all present.",
  clicked: false,
  skipped: false,
  applied: null,
  createdAt: daysAgo(0),
  updatedAt: daysAgo(0),
  job: mkJob("job-strong-001", long),
});

const TRACKER_ITEM = (long: boolean) => ({
  ...MATCH(long),
  _id: "match-t1",
  jobId: "job-t1",
  clicked: true,
  applied: true,
  appliedAt: daysAgo(3),
  applicationOutcome: "heard_back",
  job: { ...mkJob("job-t1", long), _id: "job-t1" },
});

type Opts = { long?: boolean; manyQna?: boolean; chatInitial?: "long" | "short" };

async function setup(page: Page, opts: Opts = {}) {
  const long = !!opts.long;
  const qnaHistory = opts.manyQna
    ? Array.from({ length: 12 }, (_, i) => ({
        _id: `qna-${i}`,
        question: long && i === 0 ? U_QUESTION : `Question number ${i}?`,
        answer: long && i === 0 ? U_ANSWER : `Answer number ${i}. ` + "Filler text. ".repeat(40),
        createdAt: daysAgo(i),
        updatedAt: daysAgo(i),
      }))
    : [
        {
          _id: "qna-0",
          question: long ? U_QUESTION : "Why do you want this job?",
          answer: long ? U_ANSWER : "Because it fits.",
          createdAt: daysAgo(1),
          updatedAt: daysAgo(1),
        },
      ];
  const convMessages = [
    { role: "user", content: "What are my chances for this role?" },
    { role: "assistant", content: long ? U_CHAT : "Based on your background this is a strong match." },
    ...(opts.manyQna
      ? Array.from({ length: 10 }, (_, i) => ({
          role: i % 2 ? "assistant" : "user",
          content: `Filler message ${i}. ` + "More text. ".repeat(30),
        }))
      : []),
  ];

  await page.addInitScript(() => {
    localStorage.setItem("onlyjobs_token", "fixture-token-abc123");
    localStorage.setItem("onlyjobs_user_id", "user-fixture-001");
    localStorage.setItem("oj_cookie_consent", "1");
  });
  // external listings opened in new tab must not hit the network
  await page.context().route("https://example.com/**", (r) =>
    r.fulfill({ status: 200, contentType: "text/html", body: "<html><body>listing</body></html>" })
  );

  await page.route(`${API}/**`, async (route) => {
    const req = route.request();
    const method = req.method();
    const p = new URL(req.url()).pathname;
    if (method === "GET") {
      if (p === "/api/users/profile") return route.fulfill({ json: { user: USER } });
      if (p === "/api/users/username") return route.fulfill({ json: { name: USER.name } });
      if (p === "/api/wallet/balance") return route.fulfill({ json: { balance: 2.5 } });
      if (p === "/api/matches/out-of-credit-preview")
        return route.fulfill({
          json: {
            shouldShow: false, reason: "", walletBalance: 2.5, dailyMatchCost: 0.3,
            onDemandMatchCost: 0.05, count: 0, candidates: [],
          },
        });
      if (p === "/api/matches/tracker") return route.fulfill({ json: [TRACKER_ITEM(long)] });
      if (p === "/api/matches/skipped") return route.fulfill({ json: [] });
      if (p === "/api/matches") return route.fulfill({ json: [MATCH(long)] });
      if (p === "/api/jobs")
        return route.fulfill({
          json: {
            jobs: [
              {
                _id: "browse-job-1",
                title: "Browse Matched Engineer",
                company: "Chat Corp",
                location: ["Remote"],
                salary: { min: 120000, max: 150000, currency: "USD" },
                source: "linkedin",
                description: "Build scalable TypeScript applications.",
                url: "https://example.com/jobs/browse-job-1",
                postedDate: daysAgo(1),
                match: {
                  _id: "browse-match-1", matchScore: 85, verdict: "Strong match",
                  reasoning: "Strong fit.", skipped: false, applied: null, updatedAt: daysAgo(0),
                },
              },
            ],
            total: 1, page: 1, pages: 1, sources: ["linkedin"],
          },
        });
      if (p.startsWith("/api/users/match-qna/"))
        return route.fulfill({ json: { success: true, qnaHistory } });
      if (p.startsWith("/api/chat")) return route.fulfill({ json: [] });
      if (p === "/api/users/guide-progress")
        return route.fulfill({
          json: {
            guideProgress: {
              dashboard: { completed: true }, wallet: { completed: true },
              settings: { completed: true }, profile: { completed: true },
            },
          },
        });
      if (p === "/api/users/answers")
        return route.fulfill({ json: { answeredQuestions: [] } });
    }
    if (method === "POST" && p.endsWith("/session/touch")) return route.fulfill({ json: { ok: true } });
    if (method === "POST" && p === "/api/chat/conversations")
      return route.fulfill({ json: { conversationId: "conv-e2e", messages: convMessages } });
    if (method === "POST" && p === "/api/chat")
      return route.fulfill({ json: { reply: LONG_REPLY, conversationId: "conv-e2e" } });
    if (method === "POST" && p === "/api/users/create-answer")
      return route.fulfill({ json: { success: true, answer: LONG_REPLY } });
    if (method === "POST" && p === "/api/matches/click") return route.fulfill({ json: { success: true } });
    if (method === "POST" && p === "/api/matches/skip") return route.fulfill({ json: { success: true } });
    if (method === "POST" && p === "/api/matches/applied") return route.fulfill({ json: { success: true } });
    if (method === "POST" && /\/api\/matches\/.+\/outcome/.test(p)) return route.fulfill({ json: { success: true } });
    return route.fulfill({ status: 200, json: {} });
  });
}

// ── helpers ─────────────────────────────────────────────────────────────────

async function smallFonts(scope: Locator) {
  return scope.evaluate((root) => {
    const out: string[] = [];
    root.querySelectorAll("input, textarea, select").forEach((el) => {
      const i = el as HTMLInputElement;
      const t = (i.type || "").toLowerCase();
      if (["checkbox", "radio", "hidden", "file", "button", "submit"].includes(t)) return;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      if (cs.display === "none" || cs.visibility === "hidden" || (r.width === 0 && r.height === 0)) return;
      const fs = parseFloat(cs.fontSize);
      if (!(fs >= 16))
        out.push(`${el.tagName.toLowerCase()}[placeholder="${i.placeholder || ""}",name="${i.name || ""}",aria="${el.getAttribute("aria-label") || ""}"] font-size=${cs.fontSize}`);
    });
    return out;
  });
}

async function noOverflow(page: Page, dialog: Locator) {
  const d = await dialog.evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth }));
  expect(d.sw, `dialog scrollWidth ${d.sw} vs clientWidth ${d.cw}`).toBeLessThanOrEqual(d.cw + 1);
  const doc = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    cw: document.documentElement.clientWidth,
  }));
  expect(doc.sw, `document scrollWidth ${doc.sw} vs clientWidth ${doc.cw}`).toBeLessThanOrEqual(doc.cw + 1);
}

async function insideViewport(page: Page, loc: Locator, label: string) {
  const b = await loc.boundingBox();
  expect(b, `${label} has a bounding box`).not.toBeNull();
  const vp = page.viewportSize()!;
  const win = await page.evaluate(() => ({ w: window.innerWidth, h: window.innerHeight }));
  const W = Math.min(vp.width, win.w), H = Math.min(vp.height, win.h);
  expect(b!.y, `${label} top`).toBeGreaterThanOrEqual(-1);
  expect(b!.x, `${label} left`).toBeGreaterThanOrEqual(-1);
  expect(b!.y + b!.height, `${label} bottom ${b!.y + b!.height} vs ${H}`).toBeLessThanOrEqual(H + 1);
  expect(b!.x + b!.width, `${label} right`).toBeLessThanOrEqual(W + 1);
}

async function openTodayQuestions(page: Page) {
  await page.goto("/today");
  await expect(page.getByRole("button", { name: "Open listing" }).first()).toBeVisible({ timeout: 15000 });
  const popupP = page.context().waitForEvent("page", { timeout: 5000 }).catch(() => null);
  await page.getByRole("button", { name: "Open listing" }).first().click();
  const popup = await popupP;
  await page.waitForTimeout(1500);
  if (popup) await popup.close().catch(() => {});
  await page.bringToFront();
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible({ timeout: 10000 });
  await expect(dialog.getByPlaceholder(/paste your question here/i)).toBeVisible({ timeout: 10000 });
  await page.waitForTimeout(500);
  return dialog;
}

async function openTodayDetails(page: Page) {
  await page.goto("/today");
  await expect(page.getByRole("button", { name: "Details" }).first()).toBeVisible({ timeout: 15000 });
  await page.getByRole("button", { name: "Details" }).first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible({ timeout: 10000 });
  await expect(dialog.getByPlaceholder("Type a message…")).toBeVisible({ timeout: 10000 });
  await page.waitForTimeout(500);
  return dialog;
}

async function openTrackerDrawer(page: Page) {
  await page.goto("/tracker");
  const card = page.locator('[role="button"]').filter({ hasText: /CloudScale|C{20}/ }).first();
  await expect(card).toBeVisible({ timeout: 15000 });
  await card.click({ position: { x: 5, y: 5 } });
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible({ timeout: 10000 });
  await expect(dialog.getByPlaceholder("Type a message…")).toBeVisible({ timeout: 10000 });
  await page.waitForTimeout(500);
  return dialog;
}

const VIEWPORTS = [
  { name: "phone-portrait", width: 390, height: 844 },
  { name: "phone-landscape", width: 844, height: 390 },
  { name: "desktop", width: 1280, height: 800 },
];

// detector self-test: proves the font-size scan can fail (fault-detection)
test("R1 detector self-test: flags a 12px textarea", async ({ page }) => {
  await page.goto("/privacy");
  const bad = await page.evaluate(() => {
    const d = document.createElement("div");
    d.innerHTML = '<textarea style="font-size:12px"></textarea><input style="font-size:15.9px"><select style="font-size:16px"></select>';
    document.body.appendChild(d);
    return d.id = "self";
  });
  expect(bad).toBe("self");
  const found = await page.locator("#self").evaluate((root) => {
    const out: string[] = [];
    root.querySelectorAll("input, textarea, select").forEach((el) => {
      if (!(parseFloat(getComputedStyle(el).fontSize) >= 16)) out.push(el.tagName);
    });
    return out;
  });
  expect(found).toEqual(["TEXTAREA", "INPUT"]);
});

// ── R1: font size >= 16 at every width ──────────────────────────────────────
test.describe("R1 no iOS zoom: every field >= 16px", () => {
  for (const vp of VIEWPORTS) {
    test(`questions drawer fields @${vp.name}`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await setup(page);
      const dialog = await openTodayQuestions(page);
      expect(await smallFonts(dialog), "initially visible fields").toEqual([]);
      // reveal hidden custom-instructions textarea
      const reveal = dialog.getByText(/\+ Add custom instructions/i).first();
      await reveal.scrollIntoViewIfNeeded();
      await reveal.click();
      await page.waitForTimeout(300);
      const fields = await dialog.locator("textarea, input").count();
      expect(fields).toBeGreaterThanOrEqual(2);
      expect(await smallFonts(dialog), "after revealing custom instructions").toEqual([]);
    });

    test(`details drawer chat field @${vp.name}`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await setup(page);
      const dialog = await openTodayDetails(page);
      expect(await smallFonts(dialog)).toEqual([]);
    });

    test(`tracker drawer fields @${vp.name}`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await setup(page);
      const dialog = await openTrackerDrawer(page);
      expect(await smallFonts(dialog)).toEqual([]);
      const reveal = dialog.getByText(/\+ Add custom instructions/i).first();
      if (await reveal.count()) {
        await reveal.scrollIntoViewIfNeeded();
        await reveal.click();
        await page.waitForTimeout(300);
        expect(await smallFonts(dialog), "tracker after custom instructions").toEqual([]);
      }
    });

    test(`skip modal fields @${vp.name}`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await setup(page);
      await page.goto("/today");
      await expect(page.getByRole("button", { name: "Not for me" }).first()).toBeVisible({ timeout: 15000 });
      await page.getByRole("button", { name: "Not for me" }).first().click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible({ timeout: 10000 });
      await page.waitForTimeout(400);
      expect(await smallFonts(dialog), "skip modal initial").toEqual([]);
      // reveal hidden free-text by choosing each reason chip
      for (const reason of ["Salary too low", "Location/remote policy", "Missing required skills", "Company size/stage", "Role doesn't match goals", "Job no longer available", "Other"]) {
        await dialog.getByRole("button", { name: reason, exact: true }).click();
        await page.waitForTimeout(200);
        expect(await smallFonts(dialog), `skip modal after choosing ${reason}`).toEqual([]);
      }
      // at least one textarea must have been reachable
      expect(await dialog.locator("textarea").count(), "skip-reason textarea reachable").toBeGreaterThanOrEqual(1);
    });
  }
});

// ── R2: primary action reachable ────────────────────────────────────────────
test.describe("R2 primary actions inside viewport", () => {
  for (const vp of [VIEWPORTS[0], VIEWPORTS[1]]) {
    test(`Generate button visible after focus + 300 chars @${vp.name}`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await setup(page);
      const dialog = await openTodayQuestions(page);
      const field = dialog.getByPlaceholder(/paste your question here/i);
      const gen = dialog.getByRole("button", { name: /^generate/i }).first();
      await field.focus();
      await page.waitForTimeout(300);
      await insideViewport(page, gen, "Generate (after focus)");
      await field.fill("x".repeat(300));
      await page.waitForTimeout(300);
      await insideViewport(page, gen, "Generate (after 300 chars)");
      await expect(gen).toBeEnabled();
    });

    test(`Send message visible after focus + 300 chars (Details) @${vp.name}`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await setup(page);
      const dialog = await openTodayDetails(page);
      const field = dialog.getByPlaceholder("Type a message…");
      const send = dialog.getByRole("button", { name: "Send message" });
      await field.focus();
      await page.waitForTimeout(300);
      await insideViewport(page, send, "Send (after focus)");
      await field.fill("x".repeat(300));
      await page.waitForTimeout(300);
      await insideViewport(page, send, "Send (after 300 chars)");
    });

    test(`Send message visible after focus + 300 chars (Tracker) @${vp.name}`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await setup(page);
      const dialog = await openTrackerDrawer(page);
      const field = dialog.getByPlaceholder("Type a message…");
      const send = dialog.getByRole("button", { name: "Send message" });
      await field.focus();
      await page.waitForTimeout(300);
      await insideViewport(page, send, "Send (after focus)");
      await field.fill("x".repeat(300));
      await page.waitForTimeout(300);
      await insideViewport(page, send, "Send (after 300 chars)");
    });

    test(`Generate button visible after focus + 300 chars (Tracker Q&A) @${vp.name}`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await setup(page);
      const dialog = await openTrackerDrawer(page);
      const field = dialog.getByPlaceholder(/paste your question here/i);
      await expect(field, "tracker drawer has a Q&A field").toHaveCount(1);
      const gen = dialog.getByRole("button", { name: /^generate/i }).first();
      await field.focus();
      await page.waitForTimeout(300);
      await insideViewport(page, gen, "Generate (after focus)");
      await field.fill("x".repeat(300));
      await page.waitForTimeout(300);
      await insideViewport(page, gen, "Generate (after 300 chars)");
    });
  }
});

// ── R3: no horizontal overflow with unbroken strings ────────────────────────
test.describe("R3 no horizontal overflow at 390x844", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("questions drawer", async ({ page }) => {
    await setup(page, { long: true });
    const dialog = await openTodayQuestions(page);
    await noOverflow(page, dialog);
  });

  test("details drawer", async ({ page }) => {
    await setup(page, { long: true });
    const dialog = await openTodayDetails(page);
    await noOverflow(page, dialog);
  });

  test("tracker drawer", async ({ page }) => {
    await setup(page, { long: true });
    const dialog = await openTrackerDrawer(page);
    await noOverflow(page, dialog);
  });

  test("skip modal", async ({ page }) => {
    await setup(page, { long: true });
    await page.goto("/today");
    await page.getByRole("button", { name: "Not for me" }).first().click({ timeout: 15000 });
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await page.waitForTimeout(400);
    await noOverflow(page, dialog);
  });
});

// ── R4: single scroll on phone, caps on desktop ─────────────────────────────
const BOXES = [
  { id: "qa-history-box", cap: "400px" },
  { id: "job-chat-messages", cap: "320px" },
  { id: "tracker-description-box", cap: "300px" },
];

async function boxInfo(page: Page, id: string) {
  const loc = page.getByTestId(id).first();
  await expect(loc, `${id} present`).toBeAttached({ timeout: 10000 });
  return loc.evaluate((el) => {
    const cs = getComputedStyle(el);
    return {
      maxHeight: cs.maxHeight,
      overflowY: cs.overflowY,
      scrollable: el.scrollHeight > el.clientHeight + 1 && cs.overflowY !== "visible",
      clientHeight: el.clientHeight,
      scrollHeight: el.scrollHeight,
    };
  });
}

test.describe("R4 scroll boxes", () => {
  for (const vp of [VIEWPORTS[0], VIEWPORTS[2]]) {
    test(`qa-history-box @${vp.name}`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await setup(page, { manyQna: true });
      await openTodayQuestions(page);
      const info = await boxInfo(page, "qa-history-box");
      if (vp.width === 390) {
        expect(info.maxHeight).toBe("none");
        expect(["visible", "clip"], `overflow-y ${info.overflowY}`).toContain(info.overflowY);
      } else {
        expect(info.maxHeight).toBe("400px");
        expect(["auto", "scroll"]).toContain(info.overflowY);
      }
    });

    test(`job-chat-messages @${vp.name} (details)`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await setup(page, { manyQna: true });
      await openTodayDetails(page);
      const info = await boxInfo(page, "job-chat-messages");
      if (vp.width === 390) {
        expect(info.maxHeight).toBe("none");
        expect(["visible", "clip"], `overflow-y ${info.overflowY}`).toContain(info.overflowY);
      } else {
        expect(info.maxHeight).toBe("320px");
        expect(["auto", "scroll"]).toContain(info.overflowY);
      }
    });

    test(`tracker boxes @${vp.name}`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await setup(page, { manyQna: true });
      await openTrackerDrawer(page);
      for (const b of BOXES.slice(1)) {
        const info = await boxInfo(page, b.id);
        if (vp.width === 390) {
          expect(info.maxHeight, `${b.id} maxHeight`).toBe("none");
          expect(["visible", "clip"], `${b.id} overflow-y ${info.overflowY}`).toContain(info.overflowY);
        } else {
          expect(info.maxHeight, `${b.id} maxHeight`).toBe(b.cap);
          expect(["auto", "scroll"], `${b.id} overflow-y`).toContain(info.overflowY);
        }
      }
    });
  }
});

// ── R5: start of new item scrolled into view ────────────────────────────────
async function startInDialog(page: Page, text: string, dialog: Locator) {
  await page.waitForFunction(
    ({ text }) => {
      const dlg = document.querySelector('[role="dialog"]');
      if (!dlg) return false;
      const walker = document.createTreeWalker(dlg, NodeFilter.SHOW_TEXT);
      let n: Node | null;
      while ((n = walker.nextNode())) {
        if (n.textContent && n.textContent.includes(text)) {
          const range = document.createRange();
          range.selectNodeContents(n);
          const r = range.getClientRects()[0];
          if (!r) continue;
          const d = dlg.getBoundingClientRect();
          return r.bottom > d.top && r.top < d.bottom && r.top >= 0 && r.top < window.innerHeight;
        }
      }
      return false;
    },
    { text },
    { timeout: 5000 }
  );
}

test.describe("R5 new item scrolled into view at 390x844", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("generated answer start visible", async ({ page }) => {
    await setup(page, { manyQna: true });
    const dialog = await openTodayQuestions(page);
    await dialog.getByPlaceholder(/paste your question here/i).fill("A brand new question that is brand new?");
    await dialog.getByRole("button", { name: /^generate/i }).first().click();
    await startInDialog(page, "Paragraph 1.", dialog);
  });

  test("chat reply start visible (details)", async ({ page }) => {
    await setup(page, { manyQna: true });
    const dialog = await openTodayDetails(page);
    await dialog.getByPlaceholder("Type a message…").fill("tell me more");
    await dialog.getByRole("button", { name: "Send message" }).click();
    await startInDialog(page, "Paragraph 1.", dialog);
  });

  test("chat reply start visible (tracker)", async ({ page }) => {
    await setup(page, { manyQna: true });
    const dialog = await openTrackerDrawer(page);
    await dialog.getByPlaceholder("Type a message…").fill("tell me more");
    await dialog.getByRole("button", { name: "Send message" }).click();
    await startInDialog(page, "Paragraph 1.", dialog);
  });
});

// ── R6 ──────────────────────────────────────────────────────────────────────
test("R6 pinch-zoom: not testable in Playwright", async ({ page }) => {
  // Playwright cannot synthesise multi-touch pinch; allowPinchZoom is a
  // react-remove-scroll behaviour on touch events. Honest runtime proxy only:
  // while a drawer is open, the viewport meta must still allow scaling (see R10).
  await setup(page);
  await openTodayDetails(page);
  const content = await page.locator('meta[name="viewport"]').getAttribute("content");
  expect(content).not.toMatch(/maximum-scale|user-scalable/i);
  test.info().annotations.push({ type: "R6", description: "pinch gesture not testable in Playwright" });
});

// ── R7: capabilities smoke ──────────────────────────────────────────────────
test.describe("R7 capabilities at 390x844", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("questions drawer capabilities", async ({ page }) => {
    await setup(page);
    const dialog = await openTodayQuestions(page);
    await expect(dialog.getByText(/did you apply/i)).toBeVisible();
    await expect(dialog.getByRole("button", { name: /^yes/i }).first()).toBeVisible();
    await expect(dialog.getByRole("button", { name: /^no/i }).first()).toBeVisible();
    await expect(dialog.getByText("Why do you want this job?").first()).toBeVisible();
    await dialog.getByText(/\+ Add custom instructions/i).first().scrollIntoViewIfNeeded();
    await expect(dialog.getByText(/\+ Add custom instructions/i).first()).toBeVisible();
    await dialog.getByPlaceholder(/paste your question here/i).fill("Cap smoke?");
    const post = page.waitForRequest((r) => r.url().includes("/users/create-answer"));
    await dialog.getByRole("button", { name: /^generate/i }).first().click();
    await post;
    await expect(dialog.getByLabel("copy").first()).toBeVisible();
    await dialog.getByLabel("copy").first().scrollIntoViewIfNeeded();
    await expect(dialog.getByLabel("copy").first()).toBeEnabled();
    await expect(dialog.getByLabel("regenerate").first()).toBeEnabled();
    const close = dialog.getByRole("button", { name: /close/i }).first();
    await close.scrollIntoViewIfNeeded();
    await close.click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("application status answer opens reason modal on No", async ({ page }) => {
    await setup(page);
    const dialog = await openTodayQuestions(page);
    await dialog.getByRole("button", { name: "No", exact: true }).click();
    const reason = page.getByRole("dialog").filter({ hasText: /Why didn't you apply/i });
    await expect(reason).toBeVisible({ timeout: 5000 });
    await expect(reason.getByRole("button", { name: "Submit" })).toBeVisible();
    await reason.getByRole("button", { name: "Other", exact: true }).click();
    await expect(reason.locator("textarea")).toBeVisible();
    expect(await smallFonts(reason), "reason-modal fields >= 16px").toEqual([]);
    await noOverflow(page, reason);
  });

  test("details drawer capabilities (chat send + retry control)", async ({ page }) => {
    await setup(page);
    const dialog = await openTodayDetails(page);
    const send = dialog.getByRole("button", { name: "Send message" });
    await dialog.getByPlaceholder("Type a message…").fill("hi");
    const post = page.waitForRequest((r) => r.method() === "POST" && new URL(r.url()).pathname === "/api/chat");
    await send.click();
    await post;
    await expect(dialog.getByText("Paragraph 1.").first()).toBeVisible();
    await dialog.getByRole("button", { name: /close/i }).first().click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("chat retry control after failure", async ({ page }) => {
    await setup(page);
    await page.route(`${API}/chat`, (r) =>
      r.request().method() === "POST" ? r.fulfill({ status: 500, json: { error: "boom" } }) : r.fallback()
    );
    const dialog = await openTodayDetails(page);
    await dialog.getByPlaceholder("Type a message…").fill("hi");
    await dialog.getByRole("button", { name: "Send message" }).click();
    await expect(dialog.getByRole("button", { name: /retry/i }).first()).toBeVisible({ timeout: 5000 });
  });

  test("tracker drawer capabilities", async ({ page }) => {
    await setup(page);
    const dialog = await openTrackerDrawer(page);
    await expect(page.getByTestId("tracker-description-box")).toBeAttached();
    await expect(dialog.getByText(/Excellent alignment|Strong|alignment/i).first()).toBeAttached();
    // open listing
    await expect(dialog.getByRole("link", { name: /open listing/i }), "open-listing control").toBeVisible();
    // outcome control
    const outcome = dialog.getByRole("button", { name: "Move to" });
    await outcome.scrollIntoViewIfNeeded();
    await expect(outcome, "outcome control").toBeVisible();
    await outcome.click();
    await expect(page.getByRole("menuitem").first(), "outcome menu opens").toBeVisible();
    await page.keyboard.press("Escape");
    await dialog.getByRole("button", { name: /close/i }).first().click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
});

// ── R8: desktop not broken ──────────────────────────────────────────────────
test.describe("R8 desktop drawers not full-screen", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("details drawer narrower than viewport", async ({ page }) => {
    await setup(page);
    const dialog = await openTodayDetails(page);
    const b = await dialog.boundingBox();
    expect(b!.width).toBeLessThan(1280);
  });

  test("tracker drawer narrower than viewport", async ({ page }) => {
    await setup(page);
    const dialog = await openTrackerDrawer(page);
    const b = await dialog.boundingBox();
    expect(b!.width).toBeLessThan(1280);
  });
});

// ── R9: /browse inline chat not sticky ──────────────────────────────────────
test.describe("R9 /browse inline chat", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("not sticky, still works", async ({ page }) => {
    await setup(page, { manyQna: true });
    await page.goto("/browse");
    await expect(page.getByText("Browse Matched Engineer")).toBeVisible({ timeout: 15000 });
    await page.getByRole("button", { name: "More" }).click();
    const field = page.getByPlaceholder("Type a message…");
    await expect(field).toBeVisible({ timeout: 10000 });
    const sticky = await field.evaluate((el) => {
      let n: HTMLElement | null = el as HTMLElement;
      while (n && n !== document.body) {
        const pos = getComputedStyle(n).position;
        if (pos === "sticky" || pos === "fixed") return pos;
        n = n.parentElement;
      }
      return "none";
    });
    expect(sticky).toBe("none");
    // still works
    await field.fill("hello");
    const post = page.waitForRequest((r) => r.method() === "POST" && new URL(r.url()).pathname === "/api/chat");
    await page.getByRole("button", { name: "Send message" }).click();
    await post;
    await expect(page.getByText("Paragraph 1.").first()).toBeVisible({ timeout: 5000 });
    // inline chat message box still capped on a phone? (not asserted: R4 is drawers only)
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
    );
    expect(overflow).toBe(false);
  });
});

// ── R10: zoom never disabled ────────────────────────────────────────────────
test.describe("R10 viewport meta", () => {
  for (const route of ["/today", "/tracker", "/browse"]) {
    test(`no maximum-scale/user-scalable on ${route}`, async ({ page }) => {
      await setup(page);
      await page.goto(route);
      const metas = await page.locator('meta[name="viewport"]').evaluateAll((els) =>
        els.map((e) => e.getAttribute("content") || "")
      );
      expect(metas.length).toBeGreaterThanOrEqual(1);
      for (const c of metas) {
        expect(c).not.toMatch(/maximum-scale/i);
        expect(c).not.toMatch(/user-scalable/i);
      }
    });
  }
});
