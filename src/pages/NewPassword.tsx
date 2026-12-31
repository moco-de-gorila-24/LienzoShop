import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { Notice } from "../components/Form";
import { NewPasswordFields, passwordProblem } from "../components/Password";
import { useAuth } from "../context/AuthContext";
import { authError, resetPassword } from "../lib/auth";
import { ApiError } from "../lib/http";

/** Where the recovery email leads. The link carries a token, good for one change. */
export function NewPassword() {
  const { setUser } = useAuth();
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get("token"));
  const [badLink, setBadLink] = useState(!token);
  const [password, setPassword] = useState("");
  const [repeated, setRepeated] = useState("");
  const [visible, setVisible] = useState(false);
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState("");

  // Out of the address bar and the history, where someone else could read it.
  useEffect(() => window.history.replaceState(window.history.state, "", window.location.pathname), []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problem = passwordProblem(password, repeated);
    if (problem) return setError(problem);
    setStatus("saving");
    setError("");
    try {
      setUser(await resetPassword({ token: token!, password }));
      setStatus("saved");
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) setBadLink(true);
      setError(authError(e));
      setStatus("idle");
    }
  };

  const edit = (set: (value: string) => void) => (value: string) => {
    set(value);
    setError("");
  };

  return (
    <div className="panel mx-auto my-6 max-w-md sm:p-10 bajo:my-0 bajo:p-8">
      <h1 className="text-4xl">Nueva contraseña</h1>
      {badLink || !token ? (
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
