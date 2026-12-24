import axios from "axios";

const configuredBackend = (process.env.REACT_APP_BACKEND_URL || "").trim();
const productionBackend = "https://nexusbet-monolith.onrender.com";
const isLocalBackend = (value) => /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(?:\/|$)/i.test(value);
// A production bundle must never silently call localhost on each visitor's device.
// Keep localhost as the development default, but use the deployed NexusBet API
// when a production build has an unset or accidentally-local backend setting.
const BACKEND_URL = process.env.NODE_ENV === "production"
  ? (configuredBackend && !isLocalBackend(configuredBackend) ? configuredBackend : productionBackend)
  : (configuredBackend || "http://127.0.0.1:8000");
export const API = `${BACKEND_URL}/api`;

export const api = axios.create({ baseURL: API });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("nexus_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export function formatApiErrorDetail(detail) {
  if (detail == null) return "Something went wrong. Please try again.";
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail))
    return detail
      .map((e) => (e && typeof e.msg === "string" ? e.msg : JSON.stringify(e)))
      .filter(Boolean)
      .join(" ");
  if (detail && typeof detail.msg === "string") return detail.msg;
  return String(detail);
}
