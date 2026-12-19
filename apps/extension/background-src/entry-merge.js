const clearableFields = new Set([
  "notes",
  "totpSecret",
  "customGroup",
  "passwordMaxAgeDays",
  "passwordChangedAt"
]);

export function applyEntryUpdatePatch(entry, patch) {
  const updated = { ...entry };
  for (const [field, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    if (value === null && clearableFields.has(field)) {
      delete updated[field];
    } else {
      updated[field] = value;
    }
  }
  if (patch.passwordMaxAgeDays === null || patch.passwordChangedAt === null) {
    delete updated.passwordMaxAgeDays;
    delete updated.passwordChangedAt;
  }
  updated.folder = patch.folder ?? entry.folder;
  updated.modifiedAt = Date.now();
  return updated;
}
