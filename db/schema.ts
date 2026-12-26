import {sqliteTable,text,integer} from 'drizzle-orm/sqlite-core'
export const journals=sqliteTable('journals',{owner:text('owner').primaryKey(),data:text('data').notNull(),version:integer('version').notNull()})
