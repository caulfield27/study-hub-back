import dotenv from "dotenv";
dotenv.config();

export const PORT = process.env.PORT as string;
export const BASE_URL = process.env.BASE_URL as string;
export const JWT_SECRET = process.env.JWT_SECRET as string;
export const DATABASE_CONNECTION = process.env.DATABSE_CONNECTION as string;

// OAuth (Google / GitHub). A provider without credentials is reported to the
// frontend as "not_configured" instead of crashing the server.
export const FRONTEND_URL = (process.env.FRONTEND_URL ?? "").replace(/\/+$/, "");
export const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID ?? "";
export const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET ?? "";
export const GITHUB_CLIENT_ID = process.env.GITHUB_CLIENT_ID ?? "";
export const GITHUB_CLIENT_SECRET = process.env.GITHUB_CLIENT_SECRET ?? "";
