import { Color, Vector3 } from 'three'
import { Flight, SKY, type Beat, type Key, type Mission, type Pad, type Vehicle } from '../flight'
import { CATCH, LANDING, padAriane, padFalcon, padSaturn, padShuttle, padStarship, padVostok } from '../pads'
import { ariane5, saturn5, shuttle, vostok } from './classic'
import { falcon9, falconHeavy, starship } from './spacex'

export interface Info {
  id: string
  title: string
  year: string
  height: string
  blurb: string
  vehicle: () => Vehicle
  pad: () => Pad
  mission: Mission
  sky?: { top: number; horizon: number }
}

const key = (s: number, T: number, km: number, v: number): Key => ({ s, T, km, v })
const all = (names: string[], power: number, s: number): Beat => ({ s, do: (f) => names.forEach((n) => f.burn(n, power)) })
/** Bekende momenten die elke raket heeft. */
const space = (s: number): Beat => ({ s, text: '100 kilometer. Hier begint de ruimte.' })

// Tijden, hoogtes en snelheden zijn afgerond uit de vluchtgegevens; zie README.md.
export const ROCKETS: Info[] = [
  {
    id: 'starship', title: 'Starship', year: '2023 tot nu', height: '124 m', vehicle: starship, pad: padStarship,
    blurb: 'De grootste raket ooit. De toren vangt de booster met twee armen uit de lucht.',
    sky: { top: 0x86a9c4, horizon: 0xe9e2d2 },
    mission: {
      count: 'count-en', ignite: -2.6, lift: 0,
      keys: [key(0, 0, 0, 0), key(3, 3, 0.03, 70), key(6, 6, 0.12, 150), key(10, 10, 0.35, 280), key(16, 24, 2, 700), key(24, 45, 7, 1300), key(31, 62, 13, 1800), key(39, 142, 64, 5500), key(47, 200, 98, 6500), key(58, 320, 138, 11500), key(70, 500, 152, 26200), key(76, 540, 160, 26700)],
      beats: [
        { s: -2.6, text: '33 motoren aan.', do: (f) => f.burn('booster', 1, 0) },
        { s: 0, say: 'liftoff', text: 'Los! Meer dan twee keer zo krachtig als de Saturn V.' },
        { s: 11, say: 'tower' },
        { s: 24, say: 'maxq', text: 'Max Q. De luchtdruk op de romp is nu het grootst.' },
        { s: 37.6, text: 'Het schip start zijn motoren terwijl de booster er nog aan zit.', do: (f) => { f.burn('booster', 0); f.burn('ship', 1) } },
        { s: 39, say: 'sep', do: (f) => { f.land('booster', [0, 20 + CATCH, 0], 37, [[0.1, 0.3, 0.8], [0.82, 1, 0.75]], { plume: 1, dust: false, onDown: () => { f.onSound('caught', 1); f.onText('Gevangen! De booster hangt weer aan zijn eigen toren.') } }); f.onSound('clunk', 0.7) } },
        space(48),
        { s: 63, text: 'Let op de toren. De booster komt terug.' },
        { s: 69, say: 'boom' },
        { s: 80, say: 'orbit', do: (f) => f.burn('ship', 0) },
      ],
      end: 84, done: 'In een baan om de aarde. De booster staat klaar voor de volgende vlucht.',
    },
  },
  {
    id: 'falcon9', title: 'Falcon 9', year: '2010 tot nu', height: '65 m met Dragon', vehicle: falcon9, pad: () => padFalcon(false),
    blurb: 'Brengt astronauten naar het ruimtestation. De eerste trap landt daarna gewoon weer op zijn poten.',
    mission: {
      count: 'count-en', ignite: -3, lift: 0,
      keys: [key(0, 0, 0, 0), key(3, 3, 0.02, 45), key(6, 6, 0.08, 100), key(10, 10, 0.25, 190), key(15, 22, 1.4, 480), key(23, 58, 11, 1450), key(33, 154, 76, 5900), key(40, 195, 103, 6700), key(52, 330, 172, 12500), key(66, 528, 200, 27000), key(72, 560, 201, 27100)],
      beats: [
        { s: -3, text: 'Negen Merlin-motoren aan.', do: (f) => f.burn('s1', 1, 0) },
        { s: 0, say: 'liftoff', text: 'Los! Met een capsule voor vier astronauten aan boord.' },
        { s: 11, say: 'tower' },
        { s: 23, say: 'maxq', text: 'Max Q. De luchtdruk op de romp is nu het grootst.' },
        { s: 32, say: 'meco', do: (f) => f.burn('s1', 0) },
        { s: 34, say: 'sep', text: 'De eerste trap laat los en keert om.', do: (f) => { f.land('s1', LANDING.one, 38, [[0.1, 0.28, 0.8], [0.46, 0.56, 0.7], [0.82, 1, 0.8]], { plume: 1, onDown: () => { f.onSound('landed', 1); f.onText('Geland. Deze trap kan nog tientallen keren vliegen.') } }); f.onSound('clunk', 0.7) } },
        { s: 35.4, do: (f) => f.burn('s2', 1) },
        space(41),
        { s: 58, text: 'Kijk naar het landingsplatform. De eerste trap komt terug.' },
        { s: 65, say: 'boom' },
        { s: 76, say: 'orbit', do: (f) => f.burn('s2', 0) },
        { s: 81, say: 'clunk', volume: 0.6, do: (f) => f.drop('s2', [0, -3.4, 0], [0.05, 0, 0.12], 16) },
      ],
      end: 82, done: 'Dragon vliegt nu op eigen kracht naar het ruimtestation.',
    },
  },
  {
    id: 'falconheavy', title: 'Falcon Heavy', year: '2018 tot nu', height: '70 m', vehicle: falconHeavy, pad: () => padFalcon(true),
    blurb: 'Drie Falcons naast elkaar. Bij de eerste vlucht ging er een rode sportauto mee de ruimte in.',
    mission: {
      count: 'count-en', ignite: -3, lift: 0,
      keys: [key(0, 0, 0, 0), key(3, 3, 0.025, 55), key(6, 6, 0.1, 120), key(10, 10, 0.3, 230), key(15, 24, 1.9, 600), key(23, 66, 13, 1600), key(33, 152, 61, 6800), key(41, 187, 91, 9500), key(49, 229, 117, 10300), key(62, 440, 172, 21000), key(72, 511, 183, 27000), key(78, 540, 184, 27100)],
      beats: [
        { s: -3, text: '27 motoren aan.', do: (f) => { for (const n of ['core', 'left', 'right']) f.burn(n, 1, 0) } },
        { s: 0, say: 'liftoff', text: 'Los! Zoveel stuwkracht als achttien jumbojets.' },
        { s: 11, say: 'tower' },
        { s: 23, say: 'maxq', text: 'Max Q. De luchtdruk op de romp is nu het grootst.' },
        { s: 32, do: (f) => { f.burn('left', 0); f.burn('right', 0) } },
        { s: 34, say: 'boosters', text: 'De zijraketten laten los en vliegen samen terug.', do: (f) => {
          const burns: [number, number, number][] = [[0.1, 0.28, 0.8], [0.46, 0.56, 0.7], [0.82, 1, 0.8]]
          f.land('right', [LANDING.one[0] - 4.1, LANDING.one[1], LANDING.one[2]], 38, burns, { plume: 1 })
          f.land('left', [LANDING.two[0] + 4.1, LANDING.two[1], LANDING.two[2]], 38.7, burns, { plume: 1, onDown: () => { f.onSound('both', 1); f.onText('Twee landingen tegelijk.') } })
          f.onSound('clunk', 0.7)
        } },
        { s: 41, say: 'meco', do: (f) => f.burn('core', 0) },
        { s: 42.6, text: 'De middelste trap valt weg.', do: (f) => f.drop('core', [0.6, -6, 0], [0.03, 0, 0.12], 13) },
        { s: 43.8, do: (f) => f.burn('s2', 1) },
        space(45.6),
        { s: 51, say: 'fairing', text: 'De neus gaat open. Daar zit Starman in zijn auto.', do: (f) => { f.drop('fa', [0, 1, 5], [0.5, 0, 0], 11); f.drop('fb', [0, 1, -5], [-0.5, 0, 0], 11) } },
        { s: 59, text: 'Kijk naar de twee landingsplatforms.' },
        { s: 65, say: 'boom' }, { s: 65.8, say: 'boom', volume: 0.8 },
        { s: 82, say: 'orbit', do: (f) => f.burn('s2', 0) },
      ],
      end: 86, done: 'De auto draait echt nog steeds om de zon, tot voorbij de baan van Mars.',
    },
  },
  {
    id: 'saturn5', title: 'Saturn V', year: '1967 tot 1973', height: '111 m', vehicle: saturn5, pad: padSaturn,
    blurb: 'De maanraket. Op 16 juli 1969 vertrok Apollo 11 hiermee naar de maan.',
    mission: {
      count: 'count-en', ignite: -8.9, lift: 0,
      keys: [key(0, 0, 0, 0), key(3, 3, 0.012, 30), key(6, 6, 0.045, 65), key(10, 10, 0.13, 125), key(14, 16, 0.36, 230), key(20, 40, 3, 800), key(27, 66, 8, 1500), key(32, 83, 13.6, 1815), key(38, 135, 44, 5840), key(42, 162, 67, 8630), key(50, 198, 92, 9100), key(56, 240, 112, 9800), key(67, 460, 180, 19100), key(72, 549, 187, 23450), key(83, 699, 191, 28050), key(88, 720, 191, 28050)],
      beats: [
        { s: -8.9, text: 'Vijf F-1-motoren aan. De raket wordt nog vastgehouden.', do: (f) => f.burn('s1', 1) },
        { s: 0, say: 'liftoff', text: 'Los! Bijna 3000 ton komt langzaam van de grond.' },
        { s: 12, say: 'tower' },
        { s: 32, say: 'maxq', text: 'Max Q. De luchtdruk op de romp is nu het grootst.' },
        { s: 41, say: 'meco', do: (f) => f.burn('s1', 0) },
        { s: 42.6, say: 'sep', text: 'De eerste trap is leeg na 2 minuten en 42 seconden.', do: (f) => { f.drop('s1', [0, -7, 0], [0.02, 0, 0.09], 14); f.onSound('clunk', 0.8) } },
        { s: 44, do: (f) => f.burn('s2', 1) },
        { s: 48.5, text: 'De tussenring valt weg.', do: (f) => f.drop('ring', [0, -8, 0], [0, 0.1, 0.05], 10) },
        { s: 51, text: 'De ontsnappingstoren is niet meer nodig.', do: (f) => { f.burn('les', 1); f.drop('les', [2.4, 13, 0], [0.1, 0, -0.5], 8) } },
        space(53.5),
        { s: 71, do: (f) => f.burn('s2', 0) },
        { s: 72.4, say: 'clunk', text: 'De tweede trap valt weg. De derde maakt het af.', do: (f) => f.drop('s2', [0, -6, 0], [0.03, 0, 0.1], 13) },
        { s: 74, do: (f) => f.burn('s3', 1) },
        { s: 87, say: 'orbit', do: (f) => f.burn('s3', 0) },
      ],
      end: 91, done: 'In een parkeerbaan. Na anderhalf rondje ging Apollo 11 door naar de maan.',
    },
  },
  {
    id: 'shuttle', title: 'Space Shuttle', year: '1981 tot 2011', height: '56 m', vehicle: shuttle, pad: padShuttle,
    blurb: 'Een ruimtevliegtuig dat 135 keer vertrok, onder andere met de Hubble-telescoop.',
    mission: {
      count: 'count-en', ignite: -6.6, lift: 0, roll: [8, 17, 90],
      keys: [key(0, 0, 0, 0), key(3, 3, 0.05, 90), key(6, 6, 0.16, 180), key(10, 11, 0.5, 340), key(15, 22, 2, 720), key(23, 55, 10, 1500), key(35, 126, 47, 4830), key(46, 240, 100, 8500), key(58, 380, 111, 15500), key(72, 510, 113, 28000), key(78, 538, 116, 28100)],
      beats: [
        { s: -6.6, text: 'Drie hoofdmotoren aan. Als er iets mis is, kan het nu nog stoppen.', do: (f) => f.burn('orbiter', 1) },
        { s: -0.1, do: (f) => { f.burn('left', 1); f.burn('right', 1) } },
        { s: 0, say: 'liftoff', text: 'Los! Vaste-brandstofraketten kun je niet meer uitzetten.' },
        { s: 8, say: 'tower', text: 'De Shuttle rolt om en vliegt op zijn rug verder.' },
        { s: 24, say: 'throttle' },
        { s: 33.6, do: (f) => { f.burn('left', 0); f.burn('right', 0) } },
        { s: 35, say: 'boosters', text: 'De boosters laten los en vallen aan parachutes in zee.', do: (f) => { f.drop('left', [-6, -4, 0], [0, 0, 0.32], 13); f.drop('right', [6, -4, 0], [0, 0, -0.32], 13); f.onSound('clunk', 0.8) } },
        space(46.5),
        { s: 71, say: 'meco', do: (f) => f.burn('orbiter', 0) },
        { s: 74.5, say: 'clunk', text: 'De lege oranje tank valt weg en verbrandt in de dampkring.', do: (f) => f.drop('tank', [0, -1.6, -4], [0.12, 0, 0.03], 15) },
        { s: 82, say: 'orbit' },
      ],
      end: 86, done: 'De Shuttle is in de ruimte. Landen doet hij straks als een vliegtuig.',
    },
  },
  {
    id: 'ariane5', title: 'Ariane 5', year: '1996 tot 2023', height: '53 m', vehicle: ariane5, pad: padAriane,
    blurb: 'De Europese krachtpatser. Bracht op eerste kerstdag 2021 de James Webb-telescoop weg.',
    mission: {
      count: 'count-fr', ignite: 0, lift: 7,
      keys: [key(7, 7, 0, 0), key(9, 9, 0.02, 80), key(12, 12, 0.13, 190), key(16, 18, 0.5, 400), key(22, 36, 3.6, 1000), key(28, 58, 11, 1800), key(39, 142, 68, 7200), key(47, 182, 100, 7900), key(53, 206, 118, 8300), key(66, 527, 210, 24500), key(78, 1100, 600, 33000), key(86, 1500, 1200, 34500)],
      beats: [
        { s: 0, text: 'Eerst de hoofdmotor. Zeven seconden om te kijken of alles klopt.', do: (f) => f.burn('core', 1) },
        { s: 7, say: 'decollage', text: 'Los! De twee boosters doen negentig procent van het werk.', do: (f) => { f.burn('left', 1); f.burn('right', 1) } },
        { s: 28, text: 'Max Q. De luchtdruk op de romp is nu het grootst.' },
        { s: 38, do: (f) => { f.burn('left', 0); f.burn('right', 0) } },
        { s: 39.2, say: 'clunk', text: 'De boosters vallen weg.', do: (f) => { f.drop('left', [-6, -4, 0], [0, 0, 0.32], 13); f.drop('right', [6, -4, 0], [0, 0, -0.32], 13) } },
        space(47),
        { s: 53, say: 'clunk', text: 'De neus gaat eraf. Daar is de Webb-telescoop, helemaal opgevouwen.', do: (f) => f.drop('fairing', [0, 6, -4], [0.35, 0, 0], 11) },
        { s: 65, do: (f) => f.burn('core', 0) },
        { s: 66.5, say: 'clunk', text: 'De hoofdtrap valt weg.', do: (f) => f.drop('core', [0, -6, 0], [0.03, 0, 0.1], 13) },
        { s: 68, do: (f) => f.burn('upper', 1) },
        { s: 86, do: (f) => f.burn('upper', 0) },
      ],
      end: 89, done: 'Webb is onderweg naar zijn plek op 1,5 miljoen kilometer van de aarde.',
    },
  },
  {
    id: 'vostok', title: 'Vostok', year: '1960 tot 1964', height: '38 m', vehicle: vostok, pad: padVostok,
    blurb: 'Joeri Gagarin werd hiermee op 12 april 1961 de eerste mens in de ruimte.',
    sky: { top: 0x8db0cc, horizon: 0xefe6d2 },
    mission: {
      count: 'count-ru', ignite: -5, lift: 0,
      keys: [key(0, 0, 0, 0), key(3, 3, 0.025, 55), key(6, 6, 0.1, 120), key(10, 10, 0.3, 230), key(15, 24, 1.9, 620), key(23, 62, 11, 1700), key(33, 119, 48, 6300), key(42, 156, 82, 8000), key(48, 190, 104, 9600), key(58, 300, 160, 17500), key(74, 676, 181, 28260), key(80, 700, 182, 28260)],
      beats: [
        { s: -5, text: 'Twintig straalpijpen aan.', do: (f) => { for (const n of ['b0', 'b1', 'b2', 'b3', 'core']) f.burn(n, 1) } },
        { s: 0.4, say: 'kosmos', text: '‘Pojechali!’ riep Gagarin: daar gaan we!' },
        { s: 23, text: 'Max Q. De luchtdruk op de romp is nu het grootst.' },
        all(['b0', 'b1', 'b2', 'b3'], 0, 32),
        { s: 33.2, say: 'clunk', text: 'Het kruis van Koroljov: vier zijblokken vallen tegelijk weg.', do: (f) => {
          for (const n of ['b0', 'b1', 'b2', 'b3']) {
            const [x, z] = f.part(n).userData.dir as [number, number]
            f.drop(n, [x * 6, -3.5, z * 6], [z * 0.75, 0, -x * 0.75], 13)
          }
        } },
        { s: 42, text: 'De kap gaat eraf. Gagarin ziet voor het eerst de aarde.', do: (f) => { f.drop('shroud', [2, 9, 3], [0.6, 0, -0.4], 9); f.onSound('clunk', 0.6) } },
        space(48),
        all(['core'], 0, 57),
        { s: 58, say: 'clunk', text: 'De middelste trap valt weg.', do: (f) => { f.drop('core', [0, -6, 0], [0.03, 0, 0.1], 13); f.burn('ship', 1) } },
        all(['ship'], 0, 76),
      ],
      end: 79, done: 'In een baan om de aarde. Gagarin was na 108 minuten weer terug.',
    },
  },
]

export const SUN = new Vector3(0.55, 0.85, 0.6)
const made = new Map<string, Flight>()
export function flight(id: string) {
  let f = made.get(id)
  if (!f) {
    const r = ROCKETS.find((q) => q.id === id) ?? ROCKETS[0]
    f = new Flight(r.vehicle(), r.pad(), r.mission, SUN)
    made.set(r.id, f)
  }
  return f
}
export const skyOf = (id: string) => {
  const s = ROCKETS.find((q) => q.id === id)?.sky
  return s ? { top: new Color(s.top), horizon: new Color(s.horizon), ground: SKY.ground } : SKY
}
