import { randomBytes } from "node:crypto";

// Los módulos del servidor leen DATABASE_URL: en tests apunta a la base de tests.
if (process.env.TEST_DATABASE_URL) process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.NEOSALUD_ENV = "test";
process.env.NEOSALUD_SECRET_KEY ??= randomBytes(32).toString("base64");
