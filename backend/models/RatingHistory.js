const mongoose = require("mongoose");

const ratingHistorySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    platform: {
      type: String,
      required: true,
      enum: ["leetcode", "codeforces", "hackerrank", "codechef", "atcoder", "geeksforgeeks"],
    },
    date: { type: Date, required: true },
    rating: { type: Number, required: true },
  },
  { timestamps: true }
);

ratingHistorySchema.index({ userId: 1, platform: 1, date: -1 });

module.exports = mongoose.model("RatingHistory", ratingHistorySchema);
