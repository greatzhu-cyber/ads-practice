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
