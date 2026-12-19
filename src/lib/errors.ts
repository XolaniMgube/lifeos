type DbError = { message: string; code?: string };

/** Turns database and network failures into something a person can act on. */
export function friendlyError(error: DbError): string {
  if (error.code === 'PGRST116') return 'This item was deleted, or you can no longer edit it.';
  if (error.code === 'PGRST202' || error.code === 'PGRST205' || error.code === '42P01') {
    return 'The database is missing the workspace update. Apply the files in supabase/migrations, then reload.';
  }
  if (error.code === '42501' && /row-level security|permission denied/i.test(error.message)) {
    return 'You do not have permission to change this.';
  }
  if (error.code === '23505' && /duplicate key/i.test(error.message)) {
    if (error.message.includes('leads_unique_email')) return 'Another lead already has this email address.';
    if (error.message.includes('outreach_once_a_day')) return 'An email to this lead is already logged for that day.';
    return 'That name is already used here.';
  }
  if (/failed to fetch|networkerror|fetch failed|load failed/i.test(error.message)) {
    return 'Could not reach the server. Check your connection.';
  }
  return error.message;
}

export function throwIfError(error: DbError | null): void {
  if (error) throw new Error(friendlyError(error));
}
