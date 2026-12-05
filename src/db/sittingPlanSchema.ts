import { integer, pgTable, serial, timestamp, varchar } from "drizzle-orm/pg-core";
import { classes, students } from "./schema";

// ---------- Sitting Plan (Exam Logistics) ----------
// One plan per class (Form 2 and Form 4). A room only ever holds students of that class.
export const sittingPlans = pgTable("sitting_plans", {
  id: serial("id").primaryKey(),
  classId: integer("class_id")
    .notNull()
    .unique()
    .references(() => classes.id, { onDelete: "cascade" }),
  // Printed at the top of the plan; typed by the user (e.g. FORM TWO MOCK EXAMINATION 2026).
  examTitle: varchar("exam_title", { length: 150 }).notNull().default(""),
  examBoard: varchar("exam_board", { length: 60 }).notNull().default(""),
  examName: varchar("exam_name", { length: 150 }).notNull().default(""),
  district: varchar("district", { length: 100 }).notNull().default(""),
  centreNo: varchar("centre_no", { length: 30 }).notNull().default(""),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sittingPlanRooms = pgTable("sitting_plan_rooms", {
  id: serial("id").primaryKey(),
  planId: integer("plan_id")
    .notNull()
    .references(() => sittingPlans.id, { onDelete: "cascade" }),
  roomNo: integer("room_no").notNull(),
  studentCount: integer("student_count").notNull(),
  rowsCount: integer("rows_count").notNull(),
  colsCount: integer("cols_count").notNull(),
  // Walking aisle after every this many columns (0 = none).
  aisleEvery: integer("aisle_every").notNull().default(2),
  // Seats in each column, e.g. "7,8,8,8,9" (rows_count = the longest column, cols_count = number of columns).
  colCounts: varchar("col_counts", { length: 200 }).notNull().default(""),
  doorPosition: varchar("door_position", { length: 12 }).notNull().default("back-right"),
  tablePosition: varchar("table_position", { length: 12 }).notNull().default("front-center"),
});

// Where each student sits: row 1 is the front of the room (next to the invigilator), column 1 is the left.
export const sittingPlanSeats = pgTable("sitting_plan_seats", {
  id: serial("id").primaryKey(),
  roomId: integer("room_id")
    .notNull()
    .references(() => sittingPlanRooms.id, { onDelete: "cascade" }),
  studentId: integer("student_id")
    .notNull()
    .unique()
    .references(() => students.id, { onDelete: "cascade" }),
  rowNo: integer("row_no").notNull(),
  colNo: integer("col_no").notNull(),
});
