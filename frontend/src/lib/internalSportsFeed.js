import { api } from "@/lib/api";

// Public, read-only projection. No API key or admin credential in the bundle.
export async function loadInternalSports() {
  const { data } = await api.get("/v1/sports-feed");
  if (!Array.isArray(data)) throw new Error("Invalid internal sports feed");
  return data;
}
