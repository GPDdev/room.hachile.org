// Verified room numbers from the university exam venue directory.
// An entry in this directory does not establish availability.
const twins = [
  101,105,107,108,109,110,111,112,114,115,116,117,118,119,120,121,122,129,
  201,205,207,208,209,210,211,212,214,215,216,217,218,219,220,221,222,229,
  301,305,307,308,309,310,311,312,313,314,315,316,317,318,319,320,321,322,329,
  405,407,408,409,410,411,412,413,414,415,416,417,418,419,420,421,422
];
const venues = {
  north: twins,
  south: twins,
  zhangwu: [203,204,205,206,207,208,209,211,212,301,303,304,305,306,307,308,309,311,312,401,404,405,406,407,408],
  bo: [201,203,204,206,210,211,212,213,214,215,216,217,301,303,304,306,310,311,312,313,314,315,316,317,401,403,404]
};

export const sources = {
  venues: 'https://yz.tongji.edu.cn/__local/F/59/B9/D643AD69D58A9D243910243CF9D_F20BB7EE_17DAC.pdf?e=.pdf',
  schedule: 'https://tongji.xialing.icu/Search',
  hours: 'https://see.tongji.edu.cn/__local/2/CE/12/2D69DD8A72621CD4B5B46C849AD_57DCB5A6_279D5A.pdf#page=72',
  library: 'https://www.lib.tongji.edu.cn/index.php?classid=12028',
  study: 'https://www.lib.tongji.edu.cn/index.php?classid=11979&newsid=35066&t=show',
  reserve: 'https://www.lib.tongji.edu.cn/index.php?classid=11979&newsid=35165&t=show',
  seats: 'https://space.tongji.edu.cn/',
  campus: 'https://help.tongji.edu.cn/'
};

// These additional rooms appear in the course list but not in the exam venues.
const extraBoRooms = [101,103,104,106,110,111,112,113,114,115,116,117,202,302,402,406,410,411,413,416];
function classrooms(building) {
  const numbers = building === 'bo' ? [...venues.bo, ...extraBoRooms].sort((a, b) => a - b) : venues[building];
  return numbers.map(number => ({
    id: building + '-' + number, building, number, floor: Math.floor(number / 100),
    campus: building === 'bo' ? 'jiading' : 'siping', open: 420, close: 1320,
    source: venues[building].includes(number) ? 'venues' : 'schedule'
  }));
}

function library(id, campus, building, floor, allDay, source) {
  return { id, campus, building, floor, source, library: true,
    open: allDay ? 0 : 450, close: allDay ? 1440 : 1350 };
}

export const rooms = [
  ...Object.keys(venues).flatMap(classrooms),
  library('study', 'siping', 'mainLib', 1, true, 'reserve'),
  library('german', 'siping', 'german', null, false, 'study'),
  library('academic', 'jiading', 'jdLib', 1, true, 'library'),
  library('leisure', 'jiading', 'jdLib', 1, true, 'library'),
  library('reading', 'jiading', 'jdLib', null, false, 'library')
];
