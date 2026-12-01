import { db } from './db.js';

const NOW = new Date().toISOString();

function insertUnits() {
  const units = [
    { title: 'Greetings and Replies', sort_order: 1 },
    { title: 'Family', sort_order: 2 },
    { title: 'Body Parts', sort_order: 3 },
    { title: 'Numbers and Counting', sort_order: 4 },
    { title: 'Everyday Things', sort_order: 5 },
  ];

  const insertUnit = db.prepare(
    `INSERT INTO course_units (title, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?)`
  );
  const findUnit = db.prepare(
    'SELECT id FROM course_units WHERE title = ? ORDER BY id LIMIT 1'
  );
  const unitIds = new Map();
  let inserted = 0;
  for (const unit of units) {
    let existing = findUnit.get(unit.title);
    if (!existing) {
      const result = insertUnit.run(unit.title, unit.sort_order, NOW, NOW);
      existing = { id: Number(result.lastInsertRowid) };
      inserted++;
    }
    unitIds.set(unit.title, existing.id);
  }
  console.log(`Seeded ${inserted} course units; reused ${units.length - inserted}.`);
  return unitIds;
}

function insertWords(unitIds) {
  const insertWord = db.prepare(
    `INSERT INTO course_words (unit_id, ikwerre, english, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  const findWord = db.prepare(
    'SELECT id FROM course_words WHERE unit_id = ? AND ikwerre = ? COLLATE NOCASE LIMIT 1'
  );

  const words = [
    { unit: 'Greetings and Replies', ikwerre: 'Ibọla', english: 'Good Morning', sortOrder: 1 },
    { unit: 'Greetings and Replies', ikwerre: 'Ehi-he-oma', english: 'Good Afternoon', sortOrder: 2 },
    { unit: 'Greetings and Replies', ikwerre: 'Mgbe-da-chi-oma', english: 'Good Evening', sortOrder: 3 },
    { unit: 'Greetings and Replies', ikwerre: 'Abu-ochi', english: 'Good Night', sortOrder: 4 },
    { unit: 'Greetings and Replies', ikwerre: 'Ndanụ', english: 'How are you', sortOrder: 5 },
    { unit: 'Greetings and Replies', ikwerre: 'Ọka-Ze-la Ọbu-ru-oma', english: 'I am alright, fine', sortOrder: 6 },
    { unit: 'Greetings and Replies', ikwerre: 'Laa-kọ-oma', english: 'Good bye', sortOrder: 7 },
    { unit: 'Greetings and Replies', ikwerre: 'ize-oma', english: 'Safe Journey', sortOrder: 8 },
    { unit: 'Greetings and Replies', ikwerre: 'Bia', english: 'Come', sortOrder: 9 },
    { unit: 'Family', ikwerre: 'Nda', english: 'Father', sortOrder: 1 },
    { unit: 'Family', ikwerre: 'Nne', english: 'Mother', sortOrder: 2 },
    { unit: 'Family', ikwerre: 'Wene-Rụka', english: 'Brother', sortOrder: 3 },
    { unit: 'Family', ikwerre: 'Wene-Riya', english: 'Sister', sortOrder: 4 },
    { unit: 'Family', ikwerre: 'Rụmụ-wenem', english: 'Siblings', sortOrder: 5 },
    { unit: 'Family', ikwerre: 'Nwọm-Rụka', english: 'Son', sortOrder: 6 },
    { unit: 'Family', ikwerre: 'Enyi-riya', english: 'Child', sortOrder: 7 },
    { unit: 'Family', ikwerre: 'Wene', english: 'Relations or relatives', sortOrder: 8 },
    { unit: 'Body Parts', ikwerre: 'Risi', english: 'Head', sortOrder: 1 },
    { unit: 'Body Parts', ikwerre: 'Anya', english: 'Eye', sortOrder: 2 },
    { unit: 'Body Parts', ikwerre: 'Imì', english: 'Nose', sortOrder: 3 },
    { unit: 'Body Parts', ikwerre: 'Ony', english: 'Mouth', sortOrder: 4 },
    { unit: 'Body Parts', ikwerre: 'Aka', english: 'Arm', sortOrder: 5 },
    { unit: 'Body Parts', ikwerre: 'Or-chi', english: 'Leg', sortOrder: 6 },
    { unit: 'Numbers and Counting', ikwerre: 'Ọtụ', english: '1', sortOrder: 1 },
    { unit: 'Numbers and Counting', ikwerre: 'ebụọ', english: '2', sortOrder: 2 },
    { unit: 'Numbers and Counting', ikwerre: 'etọ', english: '3', sortOrder: 3 },
    { unit: 'Numbers and Counting', ikwerre: 'enọ', english: '4', sortOrder: 4 },
    { unit: 'Numbers and Counting', ikwerre: 'ise', english: '5', sortOrder: 5 },
    { unit: 'Numbers and Counting', ikwerre: 'iri', english: '10', sortOrder: 6 },
    { unit: 'Numbers and Counting', ikwerre: 'Ọgụ', english: '20', sortOrder: 7 },
    { unit: 'Numbers and Counting', ikwerre: 'Iri-nụ-ọtụ', english: '11', sortOrder: 8 },
    { unit: 'Everyday Things', ikwerre: 'Ọrọ', english: 'Home', sortOrder: 1 },
    { unit: 'Everyday Things', ikwerre: 'Ahia', english: 'Market', sortOrder: 2 },
    { unit: 'Everyday Things', ikwerre: 'Ekwụ', english: 'Farm', sortOrder: 3 },
    { unit: 'Everyday Things', ikwerre: 'Ọrọ-ọkwkwọ', english: 'School', sortOrder: 4 },
    { unit: 'Everyday Things', ikwerre: 'Mini', english: 'Water', sortOrder: 5 },
    { unit: 'Everyday Things', ikwerre: 'Aham/Eham', english: 'Sun', sortOrder: 6 },
    { unit: 'Everyday Things', ikwerre: 'Ọbọchi', english: 'Day', sortOrder: 7 },
    { unit: 'Everyday Things', ikwerre: 'Ọrọ-wụri', english: 'Kitchen', sortOrder: 8 },
    { unit: 'Everyday Things', ikwerre: 'Ọrọ-chiọkike', english: 'Church', sortOrder: 9 },
  ];

  let inserted = 0;
  for (const word of words) {
    const unitId = unitIds.get(word.unit);
    if (!unitId) throw new Error(`Missing course unit "${word.unit}".`);
    if (findWord.get(unitId, word.ikwerre)) continue;
    insertWord.run(unitId, word.ikwerre, word.english, word.sortOrder, NOW, NOW);
    inserted++;
  }
  console.log(`Seeded ${inserted} course words.`);
}

function insertHistoryChapters() {
  const insertChapter = db.prepare(
    `INSERT INTO history_chapters (chapter_number, title, period, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)`
  );
  const findChapter = db.prepare(
    'SELECT id FROM history_chapters WHERE chapter_number = ? ORDER BY id LIMIT 1'
  );

  const chapters = [
    { chapterNumber: 1, title: 'Origins of Rebisi', period: 'Ancient times' },
    { chapterNumber: 2, title: 'Migration and Settlement', period: 'Early history' },
    { chapterNumber: 3, title: 'Rebisi Kingdom and Leadership', period: 'Pre-colonial era' },
    { chapterNumber: 4, title: 'Culture and Traditions', period: 'Ongoing' },
  ];

  const chapterIds = new Map();
  let inserted = 0;
  for (const chapter of chapters) {
    let existing = findChapter.get(chapter.chapterNumber);
    if (!existing) {
      const result = insertChapter.run(chapter.chapterNumber, chapter.title, chapter.period, NOW, NOW);
      existing = { id: Number(result.lastInsertRowid) };
      inserted++;
    }
    chapterIds.set(chapter.chapterNumber, existing.id);
  }
  console.log(`Seeded ${inserted} history chapters.`);
  return chapterIds;
}

function insertHistoryContent(chapterIds) {
  const insertContent = db.prepare(
    `INSERT INTO history_content (chapter_id, paragraph_index, content, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)`
  );
  const findContent = db.prepare(
    'SELECT id FROM history_content WHERE chapter_id = ? AND paragraph_index = ? LIMIT 1'
  );

  const content = [
    {
      chapterNumber: 1,
      paragraphIndex: 0,
      content: 'Rebisi is one of the Ikwerre clans in Rivers State, Nigeria. The people trace their ancestry to the early settlers of the Ikwerre land, known for their rich language and culture.',
    },
    {
      chapterNumber: 1,
      paragraphIndex: 1,
      content: 'The name Rebisi is associated with a proud heritage of farming, fishing, and community governance that has been passed down through generations.',
    },
    {
      chapterNumber: 2,
      paragraphIndex: 0,
      content: 'Oral tradition tells of the migration of the ancestors of Rebisi from the Benin area and their eventual settlement in the present-day Ikwerre territory.',
    },
    {
      chapterNumber: 3,
      paragraphIndex: 0,
      content: 'Leadership in Rebisi was traditionally held by the Eze and the council of elders, who maintained peace, settled disputes, and oversaw communal affairs.',
    },
    {
      chapterNumber: 4,
      paragraphIndex: 0,
      content: 'Ikwerre culture includes festivals such as ERI ERIJI (the annual yam festival), traditional dances, and the sharing of kolanuts during ceremonies.',
    },
  ];

  for (const item of content) {
    const chapterId = chapterIds.get(item.chapterNumber);
    if (!chapterId) throw new Error(`Missing history chapter ${item.chapterNumber}.`);
    if (findContent.get(chapterId, item.paragraphIndex)) continue;
    insertContent.run(chapterId, item.paragraphIndex, item.content, NOW, NOW);
  }
  console.log('Seeded missing history content paragraphs.');
}

function insertStories() {
  const insertStory = db.prepare(
    `INSERT INTO stories (title_english, title_ikwerre, summary, moral_lesson, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  const findStory = db.prepare(
    'SELECT id FROM stories WHERE title_english = ? ORDER BY id LIMIT 1'
  );

  const stories = [
    {
      titleEnglish: 'The Tortoise and the Wisdom',
      titleIkwerre: 'Mbekụ na Ọdịnala',
      summary: 'A tortoise tries to keep all the world’s wisdom to himself in a pot, but learns that wisdom belongs to everyone.',
      moralLesson: 'No single person possesses all knowledge; we must learn from one another.',
    },
    {
      titleEnglish: 'The Clever Hunter',
      titleIkwerre: 'Nye Chi Eli',
      summary: 'A young hunter outsmarts a boastful rival by using patience and respect for the forest instead of strength.',
      moralLesson: 'Patience and wisdom achieve more than pride and force.',
    },
  ];

  const storyIds = new Map();
  let inserted = 0;
  for (const story of stories) {
    let existing = findStory.get(story.titleEnglish);
    if (!existing) {
      const result = insertStory.run(
        story.titleEnglish,
        story.titleIkwerre,
        story.summary,
        story.moralLesson,
        NOW,
        NOW
      );
      existing = { id: Number(result.lastInsertRowid) };
      inserted++;
    }
    storyIds.set(story.titleEnglish, existing.id);
  }
  console.log(`Seeded ${inserted} stories.`);
  return storyIds;
}

function insertStoryParagraphs(storyIds) {
  const insertParagraph = db.prepare(
    `INSERT INTO story_paragraphs (story_id, paragraph_index, speaker, ikwerre, english, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  const findParagraph = db.prepare(
    'SELECT id FROM story_paragraphs WHERE story_id = ? AND paragraph_index = ? LIMIT 1'
  );

  const paragraphs = [
    { storyTitle: 'The Tortoise and the Wisdom', paragraphIndex: 0, speaker: 'Narrator', ikwerre: 'Mbekụ bụ nka ọtụtụ ma ọ bụ ọdịnala.', english: 'The tortoise is small but very wise.' },
    { storyTitle: 'The Tortoise and the Wisdom', paragraphIndex: 1, speaker: 'Tortoise', ikwerre: 'Ọ dị nala ka m bì n’ụlọ ọrụ mụ n’anya.', english: 'All the wisdom should be kept in my pot alone.' },
    { storyTitle: 'The Clever Hunter', paragraphIndex: 0, speaker: 'Narrator', ikwerre: 'Nye Chi Eli bụ ụmụ nwa ma ọ hụrụ Ọdịmma.', english: 'The clever hunter was young but fortunate.' },
  ];

  for (const p of paragraphs) {
    const storyId = storyIds.get(p.storyTitle);
    if (!storyId) throw new Error(`Missing story "${p.storyTitle}".`);
    if (findParagraph.get(storyId, p.paragraphIndex)) continue;
    insertParagraph.run(storyId, p.paragraphIndex, p.speaker, p.ikwerre, p.english, NOW, NOW);
  }
  console.log('Seeded missing story paragraphs.');
}

function insertProverbs() {
  const insertProverb = db.prepare(
    `INSERT INTO proverbs (ikwerre, english, meaning, theme, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  const findProverb = db.prepare('SELECT id FROM proverbs WHERE ikwerre = ? LIMIT 1');

  const proverbs = [
    {
      ikwerre: 'Otu rigbineh akah nferuleh monor, odumuleh eleh chiari.',
      english: 'When one finger touches oil, it spreads to all the others.',
      meaning: 'The actions of an individual reflect upon and affect the entire family or community.',
      theme: 'Community & Unity',
    },
    {
      ikwerre: 'Nsni ngeshie ezih tornushi rishi mah wogbu whuormelaa.',
      english: 'The ears that do not listen to advice follow the head when it is cut off.',
      meaning: 'Refusal to heed wise counsel and warnings leads to inevitable destruction.',
      theme: 'Wisdom & Caution',
    },
    {
      ikwerre: 'Nheh eni laburu nluru orgwu, ruhiara yah nheh nweh awhnuwhnu.',
      english: 'Where two elephants fight, the grass is the one that suffers.',
      meaning: 'When powerful leaders or factions conflict, innocent commoners bear the hardship.',
      theme: 'Peace & Justice',
    },
    {
      ikwerre: 'Akah orna nkwor akah ikpu, akah ikpu kwor akah orma.',
      english: 'If the right hand washes the left hand, the left hand washes the right hand.',
      meaning: 'Mutual support and cooperation are the keys to prosperity and cleanliness.',
      theme: 'Cooperation',
    },
    {
      ikwerre: 'Garu nu omumeh, yah kpar enweh jiri muhia oyih oluh.',
      english: 'By constant doing (practice), that is how the monkey learned to climb.',
      meaning: 'Mastery comes only through dedication, patience, and repetitive effort.',
      theme: 'Learning & Persistence',
    },
  ];

  let inserted = 0;
  for (const proverb of proverbs) {
    if (findProverb.get(proverb.ikwerre)) continue;
    insertProverb.run(proverb.ikwerre, proverb.english, proverb.meaning, proverb.theme, NOW, NOW);
    inserted++;
  }
  console.log(`Seeded ${inserted} proverbs.`);
}

function main() {
  console.log('🌱 Seeding Ikwerre Path database...');
  db.exec('BEGIN');
  try {
    const units = insertUnits();
    insertWords(units);
    const chapters = insertHistoryChapters();
    insertHistoryContent(chapters);
    const stories = insertStories();
    insertStoryParagraphs(stories);
    insertProverbs();
    db.exec('COMMIT');
    console.log('✅ Seeding complete.');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  } finally {
    db.close();
  }
}

try {
  main();
} catch (error) {
  console.error('Seeding failed:', error.message);
  process.exitCode = 1;
}