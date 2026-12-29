import { useEffect } from "react";
import { Link, Outlet, useLocation, useNavigationType } from "react-router";
import { fetchProducts } from "../lib/api";
import { useAsync } from "../lib/useAsync";
import { BottomBar, Sidebar } from "./Navigation";
import { ThemeToggle } from "./ThemeToggle";

export function Layout() {
  const { key, pathname } = useLocation();
  // Again when leaving the admin panel, where they may have changed.
  const options = useAsync(fetchProducts, [pathname.startsWith("/admin")]);
  const products = options.data?.map((o) => o.product);
  const navigationType = useNavigationType();

  // The navigation is always at hand, so links get clicked from halfway down a page. "Back" keeps the browser's position.
  useEffect(() => {
    if (navigationType !== "POP") window.scrollTo(0, 0);
  }, [key, navigationType]);

  return (
    <div className="lg:grid lg:grid-cols-[14rem_minmax(0,1fr)]">
      <Sidebar products={products} loading={options.loading} />

      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-surface px-4 py-1.5 lg:hidden">
        <Link to="/" className="font-display text-xl font-extrabold tracking-tight">
          LienzoShop
        </Link>
        <ThemeToggle compact />
      </header>

      <div className="@container flex min-h-screen flex-col overflow-x-clip">
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 lg:px-8 bajo:py-6">
          <Outlet context={options} />
        </main>

        <footer className="mt-10 bg-pie text-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-6 px-4 py-10 lg:px-8 bajo:py-6">
            <div>
              <p className="font-display text-2xl font-extrabold">LienzoShop</p>
              <p className="mt-1 text-white/75">Camisetas y tazas impresas bajo pedido.</p>
            </div>
            <p className="text-sm text-white/75">© {new Date().getFullYear()} LienzoShop · Pagos seguros con Stripe</p>
          </div>
        </footer>
      </div>

      <BottomBar products={products} />
    </div>
  );
}
