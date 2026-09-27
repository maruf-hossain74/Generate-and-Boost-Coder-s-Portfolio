const { getAuth, requireAuth } = require("@clerk/clerk-sdk-node");
const prisma = require("../prisma/client");

const clerkAuth = async (req, res, next) => {
  try {
    const { userId } = getAuth(req);
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    let user = await prisma.user.findUnique({
      where: { clerkId: userId },
    });

    if (!user) {
      user = await prisma.user.create({
        data: {
          clerkId: userId,
          email: `${userId}@clerk.user`,
          codefolioId: userId,
        },
      });
    }

    req.auth = { userId: user.id, clerkId: userId };
    req.user = user;
    next();
  } catch (error) {
    console.error("Clerk auth error:", error);
    res.status(401).json({ error: "Authentication failed" });
  }
};

const optionalClerkAuth = async (req, res, next) => {
  try {
    const { userId } = getAuth(req);
    if (userId) {
      let user = await prisma.user.findUnique({
        where: { clerkId: userId },
      });

      if (!user) {
        user = await prisma.user.create({
          data: {
            clerkId: userId,
            email: `${userId}@clerk.user`,
            codefolioId: userId,
          },
        });
      }

      req.auth = { userId: user.id, clerkId: userId };
      req.user = user;
    }
    next();
  } catch (error) {
    console.error("Optional Clerk auth error:", error);
    next();
  }
};

module.exports = { clerkAuth, optionalClerkAuth, requireAuth };