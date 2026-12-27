// What the Discord digest looks like. Used by the scheduled job (index.ts, on Deno) and by the "Send
// Test Message" buttons of the site (modules/settings/settings.discord.ts), so the test message is the
// real thing. No imports and no Deno or browser APIs: the file must load in both places.

export type DigestLanguage = "en" | "vi";

export interface DigestEvent {
  name: string;
  deadline: string; // ISO timestamptz
}

interface DiscordEmbed {
  title: string;
  description: string;
  color: number;
}

export interface DiscordMessage {
  content: string;
  embeds?: DiscordEmbed[];
  allowed_mentions?: { parse: [] };
}

/** The only kind of address a digest is sent to. The database has the same rule for what is saved. */
export const isDiscordWebhook = (url: string): boolean =>
  /^https:\/\/(discord|discordapp)\.com\/api\/webhooks\//.test(url);

/** How many days ahead the digest looks. The settings texts in lib/i18n/messages.ts name the number too. */
export const DIGEST_DAYS = 5;

// Discord refuses a message over 6000 characters in all embeds, or 4096 in one. Twenty names of 80
// characters stay below both, even when every character of them has to be escaped.
const MAX_EVENTS = 20;
const MAX_NAME = 80;

const DAY_MS = 24 * 60 * 60 * 1000;
// The job runs in UTC, the deadlines are meant in Vietnamese time (UTC+7, no daylight saving).
const ICT_OFFSET_MS = 7 * 60 * 60 * 1000;

// The heat of the countdown digits: --status-today, --status-soon and --primary in app/globals.css.
const COLOR = { today: 0xff7d57, tomorrow: 0xffb84d, later: 0xa9dfec };

const TEXT = {
  en: {
    days: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
    summary: (n: number) => `${n} ${n === 1 ? "event" : "events"} due in the next ${DIGEST_DAYS} days`,
    today: "Today",
    tomorrow: "Tomorrow",
    later: "Coming up",
    inDays: (n: number) => `in ${n} days`,
    more: (n: number) => `and ${n} more`,
    test: "Test message. Your daily digest will look like this:",
    samples: ["Submit the report", "Team meeting", "Flight home"],
  },
  vi: {
    days: ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"],
    summary: (n: number) => `${n} sự kiện đến hạn trong ${DIGEST_DAYS} ngày tới`,
    today: "Hôm nay",
    tomorrow: "Ngày mai",
    later: "Sắp tới",
    inDays: (n: number) => `còn ${n} ngày`,
    more: (n: number) => `và ${n} sự kiện khác`,
    test: "Tin nhắn thử. Bản tin hằng ngày sẽ trông như thế này:",
    samples: ["Nộp báo cáo", "Họp nhóm", "Bay về nhà"],
  },
};

const pad = (n: number) => String(n).padStart(2, "0");

/** Number of the calendar day in Vietnam, so that "today" ends at midnight and not 24 hours from now. */
const dayNumber = (time: number) => Math.floor((time + ICT_OFFSET_MS) / DAY_MS);

/** End of the last day of the digest: an event late on the fifth day still belongs to it. */
export function digestWindowEnd(now: Date): Date {
  return new Date((dayNumber(now.getTime()) + DIGEST_DAYS + 1) * DAY_MS - ICT_OFFSET_MS - 1);
}

/** People write the names: they must not turn into formatting, links or mentions, or break the line. */
function plain(name: string): string {
  const line = name.replace(/\s+/g, " ").trim();
  const chars = Array.from(line);
  const short = chars.length > MAX_NAME ? `${chars.slice(0, MAX_NAME - 1).join("").trimEnd()}…` : line;
  return short.replace(/[\\*_~`|<>#[\]()@]/g, "\\$&");
}

/**
 * One line that says how much is coming (it is also what a phone shows in its notification), then a
 * block for today, one for tomorrow and one for the days after, each with its own colour.
 * `events` must be in order of their deadline.
 */
export function buildDigestMessage(
  events: DigestEvent[],
  { now, language, groupName }: { now: Date; language: DigestLanguage; groupName?: string },
): DiscordMessage {
  const text = TEXT[language];
  const today = dayNumber(now.getTime());
  const days = new Map<number, string[]>();

  for (const event of events.slice(0, MAX_EVENTS)) {
    const time = new Date(event.deadline).getTime();
    const local = new Date(time + ICT_OFFSET_MS);
    const line = `\`${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}\`  **${plain(event.name)}**`;
    const day = dayNumber(time);
    days.set(day, [...(days.get(day) ?? []), line]);
  }

  const dateOf = (day: number) => {
    const date = new Date(day * DAY_MS);
    return `${text.days[date.getUTCDay()]} ${pad(date.getUTCDate())}/${pad(date.getUTCMonth() + 1)}`;
  };

  const embeds: DiscordEmbed[] = [];
  const later: string[] = [];
  for (const [day, lines] of days) {
    const left = day - today;
    if (left > 1) {
      later.push(`${dateOf(day)} (${text.inDays(left)})\n${lines.join("\n")}`);
    } else {
      embeds.push({
        title: `${left === 1 ? text.tomorrow : text.today}, ${dateOf(day)}`,
        description: lines.join("\n"),
        color: left === 1 ? COLOR.tomorrow : COLOR.today,
      });
    }
  }
  if (later.length > 0) {
    embeds.push({ title: text.later, description: later.join("\n\n"), color: COLOR.later });
  }
  const hidden = events.length - MAX_EVENTS;
  if (hidden > 0) embeds[embeds.length - 1].description += `\n\n*${text.more(hidden)}*`;

  const title = groupName ? `${plain(groupName)}: ${text.summary(events.length)}` : text.summary(events.length);
  return { content: `📅 **${title}**`, embeds, allowed_mentions: { parse: [] } };
}

/** The digest with three made-up events, for the "Send Test Message" buttons. */
export function buildTestMessage(language: DigestLanguage, groupName?: string, now: Date = new Date()): DiscordMessage {
  const text = TEXT[language];
  const at = (day: number, hour: number, minute: number) =>
    new Date((dayNumber(now.getTime()) + day) * DAY_MS - ICT_OFFSET_MS + (hour * 60 + minute) * 60_000).toISOString();
  const events = [at(0, 23, 59), at(1, 9, 0), at(3, 14, 30)].map((deadline, i) => ({ name: text.samples[i], deadline }));
  const message = buildDigestMessage(events, { now, language, groupName });
  return { ...message, content: `🔔 ${text.test}\n${message.content}` };
}
