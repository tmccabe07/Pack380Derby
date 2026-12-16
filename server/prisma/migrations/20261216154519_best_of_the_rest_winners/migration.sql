-- AlterTable
ALTER TABLE "CompetitionConfig" ADD COLUMN     "bestOfTheRestWinners" JSONB NOT NULL DEFAULT '{}';
