import { Navigate } from "react-router";
import { useAuth } from "../context/AuthContext";
import { fetchMyOrders } from "../lib/api";
import { useAsync } from "../lib/useAsync";
import { OrderSummary } from "../components/OrderSummary";
import { ErrorMessage, Loading } from "../components/Status";

export function Account() {
  const { session, loading: authLoading, signOut } = useAuth();
  const userId = session?.user.id;
  const orders = useAsync(() => (userId ? fetchMyOrders() : Promise.resolve([])), [userId]);

  if (authLoading) return <Loading />;
  if (!session) return <Navigate to="/entrar" replace />;

  return (
    <div className="mx-auto max-w-2xl">
      <div className="flex items-baseline justify-between">
        <h1 className="text-4xl">Mi cuenta</h1>
        <button onClick={signOut} className="text-link text-sm">
          Cerrar sesión
        </button>
      </div>
      <p className="mt-1 text-muted">{session.user.email}</p>

      <h2 className="mb-4 mt-10 text-2xl">Mis pedidos</h2>
      {orders.loading && <Loading />}
      {orders.error && <ErrorMessage error={orders.error} />}
      {orders.data?.length === 0 && <p className="text-muted">Aún no tienes pedidos.</p>}
      <div className="space-y-4">
        {orders.data?.map((o) => <OrderSummary key={o.id} order={o} />)}
      </div>
    </div>
  );
}
