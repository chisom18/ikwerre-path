export const IKWERRE_LETTER_SOUND_NOTES = [
  ['A a', '/a/'],
  ['B b', '/b/'],
  ['Ch ch', '/tʃ/'],
  ['D d', '/d/'],
  ['E e', '/e/'],
  ['Ẹ ẹ', '/ɛ/'],
  ['F f', '/f/'],
  ['G g', '/ɡ/'],
  ['Gb gb', '/ɡ͡b/'],
  ['Gh gh', '/ɣ/'],
  ['Gw gw', '/ɡʷ/'],
  ['H h', '/h/'],
  ['I i', '/i/'],
  ['Ị ị', '/ɪ/'],
  ['J j', '/dʒ/'],
  ['K k', '/k/'],
  ['Kp kp', '/k͡p/'],
  ['Kw kw', '/kʷ/'],
  ['L l', '/l/'],
  ['M m', '/m/'],
  ['N n', '/n/'],
  ['Nw nw', '/ŋʷ/'],
  ['Ny ny', '/ɲ/'],
  ['N̄ n̄', '/ŋ/'],
  ['O o', '/o/'],
  ['Ọ ọ', '/ɔ/'],
  ['P p', '/p/'],
  ['R r', '/ɾ/'],
  ['S s', '/s/'],
  ['T t', '/t/'],
  ['U u', '/u/'],
  ['Ụ ụ', '/ʊ/'],
  ['V v', '/v/'],
  ['W w', '/w/'],
  ['Wh wh', '/ʍ/'],
  ['Y y', '/j/'],
  ['Z z', '/z/'],
];

export const IKWERRE_UNCONFIRMED_SEQUENCES = [
  'rn',
  'kn',
  'wn',
  'zn',
  'sn',
  'tn',
  'pn',
  'bn',
  'gn',
];

export function normalizeIkwerreSpelling(value) {
  return String(value)
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]/gu, '');
}
