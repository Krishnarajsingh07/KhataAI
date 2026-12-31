-- Migration 001: OTP tables for email + WhatsApp OTP login
--
-- NOTE: This project's backend actually uses MongoDB via Mongoose, NOT
-- PostgreSQL. There is no SQL migration runner wired into the server (the
-- only runner is server/config/migrations.js, which operates on Mongoose
-- models). This file is provided as the requested SQL artifact; it will NOT
-- be executed automatically by the application. To apply it, run it against
-- your PostgreSQL instance manually (e.g. `psql $DATABASE_URL -f
-- migrations/001_otp_tables.sql`) or wire it into a SQL migration runner.
--
-- Additive only — no existing table is altered or dropped.

-- ─── otp_codes ──────────────────────────────────────────────────────────────
-- Stores hashed OTP codes for email and WhatsApp channels.
CREATE TABLE IF NOT EXISTS otp_codes (
  id          SERIAL PRIMARY KEY,
  email       TEXT,
  phone       TEXT,                       -- nullable, used for WhatsApp channel
  otp_hash    TEXT NOT NULL,
  channel     TEXT NOT NULL CHECK (channel IN ('email', 'whatsapp')),
  expires_at  TIMESTAMPTZ NOT NULL,
  attempts    INT NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_otp_codes_email ON otp_codes (email);
CREATE INDEX IF NOT EXISTS idx_otp_codes_phone ON otp_codes (phone);

-- ─── whatsapp_sessions ──────────────────────────────────────────────────────
-- Tracks pending WhatsApp OTP verifications keyed by phone number.
CREATE TABLE IF NOT EXISTS whatsapp_sessions (
  id          SERIAL PRIMARY KEY,
  phone       TEXT UNIQUE NOT NULL,
  wa_code     TEXT NOT NULL,              -- short code the user must send on WhatsApp
  status      TEXT NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending', 'verified', 'expired')),
  expires_at  TIMESTAMPTZ NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── Rollback (manual only) ─────────────────────────────────────────────────
-- DROP TABLE IF EXISTS whatsapp_sessions;
-- DROP TABLE IF EXISTS otp_codes;
