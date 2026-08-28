/**
 * Extracts a short, human-readable detail from a failed carrier API response
 * body, so error messages surfaced to the user say more than a bare status
 * code. Every provider's error JSON shape is different (and undocumented in
 * places), so this is deliberately loose: try common `detail`/`message`/
 * `title` fields, otherwise fall back to the raw (truncated) body text.
 */
export async function describeErrorBody(response: Response): Promise<string> {
  let text: string;
  try {
    text = await response.text();
  } catch {
    return 'nessun dettaglio disponibile';
  }
  if (!text.trim()) return 'nessun dettaglio disponibile';

  try {
    const json = JSON.parse(text) as Record<string, unknown>;
    const detail = json.detail ?? json.message ?? json.error_description ?? json.title ?? json.error;
    if (typeof detail === 'string' && detail.trim()) return detail;
  } catch {
    // not JSON — fall through to raw text
  }
  return text.length > 200 ? `${text.slice(0, 200)}…` : text;
}
