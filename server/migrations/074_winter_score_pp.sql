-- Preserve the osu! performance value attached to each imported Winter play.
ALTER TABLE winter_scores ADD COLUMN pp numeric(8,2);