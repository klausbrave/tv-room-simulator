// Run manually with Playwright on a machine with WebGL 2. See docs/RENDERING.md.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

async function review() {
  const { createServer } = await import('vite')
  const hook = "canvas.dataset.ready = 'true'"
  const server = await createServer({
    root: path.resolve(__dirname, '..'),
    server: { host: '127.0.0.1', port: 0, hmr: false, open: false },
    logLevel: 'error',
    plugins: [
      {
        name: 'review-camera',
        enforce: 'pre',
        transform(code, id) {
          if (!id.endsWith('/src/main.js')) return
          assert(code.includes(hook), 'Review camera hook not found')
          return code.replace(
            hook,
            `
     window.lab={renderer,render,view:(pos,aim,fov)=>{
      seat.position.set(...pos)
      seat.lookAt(...aim)
      seat.fov=fov
      seat.updateProjectionMatrix()
     }}
     ${hook}
    `,
          )
        },
      },
    ],
  })
  let browser
  try {
    await server.listen()
    const origin = 'http://127.0.0.1:' + server.httpServer.address().port
    browser = await chromium.launch({
      executablePath: process.env.CHROME_BIN || undefined,
      args: ['--enable-gpu', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])],
    })
    const p = await browser.newPage({ deviceScaleFactor: 1 })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('console', (m) => {
      if (m.type() === 'error' || m.text().includes('CONTEXT_LOST'))
        errors.push(m.text().slice(0, 230))
    })
    const wait = (n) => p.waitForTimeout(n)
    const outDir = path.resolve(__dirname, '../test-results')
    fs.mkdirSync(outDir, { recursive: true })
    const poses = {
      lounge: [[2.23, 1.02, 4.46], [0.68, 0.947, 1.15], 51],
      deck: [[2.48, 1.49, 2.3], [4.46, 1.18, 4.91], 57],
      rug: [[2.1, 0.59, 3.5], [3.46, 0.02, 4.35], 45],
      mirror: [[3.4, 1.16, 2.74], [4.8, 0.87, 2.69], 51],
      hall: [[0.81, 0.94, 0.93], [3.52, 1.06, 4.51], 58],
      sofa: [[1.72, 1.04, 1.87], [0.41, 0.77, 1.05], 46],
      glass: [[1.06, 1.19, 3.315], [0.02, 1.18, 3.914], 56],
      north: [[2.42, 1.56, 3.78], [4.87, 1.13, 3.78], 65],
    }
    const ready = origin + '/?layout=original&view=interior&quality=native'
    await p.setViewportSize({ width: 1250, height: 800 })
    await p.goto(ready)
    await p.waitForSelector('#stageGL[data-ready=true]', { timeout: 45000 })
    await wait(2000)
    const result = await p.evaluate(async (poses) => {
      const l = window.lab,
        gl = l.renderer.getContext(),
        r = []
      const w = gl.drawingBufferWidth,
        h = gl.drawingBufferHeight
      function metric(a, b) {
        let e = 0,
          q = 0,
          peak = 0
        for (let i = 0; i < a.length; i += 4) {
          const d =
            (Math.abs(a[i] - b[i]) +
              Math.abs(a[i + 1] - b[i + 1]) +
              Math.abs(a[i + 2] - b[i + 2])) /
            3
          e += d
          if (d > 24) q++
          peak = Math.max(d, peak)
        }
        return [+(e / (w * h)).toFixed(4), q, +peak.toFixed(2)]
      }
      const pixel = () => {
        l.render()
        const b = new Uint8Array(w * h * 4)
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b)
        return b
      }
      for (const k of ['lounge', 'glass', 'sofa', 'mirror', 'deck', 'north', 'hall', 'rug']) {
        const [pos, aim, fov] = poses[k]
        const draw = (x) => {
          const pt = [...pos]
          pt[0] += x
          const target = [...aim]
          target[0] += x
          l.view(pt, target, fov)
          return pixel()
        }
        draw(0)
        await new Promise((resolve) => setTimeout(resolve, 340))
        draw(0)
        const a = draw(-0.000005),
          b = draw(0.000005),
          c = draw(-0.000005)
        r.push([k, metric(a, b), metric(a, c), gl.getError()])
      }
      l.view(...poses.lounge)
      const a = pixel(),
        g = () => {
          document.querySelector('#stageGL').focus()
          window.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'g', code: 'KeyG', bubbles: true }),
          )
          return pixel()
        }
      const b = g(),
        c = g()
      return [r, metric(a, b), metric(a, c), w, h, document.querySelector('#tourBounce').checked]
    }, poses)

    const [pairs, off, on, width, height, bounce] = result
    const report = { width, height, off, on, bounce, pairs }
    console.table(
      pairs.map(([view, delta, returned, gl]) => ({
        view,
        mean: delta[0],
        changed: delta[1],
        peak: delta[2],
        returned: returned[0],
        gl,
      })),
    )
    console.log('Bounce off and back on', off[0], on[0])
    fs.writeFileSync(path.join(outDir, 'comparison.json'), JSON.stringify(report, null, 2))
    await p.setViewportSize({ width: 3840, height: 2160 })
    await wait(400)
    await p.click('#tourSettings')
    await wait(700)
    const [rw, rh, label, err] = await p.evaluate(() => {
      const gl = window.lab.renderer.getContext()
      return [
        gl.drawingBufferWidth,
        gl.drawingBufferHeight,
        document.querySelector('#tourPixels').innerText,
        gl.getError(),
      ]
    })
    console.log('Render size', rw, rh, label)
    await p.click('#photoDone')
    await p.addStyleTag({ content: '#space >:not(#stageGL){visibility:hidden!important}' })
    await wait(500)
    await p.screenshot({ path: path.join(outDir, 'lounge-4k.jpg'), quality: 97 })
    assert.deepEqual(errors, [])
    assert.deepEqual([rw, rh, err], [3840, 2160, 0])
    assert.deepEqual([width, height], [1250, 800])
    assert(bounce && off[0] > 1 && on[0] < 1, 'Unexpected bounce response')
    for (const [view, change, back, error] of pairs) {
      assert.equal(error, 0, view)
      assert(
        change[0] < 1 && change[1] < width * height * 0.01 && back[0] < 1,
        'Check for a lighting jump at ' + view,
      )
    }
  } finally {
    await browser?.close()
    await server.close()
  }
}
review().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
