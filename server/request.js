export class Err extends Error {
  constructor(status, message, retryAfter) {
    super(message);
    this.status = status;
    this.retryAfter = retryAfter;
  }
}
export const wajib = (cond, message, status = 400) => { if (!cond) throw new Err(status, message); };
export function teks(value, max = 80, field = "Teks") {
  wajib(typeof value === "string", `${field} harus berupa teks.`);
  const trimmed = value.trim();
  wajib(trimmed.length <= max && !trimmed.includes("\0"), `${field} tidak valid atau melebihi ${max} karakter.`);
  return trimmed;
}

export function bilangan(value) {
  return typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
}

export function halaman(url) {
  const page = bilangan(url.searchParams.get("page") ?? "1");
  wajib(Number.isInteger(page) && page >= 1 && page <= 10_000, "Halaman tidak valid.");
  return { offset: (page - 1) * 50, limit: 50 };
}
