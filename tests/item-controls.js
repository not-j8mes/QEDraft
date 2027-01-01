// The controls under a question or part on the writing panel, the way a teacher reaches them.

/** The controls of the question or part that is selected. A question without parts is not marked, as it is the only one. */
export const itemBar=page=>page.locator('.active-item .item-bar, #questionEditors:not(:has(.active-item)) .item-bar')
/** The controls of the part with this label, such as "b)". */
export const partBar=(page,label)=>page.locator('.question-part').filter({has:page.locator('.part-number',{hasText:new RegExp('^'+label.replace(')','\\)')+'$')})}).locator('.item-bar')
/** Opens the settings of the question or part that is selected, with marks and numbering too. */
export async function openSettings(page) {
  // A closing settings panel stays painted briefly after its controls become inert.
  const own=page.locator('.active-part .part-settings'),host=page.locator('#questionSettings:not([hidden])')
  if (!await host.isVisible()) await (await own.count()?own:page.locator('#questionSettingsToggle')).click()
  await host.waitFor()
  if (!await host.locator('.more-properties').evaluate(node=>node.open)) await host.locator('.more-properties summary').click()
  return host
}
/** Opens the arrangement of the parts of the question or part that is selected. */
export async function openLayout(page) {
  await openSettings(page)
  await page.locator('#subquestionLayout').click()
}
/** Gives the selected question or part another kind of answer space, by the name in the menu. */
export async function chooseSpace(page,kind,bar=itemBar(page)) {
  await bar.locator('.space-kind').click()
  await page.getByRole('menuitemradio',{name:kind,exact:true}).click()
}
/** Types how many lines, or how many inches, the answer space of the selected question or part has. */
export const setSpaceSize=(page,size)=>itemBar(page).locator('.space-amount input').fill(String(size))
/** Types the marks of the part with this label, in the field beside it. */
export async function setPartMarks(page,label,marks) {
  const name=label.replace(')','\\)')
  await page.getByRole('button',{name:new RegExp(`marks for part ${name}$`)}).click()
  const field=page.getByRole('spinbutton',{name:'Marks for part '+label,exact:true})
  await field.fill(String(marks))
  await field.press('Enter')
}
/** The kind of answer space each question and part on the panel has. */
export const spaceKinds=page=>page.locator('.space-kind:visible').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('aria-label').replace('Answer space: ','')))
/** Where the teacher is writing, as in "Question 1, part a". */
export const writingAt=async page=>{
  const part=page.locator('.active-part .part-number')
  return await page.locator('#selectedQuestion').textContent()+(await part.count()?', part '+(await part.textContent()).replace(')',''):'')
}
