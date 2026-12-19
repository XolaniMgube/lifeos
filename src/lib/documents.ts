// Longer texts that belong to a workspace: price lists, checklists, standards.

export type Doc = {
  id: string;
  workspaceId: string;
  userId: string; // author
  name: string;
  category?: string;
  version?: string;
  reviewedOn?: string; // 'YYYY-MM-DD'
  /** Markdown. */
  body: string;
  /** When the database last saved it. Empty until then. */
  updatedAt?: string;
};

const CONTENT = ['name', 'category', 'version', 'reviewedOn', 'body'] as const;

/** Does `draft` hold anything that `saved` does not? */
export const isChanged = (draft: Doc, saved: Doc) => CONTENT.some((key) => (draft[key] ?? '') !== (saved[key] ?? ''));
