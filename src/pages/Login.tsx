import { useState, type FormEvent } from "react";
import { Navigate } from "react-router";
import { supabase } from "../lib/supabase";
import { useAuth } from "../context/AuthContext";

export function Login() {
  const { session } = useAuth();
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState("");

  if (session) return <Navigate to="/cuenta" replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setStatus("sending");
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${window.location.origin}/cuenta` },
    });
    if (error) {
      setError(error.message);
      setStatus("error");
    } else {
      setStatus("sent");
    }
  };

  return (
    <div className="mx-auto max-w-sm py-10">
      <h1 className="font-serif text-3xl font-semibold">Entrar</h1>
      <p className="mt-2 text-sm text-stone-600">
        Te enviamos un enlace mágico a tu correo. No necesitas contraseña.
      </p>
      {status === "sent" ? (
        <p className="mt-6 rounded bg-green-50 p-4 text-green-800">
          Revisa tu correo <strong>{email}</strong> y abre el enlace para entrar.
        </p>
      ) : (
        <form onSubmit={submit} className="mt-6 space-y-4">
          <label className="block">
            <span className="text-sm font-medium">Correo electrónico</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded border border-stone-300 px-3 py-2"
            />
          </label>
          {status === "error" && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <button
            disabled={status === "sending"}
            className="w-full rounded bg-stone-900 px-4 py-2 font-medium text-white hover:bg-stone-700 disabled:opacity-60"
          >
            {status === "sending" ? "Enviando…" : "Enviar enlace"}
          </button>
        </form>
      )}
    </div>
  );
}
