/**
 * Famous Ahmedabad places shown in the 3D city. Positions are on the same illustrative board as
 * the zones (x east, z south, river near x = 0.8): roughly where each place lies relative to the
 * Sabarmati and the old city, not map coordinates.
 */

export type LandmarkId = 'old-city' | 'manek-chowk' | 'patang-hotel' | 'atal-bridge' | 'kankaria-lake';

export type Landmark = {
  id: LandmarkId;
  name: string;
  emoji: string;
  kicker: string;
  summary: string;
  highlights: string[];
  /** Street food to try (Manek Chowk). */
  foods?: { emoji: string; name: string }[];
  /** Board position of the label and camera target. */
  position: [number, number];
  /** Height of the label above the ground (board units). */
  labelY: number;
};

export const LANDMARKS: Landmark[] = [
  {
    id: 'old-city',
    name: 'Old City',
    emoji: '🏛️',
    kicker: 'Walled city · Heritage',
    summary:
      'The historic walled city on the east bank of the Sabarmati. Ahmedabad was named India’s first UNESCO World Heritage City in 2017.',
    highlights: [
      'Pols: close-knit lanes of carved wooden houses',
      'Teen Darwaza and Bhadra Fort',
      'Jama Masjid, built in 1424',
      'Rooftops full of kites at Uttarayan in January',
    ],
    position: [2.12, -1.0],
    labelY: 0.55,
  },
  {
    id: 'manek-chowk',
    name: 'Manek Chowk',
    emoji: '🍛',
    kicker: 'Old City · Night food market',
    summary:
      'A square in the old city that changes through the day: a vegetable market in the morning, jewellers by day, and one of the city’s best-loved street-food markets at night.',
    highlights: ['Comes alive after the shops close at night', 'Best enjoyed with family and friends', 'Short walk from Teen Darwaza'],
    foods: [
      { emoji: '🍛', name: 'Pav bhaji' },
      { emoji: '🥪', name: 'Grilled sandwich' },
      { emoji: '🍫', name: 'Chocolate sandwich' },
      { emoji: '🍦', name: 'Kulfi' },
      { emoji: '🥟', name: 'Ghughra' },
      { emoji: '🧆', name: 'Bhajiya' },
      { emoji: '🍧', name: 'Gola' },
      { emoji: '🫓', name: 'Dosa' },
    ],
    position: [2.18, 0.5],
    labelY: 0.5,
  },
  {
    id: 'patang-hotel',
    name: 'Patang Hotel',
    emoji: '🪁',
    kicker: 'Ashram Road · Landmark',
    summary:
      'The kite-named tower on Ashram Road near Nehru Bridge, known for its revolving restaurant with views across the Sabarmati.',
    highlights: ['Revolving restaurant at the top', 'Views over the riverfront', 'On Ashram Road, close to the river'],
    position: [-0.17, 0.95],
    labelY: 1.25,
  },
  {
    id: 'atal-bridge',
    name: 'Atal Bridge',
    emoji: '🌉',
    kicker: 'Sabarmati Riverfront',
    summary:
      'A pedestrian bridge over the Sabarmati Riverfront, opened in 2022, with a colourful steel roof inspired by kites.',
    highlights: ['Walk across the river, no traffic', 'Lovely at sunset and when lit up at night', 'Links the riverfront promenades on both banks'],
    position: [1.07, 1.15],
    labelY: 0.42,
  },
  {
    id: 'kankaria-lake',
    name: 'Kankaria Lake',
    emoji: '🌊',
    kicker: 'Lakefront · Family outings',
    summary:
      'A 15th-century lake with a promenade all the way round, Nagina Wadi garden on its island, a toy train, the zoo, and the Kankaria Carnival every December.',
    highlights: ['Nagina Wadi island garden', 'Toy train around the lake', 'Kankaria Carnival in the last week of December'],
    position: [3.55, 5.5],
    labelY: 0.5,
  },
];

export function landmarkById(id: LandmarkId | null | undefined): Landmark | null {
  return LANDMARKS.find((l) => l.id === id) ?? null;
}
