const D = require('./draw.js');
const { K, path, circle, ellipse, rect, line, g, gs, tube, union, star, cloud, eye, leaf } = D;

const ink = '#333333', blush = '#f8bbd0', bun = '#e0a458', wood = '#d7a86e';
const HEART = 'M0 -20 C0 -60 -60 -70 -70 -20 C-80 30 0 70 0 100 C0 70 80 30 70 -20 C60 -70 0 -60 0 -20 Z';
const heart = (x, y, s, c, r = 0) => gs(x, y, s, r, path(HEART, c));
// a happy face: two shiny eyes, rosy cheeks and an open smile
const face = (x, y, s = 1, tongue = true) => gs(x, y, s, 0,
  eye(-62, -10, 27) + eye(62, -10, 27) + ellipse(-112, 34, 26, 18, blush) + ellipse(112, 34, 26, 18, blush) +
  path('M-46 28 Q0 44 46 28 Q42 88 0 88 Q-42 88 -46 28 Z', K.red) + (tongue ? path('M-26 76 Q0 48 26 76 Q14 88 0 88 Q-14 88 -26 76 Z', K.pink) : ''));
const wink = (x, y, s = 1) => gs(x, y, s, 0,
  eye(-58, -10, 26) + line('M34 -6 Q60 -34 86 -6', { a: { 'stroke-width': 13 } }) + ellipse(-108, 34, 25, 17, blush) + ellipse(108, 34, 25, 17, blush) +
  line('M-42 36 Q0 82 42 36', { a: { 'stroke-width': 13 } }));
const glove = (x, y) => circle(x, y, 34, K.white, { s: 1 });
const shoe = (x, y, flip, c) => gs(x, y, 1, 0, path(flip ? 'M40 -30 V30 H-60 Q-72 -24 -14 -30 Z' : 'M-40 -30 V30 H60 Q72 -24 14 -30 Z', c, { s: 1 }));
const arm = (d, c) => tube(d, 20, c, { s: 1 });
const cherry = (x, y, r = 40) => line(`M${x} ${y - r + 6} Q${x + 10} ${y - r - 50} ${x + 50} ${y - r - 70}`, { a: { 'stroke-width': 12 } }) + circle(x, y, r, K.red, { s: 1 });
const sprinkle = (x, y, r, c) => gs(x, y, 1, r, rect(-24, -11, 48, 22, 11, c));
const note = (x, y, c) => gs(x, y, 1, 0, path('M10 30 V-60 L70 -78 V14 A24 20 0 1 1 48 -4 V-44 L32 -39 V32 A24 20 0 1 1 10 14 Z', c));
const candle = (x, y, c, h = 90) => rect(x - 14, y - h, 28, h, 6, c, { s: 1 }) + path(`M${x} ${y - h - 62} Q${x + 30} ${y - h - 20} ${x} ${y - h - 6} Q${x - 30} ${y - h - 20} ${x} ${y - h - 62} Z`, K.yellow, { s: 1 });

const pictures = [
  {
    id: 'food-icecream', title: 'Ice Cream', bg: '#b3e5fc', body:
      path('M330 560 L500 950 L670 560 Z', wood, { s: 1 }) + line('M388 692 L560 560 M444 822 L645 616 M612 692 L440 560 M556 822 L355 616') +
      cloud(500, 520, 225, 105, K.pink, 11, { s: 1 }) + cloud(500, 390, 195, 120, '#fff3c4', 10, { s: 1 }) + cloud(500, 245, 150, 105, K.lime, 9, { s: 1 }) +
      cherry(500, 125, 44) + face(500, 412, 0.95) +
      sprinkle(420, 235, 30, K.red) + sprinkle(500, 270, -20, K.sky) + sprinkle(580, 225, 60, K.yellow) + sprinkle(500, 205, 5, K.orange) +
      star(150, 220, 60) + star(850, 300, 60) + heart(170, 700, 0.8, K.red, -12) + heart(840, 700, 0.8, K.red, 12),
  },
  {
    id: 'food-pizza', title: 'Super Pizza', bg: '#b3e5fc', body:
      path('M300 330 Q120 620 90 860 Q210 800 300 880 Q500 780 700 880 Q790 800 910 860 Q880 620 700 330 Z', K.red, { s: 1 }) +
      arm('M330 480 Q220 480 170 380', K.yellow) + glove(165, 350) + arm('M670 480 Q780 470 830 330', K.yellow) + glove(835, 300) +
      arm('M455 760 V900', K.yellow) + arm('M545 760 V900', K.yellow) + shoe(440, 915, true, K.blue) + shoe(560, 915, false, K.blue) +
      path('M250 270 L480 830 Q500 860 520 830 L750 270 Z', K.yellow, { s: 1 }) +
      rect(215, 185, 570, 105, 52, bun, { s: 1 }) +
      circle(375, 370, 46, K.red) + circle(615, 385, 46, K.red) + circle(500, 680, 40, K.red) + path('M470 330 Q500 290 530 330 Q560 370 500 372 Q440 370 470 330 Z', K.green) +
      face(500, 495, 0.92),
  },
  {
    id: 'food-donut', title: 'Donut', bg: '#d1c4e9', body:
      circle(500, 500, 380, bun, { s: 1 }) + path(D.scallopD(500, 490, 320, 315, 13, 0.55), K.pink) +
      circle(500, 420, 92, '#d1c4e9') + face(500, 645, 1.15) +
      [[330, 300, 40, K.yellow], [440, 235, -15, K.sky], [570, 235, 30, K.lime], [680, 310, -40, K.red], [740, 430, 80, K.yellow], [262, 430, 100, K.sky], [265, 560, 60, K.lime], [735, 560, 120, K.purple], [350, 420, 20, K.purple], [650, 420, -20, K.orange]].map(a => sprinkle(...a)).join('') +
      star(100, 120, 60) + star(900, 120, 60) + heart(110, 880, 0.7, K.red) + heart(890, 880, 0.7, K.red),
  },
  {
    id: 'food-burger', title: 'Burger', bg: '#b3e5fc', body:
      arm('M240 560 Q110 540 90 410', bun) + glove(90, 380) + arm('M760 560 Q890 540 910 410', bun) + glove(910, 380) +
      arm('M400 820 V910', bun) + arm('M600 820 V910', bun) + shoe(385, 925, true, K.red) + shoe(615, 925, false, K.red) +
      rect(215, 715, 570, 130, 60, bun, { s: 1 }) + rect(200, 635, 600, 95, 46, '#8d6e63', { s: 1 }) +
      path('M210 600 H790 L720 690 L640 610 L540 700 L440 610 L330 690 Z', K.yellow) + rect(225, 560, 550, 60, 30, K.red, { s: 1 }) +
      path('M190 540 Q230 610 290 560 Q350 620 410 562 Q470 620 530 562 Q590 620 650 562 Q720 615 810 540 L790 500 H210 Z', K.lime, { s: 1 }) +
      path('M210 520 Q200 190 500 185 Q800 190 790 520 Q500 560 210 520 Z', bun, { s: 1 }) + face(500, 400, 1.1) +
      [[340, 290, 40], [430, 240, 10], [540, 255, -20], [640, 280, 30]].map(([x, y, r]) => gs(x, y, 1, r, ellipse(0, 0, 22, 14, '#fff3c4'))).join(''),
  },
  {
    id: 'food-fruit', title: 'Dancing Fruit', bg: '#c8e6c9', body:
      arm('M215 560 Q110 520 95 390', K.red) + glove(95, 360) + arm('M430 560 Q500 560 535 480', K.red) +
      arm('M270 760 Q250 850 215 890', K.red) + arm('M360 760 Q390 850 420 890', K.red) + shoe(205, 910, true, K.blue) + shoe(430, 910, false, K.blue) +
      arm('M720 560 Q600 560 535 480', K.yellow) + glove(535, 470) + arm('M840 540 Q920 500 930 390', K.yellow) + glove(930, 360) +
      arm('M700 800 Q680 860 650 890', K.yellow) + arm('M780 800 Q800 860 830 890', K.yellow) + shoe(640, 910, true, K.green) + shoe(840, 910, false, K.green) +
      path('M320 330 Q520 290 510 480 Q490 700 320 820 Q140 700 125 480 Q120 290 320 330 Z', K.red, { s: 1 }) +
      path('M320 380 L255 415 L245 345 L150 340 L240 285 L225 210 L300 260 L320 180 L345 260 L420 210 L400 285 L490 340 L395 345 L385 415 Z', K.green, { s: 1 }) +
      [[200, 470], [440, 470], [230, 640], [410, 640], [320, 740]].map(([x, y]) => ellipse(x, y, 13, 18, K.yellow)).join('') + face(320, 535, 0.82) +
      path('M700 190 Q720 150 770 160 L785 230 Q900 400 860 620 Q830 800 720 830 Q630 830 620 770 Q700 700 690 520 Q680 330 700 190 Z', K.yellow, { s: 1 }) +
      path('M700 190 Q720 150 770 160 L785 230 Q740 250 697 228 Z', wood) + face(775, 480, 0.6) +
      note(520, 160, K.purple) + note(610, 260, K.sky),
  },
  {
    id: 'food-taco', title: 'Taco Band', bg: '#b3e5fc', body:
      arm('M210 620 Q90 600 100 450', K.yellow) + arm('M790 620 Q910 600 900 450', K.yellow) + arm('M400 800 V900', K.yellow) + arm('M600 800 V900', K.yellow) +
      shoe(385, 915, true, K.green) + shoe(615, 915, false, K.green) +
      [[100, K.red], [900, K.sky]].map(([x, c]) => tube(`M${x} 450 V340`, 16, wood) + ellipse(x, 270, 62, 78, c, { s: 1 }) + line(`M${x - 58} 250 Q${x} 285 ${x + 58} 250 M${x - 58} 295 Q${x} 330 ${x + 58} 295`) + glove(x, 440)).join('') +
      path('M190 500 Q230 200 520 180 Q850 200 860 540 Q800 620 700 640 H260 Z', '#e0a458', { s: 1 }) +
      path(D.scallopD(520, 420, 320, 210, 17, 0.6), K.lime, { s: 1 }) +
      circle(330, 330, 52, K.red, { s: 1 }) + circle(500, 250, 52, K.red, { s: 1 }) + circle(680, 310, 52, K.red, { s: 1 }) +
      path('M150 830 Q130 390 500 360 Q870 390 850 830 Q500 860 150 830 Z', K.yellow, { s: 1 }) + face(500, 580, 1.2) +
      circle(250, 740, 20, K.orange) + circle(750, 740, 20, K.orange) + circle(330, 480, 18, K.orange) + circle(670, 480, 18, K.orange) + circle(500, 780, 18, K.orange),
  },
  {
    id: 'food-popcorn', title: 'Popcorn', bg: '#b3e5fc', body:
      [[300, 330, 88], [700, 330, 88], [420, 250, 95], [580, 240, 95], [500, 340, 100], [360, 390, 80], [640, 390, 80]].map(([x, y, r], i) => cloud(x, y, r, r * 0.85, i % 2 ? '#fff3c4' : K.white, 6, { s: 1 })).join('') +
      [[150, 180], [850, 170], [500, 90], [120, 480], [885, 470]].map(([x, y]) => cloud(x, y, 60, 52, '#fff3c4', 6)).join('') +
      path('M215 400 L300 920 H700 L785 400 Z', K.white, { s: 1 }) +
      path('M215 400 L300 920 H380 L329 400 Z', K.red) + path('M443 400 L460 920 H540 L557 400 Z', K.red) + path('M671 400 L620 920 H700 L785 400 Z', K.red) +
      path('M200 400 Q243 460 286 400 Q329 460 371 400 Q414 460 457 400 Q500 460 543 400 Q586 460 629 400 Q671 460 714 400 Q757 460 800 400 L795 370 H205 Z', K.yellow, { s: 1 }) +
      ellipse(500, 660, 185, 125, K.white) + face(500, 645, 1.05),
  },
  {
    id: 'food-cake', title: 'Cake', bg: '#d1c4e9', body:
      candle(400, 250, K.sky) + candle(500, 250, K.pink) + candle(600, 250, K.lime) +
      rect(340, 245, 320, 180, 24, '#fff3c4', { s: 1 }) + path('M340 265 Q340 240 370 240 H630 Q660 240 660 265 V330 Q630 375 600 330 Q570 290 540 340 Q500 395 460 340 Q430 290 400 330 Q370 375 340 330 Z', K.pink, { s: 1 }) +
      rect(240, 420, 520, 230, 24, '#fff3c4', { s: 1 }) + face(500, 545, 1.15) +
      rect(140, 660, 720, 200, 24, '#fff3c4', { s: 1 }) + path('M140 690 Q140 650 180 650 H820 Q860 650 860 690 V740 Q815 800 770 740 Q725 690 680 745 Q635 805 590 745 Q545 690 500 745 Q455 805 410 745 Q365 690 320 745 Q275 805 230 740 Q185 690 140 740 Z', K.sky, { s: 1 }) +
      cherry(200, 625, 32) + cherry(800, 625, 32) +
      ellipse(500, 890, 420, 45, K.purple, { s: 1 }) + star(130, 250, 65) + star(870, 250, 65) + heart(150, 470, 0.6, K.red) + heart(850, 470, 0.6, K.red),
  },
  {
    id: 'food-sushi', title: 'Sushi Friends', bg: '#b2dfdb', body:
      rect(60, 720, 880, 70, 26, wood, { s: 1 }) + rect(170, 785, 90, 80, 10, '#8d6e63', { s: 1 }) + rect(740, 785, 90, 80, 10, '#8d6e63', { s: 1 }) +
      rect(90, 480, 280, 245, 80, K.white, { s: 1 }) + path('M70 500 Q80 360 230 350 Q390 360 392 500 Q350 550 300 505 Q230 560 165 505 Q110 550 70 500 Z', K.orange, { s: 1 }) +
      line('M150 440 L190 375 M225 450 L265 372 M300 450 L335 395') + face(230, 610, 0.72) +
      circle(500, 570, 155, K.green, { s: 1 }) + circle(500, 570, 122, K.white) + face(500, 560, 0.72) +
      rect(630, 480, 280, 245, 80, K.white, { s: 1 }) + rect(610, 385, 320, 130, 40, K.yellow, { s: 1 }) + path('M735 378 H805 V600 H735 Z', K.green) + eye(700, 580, 19) + eye(840, 580, 19) + line('M738 640 Q770 675 802 640', { a: { 'stroke-width': 11 } }) + ellipse(676, 625, 18, 13, blush) + ellipse(864, 625, 18, 13, blush) +
      tube('M250 200 L760 120', 20, K.red) + tube('M250 260 L760 215', 20, K.red) + heart(130, 210, 0.75, K.pink) + heart(880, 260, 0.75, K.pink),
  },
  {
    id: 'food-fries', title: 'Fries and Ketchup', bg: '#c8e6c9', body:
      arm('M150 640 Q60 610 70 490', K.red) + glove(70, 460) + arm('M520 650 Q570 660 610 640', K.red) + arm('M885 640 Q950 610 940 490', K.red) + glove(940, 460) +
      arm('M260 870 V910', K.red) + arm('M410 870 V910', K.red) + shoe(245, 930, true, K.blue) + shoe(425, 930, false, K.blue) +
      [[170, 260, -8], [240, 190, -4], [310, 230, 0], [380, 170, 3], [450, 240, 7]].map(([x, y, r]) => gs(x + 30, y, 1, r, rect(-32, 0, 64, 360, 10, K.yellow, { s: 1 }))).join('') +
      path('M130 460 Q335 590 540 460 L500 890 H170 Z', K.red, { s: 1 }) + ellipse(335, 705, 145, 120, K.white) + face(335, 690, 0.88) +
      path('M700 360 H820 L800 230 Q760 190 720 230 Z', K.white, { s: 1 }) + rect(665, 350, 190, 60, 24, K.white, { s: 1 }) +
      path('M660 405 H860 Q905 440 905 520 V880 Q905 920 865 920 H655 Q615 920 615 880 V520 Q615 440 660 405 Z', K.orange, { s: 1 }) +
      heart(760, 480, 0.55, K.red) + wink(760, 680, 0.88) + glove(588, 645),
  },
  {
    id: 'food-pineapple', title: 'Cool Pineapple', bg: '#b3e5fc', body:
      circle(850, 150, 90, K.yellow) + path('M-20 850 Q250 790 500 840 Q760 890 1020 820 L1020 1020 L-20 1020 Z', '#ffe0b2') +
      arm('M290 620 Q170 600 150 480', K.yellow) + glove(150, 450) + arm('M710 620 Q830 640 850 740', K.yellow) + arm('M430 850 V910', K.yellow) + arm('M570 850 V910', K.yellow) + shoe(415, 925, true, K.red) + shoe(585, 925, false, K.red) +
      path('M500 340 L400 330 L300 200 L420 235 L390 90 L475 190 L500 40 L530 190 L615 90 L585 235 L705 200 L605 330 Z', K.green, { s: 1 }) +
      ellipse(500, 590, 235, 285, K.yellow, { s: 1 }) + line('M330 395 L690 770 M285 510 L590 860 M430 320 L730 640 M670 395 L310 770 M715 510 L410 860 M570 320 L270 640') +
      ellipse(500, 640, 165, 105, '#fff3c4') + path('M300 490 H700 Q700 600 610 600 Q530 600 515 530 H485 Q470 600 390 600 Q300 600 300 490 Z', K.purple) +
      path('M440 655 Q500 675 560 655 Q550 720 500 720 Q450 720 440 655 Z', K.red) +
      path('M800 740 L820 880 H900 L920 740 Z', K.pink) + tube('M870 740 L900 640', 12, K.white) + glove(835, 775),
  },
  {
    id: 'food-veggies', title: 'Veggie Band', bg: '#ffe0b2', body:
      arm('M130 640 Q70 650 60 560', K.orange) + arm('M290 620 Q340 600 330 520', K.orange) + arm('M180 850 V910', K.orange) + arm('M240 850 V910', K.orange) + shoe(165, 925, true, K.purple) + shoe(258, 925, false, K.purple) +
      path('M210 330 Q130 260 110 150 Q170 170 195 230 Q190 130 215 70 Q245 130 235 230 Q265 170 320 150 Q300 260 210 330 Z', K.green, { s: 1 }) +
      path('M90 400 Q100 310 210 310 Q320 310 330 400 Q320 650 210 880 Q100 650 90 400 Z', K.orange, { s: 1 }) + face(210, 450, 0.68) + line('M130 610 H175 M285 660 H245 M165 730 H200') +
      rect(445, 560, 130, 320, 40, K.lime, { s: 1 }) + shoe(470, 925, true, K.red) + shoe(560, 925, false, K.red) +
      union([['circle', 420, 400, 85], ['circle', 600, 400, 85], ['circle', 510, 330, 110], ['circle', 460, 480, 75], ['circle', 560, 480, 75]], K.green, { s: 1 }) + gs(510, 700, 0.5, 0, eye(-50, -10, 34) + eye(50, -10, 34) + line('M-42 46 Q0 92 42 46', { a: { 'stroke-width': 18 } })) +
      arm('M690 860 V910', K.red) + arm('M850 860 V910', K.red) + shoe(675, 925, true, K.green) + shoe(868, 925, false, K.green) +
      ellipse(775, 560, 170, 165, K.red, { s: 1 }) + path('M775 440 L700 460 L720 405 L650 375 L735 365 L775 300 L815 365 L900 375 L830 405 L850 460 Z', K.green, { s: 1 }) + face(775, 540, 0.8) +
      path('M640 730 H910 V860 H640 Z', K.sky, { s: 1 }) + ellipse(775, 730, 135, 34, K.white, { s: 1 }) + line('M640 740 L707 860 L775 762 L843 860 L910 740') +
      tube('M930 560 L850 700', 12, wood) + circle(935, 550, 26, wood) + path('M300 520 L450 440 V610 Z', K.yellow) + glove(318, 525) + note(600, 150, K.sky) + note(780, 160, K.purple),
  },
];
module.exports = { id: 'food', title: 'Yummy Friends', icon: '🍦', pictures };
