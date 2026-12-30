import { NavLink } from "react-router";

/** The sections of a page, as a row of tabs. */
export function SectionTabs({ label, sections }: { label: string; sections: { to: string; text: string }[] }) {
  return (
    // The line is a shadow so the tabs can sit on it without overflowing, which would add a vertical scrollbar.
    <nav
      aria-label={label}
      className="mt-6 mb-6 flex gap-1 overflow-x-auto shadow-[inset_0_-1px_0_var(--color-line)] [scrollbar-width:none] bajo:mt-3 bajo:mb-5 [&::-webkit-scrollbar]:hidden"
    >
      {sections.map((s) => (
        <NavLink
          key={s.to}
          to={s.to}
          end
          className={({ isActive }) =>
            `grid min-h-11 flex-1 place-items-center border-b-3 px-2 text-sm font-semibold whitespace-nowrap transition-colors sm:flex-none sm:px-4 sm:text-base ${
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
