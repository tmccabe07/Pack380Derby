-- AlterTable
ALTER TABLE "VoteCategory" ADD COLUMN     "published" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "winnerCarId" INTEGER,
ADD COLUMN     "winnerNote" TEXT;

-- AddForeignKey
ALTER TABLE "VoteCategory" ADD CONSTRAINT "VoteCategory_winnerCarId_fkey" FOREIGN KEY ("winnerCarId") REFERENCES "Car"("id") ON DELETE SET NULL ON UPDATE CASCADE;
