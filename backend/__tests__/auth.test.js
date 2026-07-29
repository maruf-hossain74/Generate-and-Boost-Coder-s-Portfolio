const jwt = require("jsonwebtoken");

process.env.JWT_SECRET = "test-secret";

jest.mock("../models/User", () => ({
  findById: jest.fn(),
}));

const User = require("../models/User");
const auth = require("../middleware/auth");

describe("Auth Middleware", () => {
  let mockReq;
  let mockRes;
  let mockNext;

  beforeEach(() => {
    mockReq = { headers: {} };
    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
    mockNext = jest.fn();
    jest.clearAllMocks();
  });

  it("should return 401 if no authorization header", async () => {
    await auth(mockReq, mockRes, mockNext);
    expect(mockRes.status).toHaveBeenCalledWith(401);
    expect(mockRes.json).toHaveBeenCalledWith({ error: "Not authenticated" });
  });

  it("should return 401 if header does not start with Bearer", async () => {
    mockReq.headers.authorization = "Basic token";
    await auth(mockReq, mockRes, mockNext);
    expect(mockRes.status).toHaveBeenCalledWith(401);
  });

  it("should return 401 if token is invalid", async () => {
    mockReq.headers.authorization = "Bearer invalid-token";
    await auth(mockReq, mockRes, mockNext);
    expect(mockRes.status).toHaveBeenCalledWith(401);
    expect(mockRes.json).toHaveBeenCalledWith({ error: "Invalid token" });
  });

  it("should return 401 if user not found in DB", async () => {
    const token = jwt.sign({ userId: "507f1f77bcf86cd799439011", role: "user" }, process.env.JWT_SECRET);
    mockReq.headers.authorization = `Bearer ${token}`;
    User.findById.mockResolvedValue(null);

    await auth(mockReq, mockRes, mockNext);
    expect(mockRes.status).toHaveBeenCalledWith(401);
    expect(mockRes.json).toHaveBeenCalledWith({ error: "User not found" });
  });

  it("should set req.user and call next() if token is valid and user exists", async () => {
    const fakeUser = { _id: "507f1f77bcf86cd799439011", email: "test@test.com" };
    const token = jwt.sign({ userId: fakeUser._id, role: "user" }, process.env.JWT_SECRET);
    mockReq.headers.authorization = `Bearer ${token}`;
    User.findById.mockResolvedValue(fakeUser);

    await auth(mockReq, mockRes, mockNext);
    expect(mockReq.user).toEqual(fakeUser);
    expect(mockNext).toHaveBeenCalled();
  });
});
