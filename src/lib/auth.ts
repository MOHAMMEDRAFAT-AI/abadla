import "server-only";
import { cookies } from "next/headers";
import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { PERMISSIONS } from "@/lib/constants";

export const SESSION_COOKIE = "ab_session";
const SESSION_DAYS = 7;

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  branchId: string;
  branchName: string;
  roles: string[];
  permissions: string[];
};

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function verifyCredentials(email: string, password: string) {
  const user = await db.user.findUnique({
    where: { email: email.trim().toLowerCase() },
    include: {
      branch: true,
      roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } }
    }
  });
  if (!user || !user.isActive) return null;
  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) return null;

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    branchId: user.branchId,
    branchName: user.branch.name,
    roles: user.roles.map((r) => r.role.key),
    permissions: [
      ...new Set(
        user.roles.flatMap((r) => r.role.permissions.map((p) => p.permission.key))
      )
    ]
  } satisfies SessionUser;
}

export async function createSession(userId: string, userAgent?: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await db.session.create({
    data: { tokenHash: hashToken(token), userId, expiresAt, userAgent: userAgent?.slice(0, 250) }
  });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt
  });
  return token;
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  }
  jar.delete(SESSION_COOKIE);
}

export async function getSession(): Promise<SessionUser | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: {
      user: {
        include: {
          branch: true,
          roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } }
        }
      }
    }
  });

  if (!session || session.expiresAt < new Date() || !session.user.isActive) return null;

  return {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    branchId: session.user.branchId,
    branchName: session.user.branch.name,
    roles: session.user.roles.map((r) => r.role.key),
    permissions: [
      ...new Set(
        session.user.roles.flatMap((r) => r.role.permissions.map((p) => p.permission.key))
      )
    ]
  };
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}

export async function requireUser(): Promise<SessionUser> {
  const session = await getSession();
  if (!session) throw new AuthError("يجب تسجيل الدخول للمتابعة", 401);
  return session;
}

export async function requirePermission(permission: string): Promise<SessionUser> {
  const session = await requireUser();
  if (!session.permissions.includes(permission)) {
    throw new AuthError("لا تملك صلاحية تنفيذ هذه العملية", 403);
  }
  return session;
}

export function can(user: SessionUser | null, permission: string) {
  return !!user?.permissions.includes(permission);
}

export { PERMISSIONS };
