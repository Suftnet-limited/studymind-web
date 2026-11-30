// What to tell a student when a file did not index. Pure, so it can be tested.
// If the AI service was unavailable the file is fine and must not be blamed: say so and ask for a retry.

export type IndexFailure = { short: string; detail: string };

export const AI_UNAVAILABLE = 'ai_unavailable';

/** `reason` is the backend's stable marker (upload response error_code, or a listed document's index_error). */
export function indexFailMessage(filename?: string, reason?: string | null): IndexFailure {
  if (reason === AI_UNAVAILABLE)
    return {
      short: 'The AI service was unavailable',
      detail: 'Your file is fine. Upload it again in a few minutes (re-uploading the same file replaces this attempt).',
    };
  const ext = (filename ?? '').split('.').pop()?.toLowerCase() ?? '';
  if (['ppt', 'pptx', 'key'].includes(ext))
    return {
      short: 'Slide deck detected',
      detail: 'PowerPoint and Keynote files cannot be indexed directly. Open the file, export it as a PDF with "Document structure tags for accessibility" enabled, then upload the exported PDF.',
    };
  if (ext === 'pdf')
    return {
      short: 'Image-based PDF detected',
      detail: 'This PDF appears to contain images rather than selectable text (common with exported slide decks or scanned documents). Try re-exporting from PowerPoint with accessibility tags, or copy the content into a Word document (.docx) and upload that instead.',
    };
  if (ext === 'txt')
    return {
      short: 'Plain text file could not be indexed',
      detail: 'Try saving the file as a Word document (.docx) or Markdown (.md) file and uploading again. If you copied the content from another source, paste it directly into a Word document and save it as .docx.',
    };
  return {
    short: 'Could not index this file',
    detail: 'Check that it is a readable, unprotected document and not a scanned image, then upload it again.',
  };
}
