import animals from './animals.js';
import ocean from './ocean.js';
import vehicles from './vehicles.js';
import space from './space.js';
import fantasy from './fantasy.js';
import halloween from './halloween.js';
import friends from './gemini.js';
import thanksgiving from './thanksgiving.js';
import christmas from './christmas.js';
import winter from './winter.js';
import creatures from './creatures.js';
import valentine from './valentine.js';
import sports from './sports.js';
import dinos from './dinos.js';
import food from './food.js';

const blank = {
  id: 'draw', title: 'Draw', icon: '✏️',
  pictures: [1, 2, 3, 4].map(n => ({
    id: `draw-${n}`, title: `Paper ${n}`,
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000"></svg>',
  })),
};

// Order shown on the home screen (packs in season jump to the front).
export default [creatures, dinos, sports, food, valentine, friends, animals, ocean, fantasy, vehicles, space, winter, christmas, thanksgiving, halloween, blank];
