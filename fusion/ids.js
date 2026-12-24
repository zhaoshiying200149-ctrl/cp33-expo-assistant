// Keep 030's wishlist keys. Only the creative / games rows changed prefixes.
// Use the linked map's exact index so absent codes never land on a nearby stall.
function toLinked(id) {
  const text = String(id ?? '').normalize('NFKC').trim().toUpperCase();
  const match = /^(?:壹)?([创游])(\d{1,3})$/.exec(text);
  const code = match
    ? match[1] + String(Number(match[2])).padStart(match[1] === '创' ? 3 : 2, '0')
    : text;
  return by.has(code) ? code : '';
}

function fromLinked(id) {
  const code = toLinked(id);
  if (/^[创游]/.test(code)) return '壹' + code[0] + String(Number(code.slice(1))).padStart(2, '0');
  // The ten new CPB / CPC / CPG points already pass CPPReader.booth unchanged.
  return code;
}
