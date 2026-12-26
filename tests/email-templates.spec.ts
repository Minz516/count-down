import fs from "node:fs";
import { expect, test } from "@playwright/test";

// Supabase fills in {{ .Name }} and sends these. They are copied into the project by hand, so a wrong
// link would only show up in somebody's inbox.
const read = (name: string) => fs.readFileSync(`supabase/templates/${name}.html`, "utf8");
const linksOf = (html: string) => [...html.matchAll(/href="([^"]*)"/g)].map((match) => match[1]);

test("the reset email opens the page that reads the secret after the #", () => {
  const link = "{{ .SiteURL }}/reset-password#token_hash={{ .TokenHash }}";
  const html = read("recovery");
  expect(linksOf(html)).toEqual([link, link]);
  expect(fs.readFileSync("components/ResetPasswordForm.tsx", "utf8")).toContain('get("token_hash")');
});

test("the sign-up email uses the link that confirms the address", () => {
  expect(linksOf(read("confirmation"))).toEqual(["{{ .ConfirmationURL }}", "{{ .ConfirmationURL }}"]);
});

for (const name of ["recovery", "confirmation"]) {
  test(`${name}: both languages, and nothing loaded from elsewhere`, () => {
    const html = read(name);
    expect(html).toContain('lang="vi"');
    expect(html).toContain('lang="en"');
    // The sender is called Tempity, so the email has to say what that has to do with Countdown.
    expect(html).toContain("Countdown là sản phẩm của Tempity");
    expect(html).toContain("Countdown is a Tempity product");
    expect(html).not.toMatch(/<img|<link|<script|src=|url\(/i);
  });
}
