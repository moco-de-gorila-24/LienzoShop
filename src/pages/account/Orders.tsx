import { Link } from "react-router";
import { OrderCard } from "../../components/OrderSummary";
import { ErrorMessage, Loading } from "../../components/Status";
import { fetchMyOrders } from "../../lib/api";
import { useAsync } from "../../lib/useAsync";
import { useCustomer } from "../Account";

export function Orders() {
  const { id } = useCustomer();
  const orders = useAsync(() => fetchMyOrders(id), [id]);

  return (
    <section>
      <h2 className="sr-only">Mis pedidos</h2>
      {orders.loading && <Loading />}
      {orders.error && <ErrorMessage error={orders.error} />}
      {orders.data?.length === 0 && (
        <div className="panel text-center">
          <p className="text-muted">Aún no tienes pedidos. Cuando compres algo, aquí podrás ver cómo va.</p>
          <Link to="/" className="btn mt-5">Ver diseños</Link>
        </div>
      )}
      <div className="space-y-3">
        {orders.data?.map((o, i) => <OrderCard key={o.id} order={o} open={i === 0} />)}
      </div>
    </section>
  );
}
