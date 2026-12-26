import assert from 'node:assert/strict'

// Call after importing the MCR3U fixture. Exercises the real assessment setup UI.
export async function applyLayout(page) {
  await page.locator('#assessmentSettingsMenu').evaluate(button=>button.click())
  await page.locator('[data-assessment-editor="title"]').evaluate(button=>button.click())
  const sameRow=page.locator('#setupContent [name=studentDateSameRow]')
  await sameRow.waitFor()
  await sameRow.check()
  await page.locator('#setupContent [name=studentAlignment]').selectOption('left')
  await page.locator('#setupContent [name=dateAlignment]').selectOption('right')
  await page.waitForFunction(()=>document.querySelector('#sheets .column-layout.title-fields'))
  const row=page.locator('#sheets .column-layout.title-fields').first()
  assert.equal(await row.locator('> *').count(),2)
  assert.match(await row.innerText(),/Name/i)
  assert.match(await row.innerText(),/Date/i)
  assert.match(await page.getByLabel('Total marks text').inputValue(),/\/64\s*marks/i)

  // Confirm independent alignment and separate-row behavior, then restore the pair.
  await sameRow.uncheck()
  await page.waitForFunction(()=>document.querySelectorAll('#sheets .column-layout.title-fields').length===0)
  await sameRow.check()
  await page.getByRole('button',{name:'Back to questions'}).click()

  // Update only top-level questions 3, 5, and 8. Q1 stays stacked.
  const parents=page.locator('#outlineItems .outline-row[data-level="1"]')
  for (const index of [2,4,7]) {
    await parents.nth(index).locator('button.outline-select').click()
    const layoutButton=page.locator('#subquestionLayout')
    await layoutButton.waitFor({state:'visible'})
    await layoutButton.click()
    const separators=page.getByLabel('Show column separators')
    if (!(await separators.isChecked())) await separators.check()
    const weight=page.getByLabel('Divider weight (px)')
    await weight.fill('1')
    await weight.press('Tab')
    const colour=page.getByLabel('Divider colour')
    await colour.fill('#000000')
    await colour.press('Tab')
    const rendered=page.locator('#printEditor .subquestion-row[data-grid-separators="true"]').first()
    await rendered.waitFor()
    assert.equal(await rendered.evaluate(row=>getComputedStyle(row).getPropertyValue('--divider-weight').trim()),'1px')
    assert.equal(await rendered.evaluate(row=>getComputedStyle(row.children[1]).borderLeftColor),'rgb(0, 0, 0)')
    await page.locator('#modalApply').click()
  }
}
