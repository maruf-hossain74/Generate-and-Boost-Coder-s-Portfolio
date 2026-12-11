-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "clerk_id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "codefolio_id" TEXT,
    "display_name" TEXT DEFAULT '',
    "clerk_name" TEXT,
    "avatar" TEXT DEFAULT '',
    "bio" TEXT DEFAULT '',
    "badges" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "role" TEXT NOT NULL DEFAULT 'user',
    "provider" TEXT NOT NULL DEFAULT 'clerk',
    "provider_id" TEXT DEFAULT '',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_connections" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "handle" TEXT NOT NULL,
    "profile_url" TEXT,
    "is_connected" BOOLEAN NOT NULL DEFAULT false,
    "total_solved" INTEGER NOT NULL DEFAULT 0,
    "rating" INTEGER NOT NULL DEFAULT 0,
    "max_rating" INTEGER NOT NULL DEFAULT 0,
    "day_streak" INTEGER NOT NULL DEFAULT 0,
    "best_streak" INTEGER NOT NULL DEFAULT 0,
    "topics" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "topic_stats" JSONB NOT NULL DEFAULT '[]'::JSONB,
    "badges" JSONB NOT NULL DEFAULT '[]'::JSONB,
    "last_synced_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "platform_connections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_stats" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "total_solved" INTEGER NOT NULL DEFAULT 0,
    "max_cf_rating" INTEGER NOT NULL DEFAULT 0,
    "current_cf_rating" INTEGER NOT NULL DEFAULT 0,
    "max_lc_rating" INTEGER NOT NULL DEFAULT 0,
    "current_lc_rating" INTEGER NOT NULL DEFAULT 0,
    "max_cc_rating" INTEGER NOT NULL DEFAULT 0,
    "current_cc_rating" INTEGER NOT NULL DEFAULT 0,
    "max_hr_rating" INTEGER NOT NULL DEFAULT 0,
    "current_hr_rating" INTEGER NOT NULL DEFAULT 0,
    "max_at_rating" INTEGER NOT NULL DEFAULT 0,
    "current_at_rating" INTEGER NOT NULL DEFAULT 0,
    "max_gfg_rating" INTEGER NOT NULL DEFAULT 0,
    "current_gfg_rating" INTEGER NOT NULL DEFAULT 0,
    "day_streak" INTEGER NOT NULL DEFAULT 0,
    "best_streak" INTEGER NOT NULL DEFAULT 0,
    "earned_points" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "global_rank" INTEGER NOT NULL DEFAULT 0,
    "platforms_connected" INTEGER NOT NULL DEFAULT 0,
    "platform_ratings" JSONB NOT NULL DEFAULT '{}',
    "platform_ratings_history" JSONB NOT NULL DEFAULT '{}',
    "last_updated" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_stats_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "daily_submissions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "platform" TEXT NOT NULL,

    CONSTRAINT "daily_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contests" (
    "id" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "url" TEXT NOT NULL,
    "start_time" TIMESTAMP(3) NOT NULL,
    "duration" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contest_reminders" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "contest_id" TEXT NOT NULL,
    "reminder_time" TIMESTAMP(3) NOT NULL,
    "is_sent" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contest_reminders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leaderboard_cache" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "total_score" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "total_solved" INTEGER NOT NULL DEFAULT 0,
    "cf_rating" INTEGER NOT NULL DEFAULT 0,
    "streak" INTEGER NOT NULL DEFAULT 0,
    "rank" INTEGER NOT NULL DEFAULT 0,
    "last_updated" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "leaderboard_cache_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rating_history" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "rating" INTEGER NOT NULL,
    "contest_name" TEXT,
    "contest_url" TEXT,

    CONSTRAINT "rating_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "problem_submissions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "external_id" TEXT NOT NULL,
    "problem_name" TEXT NOT NULL,
    "problem_url" TEXT NOT NULL DEFAULT '',
    "verdict" TEXT NOT NULL DEFAULT '',
    "language" TEXT NOT NULL DEFAULT '',
    "submitted_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "problem_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_clerk_id_key" ON "users"("clerk_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_codefolio_id_key" ON "users"("codefolio_id");

-- CreateIndex
CREATE UNIQUE INDEX "platform_connections_user_id_platform_key" ON "platform_connections"("user_id", "platform");

-- CreateIndex
CREATE UNIQUE INDEX "user_stats_user_id_key" ON "user_stats"("user_id");

-- CreateIndex
CREATE INDEX "daily_submissions_user_id_date_idx" ON "daily_submissions"("user_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "daily_submissions_user_id_date_platform_key" ON "daily_submissions"("user_id", "date", "platform");

-- CreateIndex
CREATE INDEX "contests_start_time_platform_idx" ON "contests"("start_time", "platform");

-- CreateIndex
CREATE UNIQUE INDEX "contest_reminders_user_id_contest_id_key" ON "contest_reminders"("user_id", "contest_id");

-- CreateIndex
CREATE UNIQUE INDEX "leaderboard_cache_user_id_key" ON "leaderboard_cache"("user_id");

-- CreateIndex
CREATE INDEX "rating_history_user_id_platform_date_idx" ON "rating_history"("user_id", "platform", "date");

-- CreateIndex
CREATE UNIQUE INDEX "rating_history_user_id_platform_date_key" ON "rating_history"("user_id", "platform", "date");

-- CreateIndex
CREATE INDEX "problem_submissions_user_id_submitted_at_idx" ON "problem_submissions"("user_id", "submitted_at");

-- CreateIndex
CREATE UNIQUE INDEX "problem_submissions_user_id_platform_external_id_key" ON "problem_submissions"("user_id", "platform", "external_id");

-- AddForeignKey
ALTER TABLE "platform_connections" ADD CONSTRAINT "platform_connections_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_stats" ADD CONSTRAINT "user_stats_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "daily_submissions" ADD CONSTRAINT "daily_submissions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contest_reminders" ADD CONSTRAINT "contest_reminders_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contest_reminders" ADD CONSTRAINT "contest_reminders_contest_id_fkey" FOREIGN KEY ("contest_id") REFERENCES "contests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leaderboard_cache" ADD CONSTRAINT "leaderboard_cache_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rating_history" ADD CONSTRAINT "rating_history_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "problem_submissions" ADD CONSTRAINT "problem_submissions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

