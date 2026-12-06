import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';
export const attempts = sqliteTable('attempts', {
  id: text('id').primaryKey(),
  owner: text('owner').notNull(),
  paperId: text('paper_id').notNull(),
  mode: text('mode').notNull().default('full'),
  scope: text('scope').notNull().default('{}'),
  parentId: text('parent_id'),
  status: text('status').notNull().default('draft'),
  answers: text('answers').notNull().default('{}'),
  flags: text('flags').notNull().default('[]'),
  results: text('results').notNull().default('[]'),
  jobs: text('jobs').notNull().default('[]'),
  error: text('error'),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
  submittedAt: integer('submitted_at'),
});
export const localJobs = sqliteTable('local_jobs', {
  id:text('id').primaryKey(), owner:text('owner').notNull(), payload:text('payload').notNull(),
  status:text('status').notNull().default('queued'), result:text('result'), lease:text('lease'),
  leaseUntil:integer('lease_until'), createdAt:integer('created_at').notNull(), expiresAt:integer('expires_at').notNull(),
});
export const localWorker = sqliteTable('local_worker', {
  id:integer('id').primaryKey(), seenAt:integer('seen_at').notNull(), ready:integer('ready').notNull(),
});
