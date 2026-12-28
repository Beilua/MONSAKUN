// PENGHUBUNG FRONTEND-BACKEND: semua komponen memakai helper ini untuk request /api.
export async function api(path, method = "GET", body) {
  let res;
  try {
    // credentials menyertakan cookie sesi pada permintaan ke server.
    res = await fetch(`/api${path}`, {
      method,
      credentials: "include",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Tidak bisa terhubung ke server.");
  }
  // Ubah respons gagal menjadi Error supaya komponen bisa menampilkan pesannya.
  const data = await res.json().catch(() => ({}));
  // Sertakan status HTTP dan informasi survei agar pemanggil dapat menentukan respons UI.
  if (!res.ok) throw Object.assign(new Error(data.error || "Terjadi kesalahan."), { status: res.status, survey: data.survey });
  return data;
}
