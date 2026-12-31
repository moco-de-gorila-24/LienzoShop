import { Navigate, Outlet, useOutletContext } from "react-router";
import { useAuth } from "../context/AuthContext";
import type { User } from "../lib/auth";
import { SectionTabs } from "../components/SectionTabs";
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
  const { user, loading, signOut } = useAuth();

  if (loading) return <Loading />;
  if (!user) return <Navigate to="/entrar" replace />;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="flex items-baseline justify-between gap-4">
        <h1 className="text-4xl">Mi cuenta</h1>
        <button onClick={signOut} className="text-link text-sm">
          Cerrar sesión
        </button>
      </div>
      <p className="mt-1 truncate text-muted">{user.email}</p>

      <SectionTabs label="Mi cuenta" sections={SECTIONS} />
      <Outlet context={user} />
    </div>
  );
}
