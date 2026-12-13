import type { QueryResult, QueryResultRow } from "pg";

// Anything we can run SQL on: the shared Pool (single query) or a transaction client.
// Repository functions accept this, so the same function works inside or outside a transaction.
export interface Db {
  query<Row extends QueryResultRow = QueryResultRow>(
    sql: string,
    values?: unknown[],
  ): Promise<QueryResult<Row>>;
}
