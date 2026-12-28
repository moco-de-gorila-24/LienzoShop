import { useState, type FormEvent } from "react";
import { Field, Notice } from "../../components/Form";
import { ErrorMessage, Loading } from "../../components/Status";
import { fetchProfile, formatPhone, parsePhone, saveProfile } from "../../lib/account";
import { formatDate } from "../../lib/format";
import type { Profile } from "../../lib/types";
import { useAsync } from "../../lib/useAsync";
import { useCustomer } from "../Account";

export function PersonalData() {
  const { id, email } = useCustomer();
  const profile = useAsync(() => fetchProfile(id), [id]);

  return (
    <section>
      <h2 className="sr-only">Mis datos</h2>
      {profile.loading && <Loading />}
      {profile.error && <ErrorMessage error={profile.error} />}
      {profile.data && <ProfileForm userId={id} email={email ?? ""} profile={profile.data} />}
    </section>
  );
}

function ProfileForm({ userId, email, profile }: { userId: string; email: string; profile: Profile }) {
  const [name, setName] = useState(profile.full_name ?? "");
  const [phone, setPhone] = useState(formatPhone(profile.phone ?? ""));
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<Error | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const digits = parsePhone(phone);
    if (phone.trim() && !digits) return setError(new Error("El teléfono debe tener 10 dígitos."));
    setStatus("saving");
    setError(null);
    try {
      await saveProfile(userId, { full_name: name.trim(), phone: digits });
      setPhone(formatPhone(digits ?? ""));
      setStatus("saved");
    } catch (e) {
      setError(e as Error);
      setStatus("idle");
    }
  };

  const edit = (set: (value: string) => void) => (e: { target: { value: string } }) => {
    set(e.target.value);
    setStatus("idle");
    setError(null);
  };

  return (
    <form onSubmit={submit} className="panel grid gap-4 sm:grid-cols-2">
      <Field label="Nombre completo" wide required maxLength={120} autoComplete="name" value={name} onChange={edit(setName)} />
      <Field label="Teléfono" type="tel" autoComplete="tel" placeholder="10 dígitos" value={phone} onChange={edit(setPhone)} />
      <div>
        <p className="font-semibold">Correo electrónico</p>
        <p className="mt-2 flex min-h-12 items-center break-all text-muted bajo:mt-1">{email}</p>
      </div>
      <div className="space-y-4 sm:col-span-2">
        {error && <ErrorMessage error={error} />}
        {status === "saved" && <Notice>Guardamos tus datos.</Notice>}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button className="btn" disabled={status === "saving"}>{status === "saving" ? "Guardando…" : "Guardar"}</button>
          <p className="text-sm text-muted">Cliente desde el {formatDate(profile.created_at)}</p>
        </div>
      </div>
    </form>
  );
}
