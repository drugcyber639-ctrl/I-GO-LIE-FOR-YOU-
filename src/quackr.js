const API_BASE = (process.env.QUACKR_API_BASE_URL || "https://api.quackr.io").replace(/\/$/, "");
const MOCK = (process.env.QUACKR_MOCK_MODE ?? "true").toLowerCase() === "true";

const allowedDurations = new Set(["halfDay", "oneDay", "oneWeek", "oneMonth", "threeMonths", "sixMonths", "twelveMonths"]);
const allowedLocales = new Set(["US", "UK", "NL", "HK", "AU", "CA", "FI", "DE", "ES", "LT", "MX", "IL", "PL", "IT", "AT", "SI", "CH", "BE"]);

export function validateInventoryQuery(input) {
  const { locale, duration, carrier = "", instant = "false" } = input;
  if (!allowedLocales.has(locale)) throw new Error("Unsupported locale");
  if (!allowedDurations.has(duration)) throw new Error("Unsupported duration");
  if (typeof carrier !== "string" || carrier.length > 24) throw new Error("Invalid carrier");
  if (!["true", "false"].includes(String(instant))) throw new Error("instant must be true or false");
  if (carrier === "US4" && (locale !== "US" || !["oneMonth", "threeMonths"].includes(duration))) {
    throw new Error("US4 supports only US locale with oneMonth or threeMonths duration");
  }
  return { locale, duration, carrier, instant: String(instant) };
}

async function supplierGet(path) {
  const key = process.env.QUACKR_API_KEY;
  if (!key) throw new Error("Quackr API is not configured");
  const response = await fetch(`${API_BASE}${path}`, {
    method: "GET",
    headers: { "x-api-key": key, "accept": "application/json" },
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw new Error(`Quackr request failed with status ${response.status}`);
  return response.json();
}

export async function getInventory(query) {
  const q = validateInventoryQuery(query);
  if (MOCK) return { success: true, inventory: 0, ...q, mock: true, message: "Mock mode: live supplier inventory is not being queried." };
  const params = new URLSearchParams({ locale: q.locale, duration: q.duration });
  if (q.carrier) params.set("carrier", q.carrier);
  if (q.instant === "true") params.set("instant", "true");
  const result = await supplierGet(`/inventory?${params.toString()}`);
  return { ...result, mock: false };
}

export async function getBalance() {
  if (MOCK) return { success: true, balance: null, currency: "USD", mock: true };
  return supplierGet("/balance");
}

export const isMockMode = () => MOCK;
