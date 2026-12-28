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
    <div className="panel mx-auto my-6 max-w-md sm:p-10">
      <h1 className="text-4xl">Entrar</h1>
      <p className="mt-2 text-muted">
        Te enviamos un enlace mágico a tu correo. No necesitas contraseña.
      </p>
      {status === "sent" ? (
        <p className="mt-6 rounded-2xl bg-green-50 p-4 text-green-900 dark:bg-green-950 dark:text-green-100">
          Revisa tu correo <strong>{email}</strong> y abre el enlace para entrar.
        </p>
      ) : (
        <form onSubmit={submit} className="mt-6 space-y-4">
          <label className="block">
            <span className="font-semibold">Correo electrónico</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-2 min-h-12 w-full rounded-2xl border-2 border-line px-4"
            />
          </label>
          {status === "error" && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
          <button
            disabled={status === "sending"}
            className="btn w-full"
          >
            {status === "sending" ? "Enviando…" : "Enviar enlace"}
          </button>
        </form>
      )}
    </div>
  );
}
