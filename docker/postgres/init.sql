-- Runs once, when the postgres volume is first created.
-- Creates the isolated database used by the backend test suite
-- and enables the trigram extension used for fuzzy search indexes.

CREATE DATABASE meridian_testing;

CREATE EXTENSION IF NOT EXISTS pg_trgm;

\connect meridian_testing
CREATE EXTENSION IF NOT EXISTS pg_trgm;
