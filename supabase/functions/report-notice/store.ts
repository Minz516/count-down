import type { NoticeDeps } from "./handler.ts";

/** The two functions of the database, from supabase/migrations/20261227120000_report_notice.sql. */
export function reportStore(
  url: string,
  key: string,
  request: typeof fetch = fetch,
): Pick<NoticeDeps, "waiting" | "markAnnounced"> {
  async function rpc(name: string, body: object): Promise<Response> {
    const response = await request(`${url}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error(`${name} answered ${response.status}`);
    return response;
  }

  return {
    waiting: async () => (await rpc("reports_to_announce", {})).json(),
    markAnnounced: async (ids) => {
      await rpc("mark_reports_announced", { p_ids: ids });
    },
  };
}
