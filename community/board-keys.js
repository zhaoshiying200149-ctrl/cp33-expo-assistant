'use strict'

// Match the board IDs already used by v1.1.1, independent of the map's display order.
const previousStreetNumbers = new Map([
  // White booths removed from zone ranges in V8 changed the order of some streets.
  [3, new Map([['国产纸媒漫画二创街道', 1]])],
  [13, new Map([['扇花茶楼', 6], ['鼬佐鼬', 7]])],
  [54, new Map([['星尘街道', 1], ['Vsinger·乐正绫中心街道', 2], ['Vsinger', 3]])],
  [67, new Map([['流浪者中心街道', 17], ['博潘', 18]])],
  [79, new Map([['低智商犯罪·宋仁之量', 1], ['庆余年', 2], ['庆余年·闲泽街道', 3], ['九龙城寨', 4], ['影版镖人·谛刀', 5]])],
  [108, new Map([['敏颖敏', 2]])],
  [146, new Map([['祁煜街道', 3], ['沈星回街道', 4], ['夏以昼街道', 5]])]
])

function streetBoardKey(zone, position, name) {
  const number = previousStreetNumbers.get(zone)?.get(name) ?? position
  return 'z' + zone + '.' + number
}

if (typeof module !== 'undefined') module.exports = {streetBoardKey}
