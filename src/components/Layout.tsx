import { Link, NavLink, Outlet } from "react-router";
import { useCart } from "../context/CartContext";
import { useAuth } from "../context/AuthContext";
import { ThemeToggle } from "./ThemeToggle";

const navClass = ({ isActive }: { isActive: boolean }) =>
  `py-2 underline-offset-8 decoration-2 ${isActive ? "font-semibold underline decoration-acento" : "font-medium hover:underline"}`;

export function Layout() {
  const { count } = useCart();
  const { session } = useAuth();

  return (
    <div className="@container flex min-h-screen flex-col overflow-x-clip">
      <header className="sticky top-0 z-10 border-b border-line bg-surface">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 bajo:py-2">
          <Link to="/" className="font-display text-xl font-extrabold tracking-tight sm:text-2xl">
            LienzoShop
          </Link>
          <nav className="flex items-center gap-3 text-sm whitespace-nowrap sm:gap-6 sm:text-base">
            <NavLink to="/" end className={(s) => `${navClass(s)} hidden sm:block`}>
              Diseños
            </NavLink>
            <NavLink to={session ? "/cuenta" : "/entrar"} className={navClass}>
              {session ? "Mi cuenta" : "Entrar"}
            </NavLink>
            <ThemeToggle />
            <Link
              to="/carrito"
              className="flex min-h-11 items-center gap-2 rounded-full bg-ink px-3 font-semibold text-on-ink transition-colors hover:bg-rosa hover:text-white sm:px-4"
              aria-label={`Carrito, ${count} artículos`}
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
                <path d="M5 8h14l1 12H4L5 8Z M9 11V7a3 3 0 0 1 6 0v4" />
              </svg>
              <span className="hidden sm:inline">Carrito</span>
              {count > 0 && <span className="rounded-full bg-sun px-2 text-sm text-[#191536]">{count}</span>}
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 bajo:py-6">
        <Outlet />
      </main>

      <footer className="mt-10 bg-pie text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-6 px-4 py-10 bajo:py-6">
          <div>
            <p className="font-display text-2xl font-extrabold">LienzoShop</p>
            <p className="mt-1 text-white/75">Camisetas y tazas impresas bajo pedido.</p>
          </div>
          <p className="text-sm text-white/75">© {new Date().getFullYear()} LienzoShop · Pagos seguros con Stripe</p>
        </div>
      </footer>
    </div>
  );
}
