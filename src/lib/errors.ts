import { ApiError } from "@/lib/apiClient";

const FALLBACK = "Что-то пошло не так. Попробуйте ещё раз.";

/**
 * Ошибки нового API уже приходят с понятным русским текстом.
 * Для остальных ошибок используем запасное сообщение.
 */
export function translateError(err: unknown, fallback: string = FALLBACK): string {
  if (err instanceof ApiError) {
    return err.message || fallback;
  }
  if (err instanceof Error) {
    const text = err.message.trim();
    if (
      text.includes("Failed to fetch") ||
      text.includes("NetworkError") ||
      text.includes("Load failed")
    ) {
      return "Не удалось связаться с сервером. Проверьте подключение к интернету.";
    }
    return text || fallback;
  }
  if (typeof err === "string" && err.trim()) {
    return err.trim();
  }
  return fallback;
}
