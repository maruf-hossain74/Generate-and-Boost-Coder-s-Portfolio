const express = require("express");
const axios = require("axios");
const prisma = require("../prisma/client");
const { clerkAuth } = require("../middleware/clerkAuth");
const { syncUser } = require("../services/syncService");

const router = express.Router();

const PLATFORM_CHECK = {
  leetcode: async (handle) => {
    const res = await axios.post("https://leetcode.com/graphql", {
      query: `query($username:String!){matchedUser(username:$username){username}}`,
      variables: { username: handle },
    });
    return !!res.data?.data?.matchedUser;
  },
  codeforces: async (handle) => {
    const res = await axios.get(
      `https://codeforces.com/api/user.info?handles=${handle}`
    );
    return res.data?.status === "OK";
  },
  hackerrank: async (handle) => {
    const res = await axios.get(`https://www.hackerrank.com/rest/hackers/${handle}/recent_challenges`, {
      timeout: 8000,
      validateStatus: () => true,
    });
    return res.status === 200;
  },
  codechef: async (handle) => {
    const res = await axios.get(`https://www.codechef.com/users/${handle}`, {
      timeout: 10000,
      validateStatus: () => true,
    });
    return res.status === 200 && !res.data.includes("The page you are looking for");
  },
  atcoder: async (handle) => {
    const res = await axios.get(`https://atcoder.jp/users/${handle}`, {
      timeout: 10000,
      validateStatus: () => true,
    });
    return res.status === 200;
  },
  geeksforgeeks: async (handle) => {
    const res = await axios.get(`https://www.geeksforgeeks.org/user/${handle}/`, {
      timeout: 10000,
      validateStatus: () => true,
    });
    return res.status === 200;
  },
  github: async (handle) => {
    const res = await axios.get(`https://api.github.com/users/${handle}`);
    return res.status === 200;
  },
};

const PLATFORM_URLS = {
  leetcode: (handle) => `https://leetcode.com/u/${handle}/`,
  codeforces: (handle) => `https://codeforces.com/profile/${handle}`,
  hackerrank: (handle) => `https://www.hackerrank.com/profile/${handle}`,
  codechef: (handle) => `https://www.codechef.com/users/${handle}`,
  atcoder: (handle) => `https://atcoder.jp/users/${handle}`,
  geeksforgeeks: (handle) =>
    `https://www.geeksforgeeks.org/user/${handle}/`,
  github: (handle) => `https://github.com/${handle}`,
};

router.get("/", clerkAuth, async (req, res) => {
  try {
    const platforms = await prisma.platformConnection.findMany({
      where: { userId: req.user.id },
    });
    res.json({ platforms });
  } catch (err) {
    console.error("Platforms fetch error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

router.post("/connect", clerkAuth, async (req, res) => {
  try {
    const { platform, handle } = req.body;

    if (!platform || !handle) {
      return res
        .status(400)
        .json({ error: "Platform and handle are required" });
    }

    const validPlatforms = [
      "leetcode",
      "codeforces",
      "hackerrank",
      "codechef",
      "atcoder",
      "geeksforgeeks",
      "github",
    ];
    if (!validPlatforms.includes(platform)) {
      return res.status(400).json({ error: "Invalid platform" });
    }

    const checkFn = PLATFORM_CHECK[platform];
    try {
      const isValid = await checkFn(handle);
      if (!isValid) {
        return res
          .status(400)
          .json({ error: `Could not verify handle on ${platform}` });
      }
    } catch {
      return res
        .status(400)
        .json({ error: `Could not verify handle on ${platform}` });
    }

    const profileUrl = PLATFORM_URLS[platform](handle);

    const connection = await prisma.platformConnection.upsert({
      where: {
        userId_platform: {
          userId: req.user.id,
          platform,
        },
      },
      update: {
        handle,
        profileUrl,
        isConnected: true,
        lastSyncedAt: new Date(),
      },
      create: {
        userId: req.user.id,
        platform,
        handle,
        profileUrl,
        isConnected: true,
        lastSyncedAt: new Date(),
      },
    });

    const count = await prisma.platformConnection.count({
      where: { userId: req.user.id, isConnected: true },
    });
    await prisma.userStats.upsert({
      where: { userId: req.user.id },
      update: { platformsConnected: count },
      create: { userId: req.user.id, platformsConnected: count },
    });

    res.json({ platform: connection });
  } catch (err) {
    if (err.code === "P2002") {
      return res.status(409).json({ error: "Platform already connected" });
    }
    console.error("Platform connect error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

router.put("/sync", clerkAuth, async (req, res) => {
  try {
    const platforms = await prisma.platformConnection.findMany({
      where: { userId: req.user.id, isConnected: true },
    });

    if (platforms.length === 0) {
      return res.json({ message: "No platforms connected", platformsSynced: 0 });
    }

    await syncUser(req.user.id);

    const updated = await prisma.platformConnection.findMany({
      where: { userId: req.user.id, isConnected: true },
    });

    res.json({
      message: "Sync completed",
      platformsSynced: updated.length,
    });
  } catch (err) {
    console.error("Sync error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

router.delete("/:platform", clerkAuth, async (req, res) => {
  try {
    const { platform } = req.params;

    const connection = await prisma.platformConnection.findUnique({
      where: {
        userId_platform: {
          userId: req.user.id,
          platform,
        },
      },
    });
    if (!connection) {
      return res.status(404).json({ error: "Platform not connected" });
    }

    await prisma.platformConnection.update({
      where: { id: connection.id },
      data: {
        isConnected: false,
        handle: "",
        profileUrl: "",
        lastSyncedAt: null,
      },
    });

    const count = await prisma.platformConnection.count({
      where: { userId: req.user.id, isConnected: true },
    });
    await prisma.userStats.upsert({
      where: { userId: req.user.id },
      update: { platformsConnected: count },
      create: { userId: req.user.id, platformsConnected: count },
    });

    res.json({ message: `Disconnected from ${platform}` });
  } catch (err) {
    console.error("Platform disconnect error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

module.exports = router;