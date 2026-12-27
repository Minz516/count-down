import type { Metadata } from "next";
import { InfoArticle } from "@/components/InfoArticle";
import { getLocale } from "@/lib/i18n/server";
import { privacy } from "@/lib/info/privacy";

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${privacy[await getLocale()].title} - Countdown` };
}

export default async function PrivacyPage() {
  return <InfoArticle page={privacy[await getLocale()]} />;
}
