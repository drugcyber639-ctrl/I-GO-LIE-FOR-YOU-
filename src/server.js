import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { getInventory, getBalance, isMockMode } from "./quackr.js";
import { sessionMiddleware, registerLimiter, loginLimiter, csrfProtection, csrfToken, register, login, logout, loadActiveUser, requireAdmin, profile, customerDashboard, adminDashboard, adminCustomers, updateCustomerStatus } from "./auth.js";

const app = express();
const port = Number(process.env.PORT || 3000);
if (process.env.NODE_ENV === "production") app.set("trust proxy", 1);
app.disable("x-powered-by");
app.use(helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"], fontSrc: ["'self'", "https://fonts.gstatic.com"], imgSrc: ["'self'", "data:"], scriptSrc: ["'self'"], connectSrc: ["'self'"] } } }));
app.use(express.json({ limit: "20kb" }));
app.use("/api", rateLimit({ windowMs: 60_000, limit: 90, standardHeaders: "draft-8", legacyHeaders: false }));
app.use(sessionMiddleware);
app.use("/api", csrfProtection);
app.use(express.static("public", { extensions: ["html"] }));

app.get("/api/health", (_req, res) => res.json({ ok: true, service: "I GO LIE FOR YOU", mode: isMockMode() ? "mock" : "supplier-readonly" }));
app.get("/api/config", (_req, res) => res.json({ currencies: ["USD", "EUR", "NGN"], locales: ["US", "UK", "NL", "HK", "AU", "CA", "FI", "DE", "ES", "LT", "MX", "IL", "PL", "IT", "AT", "SI", "CH", "BE"], mockMode: isMockMode() }));
app.get("/api/csrf", csrfToken);
app.post("/api/auth/register", registerLimiter, register);
app.post("/api/auth/login", loginLimiter, login);
app.post("/api/auth/logout", logout);
app.get("/api/auth/me", loadActiveUser, profile);
app.get("/api/customer/dashboard", loadActiveUser, customerDashboard);
app.get("/api/admin/dashboard", loadActiveUser, requireAdmin, adminDashboard);
app.get("/api/admin/customers", loadActiveUser, requireAdmin, adminCustomers);
app.patch("/api/admin/customers/:id/status", loadActiveUser, requireAdmin, updateCustomerStatus);

app.get("/api/inventory", async (req, res) => {
  try { res.set("Cache-Control", "no-store").json(await getInventory(req.query)); }
  catch (error) {
    const status = /Unsupported|Invalid|supports only|must be/.test(error.message) ? 400 : 502;
    res.status(status).json({ success: false, error: status === 400 ? error.message : "Inventory service is temporarily unavailable." });
  }
});
app.get("/api/supplier/balance", loadActiveUser, requireAdmin, async (_req, res) => {
  try { res.set("Cache-Control", "no-store").json(await getBalance()); }
  catch { res.status(502).json({ success: false, error: "Supplier balance is unavailable." }); }
});
const demoOrderSchema = z.object({ locale: z.string().min(2).max(4), duration: z.enum(["halfDay", "oneDay", "oneWeek", "oneMonth", "threeMonths", "sixMonths", "twelveMonths"]), carrier: z.string().max(24).optional().default(""), quantity: z.number().int().min(1).max(100).default(1), currency: z.enum(["USD", "EUR", "NGN"]) }).strict();
app.post("/api/orders/demo", (req, res) => {
  const parsed = demoOrderSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: "Invalid order details." });
  if (parsed.data.carrier === "US4" && (parsed.data.locale !== "US" || !["oneMonth", "threeMonths"].includes(parsed.data.duration))) return res.status(400).json({ success: false, error: "US4 supports only US locale with oneMonth or threeMonths duration." });
  res.status(202).json({ success: true, demo: true, status: "PENDING_PAYMENT", purchased: false, message: "Demo request received only. No payment was taken and no number was purchased.", order: { ...parsed.data, reference: `DEMO-${Date.now().toString(36).toUpperCase()}` } });
});
app.use((err, _req, res, _next) => {
  console.error("Unhandled application error:", err?.message || "unknown");
  res.status(500).json({ success: false, error: "Internal server error." });
});
app.listen(port, () => console.log(`I GO LIE FOR YOU listening on port ${port}; mock mode=${isMockMode()}`));
