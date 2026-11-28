-- Apply before deploying the new frontend and viewer function.
ALTER TABLE public.attendance ADD COLUMN IF NOT EXISTS ot_shift text NOT NULL DEFAULT 'night' CHECK (ot_shift IN ('day','night'));
-- Existing dual-present records retain the historical night OT convention.
