import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { Notice } from "../components/Form";
import { NewPasswordFields, passwordProblem } from "../components/Password";
import { Loading } from "../components/Status";
import { useAuth } from "../context/AuthContext";
import { authError } from "../lib/authErrors";
import { supabase } from "../lib/supabase";

/** Where the recovery email leads. Supabase signs the customer in from the link, so here only the password is left. */
export function NewPassword() {
  const { session, loading } = useAuth();
  // An expired or used link comes back with the error in the hash.
  const [badLink] = useState(() => window.location.hash.includes("error"));
  const [password, setPassword] = useState("");
  const [repeated, setRepeated] = useState("");
  const [visible, setVisible] = useState(false);
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState("");

  if (loading) return <Loading />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problem = passwordProblem(password, repeated);
    if (problem) return setError(problem);
    setStatus("saving");
    setError("");
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      setError(authError(error));
      setStatus("idle");
      return;
    }
    // Whoever was in with the old password has to sign in again.
    await supabase.auth.signOut({ scope: "others" });
    setStatus("saved");
  };

  const edit = (set: (value: string) => void) => (value: string) => {
    set(value);
    setError("");
  };

  return (
    <div className="panel mx-auto my-6 max-w-md sm:p-10 bajo:my-0 bajo:p-8">
      <h1 className="text-4xl">Nueva contraseña</h1>
      {badLink || !session ? (
        <>
          <p className="mt-3 text-muted">Este enlace ya venció o ya se usó. Pide otro para continuar.</p>
          <Link to="/recuperar" className="btn mt-6 w-full">Pedir otro enlace</Link>
        </>
      ) : status === "saved" ? (
        <div className="mt-6">
          <Notice>Listo, cambiaste tu contraseña y ya entraste a tu cuenta.</Notice>
          <Link to="/cuenta" className="btn mt-6 w-full">Ir a mi cuenta</Link>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-3 space-y-4">
          <p className="break-all text-muted">Para {session.user.email}</p>
          <NewPasswordFields
            password={password}
            repeated={repeated}
            onPassword={edit(setPassword)}
            onRepeated={edit(setRepeated)}
            visible={visible}
            onToggle={() => setVisible(!visible)}
          />
          {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
          <button disabled={status === "saving"} className="btn w-full">
            {status === "saving" ? "Guardando…" : "Guardar contraseña"}
          </button>
        </form>
      )}
    </div>
  );
}
