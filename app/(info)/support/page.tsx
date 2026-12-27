import type { Metadata } from "next";
import { InfoArticle } from "@/components/InfoArticle";
import { getLocale } from "@/lib/i18n/server";
import { support } from "@/lib/info/support";

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${support[await getLocale()].title} - Countdown` };
}

export default async function SupportPage() {
  return <InfoArticle page={support[await getLocale()]} />;
}
