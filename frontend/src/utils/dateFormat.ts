/**
 * Format a date string or Date object into dd/mm/yyyy (Christian Era).
 * Supports YYYY-MM-DD, ISO timestamps, YYYY-MM (returns MM/YYYY), and Date objects.
 */
export function formatDateDDMMYYYY(dateInput?: string | Date | null, fallback = "-"): string {
  if (!dateInput) return fallback;

  if (dateInput instanceof Date) {
    if (isNaN(dateInput.getTime())) return fallback;
    const dd = String(dateInput.getDate()).padStart(2, "0");
    const mm = String(dateInput.getMonth() + 1).padStart(2, "0");
    const yyyy = dateInput.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }

  const raw = String(dateInput).trim();
  if (!raw) return fallback;

  const datePart = raw.split("T")[0].split(" ")[0];
  const parts = datePart.split("-");
  if (parts.length === 3 && parts[0].length === 4) {
    return `${parts[2].padStart(2, "0")}/${parts[1].padStart(2, "0")}/${parts[0]}`;
  }
  if (parts.length === 2 && parts[0].length === 4) {
    return `${parts[1].padStart(2, "0")}/${parts[0]}`;
  }

  const parsed = new Date(raw);
  if (!isNaN(parsed.getTime())) {
    const dd = String(parsed.getDate()).padStart(2, "0");
    const mm = String(parsed.getMonth() + 1).padStart(2, "0");
    const yyyy = parsed.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }

  return raw;
}
