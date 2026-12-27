import { expect, test } from "@playwright/test";
import { reportStore } from "../supabase/functions/report-notice/store";
import { handleNotice, noticeFor, WAITING_REPORTS, type Notice, type NoticeDeps } from "../supabase/functions/report-notice/handler";

const SECRET = "a-long-secret";
const DASHBOARD = "https://supabase.com/dashboard/project/ref";

const call = (secret?: string) =>
  new Request("https://example.test/report-notice", { method: "POST", headers: secret ? { "x-cron-secret": secret } : {} });

/** Reports and mailbox in memory, as the database and the mail server would keep them. */
function setup(waiting: string[], mailWorks = true) {
  const sent: Notice[] = [];
  const alarms: string[] = [];
  const state = { waiting, mailWorks };
  const deps: NoticeDeps = {
    secret: SECRET,
    dashboard: DASHBOARD,
    waiting: async () => state.waiting,
    send: async (notice) => {
      if (!state.mailWorks) throw new Error("mail server is away");
      sent.push(notice);
    },
    alarm: async (message) => {
      alarms.push(message);
    },
    markAnnounced: async (ids) => {
      state.waiting = state.waiting.filter((id) => !ids.includes(id));
    },
  };
  return { deps, sent, state, alarms };
}

test("two reports make one email, and the next hour none", async () => {
  const { deps, sent } = setup(["r1", "r2"]);
  expect(await (await handleNotice(call(SECRET), deps)).json()).toEqual({ announced: 2 });
  expect(await (await handleNotice(call(SECRET), deps)).json()).toEqual({ announced: 0 });
  expect(sent).toHaveLength(1);
  expect(sent[0]).toEqual(noticeFor(2, DASHBOARD));
  expect(sent[0].subject).toBe("Tempity: 2 new reports");
});

test("the link in the email opens the waiting reports, not an empty page", () => {
  const link = noticeFor(1, DASHBOARD).text.split("\n").find((line) => line.startsWith("https://"))!;
  // A mail program ends a link at a space or a quote.
  expect(link).not.toMatch(/[\s'"<>()]/);
  const url = new URL(link);
  expect(url.pathname).toBe("/dashboard/project/ref/sql/new");
  expect(url.searchParams.get("content")).toBe(WAITING_REPORTS);
  expect(WAITING_REPORTS).toMatch(/^select reason,[^;]* from public\.content_reports where handled_at is null order by created_at;$/);
});

test("an email that fails is tried again the next hour", async () => {
  const { deps, sent, state } = setup(["r1"], false);
  expect((await handleNotice(call(SECRET), deps)).status).toBe(500);
  expect(state.waiting).toEqual(["r1"]);

  state.mailWorks = true;
  expect((await handleNotice(call(SECRET), deps)).status).toBe(200);
  expect(sent).toHaveLength(1);
});

test("when a sent email cannot be noted down, that is not hidden", async () => {
  const { deps, sent, state, alarms } = setup(["r1"]);
  deps.markAnnounced = () => Promise.reject(new Error("database is away"));
  expect((await handleNotice(call(SECRET), deps)).status).toBe(500);
  expect(sent).toHaveLength(1);
  expect(state.waiting).toEqual(["r1"]);
  expect(alarms).toHaveLength(1);
});

test("when the reports cannot be read, nothing is sent and the alarm has no details", async () => {
  const { deps, sent, alarms } = setup(["r1"]);
  deps.waiting = () => Promise.reject(new Error("secret detail"));
  expect((await handleNotice(call(SECRET), deps)).status).toBe(500);
  expect(sent).toEqual([]);
  expect(alarms).toHaveLength(1);
  expect(alarms[0]).not.toContain("secret detail");
});

test("a broken alarm does not change the answer", async () => {
  const { deps } = setup(["r1"], false);
  deps.alarm = () => Promise.reject(new Error("no network"));
  expect((await handleNotice(call(SECRET), deps)).status).toBe(500);
});

test("the store calls the two functions of the database, and a refusal is an error without the key", async () => {
  const calls: { url: string; body: unknown; key: string | null }[] = [];
  let status = 200;
  const store = reportStore("https://ref.example", "the-key", async (url, init) => {
    calls.push({ url: String(url), body: JSON.parse(String(init?.body)), key: new Headers(init?.headers).get("apikey") });
    return new Response(JSON.stringify(["r1"]), { status });
  });
  expect(await store.waiting()).toEqual(["r1"]);
  await store.markAnnounced(["r1"]);
  expect(calls).toEqual([
    { url: "https://ref.example/rest/v1/rpc/reports_to_announce", body: {}, key: "the-key" },
    { url: "https://ref.example/rest/v1/rpc/mark_reports_announced", body: { p_ids: ["r1"] }, key: "the-key" },
  ]);
  status = 500;
  await expect(store.markAnnounced(["r1"])).rejects.toThrow(/^mark_reports_announced answered 500$/);
});

test("the email only has the number and where to look", () => {
  const { subject, text } = noticeFor(1, DASHBOARD);
  expect(subject).toBe("Tempity: 1 new report");
  expect(text).toContain(DASHBOARD);
  expect(text).toContain("48 hours");
});

test("without the right secret nothing is read or sent", async () => {
  const { deps, sent } = setup(["r1"]);
  deps.waiting = () => Promise.reject(new Error("must not be asked"));
  for (const secret of [undefined, "a-long-secreT", "a-long", `${SECRET}x`]) {
    expect((await handleNotice(call(secret), deps)).status, secret).toBe(401);
  }
  for (const missing of [undefined, ""]) {
    expect((await handleNotice(call(), { ...deps, secret: missing })).status).toBe(401);
  }
  expect(sent).toEqual([]);
});
