import { boolean, date, integer, pgTable, timestamp, varchar } from "drizzle-orm/pg-core";
import { classes } from "./schema";

// ---------- Student ID Card settings ----------
// One row (id = 1): how Registration Numbers are written (e.g. MWSSS-2025-001).
export const idCardSettings = pgTable("id_card_settings", {
  id: integer("id").primaryKey().default(1),
  regPrefix: varchar("reg_prefix", { length: 20 }).notNull().default("MWSSS"),
  regSeparator: varchar("reg_separator", { length: 1 }).notNull().default("-"),
  regIncludeYear: boolean("reg_include_year").notNull().default(true),
  regDigits: integer("reg_digits").notNull().default(3),
  regStart: integer("reg_start").notNull().default(1),
  // Slogan printed at the bottom of the card.
  footerText: varchar("footer_text", { length: 80 }).notNull().default("Excellence in Education"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// How long an ID card stays valid, per class. The card has no class and no academic year on it,
// so it stays correct when the student moves to the next class.
//   expiryDate set       -> that exact date is printed ("Until 15/03/2029")
//   only validityYears   -> expiry = the student's enrollment date + that many years
export const idCardClassExpiry = pgTable("id_card_class_expiry", {
  classId: integer("class_id")
    .primaryKey()
    .references(() => classes.id, { onDelete: "cascade" }),
  validityYears: integer("validity_years"),
  expiryDate: date("expiry_date", { mode: "string" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
