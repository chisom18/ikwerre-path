import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  isCourseAudioAvailable,
  isTestReferenceAudioAvailable,
  loadVoiceLibrary,
} from '../server/voiceLibrary.js';

test('matches only exact lesson clips and own-word recordings', async () => {
  const voiceDirectory = await mkdtemp(join(tmpdir(), 'ikwerre-voice-'));
  const audioDirectory = join(voiceDirectory, 'audio');
  await mkdir(audioDirectory);
  await mkdir(join(voiceDirectory, 'generated-test'));
  try {
    for (const filename of ['nda.mp3', 'nne.mp3', 'phrase.mp3']) {
      await writeFile(join(audioDirectory, filename), 'fixture audio');
    }
    await writeFile(
      join(voiceDirectory, 'lessons.json'),
      JSON.stringify([
        { ik: 'Nda', audio: 'audio/nda.mp3', flags: [] },
        { ik: 'Bia ka ije', audio: 'audio/phrase.mp3', flags: [] },
      ])
    );
    await writeFile(
      join(voiceDirectory, 'word_index.json'),
      JSON.stringify({
        Nne: { own_clip: 'audio/nne.mp3', heard_in: [] },
        Bia: { own_clip: null, heard_in: ['audio/phrase.mp3'] },
        'ẹ': { own_clip: 'audio/phrase.mp3', heard_in: [] },
      })
    );
    await writeFile(
      join(voiceDirectory, 'ikwerre_phrase_audio_manifest.csv'),
      [
        'audio_path_in_zip,audio_reference_present',
        'audio/nda.mp3,true',
        'audio/nne.mp3,true',
        'audio/phrase.mp3,true',
      ].join('\n')
    );
    await writeFile(join(voiceDirectory, 'test.csv'), 'audio/nda.mp3|Nda\n');

    const words = [
      { id: 1, ikwerre: 'Nda', english: 'Mother' },
      { id: 2, ikwerre: 'Nne', english: 'Mother' },
      { id: 3, ikwerre: 'Bia', english: 'Come' },
      { id: 4, ikwerre: 'e', english: 'Unconfirmed' },
    ];
    const library = loadVoiceLibrary(voiceDirectory, words);

    assert.equal(library.assetsAvailable, true);
    assert.equal(library.courseItems[0].audioUrl, '/api/voice/audio/nda.mp3');
    assert.equal(library.courseItems[1].audioUrl, '/api/voice/audio/nne.mp3');
    assert.equal(library.courseItems[2].audioStatus, 'needs_recording');
    assert.equal(library.courseItems[3].audioStatus, 'needs_recording');
    assert.deepEqual(
      library.missingCourseItems.map((item) => item.ikwerre),
      ['Bia', 'e']
    );
    assert.equal(
      library.testSamples[0].referenceUrl,
      '/api/admin/voice-reference/nda.mp3'
    );
    assert.equal(library.testSamples[0].generatedUrl, null);
    assert.equal(isCourseAudioAvailable(voiceDirectory, [words[0]], 'nda.mp3'), true);
    assert.equal(isCourseAudioAvailable(voiceDirectory, [words[2]], 'phrase.mp3'), false);
    assert.equal(isTestReferenceAudioAvailable(voiceDirectory, 'nda.mp3'), true);
    assert.equal(isTestReferenceAudioAvailable(voiceDirectory, 'phrase.mp3'), false);

    await writeFile(
      join(voiceDirectory, 'generated-test', 'test-001.wav'),
      'candidate'
    );
    assert.equal(
      loadVoiceLibrary(voiceDirectory, words).testSamples[0].generatedUrl,
      '/api/admin/voice-generated/test-001.wav'
    );
  } finally {
    await rm(voiceDirectory, { recursive: true, force: true });
  }
});
