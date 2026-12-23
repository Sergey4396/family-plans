const FALLBACK = "Что-то пошло не так. Попробуйте ещё раз.";

/**
 * Превращает ошибку Supabase/PostgREST/JS в понятное сообщение на русском.
 * fallback используется для технических ошибок, которые не стоит показывать как есть.
 */
export function translateError(err: unknown, fallback: string = FALLBACK): string {
  let message = "";
  let code = "";

  if (typeof err === "string") {
    message = err;
  } else if (err && typeof err === "object") {
    const record = err as { message?: unknown; code?: unknown; error_description?: unknown };
    if (typeof record.message === "string") {
      message = record.message;
    } else if (typeof record.error_description === "string") {
      message = record.error_description;
    }
    if (typeof record.code === "string") {
      code = record.code;
    }
  }

  const text = message.toLowerCase();

  if (!text) {
    return fallback;
  }

  if (text.includes("failed to fetch") || text.includes("networkerror") || text.includes("load failed")) {
    return "Не удалось связаться с сервером. Проверьте подключение к интернету.";
  }
  if (text.includes("duplicate key") || code === "23505" || text.includes("unique constraint")) {
    return fallback;
  }
  if (text.includes("row-level security") || text.includes("permission denied")) {
    return "Недостаточно прав для этого действия.";
  }
  if (text.includes("jwt expired") || text.includes("invalid jwt")) {
    return "Сессия истекла. Войдите в аккаунт заново.";
  }
  if (text.includes("invalid login credentials")) {
    return "Неверный email или пароль.";
  }
  if (text.includes("email not confirmed")) {
    return "Email ещё не подтверждён. Проверьте почту и перейдите по ссылке из письма.";
  }
  if (text.includes("user already registered")) {
    return "Пользователь с таким email уже зарегистрирован. Попробуйте войти.";
  }
  if (text.includes("password should be at least") || text.includes("signup requires a valid password")) {
    return "Пароль должен быть не короче 6 символов.";
  }
  if (text.includes("unable to validate email") || text.includes("invalid email")) {
    return "Похоже, email указан с ошибкой.";
  }
  if (text.includes("rate limit") || text.includes("too many")) {
    return "Слишком много попыток. Подождите немного и попробуйте снова.";
  }
  if (text.includes("check constraint") || text.includes("violates check")) {
    return fallback;
  }
  if (text.includes("schema") && text.includes("does not exist")) {
    return "База данных ещё не настроена: примените SQL-миграцию из папки supabase/migrations.";
  }
  if (text.includes("could not find the function") || text.includes("function") && text.includes("does not exist")) {
    return "База данных ещё не настроена: примените SQL-миграцию из папки supabase/migrations.";
  }

  return message;
}
