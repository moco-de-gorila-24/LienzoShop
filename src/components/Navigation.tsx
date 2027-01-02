import { Link, useLocation } from "react-router";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import type { Product } from "../lib/types";
import { ThemeToggle } from "./ThemeToggle";

const ICONS: Record<string, string> = {
  camiseta: "M8 4 3 7l2 4 2-1v10h10V10l2 1 2-4-5-3a4 4 0 0 1-8 0Z",
  taza: "M5 5h11v12a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V5Z M16 8h2a3 3 0 0 1 0 7h-2",
  carrito: "M5 8h14l1 12H4L5 8Z M9 11V7a3 3 0 0 1 6 0v4",
  cuenta: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z M4 21a8 8 0 0 1 16 0",
  admin: "M4 7h9 M17 7h3 M4 17h3 M11 17h9 M15 5v4 M9 15v4",
  personalizar: "M12 16V4 M7 9l5-5 5 5 M4 15v5h16v-5",
  // Any product without its own icon
  otro: "M4 8l8-4 8 4v8l-8 4-8-4V8Z M4 8l8 4 8-4 M12 12v8",
};

function Icon({ name, className }: { name: string; className: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      <path d={ICONS[name] ?? ICONS.otro} />
    </svg>
  );
}

type Props = { products: Product[] | undefined; loading: boolean };

/** The same links for the sidebar and the bottom bar. */
function useLinks(products: Product[] | undefined) {
  const { count } = useCart();
  const { user } = useAuth();
  const { pathname, search } = useLocation();

  const inCatalog = pathname === "/" || pathname.startsWith("/diseno/");
  const wanted = new URLSearchParams(search).get("producto");
  const current = products?.find((p) => p.slug === wanted) ?? products?.[0];
  const account = user ? "/cuenta" : "/entrar";

  return {
    products: (products ?? []).map((p) => ({
      to: `/?producto=${p.slug}`,
      icon: p.slug,
      text: p.plural,
      active: inCatalog && p.slug === current?.slug,
    })),
    custom: { to: "/personalizar", icon: "personalizar", text: "Tu diseño", active: pathname.startsWith("/personalizar") },
    others: [
      { to: "/carrito", icon: "carrito", text: "Carrito", active: pathname === "/carrito", label: `Carrito, ${count} artículos`, count },
      { to: account, icon: "cuenta", text: user ? "Mi cuenta" : "Entrar", short: user ? "Cuenta" : undefined, active: pathname.startsWith(account) },
      ...(user?.is_admin ? [{ to: "/admin", icon: "admin", text: "Administrar", short: "Admin", active: pathname.startsWith("/admin") }] : []),
    ],
  };
}

/** `short` is the text for the bottom bar, where up to six links share the width of a phone. */
type NavItem = { to: string; icon: string; text: string; short?: string; active: boolean; label?: string; count?: number };

function SidebarLink({ to, icon, text, active, label, count = 0 }: NavItem) {
  return (
    <Link
      to={to}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      className={`flex min-h-11 items-center gap-3 rounded-2xl px-3 font-semibold transition-colors ${
        active ? "bg-ink text-on-ink" : "hover:bg-fondo"
      }`}
    >
      <Icon name={icon} className="h-5 w-5" />
      {text}
      {count > 0 && <span className="ml-auto rounded-full bg-sun px-2 text-sm text-[#191536]">{count}</span>}
    </Link>
  );
}

/** Navigation on wide screens. */
export function Sidebar({ products, loading }: Props) {
  const links = useLinks(products);
  return (
    <aside className="sticky top-0 hidden h-dvh flex-col gap-6 overflow-y-auto border-r border-line bg-surface p-4 lg:flex">
      <Link to="/" className="px-3 pt-2 font-display text-2xl font-extrabold tracking-tight">
        LienzoShop
      </Link>
      <nav aria-label="Principal" className="flex flex-1 flex-col gap-1">
        <p className="px-3 pb-1 text-sm text-muted">Productos</p>
        {loading && !products && [0, 1].map((i) => <div key={i} aria-hidden="true" className="hueso h-11 rounded-2xl" />)}
        {links.products.map((l) => <SidebarLink key={l.to} {...l} />)}
        <SidebarLink {...links.custom} />
        <hr className="my-3 border-line" />
        {links.others.map((l) => <SidebarLink key={l.to} {...l} />)}
      </nav>
      <ThemeToggle />
    </aside>
  );
}

/** Navigation on phones and tablets. Being sticky, it takes its own space at the end of the page. */
export function BottomBar({ products }: Pick<Props, "products">) {
  const links = useLinks(products);
  return (
    <nav aria-label="Principal" className="sticky bottom-0 z-10 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
      <div className="mx-auto flex min-h-15 max-w-lg">
        {[...links.products, links.custom, ...links.others].map(({ to, icon, text, short, active, label, count = 0 }: NavItem) => (
          <Link
            key={to}
            to={to}
            aria-label={label}
            aria-current={active ? "page" : undefined}
            className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-1 text-xs font-semibold max-[22.5rem]:text-[0.625rem] transition-colors ${
              active ? "text-acento" : "text-muted"
            }`}
          >
            <span className="relative">
              <Icon name={icon} className="h-6 w-6" />
              {count > 0 && (
                <span className="absolute -top-1.5 left-3.5 min-w-5 rounded-full bg-sun px-1 text-center leading-5 text-[#191536]">{count}</span>
              )}
            </span>
            {short ?? text}
          </Link>
        ))}
      </div>
    </nav>
  );
}
