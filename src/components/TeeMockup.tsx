import { useId } from "react";

type Props = {
  colorHex: string;
  imageUrl: string;
  alt: string;
  className?: string;
};

/** Front view of the base t-shirt, tinted with `colorHex`, with the design printed on the chest. */
export function TeeMockup({ colorHex, imageUrl, alt, className }: Props) {
  // useId may contain characters that break url(#id) references, so keep it alphanumeric.
  const shadeId = `shade${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <svg viewBox="0 0 300 320" role="img" aria-label={alt} className={className}>
      <defs>
        <linearGradient id={shadeId} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#000" stopOpacity="0.10" />
          <stop offset="0.25" stopColor="#000" stopOpacity="0" />
          <stop offset="0.75" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.10" />
        </linearGradient>
      </defs>
      <path
        d="M115 28 Q150 62 185 28 L238 46 L290 100 L254 136 L232 116 L232 300 Q150 308 68 300 L68 116 L46 136 L10 100 L62 46 Z"
        fill={colorHex}
        stroke="rgba(0,0,0,0.18)"
        strokeWidth="2"
        strokeLinejoin="round"
        style={{ transition: "fill 200ms" }}
      />
      <path
        d="M115 28 Q150 62 185 28 L238 46 L290 100 L254 136 L232 116 L232 300 Q150 308 68 300 L68 116 L46 136 L10 100 L62 46 Z"
        fill={`url(#${shadeId})`}
      />
      <path d="M115 28 Q150 62 185 28" fill="none" stroke="rgba(0,0,0,0.25)" strokeWidth="5" />
      <path d="M68 116 L68 130 M232 116 L232 130" stroke="rgba(0,0,0,0.12)" strokeWidth="2" />
      <image href={imageUrl} x="102" y="80" width="96" height="96" preserveAspectRatio="xMidYMid meet" />
    </svg>
  );
}
