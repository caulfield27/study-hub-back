import crypto from "crypto";
import bcrypt from "bcryptjs";
import { PoolClient } from "pg";
import pool from "../db/database";
import { OAuthProfile } from "../types/auth";
import { OAuthError } from "../types/common";

interface AuthUserRow {
  id: number;
  role: string;
}

const USERNAME_MAX = 30;

function toUsernameBase(raw: string): string {
  const base = raw
    .normalize("NFKC")
    .replace(/\s+/g, "_")
    .replace(/[^\p{L}\p{N}_.-]/gu, "")
    .slice(0, USERNAME_MAX);
  return base || "user";
}

/**
 * Finds the user linked to an external account, or links / creates one:
 * 1. an identity (provider + provider_user_id) already exists → its user;
 * 2. a user with the same verified email exists → link the identity to it;
 * 3. otherwise create a new user (unique username, unusable random password).
 */
export async function findOrCreateOAuthUser(
  profile: OAuthProfile,
): Promise<AuthUserRow> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const linked = await client.query<AuthUserRow>(
      `SELECT u.id, u.role FROM user_identities i
       JOIN users u ON u.id = i.user_id
       WHERE i.provider = $1 AND i.provider_user_id = $2`,
      [profile.provider, profile.providerUserId],
    );
    if (linked.rowCount) {
      await client.query("COMMIT");
      return linked.rows[0];
    }

    // Only a verified email may be used to identify / create an account.
    if (!profile.email) {
      throw new OAuthError("email_required");
    }

    let user: AuthUserRow | undefined;

    const byEmail = await client.query<AuthUserRow>(
      `SELECT id, role FROM users WHERE lower(email) = lower($1) LIMIT 1`,
      [profile.email],
    );
    user = byEmail.rows[0];

    if (user) {
      if (profile.avatar) {
        await client.query(
          `UPDATE users SET avatar = $1 WHERE id = $2 AND avatar IS NULL`,
          [profile.avatar, user.id],
        );
      }
    } else {
      const username = await pickUsername(client, profile.username);
      // OAuth users sign in through the provider; this password is never revealed.
      const password = await bcrypt.hash(crypto.randomBytes(32).toString("hex"), 10);
      const created = await client.query<AuthUserRow>(
        `INSERT INTO users (username, email, password, avatar, created_at, updated_at)
         VALUES ($1, $2, $3, $4, now(), now())
         RETURNING id, role`,
        [username, profile.email, password, profile.avatar],
      );
      user = created.rows[0];
    }

    await client.query(
      `INSERT INTO user_identities (user_id, provider, provider_user_id)
       VALUES ($1, $2, $3)`,
      [user.id, profile.provider, profile.providerUserId],
    );

    await client.query("COMMIT");
    return user;
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}

async function pickUsername(
  client: PoolClient,
  raw: string,
): Promise<string> {
  const base = toUsernameBase(raw);
  const candidates = [base];
  for (let i = 0; i < 5; i++) {
    const suffix = "_" + crypto.randomBytes(2).toString("hex");
    candidates.push(base.slice(0, USERNAME_MAX - suffix.length) + suffix);
  }

  const taken = await client.query<{ username: string }>(
    `SELECT username FROM users WHERE username = ANY($1::text[])`,
    [candidates],
  );
  const takenSet = new Set(taken.rows.map((r) => r.username));
  const free = candidates.find((c) => !takenSet.has(c));
  return free ?? `user_${crypto.randomBytes(6).toString("hex")}`;
}
