import { clerkClient, verifyToken } from "@clerk/clerk-sdk-node";
import { Request, Response, NextFunction } from "express";
import prisma from "../db/prisma";
import { User } from "@cpfolio/contracts/models";

async function fetchClerkProfile(clerkId: string): Promise<{ email?: string; displayName?: string; avatar?: string; cpfolioId?: string }> {
  try {
    const cu = await clerkClient.users.getUser(clerkId);
    const email = cu.primaryEmailAddress?.emailAddress ?? cu.emailAddresses?.[0]?.emailAddress ?? undefined;
    const displayName = [cu.firstName, cu.lastName].filter(Boolean).join(" ") || cu.username || undefined;
    return {
      email,
      displayName,
      avatar: cu.imageUrl || undefined,
      cpfolioId: cu.username || undefined,
    };
  } catch (err) {
    console.error("Failed to fetch Clerk profile for", clerkId, ":", err instanceof Error ? err.message : err);
    return {};
  }
}

// Short enough that a name/avatar change in Clerk shows up on the next page
// load, long enough that we don't call Clerk on every single API request.
const CLERK_PROFILE_SYNC_MS = 60 * 1000;
const lastProfileSync = new Map<string, number>();

/**
 * Copies Clerk-managed fields onto the DB row at most once every few minutes,
 * so a name/avatar change in Clerk reaches the portfolio even when the
 * `user.updated` webhook cannot be delivered (e.g. local development).
 *
 * A display name edited inside CPFolio is preserved: it is only overwritten
 * while it still matches the last name received from Clerk.
 */
export async function syncClerkProfile(user: User): Promise<User> {
  const last = lastProfileSync.get(user.clerkId) ?? 0;
  if (Date.now() - last < CLERK_PROFILE_SYNC_MS) return user;
  lastProfileSync.set(user.clerkId, Date.now());

  const profile = await fetchClerkProfile(user.clerkId);
  if (!profile.displayName && !profile.avatar && !profile.email) return user;

  const data: Record<string, string> = {};
  const customized =
    Boolean(user.displayName) && Boolean(user.clerkName) && user.displayName !== user.clerkName;

  if (profile.displayName) {
    if (profile.displayName !== user.clerkName) data.clerkName = profile.displayName;
    if (!customized && profile.displayName !== user.displayName) {
      data.displayName = profile.displayName;
    }
  }
  if (profile.avatar && profile.avatar !== user.avatar) data.avatar = profile.avatar;
  if (profile.email && user.email.endsWith("@clerk.user") && profile.email !== user.email) {
    data.email = profile.email;
  }

  if (Object.keys(data).length === 0) return user;

  try {
    return (await prisma.user.update({ where: { id: user.id }, data })) as User;
  } catch (err) {
    console.error("Clerk profile sync failed:", err instanceof Error ? err.message : err);
    return user;
  }
}

async function ensureUserInDb(clerkId: string): Promise<User> {
  const existing = await prisma.user.findUnique({ where: { clerkId } });
  if (existing) {
    return await syncClerkProfile(existing as User);
  }

  const p = await fetchClerkProfile(clerkId);

  try {
    return (await prisma.user.create({
      data: {
        clerkId,
        email: p.email || `${clerkId}@clerk.user`,
        cpfolioId: p.cpfolioId || clerkId,
        displayName: p.displayName || "",
        clerkName: p.displayName,
        avatar: p.avatar || "",
      },
    })) as User;
  } catch (err: any) {
    if (err?.code === "P2002") {
      const winner = await prisma.user.findUnique({ where: { clerkId } });
      if (winner) return winner as User;
    }
    throw err;
  }
}

export const clerkAuth = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const token = authHeader.split(" ")[1];
    let payload: any;

    try {
      payload = await verifyToken(token, {
        secretKey: process.env.CLERK_SECRET_KEY,
      });
    } catch (err) {
      console.error("Token verification failed:", err instanceof Error ? err.message : err);
      res.status(401).json({ error: "Invalid token" });
      return;
    }

    const userId = payload.sub;
    if (!userId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const user = await ensureUserInDb(userId);

    req.auth = { userId: user.id, clerkId: userId };
    req.user = user;
    next();
  } catch (error) {
    console.error("Clerk auth error:", error);
    res.status(401).json({ error: "Authentication failed" });
  }
};

export const optionalClerkAuth = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      next();
      return;
    }

    const token = authHeader.split(" ")[1];
    let payload: any;

    try {
      payload = await verifyToken(token, {
        secretKey: process.env.CLERK_SECRET_KEY,
      });
    } catch (err) {
      next();
      return;
    }

    const userId = payload.sub;
    if (!userId) {
      next();
      return;
    }

    const user = await ensureUserInDb(userId);

    req.auth = { userId: user.id, clerkId: userId };
    req.user = user;
    next();
  } catch (error) {
    console.error("Optional Clerk auth error:", error);
    next();
  }
};

export { verifyToken as requireAuth };
