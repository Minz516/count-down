import { expect, test } from "@playwright/test";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";
import { SUPPORT_EMAIL } from "@/lib/info/contact";
import { privacy } from "@/lib/info/privacy";
import { support } from "@/lib/info/support";
import type { InfoPage } from "@/lib/info/types";

const open = (path: string) => proxy(new NextRequest(`http://localhost:3000${path}`));

test("anyone can read the privacy and support pages, and only those", async () => {
  for (const path of ["/privacy", "/support"]) {
    const response = await open(path);
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
  }
  expect((await open("/privacy/x")).headers.get("location")).toContain("/login");
});

test("a link can choose the language, which is then remembered", async () => {
  const response = await open("/privacy?lang=vi");
  expect(response.headers.get("location")).toBe("http://localhost:3000/privacy");
  expect(response.cookies.get("lang")?.value).toBe("vi");
});

test("a language that does not exist changes nothing", async () => {
  const response = await open("/support?lang=xx");
  expect(response.headers.get("location")).toBeNull();
  expect(response.cookies.get("lang")).toBeUndefined();
});

/** What a page consists of, without its words. */
const shape = (page: InfoPage) => [
  page.intro.length,
  Boolean(page.updated),
  ...page.sections.map(({ body }) => body.map((block) => (typeof block === "string" ? "text" : block.length))),
];

for (const [name, page] of Object.entries({ privacy, support })) {
  test(`${name} says the same in both languages`, () => {
    expect(shape(page.vi)).toEqual(shape(page.en));
    for (const text of [page.en, page.vi]) {
      expect(text.intro.join(" ")).toContain(SUPPORT_EMAIL);
      expect(JSON.stringify(text)).not.toMatch(/\*\*|\[(ngày|date)/);
    }
  });
}
