/** Apply the trig teacher fixture's physical-page running-region choices through the UI. */
export async function applyHeaders(page) {
  const setup=page.locator('#setupPanel')
  if(!(await setup.isVisible())&&await page.locator('#assessmentSettings').isVisible()) await page.locator('#assessmentSettings').click()
  const running=page.locator('[data-assessment-editor="running"]')
  if(await running.isVisible()) await running.click()
  const pageSelect=setup.getByLabel('Page override')
  const header=setup.getByLabel('Header on selected page')
  const divider=setup.getByLabel('Header divider on selected page')
  await pageSelect.selectOption('1')
  await header.selectOption('hidden')
  for(const physicalPage of [3,4,5]) {
    await pageSelect.selectOption(String(physicalPage))
    await header.selectOption('hidden')
    await divider.selectOption('hidden')
  }
  // Footer stays inherited on every physical page.
  await pageSelect.selectOption('1')
  await setup.getByLabel('Footer on selected page').selectOption('inherit')
  await pageSelect.selectOption('3')
  await setup.getByLabel('Footer on selected page').selectOption('inherit')
  await pageSelect.selectOption('4')
  await setup.getByLabel('Footer on selected page').selectOption('inherit')
  await pageSelect.selectOption('5')
  await setup.getByLabel('Footer on selected page').selectOption('inherit')
}
