-- "Reset demo" is admin-only. Every user that exists today was created by the seed, so each is an admin.
ALTER TABLE "User" ADD COLUMN "isAdmin" BOOLEAN NOT NULL DEFAULT false;
UPDATE "User" SET "isAdmin" = true;

-- The coach's daily cap: live questions per signed-in user per day.
CREATE TABLE "CoachUsage" (
    "userId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "CoachUsage_pkey" PRIMARY KEY ("userId","day")
);
