/**
 * Famous Ahmedabad places shown in the 3D city. Positions are on the same illustrative board as
 * the zones (x east, z south, river near x = 0.8): roughly where each place lies relative to the
 * Sabarmati and the old city, not map coordinates.
 */

export type LandmarkId =
  | 'old-city'
  | 'manek-chowk'
  | 'patang-hotel'
  | 'atal-bridge'
  | 'kankaria-lake'
  | 'motera-stadium'
  | 'sindhu-bhavan-road'
  | 'towers-prahlad-nagar'
  | 'towers-science-city-road'
  | 'towers-vaishnodevi-circle';

export type Landmark = {
  id: LandmarkId;
  name: string;
  emoji: string;
  kicker: string;
  summary: string;
  highlights: string[];
  /** Street food to try (Manek Chowk). */
  foods?: { emoji: string; name: string }[];
  /** Well-known cafés (Sindhu Bhavan Road), from public listings. */
  cafes?: { name: string }[];
  /** Board position of the label and camera target. */
  position: [number, number];
  /** Height of the label above the ground (board units). */
  labelY: number;
  /**
   * Close-up used when the place has its animated characters: camera distance and target height
   * (board units), how flat the view is (horizontal share of the view direction; larger is
   * lower, more side-on), and how close the visitor may zoom.
   */
  vantage?: { distance: number; height: number; tilt: number; minDistance: number };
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
      { emoji: '🫓', name: 'Gotala dosa' },
      { emoji: '🥪', name: 'Ghughra sandwich' },
      { emoji: '🍛', name: 'Pav bhaji' },
      { emoji: '🥪', name: 'Grilled sandwich' },
      { emoji: '🍫', name: 'Chocolate sandwich' },
      { emoji: '🍦', name: 'Kulfi' },
      { emoji: '🥟', name: 'Ghughra' },
      { emoji: '🧆', name: 'Bhajiya' },
      { emoji: '🍧', name: 'Gola' },
    ],
    position: [2.18, 0.5],
    labelY: 0.5,
    vantage: { distance: 1.05, height: 0.03, tilt: 1.25, minDistance: 0.28 },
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
  {
    id: 'motera-stadium',
    name: 'Narendra Modi Stadium',
    emoji: '🏏',
    kicker: 'Motera · Cricket',
    summary:
      'The stadium at Motera, known for years as Motera Stadium and renamed in 2021. With room for about 1,32,000 people it is the largest cricket stadium in the world.',
    highlights: ['Largest cricket stadium in the world', 'About 1,32,000 capacity', 'In Motera, on the east side of the Sabarmati'],
    position: [3.7, -8.7],
    labelY: 0.55,
    vantage: { distance: 1.7, height: 0.02, tilt: 1.0, minDistance: 0.35 },
  },
  {
    id: 'sindhu-bhavan-road',
    name: 'Sindhu Bhavan Road',
    emoji: '☕',
    kicker: 'Bodakdev · Cafés & dining',
    summary: 'A wide road in Bodakdev lined with cafés and restaurants, one of the city’s favourite places to meet friends in the evening.',
    highlights: ['Cafés and restaurants all along the road', 'Busy and lit up in the evenings', 'In Bodakdev, west Ahmedabad'],
    cafes: [{ name: 'Starbucks' }, { name: 'Tea Post' }, { name: 'Coffee By Di Bella' }, { name: 'Grace Coffee Co.' }, { name: 'Coffee Carnival' }, { name: 'Mocha' }],
    position: [-6.2, -1.4],
    labelY: 0.35,
  },
  {
    id: 'towers-prahlad-nagar',
    name: 'Prahlad Nagar towers',
    emoji: '🏙️',
    kicker: 'Prahlad Nagar · Skyline',
    summary: 'The tall office and residential towers around Prahlad Nagar and Satellite, one of the city’s best-known business districts.',
    highlights: ['Corporate offices along the 100 Feet Road', 'Homes, offices and shopping close together', 'Next to Satellite and SG Highway'],
    position: [-3.5, 5.2],
    labelY: 1.1,
  },
  {
    id: 'towers-science-city-road',
    name: 'Science City Road towers',
    emoji: '🏢',
    kicker: 'Sola · Skyline',
    summary: 'The new office and residential towers along Science City Road in Sola, which links SG Highway to Science City.',
    highlights: ['Modern office towers', 'On the road to Science City', 'Quick access to SG Highway'],
    position: [-7.2, -5.5],
    labelY: 1.1,
  },
  {
    id: 'towers-vaishnodevi-circle',
    name: 'Vaishnodevi Circle towers',
    emoji: '🏗️',
    kicker: 'SG Highway · Skyline',
    summary: 'The towers and townships growing around Vaishnodevi Circle, where SG Highway heads north towards Gandhinagar.',
    highlights: ['Large planned townships', 'On SG Highway towards Gandhinagar', 'Close to the Sardar Patel Ring Road'],
    position: [-3.3, -8.9],
    labelY: 1.1,
  },
];

export function landmarkById(id: LandmarkId | null | undefined): Landmark | null {
  return LANDMARKS.find((l) => l.id === id) ?? null;
}
