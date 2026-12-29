import { Navigate, Outlet } from "react-router";
import { SectionTabs } from "../components/SectionTabs";
import { Loading } from "../components/Status";
import { useAuth } from "../context/AuthContext";

const SECTIONS = [
  { to: "/admin", text: "Pedidos" },
  { to: "/admin/disenos", text: "Diseños" },
  { to: "/admin/productos", text: "Productos" },
];

export function Admin() {
  const { session, loading, isAdmin } = useAuth();

  if (loading || isAdmin === null) return <Loading />;
  if (!session) return <Navigate to="/entrar" replace />;
  if (!isAdmin) return <p className="py-20 text-center">Esta página es solo para quien administra la tienda.</p>;

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-4xl">Administrar</h1>
      <SectionTabs label="Administrar" sections={SECTIONS} />
      <Outlet />
    </div>
  );
}
