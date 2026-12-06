(function initSprites(global) {
/**
 * 手工像素风角色 SVG 渲染器（shape-rendering="crispEdges"）
 * 还原视频中的「男生像素小人」与「女生像素小人」端蛋糕造型
 */

const PALETTE = {
  '.': null,
  'K': '#1b1110', // 像素黑描边
  'S': '#ffe0bd', // 皮肤亮色
  's': '#f4c69a', // 皮肤阴影
  'B': '#ff8fab', // 粉色腮红
  'W': '#ffffff', // 纯白（高光/白裙/鞋/蛋糕奶油）
  'w': '#e7ebf5', // 白色浅影
  // 女生金色卷发与配饰
  'Y': '#ffd24c', // 金发主色
  'y': '#ffe687', // 金发高光条纹
  'O': '#e09b28', // 金发深色阴影
  'G': '#4ade80', // 头顶小绿芽
  'g': '#16a34a', // 小绿芽深色
  'P': '#ff3e8a', // 多巴胺玫红（花芯/彩糖）
  'A': '#f97316', // 橙色小方块挂件/小包
  'a': '#fbbf24', // 橙色小包高光
  // 男生黑发与穿搭
  'H': '#28232c', // 黑发主色
  'h': '#433b4a', // 黑发高光
  'T': '#2f2b36', // 深灰T恤
  't': '#484252', // T恤高光
  'C': '#38bdf8', // 天蓝背带/彩糖
  'D': '#f3e7c6', // 米色休闲裤
  'd': '#d8c9a3', // 裤子阴影
  // 蛋糕与蜡烛
  'M': '#fff5e4', // 蛋糕胚
  'm': '#e2cfa8', // 蛋糕托盘
  'R': '#fb7185', // 粉色奶油/草莓
  'V': '#a855f7', // 紫色彩糖
  'L': '#fef08a', // 蜡烛亮黄
  'F': '#ff9f1c', // 火焰外橙
  'f': '#fff4a3', // 火焰内芯
};

// 女生像素小人（24 x 28）：蓬松金发、小绿芽、白花发卡、白裙、橙色小方块包、三蜡烛蛋糕
const GIRL_GRID = [
  '...........KGK..........',
  '..........KGGGK.........',
  '.......KKKKgKgKKKK......',
  '.....KKYYYYYYYYYYYKK....',
  '....KYYYYyyyyyyyYYYYK...',
  '...KYYYyyyyyyyWWwYYYYK..',
  '...KYYYYYYYYYWWPWWYYYK..',
  '..KYYYyyyyyyyyWWwYYYYYK.',
  '..KYYYYYYYYYYYYYYYYYYYK.',
  '..KYYYyyyyyyyyyyyyYYYYK.',
  '..KYYYKSSSSSSSSSSSKYYYK.',
  '..KYYYKSSKWSSKWSSSKYYYK.',
  '...KYYKSSKKSSKKSSSKYYK..',
  '...KOYKBBSSSSSSBBKOYK...',
  '....KOOOKSSSSSSKOOOK....',
  '.....KKKWWWWWWWWKKK.....',
  '......KWWL.L.LWWK.......',
  '.....KSWWRMMMRWWSK......',
  '....KAAAWMCMPMWWWSK.....',
  '....KAKaWMRMVWWWSK......',
  '....KAAaWmmmmmmWWK......',
  '....KAAKWWWWWWWWWWK.....',
  '.....KKWWWWWWWWWWWWK....',
  '.....KWWWWwwwwwwWWWWK...',
  '......KKKKK..KKKKKK.....',
  '........KSSK.KSSK.......',
  '.......KWWWK.KWWWK......',
  '.......KKKKK.KKKKK......',
];

// 男生像素小人（24 x 28）：黑发齐刘海、深色T恤+黄蓝斜挎带、米色长裤、三蜡烛蛋糕
const BOY_GRID = [
  '........................',
  '........................',
  '.......KKKKKKKKKK.......',
  '.....KKHHHHHHHHHHKK.....',
  '....KHHHHhhhhhhHHHHK....',
  '...KHHHHHHHHHHHHHHHHK...',
  '...KHHHhhHHHHHHhhHHHK...',
  '...KHHKHHHHHHHHHHKHHK...',
  '...KHHKHHKSSSSKHHKHHK...',
  '...KHHKSSSSSSSSSSKHHK...',
  '...KHHKSSKWSSKWSSKHHK...',
  '....KKKSSKKSSKKSSKKK....',
  '......KBBSSSSSSBBK......',
  '.......KKSSSSSSKK.......',
  '......KTTaTTTTTTK.......',
  '.....KSTTCaTTTTSK.......',
  '.....KSTTL.L.LTSK.......',
  '.....KSTTRMMMRTSK.......',
  '.....KSTWMCMPMWTSK......',
  '.....KSTWMRMVWWTSK......',
  '......KKWmmmmmmKK.......',
  '.......KDDDDDDDDK.......',
  '.......KDDDddDDDK.......',
  '.......KDDK..KDDK.......',
  '.......KDDK..KDDK.......',
  '.......KSSK..KSSK.......',
  '......KWWWK..KWWWK......',
  '......KKKKK..KKKKK......',
];

// 三根蜡烛火焰坐标（对齐网格中的 L . L . L 上方）
const FLAME_POSITIONS = [
  { x: 9, y: 14 },
  { x: 11, y: 13.5 },
  { x: 13, y: 14 },
];

function renderPixelSvg(grid, title, includeFlames = true) {
  const cols = grid[0].length;
  const rows = grid.length;
  const rects = [];

  for (let y = 0; y < rows; y += 1) {
    const row = grid[y];
    for (let x = 0; x < cols; x += 1) {
      const ch = row[x];
      const fill = PALETTE[ch];
      if (!fill) continue;
      rects.push(`<rect x="${x}" y="${y}" width="1" height="1" fill="${fill}"/>`);
    }
  }

  let flamesSvg = '';
  if (includeFlames) {
    flamesSvg = FLAME_POSITIONS.map(
      (pos, idx) => `
      <g class="cake-flame" style="animation-delay: ${idx * 160}ms">
        <rect x="${pos.x - 0.15}" y="${pos.y}" width="1.3" height="2" rx="0.4" fill="#ff8c1a"/>
        <rect x="${pos.x + 0.15}" y="${pos.y + 0.55}" width="0.7" height="1.15" fill="#fff7b8"/>
      </g>`
    ).join('');
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${cols} ${rows}" shape-rendering="crispEdges" role="img" aria-label="${title}">
    ${rects.join('')}
    ${flamesSvg}
  </svg>`;
}

function getCharacterSvg(avatarType = 'girl') {
  if (avatarType === 'boy') {
    return renderPixelSvg(BOY_GRID, '端着生日蛋糕的男生像素小人', true);
  }
  return renderPixelSvg(GIRL_GRID, '端着生日蛋糕的女生像素小人', true);
}

global.CyberCard = global.CyberCard || {};
global.CyberCard.getCharacterSvg = getCharacterSvg;
})(window);
