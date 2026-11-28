import type { Request, Response, NextFunction } from "express";

jest.mock("@clerk/clerk-sdk-node", () => ({
  verifyToken: jest.fn(),
  clerkClient: {
    users: {
      getUser: jest.fn(),
    },
  },
}));

jest.mock("../src/db/prisma", () => ({
  __esModule: true,
  default: {
    user: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
  },
}));

import { verifyToken, clerkClient } from "@clerk/clerk-sdk-node";
import prisma from "../src/db/prisma";
import { clerkAuth, optionalClerkAuth } from "../src/middleware/clerkAuth";

const verifyTokenMock = verifyToken as jest.Mock;
const getUserMock = clerkClient.users.getUser as jest.Mock;
const findUniqueMock = prisma.user.findUnique as jest.Mock;
const createMock = prisma.user.create as jest.Mock;
const updateMock = prisma.user.update as jest.Mock;

type MockReq = Partial<Request> & { headers: Record<string, string | undefined> };
type MockRes = {
  status: jest.Mock;
  json: jest.Mock;
};

function makeRes(): MockRes {
  const res: MockRes = {
    status: jest.fn(),
    json: jest.fn(),
  };
  res.status.mockReturnValue(res);
  return res;
}

describe("clerkAuth middleware", () => {
  let req: MockReq;
  let res: MockRes;
  let next: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    req = { headers: {} };
    res = makeRes();
    next = jest.fn();
  });

  it("returns 401 when no authorization header", async () => {
    await clerkAuth(req as Request, res as unknown as Response, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ error: "Unauthorized" });
    expect(next).not.toHaveBeenCalled();
  });

  it("returns 401 when header does not start with Bearer", async () => {
    req.headers.authorization = "Basic abc";

    await clerkAuth(req as Request, res as unknown as Response, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it("returns 401 when token verification fails", async () => {
    req.headers.authorization = "Bearer bad-token";
    verifyTokenMock.mockRejectedValue(new Error("invalid"));

    await clerkAuth(req as Request, res as unknown as Response, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ error: "Invalid token" });
    expect(next).not.toHaveBeenCalled();
  });

  it("sets req.user and calls next for a valid token with existing user", async () => {
    req.headers.authorization = "Bearer good-token";
    verifyTokenMock.mockResolvedValue({ sub: "clerk_user_1" });

    const existingUser = {
      id: "user_1",
      clerkId: "clerk_user_1",
      email: "a@b.com",
      displayName: "A",
    };
    findUniqueMock.mockResolvedValue(existingUser);

    await clerkAuth(req as Request, res as unknown as Response, next);

    expect(req.user).toEqual(existingUser);
    expect(req.auth).toEqual({ userId: "user_1", clerkId: "clerk_user_1" });
    expect(next).toHaveBeenCalled();
    expect(createMock).not.toHaveBeenCalled();
  });

  it("creates a user when none exists", async () => {
    req.headers.authorization = "Bearer good-token";
    verifyTokenMock.mockResolvedValue({ sub: "clerk_user_2" });
    findUniqueMock.mockResolvedValue(null);
    getUserMock.mockResolvedValue({
      primaryEmailAddress: { emailAddress: "new@b.com" },
      firstName: "New",
      lastName: "User",
      username: "newuser",
      imageUrl: "https://img",
    });
    const created = {
      id: "user_2",
      clerkId: "clerk_user_2",
      email: "new@b.com",
      displayName: "New User",
    };
    createMock.mockResolvedValue(created);

    await clerkAuth(req as Request, res as unknown as Response, next);

    expect(createMock).toHaveBeenCalledWith({
      data: expect.objectContaining({
        clerkId: "clerk_user_2",
        email: "new@b.com",
        cpfolioId: "newuser",
      }),
    });
    expect(req.user).toEqual(created);
    expect(next).toHaveBeenCalled();
  });

  it("optionalClerkAuth passes through without a header", async () => {
    await optionalClerkAuth(req as Request, res as unknown as Response, next);

    expect(next).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalled();
  });

  it("optionalClerkAuth continues on invalid token without 401", async () => {
    req.headers.authorization = "Bearer bad";
    verifyTokenMock.mockRejectedValue(new Error("invalid"));

    await optionalClerkAuth(req as Request, res as unknown as Response, next);

    expect(next).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalled();
  });
});
