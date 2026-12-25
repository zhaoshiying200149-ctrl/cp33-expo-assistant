'use strict'

// Match the board IDs already used by v1.1.1, independent of the map's display order.
const previousStreetNumbers = new Map([
  [67, new Map([['流浪者中心街道', 17], ['博潘', 18]])],
  [146, new Map([['祁煜街道', 3], ['沈星回街道', 4], ['夏以昼街道', 5]])]
])

function streetBoardKey(zone, position, name) {
  const number = previousStreetNumbers.get(zone)?.get(name) ?? position
  return 'z' + zone + '.' + number
}

if (typeof module !== 'undefined') module.exports = {streetBoardKey}
