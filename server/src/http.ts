import type { NextFunction, Request, RequestHandler, Response } from "express";

export class HttpError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
  }
}

/** Оборачивает async-обработчик, чтобы ошибки попадали в errorHandler. */
export function handle(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>,
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

type PgLikeError = { code?: string; constraint?: string; type?: string };

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  void next;
  if (res.headersSent) {
    return;
  }

  if (err instanceof HttpError) {
    res.status(err.status).json({ code: err.code, message: err.message });
    return;
  }

  const pgErr = err as PgLikeError;

  if (pgErr?.type === "entity.parse.failed") {
    res.status(400).json({ code: "bad_json", message: "Некорректный JSON в запросе." });
    return;
  }

  if (pgErr?.code === "23505") {
    res.status(409).json({
      code: "conflict",
      message: "Такая запись уже существует. Обновите страницу и попробуйте ещё раз.",
    });
    return;
  }

  if (pgErr?.code === "23514") {
    res.status(400).json({
      code: "check_failed",
      message: "Проверьте заполнение полей: некоторые значения недопустимы.",
    });
    return;
  }

  if (pgErr?.code === "22P02") {
    res.status(400).json({ code: "bad_request", message: "Некорректный идентификатор." });
    return;
  }

  console.error("Необработанная ошибка API:", err);
  res.status(500).json({
    code: "internal_error",
    message: "Внутренняя ошибка сервера. Попробуйте ещё раз.",
  });
}
