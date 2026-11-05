import { clerkClient, verifyToken } from "@clerk/clerk-sdk-node";
import { Request, Response, NextFunction } from "express";
import prisma from "../../prisma/client";
import { User } from "@cpfolio/shared-types/models";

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

async function ensureUserInDb(clerkId: string): Promise<User> {
  const existing = await prisma.user.findUnique({ where: { clerkId } });
  if (existing) {
    if (existing.email.endsWith("@clerk.user")) {
      const p = await fetchClerkProfile(clerkId);
      if (p.email) {
        try {
          return (await prisma.user.update({
            where: { id: existing.id },
            data: {
              email: p.email,
              displayName: p.displayName || existing.displayName,
              avatar: p.avatar || existing.avatar,
              cpfolioId: p.cpfolioId || existing.cpfolioId,
            },
          })) as User;
        } catch (err: any) {
          console.error("Placeholder user heal failed:", err?.message || err);
        }
      }
    }
    return existing as User;
  }

  const p = await fetchClerkProfile(clerkId);

  try {
    return (await prisma.user.create({
      data: {
        clerkId,
        email: p.email || `${clerkId}@clerk.user`,
        cpfolioId: p.cpfolioId || clerkId,
        displayName: p.displayName || "",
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
