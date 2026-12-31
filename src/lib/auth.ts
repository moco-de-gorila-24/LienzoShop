import { ApiError, api } from "./http";

/** The signed-in customer. is_admin only decides what to show: the API and the database check it again. */
export type User = { id: string; email: string; is_admin: boolean };
type Account = { user: User };

export const NOT_A_PERSON = "No pudimos comprobar que eres una persona. Recarga la página e intenta de nuevo.";

/** What to tell the customer. The API's own messages are already written for them. */
export const authError = (error: unknown) =>
  error instanceof ApiError ? error.message : "No pudimos conectar con tu cuenta. Intenta de nuevo.";

export const fetchSession = async () => (await api<{ user: User | null }>("/auth/session")).user;

type Credentials = { email: string; password: string; captcha: string };

export const register = async (input: Credentials) => (await api<Account>("/auth/register", "POST", input)).user;

export const login = async (input: Credentials) => (await api<Account>("/auth/login", "POST", input)).user;

export const logout = () => api("/auth/logout", "POST");

export const forgotPassword = (input: { email: string; captcha: string }) => api("/auth/forgot", "POST", input);

/** `token` comes in the link of the email. It also signs the customer in. */
export const resetPassword = async (input: { token: string; password: string }) =>
  (await api<Account>("/auth/reset", "POST", input)).user;
