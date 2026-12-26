/** The hourglass of /logo.png as strokes, so it stays sharp at 28 px and takes the text colour of either theme. */
export function LogoMark({ size = 30 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="300 160 424 520"
      width={(size * 424) / 520}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={38}
      strokeLinejoin="round"
      className="shrink-0 text-primary"
    >
      <path d="M586 198H392c-38 0-58 34-42 66l60 134" />
      <path d="M438 643h194c38 0 58-34 42-66l-60-117" />
      <path d="M646 208c40 0 42 34 26 70L590 442c-54 104-128 194-212 194-34 0-44-32-28-68l92-176c56-106 130-184 204-184Z" />
      <circle cx="512" cy="430" r="73" />
      <path d="M512 398v34l18 18" strokeWidth={16} strokeLinecap="round" />
    </svg>
  );
}
