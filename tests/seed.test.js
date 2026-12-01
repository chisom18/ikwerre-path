import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));

test('seeding is idempotent and resolves relationships from database IDs', async () => {
  const dataDirectory = await mkdtemp(join(tmpdir(), 'ikwerre-path-seed-'));
  const databasePath = join(dataDirectory, 'seed.sqlite');
  const env = { ...process.env, DB_PATH: databasePath };

  try {
    const bootstrap = spawnSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `import { db } from './server/db.js';
         db.prepare('INSERT INTO course_units (id, title, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').run(80, 'Family', 20, 'now', 'now');
         db.prepare('INSERT INTO course_words (unit_id, ikwerre, english, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)').run(80, 'Custom', 'Keep this', 1, 'now', 'now');
         db.prepare('INSERT INTO history_chapters (id, chapter_number, title, period, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)').run(90, 1, 'Existing chapter', 'Existing', 'now', 'now');
         db.prepare('INSERT INTO history_content (chapter_id, paragraph_index, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').run(90, 0, 'Keep this paragraph', 'now', 'now');
         db.prepare('INSERT INTO stories (id, title_english, title_ikwerre, summary, moral_lesson, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(100, 'The Tortoise and the Wisdom', 'Existing title', 'Existing summary', 'Existing moral', 'now', 'now');
         db.prepare('INSERT INTO story_paragraphs (story_id, paragraph_index, speaker, ikwerre, english, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(100, 0, 'Existing speaker', 'Existing line', 'Keep this line', 'now', 'now');
         db.close();`,
      ],
      { cwd: projectRoot, env, encoding: 'utf8' }
    );
    assert.equal(bootstrap.status, 0, bootstrap.stderr || bootstrap.stdout);

    const seedOnce = spawnSync(process.execPath, ['server/seed.js'], {
      cwd: projectRoot,
      env,
      encoding: 'utf8',
    });
    assert.equal(seedOnce.status, 0, seedOnce.stderr || seedOnce.stdout);

    const seedAgain = spawnSync(process.execPath, ['server/seed.js'], {
      cwd: projectRoot,
      env,
      encoding: 'utf8',
    });
    assert.equal(seedAgain.status, 0, seedAgain.stderr || seedAgain.stdout);

    const verify = spawnSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `import { DatabaseSync } from 'node:sqlite';
         const db = new DatabaseSync(process.env.DB_PATH, { readOnly: true });
         const word = db.prepare("SELECT w.english, u.title FROM course_words w JOIN course_units u ON u.id = w.unit_id WHERE w.ikwerre = 'Mini'").get();
         const familyWord = db.prepare("SELECT unit_id FROM course_words WHERE ikwerre = 'Wene'").get();
         const familyUnit = db.prepare("SELECT id FROM course_units WHERE title = 'Family'").get();
         const addedWords = db.prepare("SELECT ikwerre, english FROM course_words WHERE english IN ('Come', 'Relations or relatives', '11', 'Day', 'Kitchen', 'Church') ORDER BY english").all();
         const chapters = db.prepare('SELECT COUNT(*) AS count FROM history_chapters').get().count;
         const paragraphs = db.prepare('SELECT content FROM history_content WHERE chapter_id = 90 AND paragraph_index = 0').get();
         const story = db.prepare("SELECT id FROM stories WHERE title_english = 'The Tortoise and the Wisdom'").get();
         const storyParagraph = db.prepare('SELECT english FROM story_paragraphs WHERE story_id = 100 AND paragraph_index = 0').get();
         const counts = {
           units: db.prepare('SELECT COUNT(*) AS count FROM course_units').get().count,
           words: db.prepare('SELECT COUNT(*) AS count FROM course_words').get().count,
           chapters,
           historyContent: db.prepare('SELECT COUNT(*) AS count FROM history_content').get().count,
           stories: db.prepare('SELECT COUNT(*) AS count FROM stories').get().count,
           storyParagraphs: db.prepare('SELECT COUNT(*) AS count FROM story_paragraphs').get().count,
           proverbs: db.prepare('SELECT COUNT(*) AS count FROM proverbs').get().count,
         };
         console.log(JSON.stringify({ word, familyWord, familyUnit, addedWords, paragraphs, story, storyParagraph, counts }));
         db.close();`,
      ],
      { cwd: projectRoot, env, encoding: 'utf8' }
    );
    assert.equal(verify.status, 0, verify.stderr || verify.stdout);
    const result = JSON.parse(verify.stdout.trim().split(/\r?\n/).at(-1));

    assert.deepEqual(result.word, { english: 'Water', title: 'Everyday Things' });
    assert.equal(result.familyWord.unit_id, result.familyUnit.id);
    assert.deepEqual(result.addedWords.map((word) => word.english), [
      '11',
      'Church',
      'Come',
      'Day',
      'Kitchen',
      'Relations or relatives',
    ]);
    assert.deepEqual(result.paragraphs, { content: 'Keep this paragraph' });
    assert.equal(result.story.id, 100);
    assert.deepEqual(result.storyParagraph, { english: 'Keep this line' });
    assert.deepEqual(result.counts, {
      units: 5,
      words: 41,
      chapters: 4,
      historyContent: 5,
      stories: 2,
      storyParagraphs: 3,
      proverbs: 5,
    });
  } finally {
    await rm(dataDirectory, { recursive: true, force: true });
  }
});
