// The rules of the report-notice function, without Deno, Supabase or a mail server in them, so that
// tests/report-notice.spec.ts can run them in Node.

export interface Notice {
  subject: string;
  text: string;
}

export interface NoticeDeps {
  /** What the schedule sends along. Without one nobody may start this. */
  secret: string | undefined;
  /** Where the reports can be read. */
  reportsPage: string;
  waiting(): Promise<string[]>;
  send(notice: Notice): Promise<void>;
  markAnnounced(ids: string[]): Promise<void>;
  /** Another way than email, because it may be the email that does not work. */
  alarm(message: string): Promise<void>;
}

/** For the SQL editor, when the page of the table does not open. Only reads. */
export const WAITING_REPORTS =
  "select reason, created_at, content->>'group' as group_name, content, id" +
  " from public.content_reports where handled_at is null order by created_at;";

/** Says how many, never what is in them: an email passes through other computers and stays there. */
export function noticeFor(count: number, reportsPage: string): Notice {
  const reports = count === 1 ? "1 new report" : `${count} new reports`;
  return {
    subject: `Tempity: ${reports}`,
    text: [
      `${reports} about a group. Please look within 48 hours.`,
      "",
      "The reports, new ones have no handled_at:",
      reportsPage,
      "",
      "If that page is empty, paste this into the SQL editor and press Run:",
      WAITING_REPORTS,
      "",
      "Set handled_at in the table content_reports when you are done.",
    ].join("\n"),
  };
}

/** Takes the same time whether the first or the last letter is wrong. */
function isSame(given: string, secret: string): boolean {
  const a = new TextEncoder().encode(given);
  const b = new TextEncoder().encode(secret);
  let difference = a.length ^ b.length;
  for (let i = 0; i < b.length; i++) difference |= (a[i] ?? 0) ^ b[i];
  return difference === 0;
}

export async function handleNotice(request: Request, deps: NoticeDeps): Promise<Response> {
  if (!deps.secret || !isSame(request.headers.get("x-cron-secret") ?? "", deps.secret)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const ids = await deps.waiting();
    if (ids.length > 0) {
      await deps.send(noticeFor(ids.length, deps.reportsPage));
      await deps.markAnnounced(ids);
    }
    return Response.json({ announced: ids.length });
  } catch (error) {
    console.error("report-notice failed:", error instanceof Error ? error.message : String(error));
    await deps
      .alarm("report-notice failed, so new reports may be waiting. Look at content_reports and at the logs.")
      .catch(() => console.error("the alarm failed too"));
    return Response.json({ error: "server_error" }, { status: 500 });
  }
}
