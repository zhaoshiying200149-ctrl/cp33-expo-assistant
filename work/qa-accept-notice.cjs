'use strict';
// Fresh browser contexts must follow the same first-run flow as visitors.
module.exports = async function acceptNotice(page) {
  await page.locator('#dlg .noticeConfirm').tap();
  await page.locator('#dlg').waitFor({state: 'hidden'});
};
