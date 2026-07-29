jest.mock("../models/PlatformConnection");
jest.mock("../models/UserStats");
jest.mock("../models/DailySubmissions");

const PlatformConnection = require("../models/PlatformConnection");
const UserStats = require("../models/UserStats");

describe("syncService", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should return early if no connections found", async () => {
    PlatformConnection.find.mockResolvedValue([]);

    const { syncUser } = require("../services/syncService");
    await syncUser("some-user-id");

    expect(PlatformConnection.find).toHaveBeenCalledWith({
      userId: "some-user-id",
      isConnected: true,
    });
    expect(UserStats.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it("should update stats for connected platforms", async () => {
    PlatformConnection.find.mockResolvedValue([
      {
        platform: "leetcode",
        handle: "testuser",
        totalSolved: 0,
        topics: [],
        lastSyncedAt: null,
        save: jest.fn(),
      },
    ]);

    jest.mock("../services/fetchers/leetcode", () => ({
      fetch: jest.fn().mockResolvedValue({
        totalSolved: 150,
        dayStreak: 10,
        bestStreak: 20,
        submissions: [],
        topics: [{ name: "Arrays", count: 50 }],
      }),
    }));

    const { syncUser } = require("../services/syncService");
    await syncUser("some-user-id");

    expect(UserStats.findOneAndUpdate).toHaveBeenCalled();
  });
});
