import test from 'node:test';
import assert from 'node:assert/strict';
import { AI_UNAVAILABLE, indexFailMessage } from '../src/lib/index-failure.ts';

test('an AI outage never blames the file, whatever its type', () => {
  for (const name of ['notes.txt', 'slides.pptx', 'scan.pdf', 'essay.docx', undefined]) {
    const m = indexFailMessage(name, AI_UNAVAILABLE);
    assert.equal(m.short, 'The AI service was unavailable', String(name));
    assert.match(m.detail, /Your file is fine/);
    assert.doesNotMatch(m.short + m.detail, /Word document|Markdown|export|scanned|image|Check that it is a readable/i);
  }
});

test('without an outage the existing advice is unchanged', () => {
  assert.equal(indexFailMessage('deck.pptx').short, 'Slide deck detected');
  assert.equal(indexFailMessage('scan.pdf').short, 'Image-based PDF detected');
  assert.equal(indexFailMessage('notes.txt').short, 'Plain text file could not be indexed');
  assert.equal(indexFailMessage('thing.docx').short, 'Could not index this file');
  assert.equal(indexFailMessage('notes.txt', null).short, 'Plain text file could not be indexed');
  assert.equal(indexFailMessage('notes.txt', 'something_else').short, 'Plain text file could not be indexed');
});

test('the extension is read case-insensitively', () => {
  assert.equal(indexFailMessage('DECK.PPTX').short, 'Slide deck detected');
});
