// Manual WebGL 2 regression check. Install Playwright separately as for render-review.cjs.
// Uses a fresh profile and the sample room. Never touch someone's saved layouts.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const path = require('node:path')

async function review() {
  const { createServer } = await import('vite')
  const server = await createServer({
    root: path.resolve(__dirname, '..'),
    server: { host: '127.0.0.1', port: 0, open: false, hmr: false },
    logLevel: 'error',
  })
  let browser
  try {
    await server.listen()
    const origin = 'http://127.0.0.1:' + server.httpServer.address().port
    browser = await chromium.launch({
      executablePath: process.env.CHROME_BIN || undefined,
      args: ['--enable-gpu', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])],
    })
    const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    p.setDefaultTimeout(15000)
    const frame = () =>
      p.evaluate(
        () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))),
      )
    const click = async (sel) => {
      await p.locator(sel).click()
      await frame()
    }
    const value = (id) => p.locator('#' + id).inputValue()
    const change = async (id, v) => {
      await p.selectOption('#' + id, v)
      await frame()
    }
    const text = (id) => p.locator('#' + id).textContent()
    const visible = () => p.locator('#itemTools').isVisible()
    const point = async (selector, x = 0.5, y = 0.5) => {
      const r = await p.locator(selector).boundingBox()
      assert(r, selector + ' is hidden')
      return [r.x + r.width * x, r.y + r.height * y]
    }
    const drag = async ([x, y], dx, dy, held = false) => {
      await p.mouse.move(x, y)
      await p.mouse.down()
      await p.mouse.move(x + dx, y + dy, { steps: 6 })
      if (!held) await p.mouse.up()
      await frame()
    }
    const position = () => Promise.all(['object', 'xx', 'zz', 'yaw'].map(value))
    const ready = async () => {
      await p.waitForSelector('#stageGL[data-ready=true]', { timeout: 60000 })
      await frame()
    }
    await p.goto(origin + '/?layout=lounge')
    await ready()
    assert.equal(await value('units'), 'metric')
    const start = await position(),
      heading = await text('dialBearing')
    const shelf = await point('#stageGL', 0.337, 0.645)
    const sofa = await point('#stageGL', 0.586, 0.545)
    for (const from of [shelf, sofa]) {
      await drag(from, 82, 24)
      assert.notEqual(await text('dialBearing'), heading)
      assert.deepEqual(await position(), start)
      assert(await p.isDisabled('#undo'))
      assert(!(await visible()))
      await click('#fit')
    }
    await p.mouse.click(...shelf)
    await frame()
    assert.equal(await value('object'), 'bookshelf')
    assert(await visible())
    await drag(shelf, 80, 0)
    assert(await p.isDisabled('#undo'))
    await click('#fit')
    await p.mouse.click(...sofa)
    await frame()
    assert.equal(await value('object'), 'emerald')
    const initial = await position()
    await drag(await point('#moveGrip'), 60, -12, true)
    assert.notDeepEqual(await position(), initial)
    await p.keyboard.press('Escape')
    await frame()
    assert.deepEqual(await position(), initial, 'Escape should work before mouseup')
    await p.mouse.up()
    await frame()
    assert(await p.isDisabled('#undo'))
    await drag(await point('#moveGrip'), 32, 19)
    const moved = await position()
    assert.notDeepEqual(moved, initial)
    await click('#undo')
    assert.deepEqual(await position(), initial)
    await click('#redo')
    assert.deepEqual(await position(), moved)
    await click('#grip')
    assert.equal(+(await value('yaw')), (+initial[3] + 90) % 360)
    await drag(await point('#grip'), 32, 0)
    assert.equal(+(await value('yaw')), (+initial[3] + 122) % 360)
    await click('[data-wall="1"]')
    const h = () => text('heightVal').then(parseFloat)
    const mounted = await position(),
      height = await h()
    await drag(await point('#liftGrip'), 0, -22)
    assert.deepEqual(await position(), mounted)
    const raised = await h()
    assert(raised > height)
    await drag(await point('#moveGrip'), 32, 5)
    assert.equal(await h(), raised)
    assert.notDeepEqual(await position(), mounted)
    const slid = await position()
    await click('#aimMount')
    await drag(await point('#swivelGrip'), 54, 0)
    await drag(await point('#tiltGrip'), 0, 21)
    assert.equal(await text('aimSummary'), '18° right · 7° down')
    assert.equal(await h(), raised)
    await drag(await point('#tiltGrip'), 0, -15, true)
    assert.equal(await text('aimSummary'), '18° right · 2° down')
    await p.keyboard.press('Escape')
    await frame()
    await p.mouse.up()
    assert.equal(await text('aimSummary'), '18° right · 7° down')
    await click('#undo')
    assert.equal(await text('aimSummary'), '18° right · level')
    await click('#redo')
    await click('#tiltGrip')
    await click('[data-step="down"]')
    assert.equal(await text('aimSummary'), '18° right · 8° down')
    await click('#faceViewer')
    assert(parseFloat(await text('handleTip')) < 1, await text('handleTip'))
    assert.equal(await h(), raised)
    await click('#flatMount')
    assert.deepEqual(await position(), slid)
    await click('#aimMount')
    assert(await p.isVisible('#liftGrip'))
    await click('[data-mode="2d"]')
    assert(!(await visible()))
    const planPosition = await position()
    await drag(await point('#stageGL', 0.39, 0.25), 36, 29)
    assert.deepEqual(await position(), planPosition)
    await click('[data-tab="study"]')
    const angle = await text('zoneAngle'),
      range = await text('targetRange')
    await change('units', 'imperial')
    assert.equal(await text('zoneAngle'), angle)
    assert.match(await text('targetRange'), /′/)
    await change('units', 'metric')
    assert.equal(await text('targetRange'), range)
    assert.deepEqual(await position(), planPosition)
    await click('[data-tab="setup"]')
    await click('#measureRoom')
    await change('planUnits', 'imperial')
    await p.fill('#planW', '12')
    await p.fill('#planWIn', '6')
    await change('planUnits', 'metric')
    assert.equal(await value('planW'), '3.81')
    await change('planUnits', 'imperial')
    await click('#planApply')
    await p.waitForURL('**/?custom&view=sun')
    await ready()
    assert.equal(await value('units'), 'imperial')
    assert.match(await text('roomIdentity'), /12′ 6″/)
    await p.goto(origin + '/?layout=clear&view=sightlines&viewer=8&camera=3d')
    await ready()
    assert.equal(await p.locator('#seatMap button').count(), 8)
    await click('[data-tab="setup"]')
    await click('[data-wall="1"]')
    await click('#aimMount')
    assert.equal(await text('faceViewer'), 'Face seat 8')
    await click('#faceViewer')
    assert.match(await text('handleTip'), /Travel limit/)
    const angles = await text('aimSummary')
    const savedPosition = await position()
    await p.reload()
    await ready()
    assert.equal(await text('aimSummary'), angles)
    assert.deepEqual(await position(), savedPosition)
    assert(!(await visible()), 'Reloading a saved view must leave the camera free')
    assert.deepEqual(errors, [])
    console.log(
      'Passed camera, editing, cancellation, history, wall controls, units, group aiming and reload',
    )
  } finally {
    await browser?.close()
    await server.close()
  }
}
review().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
