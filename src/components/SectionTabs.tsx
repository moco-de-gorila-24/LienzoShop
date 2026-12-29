import { NavLink } from "react-router";

/** The sections of a page, as a row of tabs. */
export function SectionTabs({ label, sections }: { label: string; sections: { to: string; text: string }[] }) {
  return (
    <nav aria-label={label} className="mt-6 mb-6 flex gap-1 overflow-x-auto border-b border-line bajo:mt-3 bajo:mb-5">
      {sections.map((s) => (
        <NavLink
          key={s.to}
          to={s.to}
          end
          className={({ isActive }) =>
            `-mb-px grid min-h-11 flex-1 place-items-center border-b-3 px-2 text-sm font-semibold whitespace-nowrap transition-colors sm:flex-none sm:px-4 sm:text-base ${
              isActive ? "border-acento text-acento" : "border-transparent text-muted hover:text-ink"
            }`
          }
        >
          {s.text}
        </NavLink>
      ))}
    </nav>
  );
}
