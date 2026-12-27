import { useSearchParams } from "react-router";
import { fetchCategories, fetchProducts } from "../lib/api";
import { useAsync } from "../lib/useAsync";
import { ProductCard } from "../components/ProductCard";
import { ErrorMessage, Loading } from "../components/Status";

export function Home() {
  const [params, setParams] = useSearchParams();
  const category = params.get("categoria") ?? undefined;
  const categories = useAsync(fetchCategories, []);
  const products = useAsync(() => fetchProducts(category), [category]);

  const chip = (active: boolean) =>
    `rounded-full border px-4 py-1.5 text-sm transition ${
      active ? "border-stone-900 bg-stone-900 text-white" : "border-stone-300 hover:border-stone-900"
    }`;

  return (
    <>
      <section className="mb-10">
        <h1 className="font-serif text-4xl font-semibold tracking-tight sm:text-5xl">Arte para tus paredes</h1>
        <p className="mt-3 max-w-xl text-stone-600">
          Lienzos y láminas impresos con tintas de museo. Envío a todo México.
        </p>
      </section>

      <div className="mb-8 flex flex-wrap gap-2">
        <button className={chip(!category)} onClick={() => setParams({})}>
          Todo
        </button>
        {categories.data?.map((c) => (
          <button key={c.id} className={chip(category === c.slug)} onClick={() => setParams({ categoria: c.slug })}>
            {c.name}
          </button>
        ))}
      </div>

      {products.loading && <Loading />}
      {products.error && <ErrorMessage error={products.error} />}
      {products.data && products.data.length === 0 && (
        <p className="py-20 text-center text-stone-500">No hay productos en esta categoría todavía.</p>
      )}
      <div className="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-3 lg:grid-cols-4">
        {products.data?.map((p) => <ProductCard key={p.id} product={p} />)}
      </div>
    </>
  );
}
