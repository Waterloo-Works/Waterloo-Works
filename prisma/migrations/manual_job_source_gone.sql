-- Adds one empty column and changes no existing row, so code from before this change keeps working against it.
-- Apply it before deploying code that reads it: listing pages select the column.
ALTER TABLE public."Job" ADD COLUMN "sourceGoneAt" timestamp(3);
