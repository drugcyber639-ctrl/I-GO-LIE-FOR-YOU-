import crypto from "node:crypto";
import argon2 from "argon2";
import session from "express-session";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { PrismaClient } from "@prisma/client";
import { PrismaSessionStore } from "./session-store.js";

const prisma = new PrismaClient();
// Verify a dummy Argon2id hash for unknown accounts to reduce account-enumeration timing differences.
const dummyPasswordHash = await argon2.hash("invalid-login-placeholder-never-a-real-account", { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
const production = process.env.NODE_ENV === "production";
const secret = process.env.SESSION_SECRET;
if (production && (!secret || secret.length < 32)) {
  throw new Error("SESSION_SECRET must contain at least 32 characters in production.");
}

export const sessionMiddleware = session({
  name: "igo.sid",
  secret: secret || (production ? undefined : "development-only-session-secret-change-me"),
  store: new PrismaSessionStore(),
  resave: false,
  saveUninitialized: false,
  rolling: true,
  cookie: {
    httpOnly: true,
    secure: production,
    sameSite: "lax",
    path: "/",
    maxAge: 8 * 60 * 60 * 1000
  }
});

export const registerLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: "draft-8", legacyHeaders: false });
export const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: "draft-8", legacyHeaders: false });

const registrationSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  password: z.string().min(12).max(128).regex(/[a-z]/).regex(/[A-Z]/).regex(/[0-9]/).regex(/[^A-Za-z0-9]/),
  confirmPassword: z.string()
}).strict().refine(v => v.password === v.confirmPassword, { path: ["confirmPassword"], message: "Passwords do not match." });

const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128)
}).strict();

const csrfSafeMethods = new Set(["GET", "HEAD", "OPTIONS"]);
export function csrfProtection(req, res, next) {
  if (csrfSafeMethods.has(req.method)) return next();
  const supplied = req.get("x-csrf-token");
  const expected = Buffer.from(req.session?.csrfToken || "");
  const actual = Buffer.from(String(supplied || ""));
  if (!expected.length || expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    return res.status(403).json({ success: false, error: "Invalid or missing CSRF token." });
  }
  next();
}

export async function csrfToken(req, res) {
  if (!req.session.csrfToken) req.session.csrfToken = crypto.randomBytes(32).toString("hex");
  res.set("Cache-Control", "no-store").json({ csrfToken: req.session.csrfToken });
}

export async function register(req, res) {
  const parsed = registrationSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: "Check your name, email and password requirements." });
  const { fullName, password } = parsed.data;
  const email = parsed.data.email.toLowerCase();
  try {
    const passwordHash = await argon2.hash(password, { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
    await prisma.user.create({ data: { fullName, email, passwordHash } });
    return res.status(202).json({ success: true, message: "If the details are eligible, account setup can continue. You can try signing in." });
  } catch (error) {
    if (error?.code === "P2002") return res.status(202).json({ success: true, message: "If the details are eligible, account setup can continue. You can try signing in." });
    throw error;
  }
}

export async function login(req, res) {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: "Invalid email or password." });
  const email = parsed.data.email.toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });
  const hashToVerify = user?.passwordHash || dummyPasswordHash;
  const passwordMatches = await argon2.verify(hashToVerify, parsed.data.password).catch(() => false);
  if (!user || user.status !== "ACTIVE" || !passwordMatches) return res.status(401).json({ success: false, error: "Invalid email or password." });

  await new Promise((resolve, reject) => req.session.regenerate(error => error ? reject(error) : resolve()));
  req.session.userId = user.id;
  req.session.role = user.role;
  req.session.csrfToken = crypto.randomBytes(32).toString("hex");
  await new Promise((resolve, reject) => req.session.save(error => error ? reject(error) : resolve()));
  res.set("Cache-Control", "no-store").json({ success: true, user: { id: user.id, fullName: user.fullName, email: user.email, role: user.role } });
}

export function requireAuth(req, res, next) {
  if (!req.session?.userId) return res.status(401).json({ success: false, error: "Authentication required." });
  next();
}

export async function loadActiveUser(req, res, next) {
  try {
    if (!req.session?.userId) return res.status(401).json({ success: false, error: "Authentication required." });
    const user = await prisma.user.findUnique({ where: { id: req.session.userId }, select: { id: true, fullName: true, email: true, role: true, status: true, createdAt: true } });
    if (!user || user.status !== "ACTIVE") {
      req.session.destroy(() => {});
      res.clearCookie("igo.sid", { path: "/" });
      return res.status(401).json({ success: false, error: "Authentication required." });
    }
    req.user = user;
    next();
  } catch (error) { next(error); }
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== "ADMIN") return res.status(403).json({ success: false, error: "Administrator access required." });
  next();
}

export function logout(req, res, next) {
  req.session.destroy(error => {
    if (error) return next(error);
    res.clearCookie("igo.sid", { httpOnly: true, secure: production, sameSite: "lax", path: "/" });
    res.json({ success: true });
  });
}

export async function profile(req, res) {
  res.set("Cache-Control", "no-store").json({ success: true, user: req.user });
}

export async function customerDashboard(req, res) {
  const [orders, rentals] = await Promise.all([
    prisma.order.findMany({ where: { userId: req.user.id }, orderBy: { createdAt: "desc" }, take: 50, select: { id: true, locale: true, duration: true, carrier: true, quantity: true, currency: true, status: true, createdAt: true, payments: { select: { status: true, method: true, amountMinor: true, currency: true } } } }),
    prisma.rental.findMany({ where: { userId: req.user.id }, orderBy: { createdAt: "desc" }, take: 50, select: { id: true, phoneNumber: true, locale: true, carrier: true, duration: true, status: true, startsAt: true, endsAt: true } })
  ]);
  res.set("Cache-Control", "no-store").json({ success: true, user: req.user, orders, rentals });
}

export async function adminDashboard(_req, res) {
  const [customers, activeCustomers, orders, pendingOrders, activeRentals, paymentsForReview] = await Promise.all([
    prisma.user.count(), prisma.user.count({ where: { status: "ACTIVE" } }), prisma.order.count(),
    prisma.order.count({ where: { status: { in: ["PENDING_PAYMENT", "PAYMENT_REVIEW"] } } }),
    prisma.rental.count({ where: { status: "ACTIVE" } }),
    prisma.payment.findMany({ where: { status: "UNDER_REVIEW" }, orderBy: { createdAt: "asc" }, take: 100, select: { id: true, orderId: true, method: true, status: true, currency: true, amountMinor: true, createdAt: true } })
  ]);
  res.set("Cache-Control", "no-store").json({ success: true, stats: { customers, activeCustomers, orders, pendingOrders, activeRentals }, paymentsForReview });
}

export async function adminCustomers(_req, res) {
  const users = await prisma.user.findMany({ orderBy: { createdAt: "desc" }, take: 200, select: { id: true, fullName: true, email: true, role: true, status: true, createdAt: true } });
  res.json({ success: true, users });
}

export async function updateCustomerStatus(req, res) {
  const schema = z.object({ status: z.enum(["ACTIVE", "DISABLED"]) }).strict();
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: "Invalid account status." });
  if (req.params.id === req.user.id && parsed.data.status === "DISABLED") return res.status(400).json({ success: false, error: "You cannot disable your own account." });
  const user = await prisma.user.update({ where: { id: req.params.id }, data: { status: parsed.data.status }, select: { id: true, status: true } });
  if (parsed.data.status === "DISABLED") {
    // Ownership is indexed in the session table; revoke this account's sessions without a table scan.
    await prisma.session.deleteMany({ where: { userId: user.id } });
  }
  res.json({ success: true, user });
}
