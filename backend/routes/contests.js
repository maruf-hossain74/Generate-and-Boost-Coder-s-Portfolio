const express = require("express");
const prisma = require("../prisma/client");
const { clerkAuth } = require("../middleware/clerkAuth");

const router = express.Router();

router.get("/upcoming", async (req, res) => {
  try {
    const platform = req.query.platform;
    const where = {
      startTime: { gt: new Date() },
      isActive: true,
    };
    if (platform) where.platform = platform;

    const contests = await prisma.contest.findMany({
      where,
      orderBy: { startTime: "asc" },
    });

    res.json({ contests });
  } catch (err) {
    console.error("Upcoming contests error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

router.get("/reminders", clerkAuth, async (req, res) => {
  try {
    const reminders = await prisma.contestReminder.findMany({
      where: { userId: req.user.id },
      include: {
        contest: {
          select: {
            platform: true,
            name: true,
            startTime: true,
            url: true,
            duration: true,
          },
        },
      },
    });

    res.json({ reminders });
  } catch (err) {
    console.error("Reminders fetch error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

router.post("/:id/reminder", clerkAuth, async (req, res) => {
  try {
    const contest = await prisma.contest.findUnique({
      where: { id: req.params.id },
    });
    if (!contest) {
      return res.status(404).json({ error: "Contest not found" });
    }

    if (new Date(contest.startTime) < new Date()) {
      return res.status(400).json({ error: "Contest has already started" });
    }

    const reminderTime = new Date(contest.startTime.getTime() - 60 * 60 * 1000);

    const reminder = await prisma.contestReminder.upsert({
      where: {
        userId_contestId: {
          userId: req.user.id,
          contestId: contest.id,
        },
      },
      update: { reminderTime, isSent: false },
      create: {
        userId: req.user.id,
        contestId: contest.id,
        reminderTime,
        isSent: false,
      },
    });

    res.status(201).json({ reminder });
  } catch (err) {
    if (err.code === "P2002") {
      return res.status(409).json({ error: "Reminder already set" });
    }
    console.error("Reminder create error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

router.delete("/:id/reminder", clerkAuth, async (req, res) => {
  try {
    const result = await prisma.contestReminder.deleteMany({
      where: {
        userId: req.user.id,
        contestId: req.params.id,
      },
    });

    if (result.count === 0) {
      return res.status(404).json({ error: "Reminder not found" });
    }

    res.json({ message: "Reminder removed" });
  } catch (err) {
    console.error("Reminder delete error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

module.exports = router;