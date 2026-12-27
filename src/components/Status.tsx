export function Loading() {
  return <p className="py-20 text-center text-stone-500">Cargando…</p>;
}

export function ErrorMessage({ error }: { error: Error }) {
  return (
    <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-700">
      {error.message || "Algo salió mal"}
    </p>
  );
}
