// membungkus permintaan ke server dan mengubah respons gagal menjadi galat yang bisa ditampilkan antarmuka
export async function api(path, method = "GET", body) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: "include",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Tidak bisa terhubung ke server.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || "Terjadi kesalahan."), { status: res.status, survey: data.survey });
  return data;
}
