import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";

const root = createRoot(document.getElementById("root")!);

function SetupError() {
  return (
    <div className="mx-auto max-w-xl px-4 py-20">
      <h1 className="font-serif text-3xl font-semibold">Falta configurar Supabase</h1>
      <p className="mt-4 text-stone-700">
        Crea el archivo <code className="rounded bg-stone-200 px-1">.env.local</code> en la raíz del proyecto
        (copia <code className="rounded bg-stone-200 px-1">.env.example</code>) con estas variables:
      </p>
      <pre className="mt-4 overflow-x-auto rounded-lg bg-stone-900 p-4 text-sm text-stone-100">
        {"VITE_SUPABASE_URL=http://127.0.0.1:54321\nVITE_SUPABASE_ANON_KEY=..."}
      </pre>
      <p className="mt-4 text-stone-700">
        Los valores salen de <code className="rounded bg-stone-200 px-1">npx supabase status -o env</code> (necesita
        Docker y <code className="rounded bg-stone-200 px-1">npx supabase start</code>). Después reinicia{" "}
        <code className="rounded bg-stone-200 px-1">npm run dev</code>.
      </p>
    </div>
  );
}

// The Supabase client fails at import time without its env vars, so check them before loading the app.
if (!import.meta.env.VITE_SUPABASE_URL || !import.meta.env.VITE_SUPABASE_ANON_KEY) {
  root.render(<SetupError />);
} else {
  import("./App").then(({ default: App }) =>
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    ),
  );
}
