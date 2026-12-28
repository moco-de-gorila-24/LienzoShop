import { useId } from "react";

type Props = {
  colorHex: string;
  imageUrl?: string;
  alt: string;
  className?: string;
};

const BODY =
  "M112 26 C124 50 176 50 188 26 C206 31 226 37 240 46 C258 60 276 86 288 112 C278 126 264 136 249 142 C243 132 238 125 232 119 C230 180 231 240 235 296 C180 306 120 306 65 296 C69 240 70 180 68 119 C62 125 57 132 51 142 C36 136 22 126 12 112 C24 86 42 60 60 46 C74 37 94 31 112 26 Z";

/** Front view of the base t-shirt, tinted with `colorHex`, with the design printed on the chest. */
export function TeeMockup({ colorHex, imageUrl, alt, className }: Props) {
  // useId may contain characters that break url(#id) references, so keep it alphanumeric.
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  return (
    <svg viewBox="0 0 300 320" role="img" aria-label={alt} className={className}>
      <defs>
        <linearGradient id={`shade${id}`} x1="0" x2="1" y1="0" y2="0.25">
          <stop offset="0" stopColor="#fff" stopOpacity="0.16" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.65" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.2" />
        </linearGradient>
        <clipPath id={`body${id}`}>
          <path d={BODY} />
        </clipPath>
      </defs>
      {/* Inside of the back collar */}
      <path d="M112 26 C130 18 170 18 188 26 C176 50 124 50 112 26 Z" fill={colorHex} />
      <path d="M112 26 C130 18 170 18 188 26 C176 50 124 50 112 26 Z" fill="#000" opacity="0.28" />
      <path d={BODY} fill={colorHex} style={{ transition: "fill 200ms" }} />
      <g clipPath={`url(#body${id})`}>
        <path d={BODY} fill={`url(#shade${id})`} />
        {/* Folds */}
        <path d="M232 119 C222 150 214 168 196 184 C216 176 226 168 233 156 Z" fill="#000" opacity="0.1" />
        <path d="M68 119 C74 146 82 162 98 176 C82 170 74 162 67 150 Z" fill="#000" opacity="0.08" />
        <path d="M236 230 C220 256 196 276 158 290 C200 286 224 276 236 264 Z" fill="#000" opacity="0.07" />
        {/* Sleeve and hem stitching */}
        <path
          d="M17 106 C27 119 40 128 54 134 M283 106 C273 119 260 128 246 134 M60 288 C120 298 180 298 240 288"
          fill="none"
          stroke="#000"
          strokeOpacity="0.2"
          strokeWidth="1.2"
          strokeDasharray="3 2"
        />
        <path d="M68 119 C69 98 66 72 60 46 M232 119 C231 98 234 72 240 46" fill="none" stroke="#000" strokeOpacity="0.14" strokeWidth="1.5" />
        <path d="M106 28 C120 60 180 60 194 28" fill="none" stroke="#000" strokeOpacity="0.18" strokeWidth="1.5" />
      </g>
      <path d={BODY} fill="none" stroke="#000" strokeOpacity="0.16" strokeWidth="1.2" strokeLinejoin="round" />
      {imageUrl && <image href={imageUrl} x="98" y="82" width="104" height="104" preserveAspectRatio="xMidYMid meet" />}
    </svg>
  );
}
