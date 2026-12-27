// Deno Edge Function: one email to the owner of the project when there are new reports. Deployed
// separately from the site, and started by a schedule every hour with the header x-cron-secret:
//   supabase functions deploy report-notice --no-verify-jwt
//
// Secrets (Dashboard > Edge Functions > Secrets):
//   REPORT_NOTICE_SECRET  a long random text, the same as in the schedule
//   SMTP_USER             the Gmail address that sends the email and receives it
//   SMTP_PASSWORD         an app password of that address
//
// It holds the third exception to the anon-key-only rule (see daily-digest/index.ts): nobody else may
// read reports, and all it reads is which ones are new.
import nodemailer from "npm:nodemailer@10.6.6";
import { handleNotice, type NoticeDeps } from "./handler.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;

async function rpc(name: string, body: object): Promise<Response> {
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`${name} answered ${response.status}`);
  return response;
}

const deps: NoticeDeps = {
  secret: Deno.env.get("REPORT_NOTICE_SECRET"),
  dashboard: `https://supabase.com/dashboard/project/${new URL(SUPABASE_URL).hostname.split(".")[0]}/editor`,

  async waiting() {
    return await (await rpc("reports_to_announce", {})).json();
  },

  async send(notice) {
    const user = Deno.env.get("SMTP_USER");
    const pass = Deno.env.get("SMTP_PASSWORD");
    if (!user || !pass) throw new Error("SMTP_USER or SMTP_PASSWORD is not set");
    // 465, because Supabase does not let functions reach the ports 25 and 587.
    const server = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user, pass } });
    await server.sendMail({ from: { name: "Tempity", address: user }, to: user, ...notice });
  },

  async markAnnounced(ids) {
    await rpc("mark_reports_announced", { p_ids: ids });
  },
};

Deno.serve((request) => handleNotice(request, deps));
