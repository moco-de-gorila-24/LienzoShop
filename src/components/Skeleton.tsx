import type { CSSProperties } from "react";

// Placeholders with the same spacing as the real content, so nothing jumps when the data arrives.

/** Delays each box a little more than the previous one, so the shine sweeps across the row. */
const step = (i: number) => ({ "--paso": i }) as CSSProperties;

export function CatalogSkeleton() {
  return (
    <div role="status" className="esqueleto grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 lg:grid-cols-4">
      <span className="sr-only">Cargando diseños…</span>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} aria-hidden="true" style={step(i)}>
          <div className="hueso rounded-3xl p-4 sm:p-5 bajo:p-4">
            <div className="mockup-size w-full" />
          </div>
          <div className="mt-3 text-lg leading-snug">
            <span className="hueso inline-block h-[0.8em] w-3/5 rounded-full align-middle" />
          </div>
          <div>
            <span className="hueso inline-block h-[0.8em] w-2/5 rounded-full align-middle" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function DesignSkeleton() {
  return (
    <div role="status" className="esqueleto grid items-start gap-8 md:grid-cols-2 lg:gap-14">
      <span className="sr-only">Cargando diseño…</span>
      <div aria-hidden="true" className="hueso rounded-3xl p-6 sm:p-10 bajo:p-6">
        <div className="mockup-size mx-auto w-full bajo:max-w-[calc((100dvh-10rem)*0.91)]" />
      </div>
      <div aria-hidden="true" style={step(1)}>
        <div className="hueso h-5 w-20 rounded-full" />
        <div className="hueso mt-4 h-10 w-3/5 rounded-full sm:h-12 bajo:mt-3 bajo:h-9" />
        <div className="hueso mt-5 h-7 w-28 rounded-full bajo:mt-3" />
        <div className="hueso mt-4 h-5 w-4/5 rounded-full" />
        <div className="hueso mt-9 h-5 w-24 rounded-full bajo:mt-6" />
        <div className="mt-3 flex gap-2">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} style={step(i)} className="hueso h-11 w-11 rounded-full" />
          ))}
        </div>
        <div className="hueso mt-9 h-5 w-16 rounded-full bajo:mt-6" />
        <div className="mt-3 flex flex-wrap gap-2">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} style={step(i)} className={`hueso h-12 rounded-2xl ${i === 5 ? "w-32" : "w-14"}`} />
          ))}
        </div>
        <div className="hueso mt-8 h-12 w-full rounded-full bajo:mt-6" />
      </div>
    </div>
  );
}
