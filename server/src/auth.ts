import { createHash, randomBytes, randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import type { NextFunction, Request, Response } from "express";
import { config } from "./config";
import { pool } from "./db";
import { HttpError } from "./http";

export type PublicUser = {
  id: string;
  email: string;
  displayName: string;
};

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: PublicUser;
      authTokenHash?: string;
    }
  }
}

type UserRow = {
  id: string;
  email: string;
  display_name: string;
};

type LoginRow = UserRow & {
  password_hash: string;
};

function mapUser(row: UserRow): PublicUser {
  return { id: row.id, email: row.email, displayName: row.display_name };
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function tokenFromRequest(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header) {
    return null;
  }
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
}

export function normalizeEmail(raw: unknown): string {
  return typeof raw === "string" ? raw.trim().toLowerCase() : "";
}

function validateEmail(email: string): void {
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpError(400, "invalid_email", "Похоже, email указан с ошибкой.");
  }
}

function cleanDisplayName(raw: unknown): string {
  return typeof raw === "string" ? raw.trim().replace(/\s+/g, " ") : "";
}

function validateDisplayName(name: string, allowEmpty = false): void {
  if (!allowEmpty && name.length === 0) {
    throw new HttpError(400, "invalid_name", "Введите имя.");
  }
  if (name.length > 60) {
    throw new HttpError(400, "invalid_name", "Имя должно быть не длиннее 60 символов.");
  }
}

async function createSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + config.sessionTtlDays * 24 * 60 * 60 * 1000);

  // Попутно подчищаем истёкшие сессии, чтобы таблица не росла бесконечно.
  await pool.query("delete from sessions where expires_at <= now()");
  await pool.query(
    "insert into sessions (token_hash, user_id, expires_at) values ($1, $2, $3)",
    [tokenHash, userId, expiresAt],
  );
  return token;
}

export async function registerUser(
  body: unknown,
): Promise<{ token: string; user: PublicUser }> {
  const payload = (body ?? {}) as Record<string, unknown>;
  const email = normalizeEmail(payload.email);
  validateEmail(email);

  const password = typeof payload.password === "string" ? payload.password : "";
  if (password.length < 6 || password.length > 200) {
    throw new HttpError(
      400,
      "weak_password",
      "Пароль должен быть от 6 до 200 символов.",
    );
  }

  let displayName = cleanDisplayName(payload.displayName);
  if (!displayName) {
    displayName = (email.split("@")[0] || "Участник").slice(0, 60);
  }
  validateDisplayName(displayName);

  const existing = await pool.query("select id from users where lower(email) = $1", [email]);
  if ((existing.rowCount ?? 0) > 0) {
    throw new HttpError(
      409,
      "email_taken",
      "Пользователь с таким email уже зарегистрирован. Попробуйте войти.",
    );
  }

  const passwordHash = await bcrypt.hash(password, config.bcryptRounds);
  const id = randomUUID();

  try {
    const inserted = await pool.query<UserRow>(
      `insert into users (id, email, password_hash, display_name)
       values ($1, $2, $3, $4)
       returning id, email, display_name`,
      [id, email, passwordHash, displayName],
    );
    const user = mapUser(inserted.rows[0]);
    const token = await createSession(user.id);
    return { token, user };
  } catch (err) {
    if ((err as { code?: string }).code === "23505") {
      throw new HttpError(
        409,
        "email_taken",
        "Пользователь с таким email уже зарегистрирован. Попробуйте войти.",
      );
    }
    throw err;
  }
}

export async function loginUser(
  body: unknown,
): Promise<{ token: string; user: PublicUser }> {
  const payload = (body ?? {}) as Record<string, unknown>;
  const email = normalizeEmail(payload.email);
  const password = typeof payload.password === "string" ? payload.password : "";

  if (!email || !password) {
    throw new HttpError(400, "invalid_credentials", "Введите email и пароль.");
  }

  const result = await pool.query<LoginRow>(
    "select id, email, display_name, password_hash from users where lower(email) = $1",
    [email],
  );
  const row = result.rows[0];
  if (!row) {
    throw new HttpError(401, "invalid_credentials", "Неверный email или пароль.");
  }

  const ok = await bcrypt.compare(password, row.password_hash);
  if (!ok) {
    throw new HttpError(401, "invalid_credentials", "Неверный email или пароль.");
  }

  const token = await createSession(row.id);
  return { token, user: mapUser(row) };
}

export async function authenticateRequest(req: Request): Promise<PublicUser | null> {
  const token = tokenFromRequest(req);
  if (!token) {
    return null;
  }
  const tokenHash = hashToken(token);
  const result = await pool.query<UserRow & { expires_at: Date }>(
    `select u.id, u.email, u.display_name, s.expires_at
     from sessions s
     join users u on u.id = s.user_id
     where s.token_hash = $1`,
    [tokenHash],
  );
  const row = result.rows[0];
  if (!row) {
    return null;
  }
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await pool.query("delete from sessions where token_hash = $1", [tokenHash]);
    return null;
  }
  req.authTokenHash = tokenHash;
  return mapUser(row);
}

/** Подставляет req.user, если в запросе есть действующий токен. */
export async function attachUser(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    req.user = (await authenticateRequest(req)) ?? undefined;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    next(new HttpError(401, "unauthorized", "Сессия истекла. Войдите в аккаунт заново."));
    return;
  }
  next();
}

export function currentUser(req: Request): PublicUser {
  if (!req.user) {
    throw new HttpError(401, "unauthorized", "Сессия истекла. Войдите в аккаунт заново.");
  }
  return req.user;
}

export async function logoutRequest(req: Request): Promise<void> {
  const token = tokenFromRequest(req);
  if (!token) {
    return;
  }
  await pool.query("delete from sessions where token_hash = $1", [hashToken(token)]);
}

export async function updateDisplayName(req: Request, body: unknown): Promise<PublicUser> {
  const user = currentUser(req);
  const payload = (body ?? {}) as Record<string, unknown>;
  const displayName = cleanDisplayName(payload.displayName);
  validateDisplayName(displayName);

  const updated = await pool.query<UserRow>(
    `update users set display_name = $2, updated_at = now()
     where id = $1
     returning id, email, display_name`,
    [user.id, displayName],
  );
  return mapUser(updated.rows[0]);
}
