// Per-picture data for the game modes, keyed by picture id:
//   bg:     color for a white background when the app colors the picture in itself (scratch, puzzle, find)
//   colors: [[x, y, '#hex'], ...]  one point inside each region to color (art units, 0-1000)
//   dots:   [[x, y], ...]          connect-the-dots path around the main subject, clockwise
import animals from './animals.js';
import ocean from './ocean.js';
import vehicles from './vehicles.js';
import space from './space.js';
import fantasy from './fantasy.js';
import halloween from './halloween.js';
import thanksgiving from './thanksgiving.js';
import christmas from './christmas.js';
import winter from './winter.js';
import creatures from './creatures.js';
import valentine from './valentine.js';
import sports from './sports.js';
import dinos from './dinos.js';
import food from './food.js';
import friends from './gemini.js';

export default Object.assign({}, animals, ocean, vehicles, space, fantasy, halloween, thanksgiving, christmas, winter, creatures, valentine, sports, dinos, food, friends);
