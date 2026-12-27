import { Link, NavLink, Outlet } from "react-router";
import { useCart } from "../context/CartContext";
import { useAuth } from "../context/AuthContext";

export function Layout() {
  const { count } = useCart();
  const { session } = useAuth();

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-10 border-b border-stone-200 bg-stone-50/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <Link to="/" className="font-serif text-2xl font-semibold tracking-tight">
            Lienzo<span className="text-amber-600">Shop</span>
          </Link>
          <nav className="flex items-center gap-6 text-sm">
            <NavLink to="/" end className={({ isActive }) => (isActive ? "font-semibold" : "text-stone-600 hover:text-stone-900")}>
              Diseños
            </NavLink>
            <NavLink
              to={session ? "/cuenta" : "/entrar"}
              className={({ isActive }) => (isActive ? "font-semibold" : "text-stone-600 hover:text-stone-900")}
            >
              {session ? "Mi cuenta" : "Entrar"}
            </NavLink>
            <Link
              to="/carrito"
              className="rounded-full bg-stone-900 px-4 py-2 font-medium text-white hover:bg-stone-700"
              aria-label={`Carrito, ${count} artículos`}
            >
              Carrito{count > 0 && <span className="ml-2 rounded-full bg-amber-500 px-2 text-xs text-stone-900">{count}</span>}
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10">
        <Outlet />
      </main>

      <footer className="border-t border-stone-200 py-8 text-center text-sm text-stone-500">
        © {new Date().getFullYear()} LienzoShop · Pagos seguros con Stripe
      </footer>
    </div>
  );
}
