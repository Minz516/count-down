import { Plus } from "@phosphor-icons/react/ssr";
import { Button } from "./Button";
import { PluckWire } from "./PluckWire";
import { useT } from "./LocaleProvider";

/** No event yet, so the wire has nothing to say: it lies straight until the first deadline bends it
 * (or a passing pointer plucks it). */
export function EmptyState({ onAddEvent }: { onAddEvent: () => void }) {
  const t = useT();
  return (
    <section data-heat="cold" className="relative isolate -mt-18 overflow-x-clip pt-18">
      <div aria-hidden="true" className="heat-light absolute inset-0 -z-10 max-sm:-top-32" />
      <div className="mx-auto max-w-[1240px] px-4 pt-24 pb-40 sm:px-8 sm:pt-36 lg:px-12">
        <PluckWire />
        <h2 className="mt-12 text-balance font-display text-[clamp(1.875rem,4.4vw,3.5rem)] tracking-tight leading-[1.06] font-semibold text-on-surface">
          {t("dashboard.empty.title")}
        </h2>
        <p className="mt-3 max-w-[50ch] font-body text-lg text-on-surface-variant">{t("dashboard.empty.body")}</p>
        <Button onClick={onAddEvent} className="mt-8">
          <Plus aria-hidden="true" size={16} weight="bold" />
          {t("nav.addEvent")}
        </Button>
      </div>
    </section>
  );
}
