/**
 * Authentication utilities
 */

// In the browser, use relative URLs so requests go through Next.js proxy (no CORS).
// During SSR, call the backend directly.
const API_URL = typeof window !== "undefined"
  ? ""
  : (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000");

export type TradingLevel = "beginner" | "intermediate" | "expert";

export interface User {
  id: number;
  email?: string;
  username?: string;
  first_name?: string;
  last_name?: string;
  user_type: "email";
  trading_level?: TradingLevel | null;
  created_at?: string;
  email_verified?: boolean;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface RegisterResponse {
  access_token: string;
  token_type: string;
  user: User;
}

// Token storage
export const getToken = (): string | null => {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("tdb_token");
};

export const setToken = (token: string): void => {
  localStorage.setItem("tdb_token", token);
};

/**
 * Est-ce le moment de renouveler la session ? D'après l'âge du jeton, pas d'après l'ouverture de la page : quelqu'un qui
 * passe d'une page à l'autre n'en garde aucune ouverte bien longtemps, et sa session s'arrêtait en pleine visite. Une
 * session ordinaire vaut une heure : on la renouvelle au bout d'un quart d'heure. « Rester connecté » vaut trente jours :
 * une fois par jour suffit. Un jeton périmé ne se renouvelle plus : le serveur le dira.
 */
export const sessionARenouveler = (): boolean => {
  try {
    const jeton = JSON.parse(atob((getToken() || "").split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    const reste = jeton.exp * 1000 - Date.now();
    return reste > 0 && reste < (jeton.rm ? 29 * 86_400_000 : 45 * 60_000);
  } catch {
    return false; // pas de session, ou un jeton illisible
  }
};

/**
 * Clears the session AND every per-user local key, so the next user on a shared
 * browser does not inherit the previous user's preferences / history.
 * `tdb_lang` is deliberately KEPT — the login page should stay in the user's language.
 */
export const removeToken = (): void => {
  [
    "tdb_token",
    "tdb_user",
    "tdb_settings",
    "tdb_onboarding_done",
    "tdb_alerts_seen",
    "tdb_dashboard_config_v2",
    "tdb_recent_analyses",
    "tdb_last_login_date",
    "tdb_profile_prefs",
    "tdb_teinte", // le prénom, la couleur et le niveau (lib/teinte.ts)
    "tdb_scan_selection",
    "tdb_parcours_analyse",
    "tdb_parcours_suivi",
    "tdb_parcours_termine",
  ].forEach((k) => {
    try { localStorage.removeItem(k); } catch { /* private mode / quota */ }
  });
  ["tdb_welcome_shown", "tdb_scan_note"].forEach((k) => {
    try { sessionStorage.removeItem(k); } catch { /* ignore */ }
  });
};

export const getUser = (): User | null => {
  if (typeof window === "undefined") return null;
  // Une valeur abîmée (extension, ancienne version du site) ne doit pas faire
  // planter toutes les pages : elle est oubliée, et l'utilisateur se reconnecte.
  try {
    const user = localStorage.getItem("tdb_user");
    const lu = user ? JSON.parse(user) : null;
    return lu && typeof lu === "object" ? (lu as User) : null;
  } catch {
    try { localStorage.removeItem("tdb_user"); } catch { /* navigation privée */ }
    return null;
  }
};

export const setUser = (user: User): void => {
  localStorage.setItem("tdb_user", JSON.stringify(user));
};

/** Le refus du serveur en une phrase lisible : un texte, ou une liste de
 *  champs refusés (dont le serveur rédige déjà les messages en français). */
function lireErreur(d: unknown): string {
  if (typeof d === "string") return d;
  if (Array.isArray(d)) return d.map((e) => (e && typeof e === "object" && "msg" in e ? String((e as { msg: unknown }).msg) : "")).filter(Boolean).join(" ");
  return "";
}

/** Un refus du serveur. `code` dit lequel, sans dépendre de la phrase :
 *  email_pris, pseudo_pris, mdp_faible, email_invalide, prenom_invalide,
 *  ferme, identifiants, suspendu (et accord, pseudo_invalide). */
export class RefusCompte extends Error {
  constructor(message: string, readonly status: number, readonly code: string | null) {
    super(message);
    this.name = "RefusCompte";
  }
}

async function refusDe(response: Response, defaut: string): Promise<RefusCompte> {
  if (response.status === 429) {
    return new RefusCompte("Trop de tentatives depuis cette connexion. Attendez une minute, puis réessayez.", 429, null);
  }
  let detail = defaut;
  // Le code est dans l'en-tête et dans le corps : un relais peut perdre l'en-tête.
  let code = response.headers.get("X-Code");
  try {
    const error = await response.json();
    detail = lireErreur(error.detail) || detail;
    if (!code && typeof error.code === "string") code = error.code;
  } catch {
    // Non-JSON response (e.g. 502 proxy error)
  }
  return new RefusCompte(detail, response.status, code);
}

/** Ce que le formulaire d'inscription envoie en plus. L'accord (`majeur` et
 *  `cguVersion`) se donne en entier ou pas du tout. */
export interface OptionsInscription {
  majeur?: boolean;
  cguVersion?: string;
  rememberMe?: boolean;
}

// API calls
/** Sans `username`, le serveur en fabrique un à partir du prénom. */
export async function register(
  email: string,
  password: string,
  username?: string,
  firstName?: string,
  options: OptionsInscription = {}
): Promise<RegisterResponse> {
  const response = await fetch(`${API_URL}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email,
      password,
      username,
      first_name: firstName || username,
      majeur: options.majeur,
      cgu_version: options.cguVersion,
      remember_me: options.rememberMe,
    }),
  });

  if (!response.ok) throw await refusDe(response, "L’inscription n’a pas abouti. Réessayez dans un instant.");

  const data: RegisterResponse = await response.json();
  setToken(data.access_token);
  setUser(data.user);
  return data;
}

export async function login(
  email: string,
  password: string,
  rememberMe: boolean = false
): Promise<AuthResponse> {
  const response = await fetch(`${API_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, remember_me: rememberMe }),
  });

  if (!response.ok) throw await refusDe(response, "La connexion n’a pas abouti. Réessayez dans un instant.");

  const data: AuthResponse = await response.json();
  setToken(data.access_token);
  setUser(data.user);
  return data;
}

/** Ce que ce navigateur retient sous le numéro d'un compte : la visite du jour, un mot déjà lu, un bravo déjà dit… Une
 *  session qui expire les garde (la personne revient) ; se déconnecter les efface, avec tout ce qui parle du compte. */
const REPERES_DU_COMPTE = /^tdb_(visite_du_jour|bravos|fermees|questions|annonces_masquees)_\d+$/;
function oublierLesReperes(): void {
  try {
    Object.keys(localStorage).filter((k) => REPERES_DU_COMPTE.test(k)).forEach((k) => localStorage.removeItem(k));
  } catch { /* navigation privée */ }
}

export async function logout(): Promise<void> {
  const token = getToken();
  if (token) {
    try {
      await fetch(`${API_URL}/api/auth/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      // Ignore errors on logout
    }
  }
  removeToken();
  oublierLesReperes();
}

export async function getMe(): Promise<User | null> {
  const token = getToken();
  if (!token) return null;

  try {
    const response = await fetch(`${API_URL}/api/auth/me`, {
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      // Only remove token on explicit 401, not other errors
      if (response.status === 401) {
        removeToken();
      }
      return null;
    }

    const user = await response.json();
    setUser(user);
    return user;
  } catch {
    // Don't remove token on network errors
    return null;
  }
}

export async function refreshToken(): Promise<boolean> {
  const token = getToken();
  if (!token) return false;

  try {
    const response = await fetch(`${API_URL}/api/auth/refresh`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
    });

    // Pendant ce temps, on a pu se déconnecter, ou changer de compte : la réponse ne nous concerne plus.
    const encore = () => getToken() === token;

    if (!response.ok) {
      if (response.status === 401 && encore()) {
        removeToken();
      }
      return false;
    }

    const data = await response.json();
    if (!encore()) return false;
    setToken(data.access_token);
    return true;
  } catch {
    // Network error — don't remove token
    return false;
  }
}

// Auth header helper
export function authHeaders(): HeadersInit {
  const token = getToken();
  return token
    ? {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      }
    : { "Content-Type": "application/json" };
}
