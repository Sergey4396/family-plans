const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/+$/, "");
const TOKEN_KEY = "family-plans:token:v1";

export const isApiConfigured = Boolean(API_URL);

let authToken: string | null = null;
let tokenInitialized = false;
let unauthorizedHandler: (() => void) | null = null;

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

function readStoredToken(): string | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

/** Загружает токен из localStorage один раз (при старте приложения). */
export function initAuthToken(): string | null {
  if (!tokenInitialized) {
    authToken = readStoredToken();
    tokenInitialized = true;
  }
  return authToken;
}

export function setAuthToken(token: string | null): void {
  authToken = token;
  tokenInitialized = true;
  if (typeof window === "undefined") {
    return;
  }
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // Приватный режим/запрет localStorage: сессия проживёт до перезагрузки.
  }
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

type RequestOptions = {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  /** Добавлять ли Authorization. Для входа/регистрации — false. */
  auth?: boolean;
  signal?: AbortSignal;
};

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  if (!API_URL) {
    throw new ApiError(
      "Подключение к API не настроено: проверьте NEXT_PUBLIC_API_URL",
      0,
      "not_configured",
    );
  }

  const headers: Record<string, string> = { Accept: "application/json" };
  if (options.auth !== false) {
    const token = initAuthToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  let body: string | undefined;
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: options.method ?? "GET",
      headers,
      body,
      signal: options.signal,
    });
  } catch (err) {
    if ((err as { name?: string } | null)?.name === "AbortError") {
      throw err;
    }
    throw new ApiError(
      "Не удалось связаться с сервером. Проверьте подключение к интернету.",
      0,
      "network_error",
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const record = data as { message?: unknown; code?: unknown } | null;
    const message =
      typeof record?.message === "string" && record.message
        ? record.message
        : response.status >= 500
          ? "Сервер временно недоступен. Попробуйте ещё раз."
          : "Что-то пошло не так. Попробуйте ещё раз.";
    const code =
      typeof record?.code === "string" ? record.code : `http_${response.status}`;

    if (
      response.status === 401 &&
      options.auth !== false &&
      code === "unauthorized"
    ) {
      unauthorizedHandler?.();
    }
    throw new ApiError(message, response.status, code);
  }

  return data as T;
}
