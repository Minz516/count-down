import { expect, test } from "@playwright/test";
import { handleNotice, noticeFor, type Notice, type NoticeDeps } from "../supabase/functions/report-notice/handler";

const SECRET = "a-long-secret";
const DASHBOARD = "https://supabase.com/dashboard/project/ref/editor";

const call = (secret?: string) =>
  new Request("https://example.test/report-notice", { method: "POST", headers: secret ? { "x-cron-secret": secret } : {} });

/** Reports and mailbox in memory, as the database and the mail server would keep them. */
function setup(waiting: string[], mailWorks = true) {
  const sent: Notice[] = [];
  const state = { waiting, mailWorks };
  const deps: NoticeDeps = {
    secret: SECRET,
    dashboard: DASHBOARD,
    waiting: async () => state.waiting,
    send: async (notice) => {
      if (!state.mailWorks) throw new Error("mail server is away");
      sent.push(notice);
    },
    markAnnounced: async (ids) => {
      state.waiting = state.waiting.filter((id) => !ids.includes(id));
    },
  };
  return { deps, sent, state };
}

test("two reports make one email, and the next hour none", async () => {
  const { deps, sent } = setup(["r1", "r2"]);
  expect(await (await handleNotice(call(SECRET), deps)).json()).toEqual({ announced: 2 });
  expect(await (await handleNotice(call(SECRET), deps)).json()).toEqual({ announced: 0 });
  expect(sent).toHaveLength(1);
  expect(sent[0].subject).toBe("Tempity: 2 new reports");
});

test("an email that fails is tried again the next hour", async () => {
  const { deps, sent, state } = setup(["r1"], false);
  expect((await handleNotice(call(SECRET), deps)).status).toBe(500);
  expect(state.waiting).toEqual(["r1"]);

  state.mailWorks = true;
  expect((await handleNotice(call(SECRET), deps)).status).toBe(200);
  expect(sent).toHaveLength(1);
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
