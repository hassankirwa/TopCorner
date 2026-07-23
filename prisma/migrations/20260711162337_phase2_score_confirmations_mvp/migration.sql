-- AlterTable
ALTER TABLE "matches" ADD COLUMN     "mvp_player_ids" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "match_score_confirmations" (
    "id" TEXT NOT NULL,
    "match_id" TEXT NOT NULL,
    "player_id" TEXT NOT NULL,
    "confirmed" BOOLEAN NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "match_score_confirmations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "match_score_confirmations_match_id_player_id_key" ON "match_score_confirmations"("match_id", "player_id");

-- AddForeignKey
ALTER TABLE "match_score_confirmations" ADD CONSTRAINT "match_score_confirmations_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "match_scores"("match_id") ON DELETE CASCADE ON UPDATE CASCADE;
