import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Nav } from "@/components/Nav";
import { ApiTokensSection } from "@/components/ApiTokensSection";
import { InfoLinks } from "@/components/InfoLinks";
import { SettingsForm } from "@/components/SettingsForm";
import { createClient } from "@/lib/supabase/server";
import { apiTokensInterface } from "@/modules/apitokens/apitokens.interface";
import { settingsInterface } from "@/modules/settings/settings.interface";
import { getT } from "@/lib/i18n/server";

// Explicit, not just incidental via cookies()'s implicit opt-out - this page renders one
// signed-in user's own webhook settings and must never be cached/statically served to
// another visitor.
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const t = await getT();
  const supabase = await createClient();
  // Set by proxy.ts from its own already-verified getUser() call - trusting it here
  // avoids a second Supabase Auth round-trip on every navigation.
  const userId = (await headers()).get("x-user-id");

  // Defense in depth - proxy.ts already redirects unauthenticated requests,
  // this guards direct server-render edge cases (e.g. a stale/missing cookie).
  if (!userId) {
    redirect("/login");
  }

  let settings: Awaited<ReturnType<typeof settingsInterface.getSettings>>;
  try {
    settings = await settingsInterface.getSettings(supabase, userId);
  } catch (error) {
    // See app/page.tsx for why this redirects instead of surfacing the generic
    // Server Component error screen (minified React error #441).
    console.error("SettingsPage: failed to load settings", error);
    redirect("/login");
  }

  // The token list must never take the page down: if it cannot be read (for example before the MCP
  // migrations have been run) the section says so and the rest of Settings keeps working.
  let tokens: Awaited<ReturnType<typeof apiTokensInterface.listTokens>> = [];
  let tokensFailed = false;
  try {
    tokens = await apiTokensInterface.listTokens(supabase, userId);
  } catch (error) {
    console.error("SettingsPage: failed to load access tokens", error);
    tokensFailed = true;
  }

  return (
    <div className="min-h-dvh">
      <Nav />

      <main id="main" className="content-rise mx-auto flex max-w-[640px] flex-col gap-6 px-4 pt-8 pb-28 sm:px-8 md:pb-12">
        <h1 className="font-display text-3xl tracking-tight font-semibold sm:text-4xl text-on-surface">{t("settings.title")}</h1>
        <SettingsForm initialSettings={settings} />
        <ApiTokensSection userId={userId} initialTokens={tokens} loadFailed={tokensFailed} />
        <InfoLinks />
      </main>
    </div>
  );
}
