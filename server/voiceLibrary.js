import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const normalizeTranscript = (value) =>
  String(value).normalize('NFC').trim().toLowerCase().replace(/\s+/gu, ' ');
const voiceDataCache = new Map();

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;

  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        field += '"';
        index++;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"' && field.length === 0) {
      quoted = true;
    } else if (character === ',') {
      row.push(field);
      field = '';
    } else if (character === '\n') {
      row.push(field.replace(/\r$/u, ''));
      if (row.some((cell) => cell !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += character;
    }
  }

  if (field || row.length) {
    row.push(field.replace(/\r$/u, ''));
    if (row.some((cell) => cell !== '')) rows.push(row);
  }

  if (!rows.length) return [];
  const [header, ...records] = rows;
  return records.map((record) =>
    Object.fromEntries(header.map((name, index) => [name, record[index] ?? '']))
  );
}

function parsePipeLines(text) {
  return text
    .split(/\r?\n/u)
    .filter(Boolean)
    .map((line, index) => {
      const separator = line.indexOf('|');
      if (separator <= 0) {
        throw new Error(`Invalid audio/text row ${index + 1} in test.csv.`);
      }
      return {
        audio: line.slice(0, separator).trim(),
        text: line.slice(separator + 1).normalize('NFC'),
      };
    });
}

function readVoiceData(voiceDirectory) {
  const cached = voiceDataCache.get(voiceDirectory);
  if (cached) return cached;

  const manifestPath = join(voiceDirectory, 'ikwerre_phrase_audio_manifest.csv');
  const lessonsPath = join(voiceDirectory, 'lessons.json');
  const wordIndexPath = join(voiceDirectory, 'word_index.json');
  const testPath = join(voiceDirectory, 'test.csv');
  const audioDirectory = join(voiceDirectory, 'audio');
  if (![manifestPath, lessonsPath, wordIndexPath, testPath, audioDirectory].every(existsSync)) {
    return null;
  }

  const manifestRows = parseCsv(
    readFileSync(manifestPath, 'utf8').replace(/^\uFEFF/u, '')
  );
  const data = {
    lessons: JSON.parse(readFileSync(lessonsPath, 'utf8')),
    wordIndex: JSON.parse(readFileSync(wordIndexPath, 'utf8')),
    manifestPaths: new Set(
      manifestRows
        .filter((row) => row.audio_reference_present.toLowerCase() === 'true')
        .map((row) => row.audio_path_in_zip)
    ),
    testSamples: parsePipeLines(readFileSync(testPath, 'utf8')),
  };
  voiceDataCache.set(voiceDirectory, data);
  return data;
}

function validAudioPath(voiceDirectory, relativePath, manifestPaths) {
  if (typeof relativePath !== 'string' || !/^audio\/[A-Za-z0-9._-]+\.mp3$/u.test(relativePath)) {
    return null;
  }
  if (!manifestPaths.has(relativePath)) return null;
  const filename = basename(relativePath);
  return existsSync(join(voiceDirectory, 'audio', filename)) ? filename : null;
}

function validManifestFilename(voiceDirectory, filename, manifestPaths) {
  if (
    typeof filename !== 'string' ||
    basename(filename) !== filename ||
    !/^[A-Za-z0-9._-]+\.mp3$/u.test(filename)
  ) {
    return false;
  }
  return (
    manifestPaths.has(`audio/${filename}`) &&
    existsSync(join(voiceDirectory, 'audio', filename))
  );
}

export function isCourseAudioAvailable(voiceDirectory, courseWords, filename) {
  return loadVoiceLibrary(voiceDirectory, courseWords).courseItems.some(
    (word) => word.audioFilename === filename
  );
}

export function isTestReferenceAudioAvailable(voiceDirectory, filename) {
  const data = readVoiceData(voiceDirectory);
  if (!data || !validManifestFilename(voiceDirectory, filename, data.manifestPaths)) {
    return false;
  }
  return data.testSamples.some((sample) => sample.audio === `audio/${filename}`);
}

function indexExactMatches(records, textKey, clipKey, manifestPaths, voiceDirectory) {
  const index = new Map();
  for (const record of records) {
    const filename = validAudioPath(
      voiceDirectory,
      record[clipKey],
      manifestPaths
    );
    if (!filename || typeof record[textKey] !== 'string') continue;
    const key = normalizeTranscript(record[textKey]);
    if (!index.has(key)) {
      index.set(key, filename);
    }
  }
  return index;
}

export function loadVoiceLibrary(voiceDirectory, courseWords = []) {
  const data = readVoiceData(voiceDirectory);
  const audioDirectory = join(voiceDirectory, 'audio');

  if (!data) {
    return {
      assetsAvailable: false,
      courseItems: courseWords.map((word) => ({
        ...word,
        audioUrl: null,
        audioStatus: 'assets_unavailable',
      })),
      missingCourseItems: [],
      testSamples: [],
    };
  }

  const lessonClips = indexExactMatches(
    data.lessons,
    'ik',
    'audio',
    data.manifestPaths,
    voiceDirectory
  );
  const wordClips = new Map();

  for (const [spelling, entry] of Object.entries(data.wordIndex)) {
    const filename = validAudioPath(
      voiceDirectory,
      entry.own_clip,
      data.manifestPaths
    );
    if (filename) {
      wordClips.set(normalizeTranscript(spelling), filename);
    }
  }

  const items = courseWords.map((word) => {
    const key = normalizeTranscript(word.ikwerre);
    const filename = lessonClips.get(key) || wordClips.get(key) || null;
    return {
      ...word,
      audioUrl: filename
        ? `/api/voice/audio/${encodeURIComponent(filename)}`
        : null,
      audioStatus: filename ? 'recorded' : 'needs_recording',
      audioFilename: filename,
    };
  });

  const testSamples = data.testSamples.map((sample, index) => {
    const referenceFilename = basename(sample.audio);
    const referenceAvailable =
      /^audio\/[A-Za-z0-9._-]+\.mp3$/u.test(sample.audio) &&
      data.manifestPaths.has(sample.audio) &&
      existsSync(join(audioDirectory, referenceFilename));
    const generatedFilename = `test-${String(index + 1).padStart(3, '0')}.wav`;
    return {
      id: index + 1,
      text: sample.text,
      referenceUrl: referenceAvailable
        ? `/api/admin/voice-reference/${encodeURIComponent(referenceFilename)}`
        : null,
      generatedUrl: existsSync(
        join(voiceDirectory, 'generated-test', generatedFilename)
      )
        ? `/api/admin/voice-generated/${generatedFilename}`
        : null,
    };
  });

  return {
    assetsAvailable: true,
    courseItems: items,
    missingCourseItems: items
      .filter((item) => item.audioStatus === 'needs_recording')
      .map(({ id, unit_title, ikwerre, english }) => ({
        id,
        unit_title,
        ikwerre,
        english,
      })),
    testSamples,
  };
}
