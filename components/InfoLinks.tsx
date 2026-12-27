import Link from "next/link";
import { getLocale } from "@/lib/i18n/server";
import { privacy } from "@/lib/info/privacy";
import { support } from "@/lib/info/support";

/** The way to the public pages, for the foot of a screen. */
export async function InfoLinks() {
  const locale = await getLocale();
  return (
    <ul className="flex flex-wrap justify-center gap-x-6 font-body text-sm">
      {[
        { href: "/privacy", label: privacy[locale].title },
        { href: "/support", label: support[locale].title },
      ].map(({ href, label }) => (
        <li key={href}>
          <Link href={href} className="inline-flex min-h-11 items-center text-text-muted underline underline-offset-2 hover:text-on-surface">
            {label}
          </Link>
        </li>
      ))}
    </ul>
  );
}
