import test from 'node:test';
import assert from 'node:assert/strict';
import { gcseEnabled, gcseInternalEmails, gcseOpenTo, parseRegistrationProfile, gcseOptionVisible, gcseOutline, readableChapterName } from '../src/lib/gcse.ts';
import { roleCapabilities } from '../src/lib/studymind-validation.mjs';

// ── Flag ────────────────────────────────────────────────────────────────────
test('GCSE is closed unless GCSE_ENABLED is exactly "true"', () => {
  assert.equal(gcseEnabled({}), false);
  for (const v of ['', 'false', 'TRUE', '1', 'yes', ' true']) assert.equal(gcseEnabled({ GCSE_ENABLED: v }), false, JSON.stringify(v));
  assert.equal(gcseEnabled({ GCSE_ENABLED: 'true' }), true);
});

test('internal emails are trimmed, lower-cased and ignore blanks', () => {
  assert.deepEqual(gcseInternalEmails({ GCSE_INTERNAL_EMAILS: ' A@x.com, ,B@Y.com ' }), ['a@x.com', 'b@y.com']);
  assert.deepEqual(gcseInternalEmails({}), []);
});

test('an internal account may use GCSE while it is closed; others may not', () => {
  const env = { GCSE_INTERNAL_EMAILS: 'tester@example.com' };
  assert.equal(gcseOpenTo('Tester@Example.com', env), true);
  assert.equal(gcseOpenTo('kid@example.com', env), false);
  assert.equal(gcseOpenTo('kid@example.com', { GCSE_ENABLED: 'true' }), true);
});

// ── Registration decision ───────────────────────────────────────────────────
test('sign-ups that do not mention GCSE pass through untouched', () => {
  for (const requested of [undefined, null, '']) assert.deepEqual(parseRegistrationProfile(requested, 'student', 'a@b.com', {}), { ok: true });
});

test('GCSE sign-up is refused while closed, with a 403 and no profile', () => {
  const r = parseRegistrationProfile('gcse', 'student', 'kid@example.com', {});
  assert.equal(r.ok, false); assert.equal(r.status, 403);
});

test('GCSE sign-up is allowed when open or for an internal account, and only for students', () => {
  assert.deepEqual(parseRegistrationProfile('gcse', 'student', 'kid@example.com', { GCSE_ENABLED: 'true' }), { ok: true, learning_profile: 'gcse' });
  assert.deepEqual(parseRegistrationProfile('gcse', 'student', 'T@example.com', { GCSE_INTERNAL_EMAILS: 't@example.com' }), { ok: true, learning_profile: 'gcse' });
  for (const role of ['lecturer', 'self_learner', 'admin', undefined]) {
    const r = parseRegistrationProfile('gcse', role, 'kid@example.com', { GCSE_ENABLED: 'true' });
    assert.equal(r.ok, false); assert.equal(r.status, 400);
  }
});

test('an unknown learning profile is rejected, never forwarded', () => {
  for (const bad of ['alevel', 'GCSE', true, {}, 1]) assert.equal(parseRegistrationProfile(bad, 'student', 'a@b.com', { GCSE_ENABLED: 'true' }).ok, false);
});

// ── Sign-up page visibility ─────────────────────────────────────────────────
test('the GCSE option shows when open, and to testers only via ?gcse=internal', () => {
  assert.equal(gcseOptionVisible({ gcse_enabled: true }, ''), true);
  assert.equal(gcseOptionVisible({ gcse_enabled: false }, ''), false);
  assert.equal(gcseOptionVisible({}, '?gcse=internal'), false);
  assert.equal(gcseOptionVisible({ gcse_internal: true }, ''), false);
  assert.equal(gcseOptionVisible({ gcse_internal: true }, '?gcse=internal'), true);
  assert.equal(gcseOptionVisible({ gcse_internal: true }, '?gcse=other'), false);
});

// ── Dashboard capabilities ──────────────────────────────────────────────────
const GCSE = { type: 'gcse' };

test('GCSE students can create personal modules and join a tutor\'s module with a course code', () => {
  const c = roleCapabilities('student', GCSE);
  assert.equal(c.canCreatePersonal, true); assert.equal(c.canJoin, true);
  assert.equal(c.canCreateClass, false); assert.equal(c.canUploadClass, false);
});

test('every existing account type keeps exactly the capabilities it had', () => {
  const expected = {
    student: { canCreatePersonal: true, canCreateClass: false, canJoin: true, canUploadClass: false },
    self_learner: { canCreatePersonal: true, canCreateClass: false, canJoin: true, canUploadClass: false },
    lecturer: { canCreatePersonal: true, canCreateClass: true, canJoin: false, canUploadClass: true },
    admin: { canCreatePersonal: true, canCreateClass: true, canJoin: false, canUploadClass: true },
    '': { canCreatePersonal: false, canCreateClass: false, canJoin: false, canUploadClass: false },
  };
  for (const [role, caps] of Object.entries(expected)) {
    assert.deepEqual(roleCapabilities(role), caps, role);
    assert.deepEqual(roleCapabilities(role, null), caps, `${role} / null profile`);
    assert.deepEqual(roleCapabilities(role, { type: 'other' }), caps, `${role} / other profile`);
  }
});

test('the GCSE profile only changes students, never lecturers or admins', () => {
  assert.deepEqual(roleCapabilities('lecturer', GCSE), roleCapabilities('lecturer'));
  assert.deepEqual(roleCapabilities('admin', GCSE), roleCapabilities('admin'));
});

// ── Chapter picker for students ──────────────────────────────────────────────
test('chapter names are readable: code and extension removed, title-cased', () => {
  assert.equal(readableChapterName('C1A-ATOMIC-STRUCTURE-AND-ISOTOPES'), 'Atomic Structure and Isotopes');
  assert.equal(readableChapterName('c1b-periodic-table-and-groups'), 'Periodic Table and Groups');
  assert.equal(readableChapterName('c10b-materials-corrosion-fertilisers-and-the-haber-process.md'), 'Materials Corrosion Fertilisers and the Haber Process');
  assert.equal(readableChapterName('n2-factors-multiples-primes-hcf-and-lcm'), 'Factors Multiples Primes HCF and LCM');
  assert.equal(readableChapterName('Revision notes'), 'Revision Notes');
});

const sec = (ref, title, level = 2) => ({ ref, title, level, page: null });
test('GCSE students never see teaching notes or answers, nor anything nested under them', () => {
  const outline = { weeks: [], documents: [{ label: 'c1a-atomic-structure', value: 'x' }], chapters: [
    { document: 'C1A-ATOMIC-STRUCTURE-AND-ISOTOPES', sections: [
      sec('a:1', 'Learning objectives'), sec('a:2', 'Teaching notes'), sec('a:3', 'Common misconceptions', 3), sec('a:4', 'Key definitions'),
      sec('a:5', 'Answers and marking guidance'), sec('a:6', 'Worked answers', 3), sec('a:7', 'Revision summary')] },
    { document: 'teacher-only', sections: [sec('b:1', 'Teaching notes')] },
  ] };
  const out = gcseOutline(outline);
  assert.deepEqual(out.chapters.map(g => g.document), ['Atomic Structure and Isotopes']);
  assert.deepEqual(out.chapters[0].sections.map(s => s.title), ['Learning objectives', 'Key definitions', 'Revision summary']);
  assert.equal(out.chapters[0].readable, true);
  assert.equal(out.documents[0].label, 'Atomic Structure');
  assert.equal(outline.chapters[0].sections.length, 7, 'the original outline is not changed');
  assert.equal(gcseOutline(null), null);
});
