import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Статический экспорт (как в eng app и Семейном бюджете): сайт можно выложить
  // на обычный хостинг, а данные и авторизация живут в Supabase.
  output: "export",
  trailingSlash: true,
  images: {
    unoptimized: true,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
