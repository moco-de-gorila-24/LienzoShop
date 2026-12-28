import { Navigate, NavLink, Outlet, useOutletContext } from "react-router";
import type { User } from "@supabase/supabase-js";
import { useAuth } from "../context/AuthContext";
import { Loading } from "../components/Status";

const SECTIONS = [
  { to: "/cuenta", text: "Pedidos" },
  { to: "/cuenta/datos", text: "Mis datos" },
  { to: "/cuenta/direcciones", text: "Direcciones" },
  { to: "/cuenta/tarjetas", text: "Tarjetas" },
];

/** The signed-in customer, for the sections of the account. */
export const useCustomer = () => useOutletContext<User>();

export function Account() {
  const { session, loading, signOut } = useAuth();

  if (loading) return <Loading />;
  if (!session) return <Navigate to="/entrar" replace />;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="flex items-baseline justify-between gap-4">
        <h1 className="text-4xl">Mi cuenta</h1>
        <button onClick={signOut} className="text-link text-sm">
          Cerrar sesión
        </button>
      </div>
      <p className="mt-1 truncate text-muted">{session.user.email}</p>

      <nav aria-label="Mi cuenta" className="mt-6 mb-6 flex gap-1 overflow-x-auto border-b border-line bajo:mt-3 bajo:mb-5">
        {SECTIONS.map((s) => (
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
      <Outlet context={session.user} />
    </div>
  );
}
