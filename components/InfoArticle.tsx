import { SUPPORT_EMAIL } from "@/lib/info/contact";
import type { InfoPage } from "@/lib/info/types";

/** Text in which the support address can be pressed. */
function WithContact({ text }: { text: string }) {
  const parts = text.split(SUPPORT_EMAIL);
  return parts.map((part, index) => (
    <span key={index}>
      {index > 0 && (
        <a href={`mailto:${SUPPORT_EMAIL}`} className="break-words text-primary underline underline-offset-2 hover:text-on-surface">
          {SUPPORT_EMAIL}
        </a>
      )}
      {part}
    </span>
  ));
}

export function InfoArticle({ page }: { page: InfoPage }) {
  return (
    <article className="font-body text-base leading-relaxed text-on-surface-variant">
      <h1 className="font-display text-3xl font-semibold tracking-tight text-on-surface sm:text-4xl">{page.title}</h1>
      {page.updated && <p className="mt-2 text-sm text-text-muted">{page.updated}</p>}
      {page.intro.map((text) => (
        <p key={text} className="mt-5">
          <WithContact text={text} />
        </p>
      ))}
      {page.sections.map(({ title, body }) => (
        <section key={title} className="mt-9">
          <h2 className="font-display text-xl font-semibold text-on-surface">{title}</h2>
          {body.map((block, index) =>
            typeof block === "string" ? (
              <p key={index} className="mt-3">
                <WithContact text={block} />
              </p>
            ) : (
              <ul key={index} className="mt-3 list-disc space-y-2 pl-5 marker:text-text-muted">
                {block.map(({ label, text }) => (
                  <li key={text}>
                    {label && <strong className="font-semibold text-on-surface">{label} </strong>}
                    <WithContact text={text} />
                  </li>
                ))}
              </ul>
            ),
          )}
        </section>
      ))}
    </article>
  );
}
