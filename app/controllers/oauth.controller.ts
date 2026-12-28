import crypto from "crypto";
import jwt from "jsonwebtoken";
import { Request, Response } from "express";
import {
  BASE_URL,
  FRONTEND_URL,
  GITHUB_CLIENT_ID,
  GITHUB_CLIENT_SECRET,
  GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET,
  JWT_SECRET,
} from "../utils/getEnv";
import { findOrCreateOAuthUser } from "../models/oauth.model";
import { OAuthProfile, OAuthProvider } from "../types/auth";
import { OAuthError, OAuthErrorCode } from "../types/common";

/**
 * OAuth 2.0 authorization-code flow for Google and GitHub.
 *
 *   GET /api/auth/:provider?lang=ru&returnTo=/library
 *     → sets a short-lived signed state cookie, redirects to the provider
 *   GET /api/auth/:provider/callback?code=…&state=…
 *     → checks the state, exchanges the code, finds / creates the user,
 *       redirects to  FRONTEND_URL/<lang>/auth/callback#token=…&returnTo=…
 *
 * The token travels in the URL fragment, which browsers never send to servers.
 */

const LOCALES = ["ru", "tg", "en"] as const;
const DEFAULT_LOCALE = "en";
const STATE_COOKIE = "oauth_state";
const STATE_TTL_SECONDS = 10 * 60;
const HTTP_TIMEOUT_MS = 10_000;

interface StatePayload {
  nonce: string;
  provider: OAuthProvider;
  lang: string;
  returnTo: string;
}

interface ProviderConfig {
  clientId: string;
  clientSecret: string;
  authorizeUrl: string;
  scope: string;
  extraParams?: Record<string, string>;
  fetchProfile: (code: string, redirectUri: string) => Promise<OAuthProfile>;
}

const providers: Record<OAuthProvider, ProviderConfig> = {
  google: {
    clientId: GOOGLE_CLIENT_ID,
    clientSecret: GOOGLE_CLIENT_SECRET,
    authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    scope: "openid email profile",
    extraParams: { prompt: "select_account" },
    fetchProfile: fetchGoogleProfile,
  },
  github: {
    clientId: GITHUB_CLIENT_ID,
    clientSecret: GITHUB_CLIENT_SECRET,
    authorizeUrl: "https://github.com/login/oauth/authorize",
    scope: "read:user user:email",
    extraParams: { allow_signup: "true" },
    fetchProfile: fetchGithubProfile,
  },
};

function isProvider(value: string): value is OAuthProvider {
  return value === "google" || value === "github";
}

function isConfigured(config: ProviderConfig) {
  return Boolean(config.clientId && config.clientSecret);
}

function redirectUri(provider: OAuthProvider) {
  return `${BASE_URL.replace(/\/+$/, "")}/api/auth/${provider}/callback`;
}

function safeLang(value: unknown): string {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value)
    ? value
    : DEFAULT_LOCALE;
}

/** Only same-site relative paths: blocks open redirects like //evil.com. */
function safeReturnTo(value: unknown): string {
  if (typeof value !== "string") return "/";
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return "/";
  }
  return value.slice(0, 500);
}

function redirectToFrontend(
  res: Response,
  lang: string,
  params: Record<string, string>,
) {
  const hash = new URLSearchParams(params).toString();
  res.redirect(302, `${FRONTEND_URL}/${lang}/auth/callback#${hash}`);
}

function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return undefined;
}

function cookieOptions(req: Request) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: req.secure || req.get("x-forwarded-proto") === "https",
    path: "/api/auth",
  };
}

export const startOAuth = (req: Request<{ provider: string }>, res: Response) => {
  const { provider } = req.params;
  const lang = safeLang(req.query.lang);
  const returnTo = safeReturnTo(req.query.returnTo);

  if (!FRONTEND_URL) {
    res.status(500).send({ message: "FRONTEND_URL не настроен" });
    return;
  }
  if (!isProvider(provider)) {
    res.status(404).send({ message: "Неизвестный провайдер" });
    return;
  }

  const config = providers[provider];
  if (!isConfigured(config)) {
    redirectToFrontend(res, lang, { error: "not_configured", returnTo });
    return;
  }

  const nonce = crypto.randomBytes(32).toString("hex");
  const state: StatePayload = { nonce, provider, lang, returnTo };
  const signed = jwt.sign(state, JWT_SECRET, { expiresIn: STATE_TTL_SECONDS });

  res.cookie(STATE_COOKIE, signed, {
    ...cookieOptions(req),
    maxAge: STATE_TTL_SECONDS * 1000,
  });

  const url = new URL(config.authorizeUrl);
  url.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: redirectUri(provider),
    response_type: "code",
    scope: config.scope,
    state: nonce,
    ...config.extraParams,
  }).toString();

  res.redirect(302, url.toString());
};

export const oauthCallback = async (
  req: Request<{ provider: string }>,
  res: Response,
) => {
  const { provider } = req.params;

  if (!FRONTEND_URL) {
    res.status(500).send({ message: "FRONTEND_URL не настроен" });
    return;
  }
  if (!isProvider(provider)) {
    res.status(404).send({ message: "Неизвестный провайдер" });
    return;
  }

  // The state cookie is single-use.
  const rawState = readCookie(req, STATE_COOKIE);
  res.clearCookie(STATE_COOKIE, cookieOptions(req));

  let state: StatePayload;
  try {
    state = jwt.verify(rawState ?? "", JWT_SECRET) as StatePayload;
  } catch {
    redirectToFrontend(res, DEFAULT_LOCALE, { error: "invalid_state" });
    return;
  }

  const lang = safeLang(state.lang);
  const returnTo = safeReturnTo(state.returnTo);
  const fail = (error: OAuthErrorCode) =>
    redirectToFrontend(res, lang, { error, returnTo });

  const queryState = typeof req.query.state === "string" ? req.query.state : "";
  if (
    state.provider !== provider ||
    queryState.length !== state.nonce.length ||
    !crypto.timingSafeEqual(Buffer.from(queryState), Buffer.from(state.nonce))
  ) {
    fail("invalid_state");
    return;
  }

  if (req.query.error) {
    // e.g. access_denied: the user closed the consent screen
    fail("cancelled");
    return;
  }

  const code = typeof req.query.code === "string" ? req.query.code : "";
  if (!code) {
    fail("failed");
    return;
  }

  try {
    const profile = await providers[provider].fetchProfile(code, redirectUri(provider));
    const user = await findOrCreateOAuthUser(profile);
    const token = jwt.sign({ id: user.id, role: user.role }, JWT_SECRET, {
      expiresIn: "7d",
    });
    redirectToFrontend(res, lang, { token, returnTo });
  } catch (e) {
    if (e instanceof OAuthError) {
      fail(e.code);
      return;
    }
    console.error(`OAuth ${provider} failed:`, e);
    fail("failed");
  }
};

// ---------------------------------------------------------------- providers

async function requestJson<T>(url: string, init: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`${init.method ?? "GET"} ${url} → ${response.status}`);
  }
  return (await response.json()) as T;
}

async function fetchGoogleProfile(
  code: string,
  redirect_uri: string,
): Promise<OAuthProfile> {
  const token = await requestJson<{ access_token?: string }>(
    "https://oauth2.googleapis.com/token",
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: GOOGLE_CLIENT_ID,
        client_secret: GOOGLE_CLIENT_SECRET,
        redirect_uri,
        grant_type: "authorization_code",
      }),
    },
  );
  if (!token.access_token) throw new Error("Google: no access_token");

  const info = await requestJson<{
    sub: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
  }>("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${token.access_token}` },
  });

  return {
    provider: "google",
    providerUserId: info.sub,
    email: info.email && info.email_verified ? info.email : null,
    username: info.name || info.email?.split("@")[0] || "user",
    avatar: info.picture ?? null,
  };
}

async function fetchGithubProfile(
  code: string,
  redirect_uri: string,
): Promise<OAuthProfile> {
  const token = await requestJson<{ access_token?: string; error?: string }>(
    "https://github.com/login/oauth/access_token",
    {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: GITHUB_CLIENT_ID,
        client_secret: GITHUB_CLIENT_SECRET,
        code,
        redirect_uri,
      }),
    },
  );
  if (!token.access_token) throw new Error(`GitHub: ${token.error ?? "no access_token"}`);

  const headers = {
    Authorization: `Bearer ${token.access_token}`,
    Accept: "application/vnd.github+json",
    "User-Agent": "rohnamo-oauth",
  };

  const [user, emails] = await Promise.all([
    requestJson<{ id: number; login: string; avatar_url?: string }>(
      "https://api.github.com/user",
      { headers },
    ),
    requestJson<{ email: string; primary: boolean; verified: boolean }[]>(
      "https://api.github.com/user/emails",
      { headers },
    ),
  ]);

  const verified = emails.filter((e) => e.verified);
  const email = (verified.find((e) => e.primary) ?? verified[0])?.email ?? null;

  return {
    provider: "github",
    providerUserId: String(user.id),
    email,
    username: user.login,
    avatar: user.avatar_url ?? null,
  };
}
