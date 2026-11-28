jest.mock("../src/db/prisma", () => ({
  __esModule: true,
  default: {
    platformConnection: {
      findMany: jest.fn(),
      update: jest.fn(),
    },
    userStats: {
      findUnique: jest.fn(),
      upsert: jest.fn(),
    },
    dailySubmission: {
      createMany: jest.fn(),
      upsert: jest.fn(),
    },
    ratingHistory: {
      createMany: jest.fn(),
      upsert: jest.fn(),
    },
  },
}));

jest.mock("../src/integrations/fetchers", () => ({
  getFetcher: jest.fn(),
}));

import prisma from "../src/db/prisma";
import { getFetcher } from "../src/integrations/fetchers/index";
import { syncUser, syncAllUsers } from "../src/modules/sync/sync.service";

const findManyMock = prisma.platformConnection.findMany as jest.Mock;
const connUpdateMock = prisma.platformConnection.update as jest.Mock;
const statsFindUniqueMock = prisma.userStats.findUnique as jest.Mock;
const statsUpsertMock = prisma.userStats.upsert as jest.Mock;
const dailyCreateManyMock = prisma.dailySubmission.createMany as jest.Mock;
const ratingCreateManyMock = prisma.ratingHistory.createMany as jest.Mock;
const getFetcherMock = getFetcher as jest.Mock;

describe("syncService", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    statsFindUniqueMock.mockResolvedValue(null);
    connUpdateMock.mockResolvedValue({});
    statsUpsertMock.mockResolvedValue({});
    dailyCreateManyMock.mockResolvedValue({ count: 0 });
    ratingCreateManyMock.mockResolvedValue({ count: 0 });
  });

  it("returns early with zero platforms when no connections", async () => {
    findManyMock.mockResolvedValue([]);

    const result = await syncUser("user-1");

    expect(findManyMock).toHaveBeenCalledWith({
      where: { userId: "user-1", isConnected: true },
    });
    expect(result).toMatchObject({ success: true, platformsSynced: 0, error: null });
    expect(statsUpsertMock).not.toHaveBeenCalled();
    expect(getFetcherMock).not.toHaveBeenCalled();
  });

  it("syncs a connected platform and batch-inserts submissions", async () => {
    findManyMock.mockResolvedValue([
      {
        id: "conn-1",
        platform: "leetcode",
        handle: "testuser",
        maxRating: 1500,
        userId: "user-1",
      },
    ]);
    getFetcherMock.mockReturnValue({
      fetch: jest.fn().mockResolvedValue({
        error: null,
        data: {
          totalSolved: 150,
          dayStreak: 10,
          bestStreak: 20,
          rating: 1600,
          maxRating: 1650,
          difficulty: { easy: 80, medium: 50, hard: 20 },
          submissions: [{ date: "2026-01-01", count: 3 }],
          ratingHistory: [],
          topics: [{ name: "Arrays", count: 50 }],
          rank: "Guardian",
          globalRank: 1000,
        },
      }),
    });

    const result = await syncUser("user-1");

    expect(result.success).toBe(true);
    expect(result.platformsSynced).toBe(1);
    expect(dailyCreateManyMock).toHaveBeenCalledWith({
      data: [expect.objectContaining({ userId: "user-1", platform: "leetcode", count: 3 })],
      skipDuplicates: true,
    });
    expect(statsUpsertMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: "user-1" },
        update: expect.objectContaining({ totalSolved: 150, dayStreak: 10, bestStreak: 20 }),
      })
    );
    expect(connUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "conn-1" } })
    );
  });

  it("skips platforms whose fetcher errors and still succeeds", async () => {
    findManyMock.mockResolvedValue([
      { id: "c1", platform: "leetcode", handle: "x", maxRating: 0, userId: "user-1" },
      { id: "c2", platform: "codeforces", handle: "y", maxRating: 0, userId: "user-1" },
    ]);
    getFetcherMock.mockImplementation((platform: string) => ({
      fetch: jest.fn().mockResolvedValue(
        platform === "leetcode"
          ? { error: { code: "RATE_LIMITED", message: "slow down" }, data: null }
          : {
              error: null,
              data: {
                totalSolved: 10,
                dayStreak: 1,
                bestStreak: 2,
                rating: 1200,
                maxRating: 1200,
                submissions: [],
                ratingHistory: [],
                topics: [],
              },
            }
      ),
    }));

    const result = await syncUser("user-1");

    expect(result.success).toBe(true);
    expect(result.platformsSynced).toBe(1);
  });

  it("syncAllUsers iterates distinct connected users", async () => {
    findManyMock.mockResolvedValue([{ userId: "u1" }, { userId: "u2" }]);
    // syncUser's own findMany also uses platformConnection.findMany
    findManyMock
      .mockResolvedValueOnce([{ userId: "u1" }, { userId: "u2" }])
      .mockResolvedValue([]);
    getFetcherMock.mockReturnValue({ fetch: jest.fn().mockResolvedValue({ error: null, data: null }) });

    const result = await syncAllUsers();

    expect(result.totalUsers).toBe(2);
    expect(result.results).toHaveLength(2);
    expect(result.successful + result.failed).toBe(2);
  });
});
