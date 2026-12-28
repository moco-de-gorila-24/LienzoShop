export function Loading() {
  return (
    <div role="status" className="flex flex-col items-center gap-4 py-20 text-muted">
      <span className="h-9 w-9 animate-spin rounded-full border-4 border-line border-t-acento" />
      Cargando…
    </div>
  );
}

export function ErrorMessage({ error }: { error: Error }) {
  return (
    <p role="alert" className="rounded-2xl bg-red-50 p-4 text-red-800 dark:bg-red-950 dark:text-red-100">
      {error.message || "Algo salió mal"}
    </p>
  );
}
