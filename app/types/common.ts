export interface AppError extends Error {
  status?: number;
}

/** Error codes the OAuth flow reports to the frontend (`#error=<code>`). */
export type OAuthErrorCode =
  | "cancelled"
  | "not_configured"
  | "invalid_state"
  | "email_required"
  | "failed";

export class OAuthError extends Error {
  constructor(public code: OAuthErrorCode, message?: string) {
    super(message ?? code);
  }
}
