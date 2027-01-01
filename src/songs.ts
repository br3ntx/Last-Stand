// The music, written out as notes. music.ts plays it.
//
// A tune is one string for each bar. "a4:6" is the note A in octave 4, held for 6 steps, and "-:2" is a rest.
// A bar has 16 steps, so 4 steps is one beat. Chords are one per bar, and "F+E" splits a bar in two.

export type SongName = 'title' | 'bridge' | 'desert' | 'snow' | 'neon' | 'boss' | 'finalBoss' | 'win' | 'lose';
export type LeadSound = 'brass' | 'square' | 'bell' | 'whistle' | 'saw';
export type BeatName = keyof typeof BEATS;
export type BassName = keyof typeof BASSES;
export type ArpName = keyof typeof ARPS;

export interface Part {
  chords: string;
  tune: string[];
}
/** One pass through a part, and who plays along. */
export interface Step {
  part: string;
  /** Leave out to play the whole part. */
  bars?: number;
  beat?: BeatName;
  bass?: BassName;
  arp?: ArpName;
  pad?: boolean;
  /** Leave the tune out, for intros and breaks. */
  quiet?: boolean;
  /** A second voice under the tune. */
  harmony?: boolean;
}
export interface Song {
  bpm: number;
  /** Evens the songs out, so none is louder than the others. */
  volume: number;
  /** Coins ring in this key, so they always fit the song. The root of its major scale. */
  major: string;
  lead: LeadSound;
  /** Moves the tune up or down, in octaves. */
  octave?: number;
  /** How much the chords duck under the kick drum, 0 to 1. */
  pump?: number;
  /** Play it a single time, then go on to this song. */
  once?: SongName;
  parts: Record<string, Part>;
  order: Step[];
}

// ------------------------------------------------------------ patterns, 16 steps to a bar

/** k kick, s snare, h hat, o open hat, t tom. */
export const BEATS = {
  march: { k: 'x.......x.......', s: '....x..x....x.xx', h: 'x...x...x...x...' },
  soft: { k: 'x.......x.......', h: '..x...x...x...x.' },
  drive: { k: 'x.....x.x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
  run: { k: 'x..x..x.x..x....', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx' },
  gallop: { k: 'x...x...x...x...', s: '....x.......x..x', h: 'x.xxx.xxx.xxx.xx' },
  clap: { k: 'x.....x...x.....', s: '....x..x....x.x.', t: '..x......x......', h: 'x...x...x...x...' },
  sleigh: { k: 'x.........x.....', s: '........x.......', h: 'x.xxx.xxx.xxx.xx' },
  skate: { k: 'x.....x...x.....', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx' },
  club: { k: 'x...x...x...x...', s: '....x.......x...', h: 'x..xx..xx..xx..x', o: '..x...x...x...x.' },
  pulse: { k: 'x...x...x...x...', h: '..x...x...x...x.' },
  stomp: { k: 'x.x...x.x.x...x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', t: '..............x.' },
  blast: { k: 'x.x.x.x.x.x.x.x.', s: '....x.......x.x.', h: 'xxxxxxxxxxxxxxxx' },
  heavy: { k: 'x......x..x.....', s: '........x.......', h: 'x...x...x...x...', t: '............x.x.' },
};
/** 1 root, 5 fifth, 8 octave, - hold the last note. */
export const BASSES = {
  long: '1-------1-----5-',
  eighths: '1-1-1-1-1-1-1-1-',
  drive: '1-11-18-1-11-18-',
  gallop: '1-111-111-111-5-',
  octaves: '1-8-1-8-1-8-1-8-',
  offbeat: '..1-..1-..1-..8-',
  latin: '1--5--8-1--5--8-',
  step: '1-----1-5---8---',
  riff: '1-1-8-1-1-8-5-1-',
};
/** Which note of the chord to play, counting up from 0. */
export const ARPS = {
  climb: '0123012301230123',
  wave: '0123432101234321',
  hop: '0.2.1.3.0.2.1.3.',
  twinkle: '0.3.5.4.2.5.3.4.',
  rush: '0420420420420420',
  chug: '0..0..0.0..0..0.',
  wide: '0.2.4.2.0.2.4.2.',
};

// ------------------------------------------------------------ the songs

export const SONGS: Record<SongName, Song> = {
  /** Slow and brave. The first four notes come back in the last boss's song. */
  title: {
    bpm: 104,
    volume: 0.88,
    major: 'c',
    lead: 'brass',
    parts: {
      A: {
        chords: 'Am F C G Am F Dm E',
        tune: [
          'a4:6 c5:2 e5:6 d5:2',
          'c5:6 a4:2 f5:4 e5:4',
          'e5:6 g5:2 c6:4 b5:2 g5:2',
          'd5:12 -:4',
          'a4:6 c5:2 e5:6 g5:2',
          'a5:6 g5:2 f5:4 c5:4',
          'd5:4 f5:4 a5:4 f5:4',
          'g#5:8 b5:4 e5:4',
        ],
      },
      B: {
        chords: 'F G Am Am F G C E',
        tune: [
          'a5:8 c6:4 a5:4',
          'b5:6 a5:2 g5:4 d5:4',
          'e5:6 a5:2 a5:4 b5:4',
          'c6:6 b5:2 a5:8',
          'f5:6 a5:2 c6:4 a5:4',
          'd6:6 c6:2 b5:4 g5:4',
          'c6:4 g5:4 e5:4 g5:4',
          'g#5:4 b5:4 e6:8',
        ],
      },
    },
    order: [
      { part: 'A', bars: 4, quiet: true, arp: 'wave', pad: true },
      { part: 'A', arp: 'wave', pad: true, bass: 'long', beat: 'soft' },
      { part: 'B', arp: 'climb', pad: true, bass: 'long', beat: 'march', harmony: true },
      { part: 'A', arp: 'climb', pad: true, bass: 'eighths', beat: 'march', harmony: true },
    ],
  },

  /** World 1. Quick and hopeful, for holding a bridge at sunset. */
  bridge: {
    bpm: 140,
    volume: 0.76,
    major: 'f',
    lead: 'square',
    parts: {
      A: {
        chords: 'Dm Dm Bb C Dm Dm Bb A',
        tune: [
          'd5:3 f5:3 a5:2 g5:3 f5:3 e5:2',
          'f5:3 d5:3 a4:2 d5:8',
          'd5:3 f5:3 bb5:2 a5:3 g5:3 f5:2',
          'g5:3 e5:3 c5:2 e5:4 g5:4',
          'a5:3 f5:3 d5:2 f5:3 a5:3 d6:2',
          'c6:3 a5:3 f5:2 a5:8',
          'bb5:3 a5:3 g5:2 f5:3 g5:3 d5:2',
          'e5:4 c#5:4 a4:4 c#5:4',
        ],
      },
      B: {
        chords: 'Bb C Am Dm Bb C F A',
        tune: [
          'd5:6 f5:2 bb5:6 a5:2',
          'g5:6 e5:2 c5:4 e5:4',
          'a5:6 e5:2 c5:4 e5:4',
          'f5:6 e5:2 d5:8',
          'd5:4 f5:4 bb5:4 d6:4',
          'c6:6 bb5:2 g5:4 e5:4',
          'f5:4 a5:4 c6:6 a5:2',
          'c#6:4 a5:4 e5:4 a5:4',
        ],
      },
      C: {
        chords: 'Gm Dm Bb F Gm Dm Edim A',
        tune: [
          'g5:2 -:2 bb5:2 -:2 d6:2 -:2 bb5:4',
          'a5:2 -:2 f5:2 -:2 d5:8',
          'f5:2 -:2 bb5:2 -:2 d6:2 -:2 f5:4',
          'a5:6 c6:2 f5:8',
          'g5:2 -:2 bb5:2 -:2 d6:4 g6:4',
          'f6:6 d6:2 a5:8',
          'e5:4 g5:4 bb5:4 g5:4',
          'a5:2 a5:2 c#6:2 a5:2 e6:8',
        ],
      },
    },
    order: [
      { part: 'A', bars: 4, quiet: true, arp: 'climb', bass: 'eighths', beat: 'pulse' },
      { part: 'A', arp: 'climb', bass: 'drive', beat: 'drive' },
      { part: 'A', arp: 'climb', bass: 'drive', beat: 'run', harmony: true },
      { part: 'B', arp: 'wave', bass: 'octaves', beat: 'drive', pad: true },
      { part: 'C', arp: 'hop', bass: 'offbeat', beat: 'pulse', pad: true },
      { part: 'B', arp: 'climb', bass: 'octaves', beat: 'run', pad: true, harmony: true },
    ],
  },

  /** World 2. A dusty gallop with a western whistle. */
  desert: {
    bpm: 128,
    volume: 0.78,
    major: 'c',
    lead: 'whistle',
    parts: {
      A: {
        chords: 'E E F E Am G F E',
        tune: [
          'e5:4 f5:2 g#5:2 a5:2 g#5:2 f5:2 e5:2',
          'g#5:6 f5:2 e5:8',
          'f5:4 a5:2 c6:2 a5:4 f5:4',
          'g#5:6 a5:2 b5:8',
          'c6:4 b5:2 a5:2 e5:4 a5:4',
          'b5:4 a5:2 g5:2 d5:4 g5:4',
          'a5:4 g5:2 f5:2 c5:4 f5:4',
          'e5:2 f5:2 g#5:2 b5:2 e5:8',
        ],
      },
      B: {
        chords: 'Am Am Dm Am F G Am E',
        tune: [
          'e5:6 a5:2 c6:8',
          'b5:3 a5:3 g5:2 a5:8',
          'f5:6 a5:2 d6:8',
          'c6:3 b5:3 a5:2 e5:8',
          'a5:4 c6:4 f6:6 e6:2',
          'd6:4 b5:4 g5:4 b5:4',
          'c6:3 b5:3 a5:2 e5:4 a5:4',
          'g#5:4 b5:4 e6:4 d6:2 b5:2',
        ],
      },
      C: {
        chords: 'E F E F Dm Am F E',
        tune: [
          'e4:2 e4:2 g#4:2 f4:2 e4:4 b3:4',
          'f4:2 f4:2 a4:2 g4:2 f4:4 c4:4',
          'g#4:2 g#4:2 b4:2 a4:2 g#4:4 e4:4',
          'a4:2 a4:2 c5:2 a4:2 f4:8',
          'd5:2 d5:2 f5:2 e5:2 d5:4 a4:4',
          'c5:2 c5:2 e5:2 d5:2 c5:4 a4:4',
          'f5:2 f5:2 a5:2 g5:2 f5:4 c5:4',
          'g#5:2 f5:2 e5:2 d5:2 b4:4 g#4:4',
        ],
      },
    },
    order: [
      { part: 'A', bars: 2, quiet: true, arp: 'chug', bass: 'latin', beat: 'clap' },
      { part: 'A', arp: 'chug', bass: 'latin', beat: 'clap' },
      { part: 'B', arp: 'hop', bass: 'gallop', beat: 'gallop', pad: true },
      { part: 'C', arp: 'chug', bass: 'latin', beat: 'clap', harmony: true },
      { part: 'A', arp: 'climb', bass: 'gallop', beat: 'gallop', harmony: true },
      { part: 'B', arp: 'climb', bass: 'gallop', beat: 'gallop', pad: true, harmony: true },
    ],
  },

  /** World 3. Bells over falling snow. */
  snow: {
    bpm: 116,
    volume: 0.84,
    major: 'd',
    lead: 'bell',
    parts: {
      A: {
        chords: 'Bm G D A Bm G Em F#',
        tune: [
          'f#5:4 b5:4 d6:4 c#6:4',
          'b5:6 a5:2 g5:8',
          'a5:4 d6:4 f#6:4 e6:4',
          'e6:6 c#6:2 a5:8',
          'f#6:4 d6:4 b5:4 d6:4',
          'g6:6 f#6:2 d6:8',
          'e6:4 b5:4 g5:4 b5:4',
          'c#6:6 b5:2 a#5:8',
        ],
      },
      B: {
        chords: 'G A D Bm Em G F# F#',
        tune: [
          'b5:2 d6:2 g6:4 f#6:4 d6:4',
          'c#6:2 e6:2 a6:4 g6:4 e6:4',
          'f#6:6 e6:2 d6:4 a5:4',
          'b5:12 -:4',
          'g5:2 b5:2 e6:4 d6:4 b5:4',
          'd6:2 b5:2 g5:4 b5:4 d6:4',
          'c#6:4 a#5:4 f#5:4 a#5:4',
          'c#6:8 f#6:4 e6:4',
        ],
      },
    },
    order: [
      { part: 'A', bars: 4, quiet: true, arp: 'twinkle', pad: true, beat: 'sleigh' },
      { part: 'A', arp: 'twinkle', pad: true, bass: 'step', beat: 'sleigh' },
      { part: 'B', arp: 'wide', pad: true, bass: 'eighths', beat: 'skate' },
      { part: 'A', arp: 'wave', pad: true, bass: 'eighths', beat: 'skate', harmony: true },
      { part: 'B', arp: 'wave', pad: true, bass: 'octaves', beat: 'skate', harmony: true },
    ],
  },

  /** World 4 and endless mode. A neon dance floor. */
  neon: {
    bpm: 132,
    volume: 0.82,
    major: 'ab',
    lead: 'saw',
    pump: 0.65,
    parts: {
      A: {
        chords: 'Fm Db Ab Eb Fm Db Bbm C',
        tune: [
          '-:2 f5:2 c5:2 f5:4 g5:2 ab5:4',
          '-:2 ab5:2 f5:2 db5:4 f5:2 ab5:4',
          '-:2 c6:2 ab5:2 eb5:4 ab5:2 c6:4',
          'bb5:6 g5:2 eb5:8',
          '-:2 f5:2 c5:2 f5:4 ab5:2 c6:4',
          '-:2 db6:2 ab5:2 f5:4 ab5:2 db6:4',
          'f6:4 db6:4 bb5:4 db6:4',
          'c6:6 bb5:2 g5:4 e5:4',
        ],
      },
      B: {
        chords: 'Db Eb Fm Ab Db Eb C C',
        tune: [
          'ab5:6 f5:2 db6:8',
          'bb5:6 g5:2 eb6:8',
          'f6:6 eb6:2 c6:4 ab5:4',
          'c6:6 bb5:2 ab5:8',
          'ab5:4 db6:4 f6:6 eb6:2',
          'eb6:6 db6:2 bb5:4 g5:4',
          'c6:4 g5:4 e5:4 g5:4',
          'c6:4 e6:4 g6:8',
        ],
      },
      C: {
        chords: 'Fm Fm Ab Bbm Fm Fm Db C',
        tune: [
          'f5:1 -:1 f5:1 -:1 ab5:2 f5:2 c6:2 bb5:2 ab5:2 f5:2',
          'f5:1 -:1 f5:1 -:1 ab5:2 f5:2 eb5:4 c5:4',
          'ab5:1 -:1 ab5:1 -:1 c6:2 ab5:2 eb6:2 db6:2 c6:2 ab5:2',
          'bb5:1 -:1 bb5:1 -:1 db6:2 bb5:2 f5:4 db5:4',
          'f5:1 -:1 f5:1 -:1 ab5:2 f5:2 c6:2 bb5:2 ab5:2 f5:2',
          'c6:1 -:1 c6:1 -:1 f6:2 c6:2 ab5:4 f5:4',
          'db6:1 -:1 db6:1 -:1 f6:2 db6:2 ab5:4 f5:4',
          'e5:2 g5:2 bb5:2 c6:2 e6:8',
        ],
      },
    },
    order: [
      { part: 'A', bars: 4, quiet: true, arp: 'rush', bass: 'offbeat', beat: 'pulse', pad: true },
      { part: 'A', arp: 'rush', bass: 'offbeat', beat: 'club', pad: true },
      { part: 'C', arp: 'chug', bass: 'riff', beat: 'pulse' },
      { part: 'B', arp: 'rush', bass: 'octaves', beat: 'club', pad: true, harmony: true },
      { part: 'A', arp: 'climb', bass: 'riff', beat: 'club', pad: true, harmony: true },
      { part: 'B', arp: 'rush', bass: 'octaves', beat: 'club', pad: true, harmony: true },
    ],
  },

  /** The boss halfway through a level. */
  boss: {
    bpm: 152,
    volume: 0.78,
    major: 'g',
    lead: 'saw',
    parts: {
      A: {
        chords: 'Em Em F F Em Em C B',
        tune: [
          'e5:2 -:2 e5:2 g5:2 bb5:2 a5:2 g5:2 e5:2',
          'b5:6 g5:2 e5:8',
          'f5:2 -:2 f5:2 a5:2 c6:2 b5:2 a5:2 f5:2',
          'c6:6 a5:2 f5:8',
          'e5:2 -:2 e5:2 g5:2 b5:2 d6:2 b5:2 g5:2',
          'e6:6 d6:2 b5:4 g5:4',
          'c6:4 g5:4 e5:4 g5:4',
          'b5:4 f#5:4 d#5:4 f#5:4',
        ],
      },
      B: {
        chords: 'C D Em Em Am C B B',
        tune: [
          'g5:6 e5:2 c6:8',
          'a5:6 f#5:2 d6:8',
          'e6:6 d6:2 b5:4 g5:4',
          'e5:2 f#5:2 g5:2 a5:2 b5:8',
          'c6:6 a5:2 e6:8',
          'g5:6 e5:2 c6:8',
          'b5:3 d#6:3 f#6:2 d#6:3 b5:3 f#5:2',
          'b5:2 -:2 b5:2 -:2 d#6:4 f#6:4',
        ],
      },
    },
    order: [
      { part: 'A', arp: 'chug', bass: 'drive', beat: 'stomp' },
      { part: 'A', arp: 'climb', bass: 'drive', beat: 'run', harmony: true },
      { part: 'B', arp: 'climb', bass: 'gallop', beat: 'run', pad: true, harmony: true },
    ],
  },

  /** The boss at the end of a level. */
  finalBoss: {
    bpm: 164,
    volume: 0.73,
    major: 'eb',
    lead: 'brass',
    parts: {
      A: {
        chords: 'Cm Cm Ab Ab Fm Fm G G',
        tune: [
          'c5:3 eb5:1 g5:4 f5:2 eb5:2 d5:2 eb5:2',
          'c5:3 eb5:1 g5:4 c6:8',
          'ab5:3 g5:1 eb5:4 c5:2 eb5:2 ab5:2 c6:2',
          'eb6:6 c6:2 ab5:8',
          'f5:3 ab5:1 c6:4 bb5:2 ab5:2 g5:2 ab5:2',
          'f5:3 ab5:1 c6:4 f6:8',
          'd6:3 b5:1 g5:4 d5:2 g5:2 b5:2 d6:2',
          'g6:4 f6:4 d6:4 b5:4',
        ],
      },
      B: {
        chords: 'Ab Bb Cm Cm Ab Bb G G',
        tune: [
          'c6:8 eb6:8',
          'd6:8 f6:8',
          'eb6:6 d6:2 c6:4 g5:4',
          'c6:12 g5:4',
          'ab5:4 c6:4 eb6:4 ab6:4',
          'f6:6 eb6:2 d6:4 bb5:4',
          'b5:4 d6:4 g6:4 f6:4',
          'd6:4 b5:4 g5:2 g5:2 g5:2 g5:2',
        ],
      },
      C: {
        chords: 'Fm Cm Fm Cm Ab Fm G G',
        tune: [
          'ab5:6 g5:2 f5:4 c5:4',
          'g5:6 f5:2 eb5:4 c5:4',
          'c6:6 ab5:2 f5:4 ab5:4',
          'g5:12 eb5:4',
          'eb5:4 ab5:4 c6:4 eb6:4',
          'f6:6 eb6:2 c6:4 ab5:4',
          'g5:2 b5:2 d6:2 g6:2 d6:2 b5:2 g5:2 d5:2',
          'g5:2 -:2 g5:2 -:2 b5:4 d6:4',
        ],
      },
    },
    order: [
      { part: 'A', arp: 'climb', bass: 'gallop', beat: 'blast' },
      { part: 'A', arp: 'rush', bass: 'gallop', beat: 'run', harmony: true },
      { part: 'B', arp: 'rush', bass: 'drive', beat: 'run', pad: true, harmony: true },
      { part: 'C', arp: 'wave', bass: 'long', beat: 'heavy', pad: true },
      { part: 'B', arp: 'rush', bass: 'gallop', beat: 'blast', pad: true, harmony: true },
    ],
  },

  win: {
    bpm: 150,
    volume: 0.95,
    major: 'c',
    lead: 'brass',
    once: 'title',
    parts: {
      A: { chords: 'C F+G C', tune: ['g5:2 g5:2 g5:2 c6:4 e6:2 g6:4', 'f6:4 c6:4 d6:4 b5:4', 'c6:16'] },
    },
    order: [{ part: 'A', arp: 'climb', bass: 'eighths', beat: 'march', pad: true, harmony: true }],
  },
  lose: {
    bpm: 96,
    volume: 1.05,
    major: 'c',
    lead: 'square',
    once: 'title',
    parts: {
      A: { chords: 'Am F+E Am', tune: ['e5:6 c5:2 a4:4 c5:4', 'f5:4 a4:4 g#4:4 b4:4', 'a4:16'] },
    },
    order: [{ part: 'A', arp: 'wide', bass: 'long', pad: true }],
  },
};
