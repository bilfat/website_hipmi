export interface RevisionNoteEntry {
  index: number;
  note: string;
}

const REVISION_LINE_RE = /^\[Revisi\s+(\d+)\]\s*(.+)$/i;

/** Parses numbered `[Revisi N] ...` history (plus legacy unprefixed notes as Revisi 1). */
export function parseRevisionEntries(
  rawNotes?: string | null,
): RevisionNoteEntry[] {
  if (!rawNotes || typeof rawNotes !== "string") return [];
  const lines = rawNotes
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const entries: RevisionNoteEntry[] = [];
  let maxIndex = 0;

  for (const line of lines) {
    const match = REVISION_LINE_RE.exec(line);
    if (match) {
      const idx = Number(match[1]) || maxIndex + 1;
      const text = match[2].trim();
      if (text) {
        entries.push({ index: idx, note: text });
        if (idx > maxIndex) maxIndex = idx;
      }
    } else {
      maxIndex += 1;
      entries.push({ index: maxIndex, note: line });
    }
  }

  return entries;
}

/** Appends a new numbered `[Revisi N]` entry while preserving existing revision history. */
export function appendRevisionNote(
  existingNotes: string | null | undefined,
  newNote: string,
): string {
  const cleanNew = newNote.trim();
  const prevEntries = parseRevisionEntries(existingNotes);
  if (!cleanNew) {
    return prevEntries.map((e) => `[Revisi ${e.index}] ${e.note}`).join("\n");
  }

  const nextIndex =
    prevEntries.reduce((max, item) => Math.max(max, item.index), 0) + 1;
  const combined: RevisionNoteEntry[] = [
    ...prevEntries,
    { index: nextIndex, note: cleanNew },
  ];

  return combined.map((e) => `[Revisi ${e.index}] ${e.note}`).join("\n");
}
