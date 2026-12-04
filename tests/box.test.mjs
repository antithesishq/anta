import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { build } from 'esbuild'

const requireSite = createRequire(new URL('../site/package.json', import.meta.url))
const { chromium, firefox, webkit } = requireSite('playwright')
let browser, server, origin

before(async () => {
  const result = await build({
    entryPoints: ['tests/box.fixture.tsx'], bundle: true, write: false,
    outfile: 'box.js', format: 'esm', target: 'es2022',
    jsx: 'automatic', jsxImportSource: '@antadesign/anta',
    nodePaths: [resolve('site/node_modules')],
    alias: {
      '@antadesign/anta/jsx-runtime': resolve('src/jsx-runtime.ts'),
      react: requireSite.resolve('preact/compat'),
    },
  })
  const assets = new Map(result.outputFiles.map(file => [file.path.endsWith('.css') ? '/box.css' : '/box.js', file.text]))
  server = createServer((req, res) => {
    res.setHeader('Content-Type', req.url.endsWith('.js') ? 'text/javascript' : req.url.endsWith('.css') ? 'text/css' : 'text/html')
    res.end(assets.get(req.url) ?? `<!doctype html><link rel="stylesheet" href="/box.css">
      <style>body{margin:20px}a-box{width:200px;height:100px;overflow:auto}</style>
      <div id="mount"></div><script type="module" src="/box.js"></script>`)
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${server.address().port}`
  const engine = process.env.BOX_TEST_BROWSER || 'chromium'
  browser = await ({ chromium, firefox, webkit })[engine].launch({
    headless: true,
    ...(engine === 'chromium' ? { channel: process.env.CAPTURE_TEST_BROWSER_CHANNEL || undefined } : {}),
  })
})

after(async () => {
  await browser?.close()
  if (server) await new Promise(resolve => server.close(resolve))
})

async function pageFor(t, attributes = { observe: 'size' }) {
  const context = await browser.newContext({ viewport: { width: 800, height: 600 } })
  t.after(() => context.close())
  const page = await context.newPage()
  await page.goto(origin)
  await page.waitForFunction(() => typeof window.renderBox === 'function')
  await page.evaluate(attributes => {
    window.events = []
    window.box = document.createElement('a-box')
    for (const [name, value] of Object.entries(attributes)) box.setAttribute(name, value)
    box.innerHTML = '<div style="width:600px;height:600px">Content</div>'
    box.addEventListener('measurechange', event => events.push({ ...event.detail, time: performance.now() }))
    document.querySelector('#mount').append(box)
    window.frames = async (count = 3) => {
      for (let i = 0; i < count; i++) await new Promise(requestAnimationFrame)
    }
  }, attributes)
  if ('observe' in attributes) await page.waitForFunction(() => events.length === 1)
  await page.evaluate(() => frames())
  return page
}

test('JSX spacing supports pixels, CSS strings, overrides, and prop removal', async t => {
  const page = await pageFor(t, {})
  assert.deepEqual(await page.evaluate(() => {
    box.remove()
    const spacing = () => {
      const styles = getComputedStyle(document.querySelector('a-box'))
      return [styles.padding, styles.margin]
    }
    renderBox({ padding: 16, margin: 8 })
    const numeric = spacing()
    renderBox({ padding: 'var(--space) 12px', margin: '-4px 0', style: { '--space': '6px' } })
    const shorthand = spacing()
    renderBox({ padding: 0, margin: 0 })
    const zero = spacing()
    renderBox({ padding: 16, margin: 8, style: { padding: 3, margin: 2 } })
    const override = spacing()
    renderBox({})
    const omitted = spacing()
    const element = document.querySelector('a-box')
    return { numeric, shorthand, zero, override, omitted,
      attributesRemoved: !element.hasAttribute('padding') && !element.hasAttribute('margin') }
  }), {
    numeric: ['16px', '8px'], shorthand: ['6px 12px', '-4px 0px'],
    zero: ['0px', '0px'], override: ['3px', '2px'], omitted: ['0px', '0px'], attributesRemoved: true,
  })
})

test('HTML spacing supports shorthand and auto margins with a CSS fallback', async t => {
  const page = await pageFor(t, {})
  assert.deepEqual(await page.evaluate(() => {
    box.setAttribute('padding', '8px 16px 12px 20px')
    box.setAttribute('margin', '-4px auto')
    if (!CSS.supports('padding', 'attr(padding type(*))')) {
      box.style.setProperty('--box-padding', '8px 16px 12px 20px')
      box.style.setProperty('--box-margin', '-4px auto')
    }
    const styles = getComputedStyle(box)
    const rect = box.getBoundingClientRect()
    const parent = box.parentElement.getBoundingClientRect()
    const child = document.createElement('a-box')
    box.append(child)
    const result = { padding: styles.padding, marginTop: styles.marginTop,
      centered: rect.left + rect.width / 2 === parent.left + parent.width / 2,
      childPadding: getComputedStyle(child).padding, childMargin: getComputedStyle(child).margin }
    const sheet = document.createElement('style')
    sheet.textContent = 'a-box { padding: 5px; margin: 7px; }'
    document.head.append(sheet)
    return { ...result, override: [styles.padding, styles.margin] }
  }), { padding: '8px 16px 12px 20px', marginTop: '-4px', centered: true,
    childPadding: '0px', childMargin: '0px', override: ['5px', '7px'] })
})

test('Drag scrolling uses the native scrollport and keeps wheel and keyboard scrolling', async t => {
  const page = await pageFor(t, { 'drag-scroll': '' })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForFunction(() => box.matches(':state(scrollable-x):state(scrollable-y)'))
  assert.equal(await page.evaluate(() => getComputedStyle(box).scrollbarWidth), 'none')
  const scrollPosition = () => page.evaluate(() => [box.scrollLeft, box.scrollTop])

  await page.mouse.move(120, 65)
  await page.mouse.down()
  await page.mouse.move(117, 62)
  assert.deepEqual(await scrollPosition(), [0, 0])
  await page.mouse.move(50, 35)
  assert.deepEqual(await scrollPosition(), [70, 30])
  assert.ok(await page.evaluate(() => box.matches(':state(drag-scrolling)')))
  await page.mouse.move(10, 10)
  await page.mouse.up()
  const [draggedLeft, draggedTop] = await scrollPosition()
  assert.ok(draggedLeft > 70 && draggedTop > 30, 'Dragging continues outside the Box')
  assert.ok(await page.evaluate(() => !box.matches(':state(drag-scrolling)')))

  await page.mouse.move(100, 50)
  await page.mouse.wheel(0, 50)
  await page.waitForFunction(top => box.scrollTop > top, draggedTop)
  await page.evaluate(() => {
    box.tabIndex = 0
    box.focus()
    window.readKeyDefault = new Promise(resolve => {
      window.addEventListener('keydown', event => resolve(event.defaultPrevented), { once: true })
    })
  })
  assert.ok(await page.evaluate(() => document.activeElement === box))
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.evaluate(() => readKeyDefault), false)
  // Headless WebKit does not scroll even a plain focusable native scrollport on ArrowRight.
  if (process.env.BOX_TEST_BROWSER !== 'webkit') {
    await page.waitForFunction(left => box.scrollLeft > left, draggedLeft)
  }
})

test('Drag scrolling preserves link clicks and releases on JSX prop removal', async t => {
  const page = await pageFor(t, {})
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.evaluate(() => {
    box.remove()
    renderBox({ dragScroll: true, style: { overflowY: 'hidden' } })
    window.box = document.querySelector('a-box')
    window.clicks = []
    box.firstElementChild.innerHTML = '<a href="#topic" style="display:inline-block;width:180px;height:40px">Topic</a>'
    box.addEventListener('click', event => {
      clicks.push(event.target.localName)
      event.preventDefault()
    })
  })
  assert.ok(await page.evaluate(() => box.hasAttribute('drag-scroll')))
  await page.mouse.click(100, 40)
  assert.deepEqual(await page.evaluate(() => clicks), ['a'])

  await page.mouse.move(100, 40)
  await page.mouse.down()
  await page.mouse.move(40, 30)
  await page.mouse.up()
  assert.deepEqual(await page.evaluate(() => [box.scrollLeft, box.scrollTop, clicks]), [60, 0, ['a']])

  await page.mouse.move(100, 40)
  await page.mouse.down()
  await page.mouse.move(80, 40)
  assert.equal(await page.evaluate(() => box.scrollLeft), 80)
  await page.evaluate(() => renderBox({ dragScroll: false, style: { overflowY: 'hidden' } }))
  assert.ok(await page.evaluate(() => !box.hasAttribute('drag-scroll') && !box.matches(':state(drag-scrolling)')))
  await page.mouse.move(40, 40)
  await page.mouse.up()
  assert.equal(await page.evaluate(() => box.scrollLeft), 80)
})

test('Drag scrolling accumulates subpixel movement without losing it to rounding', async t => {
  const page = await pageFor(t, { 'drag-scroll': '' })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const offset = await page.evaluate(() => {
    const origin = box.getBoundingClientRect()
    const x = origin.left + 120
    const dispatch = (type, clientX, buttons) => {
      box.dispatchEvent(new PointerEvent(type, {
        bubbles: true, cancelable: true, pointerId: 11, pointerType: 'mouse', isPrimary: true,
        button: 0, buttons, clientX, clientY: origin.top + 20,
      }))
    }
    dispatch('pointerdown', x, 1)
    for (let step = 1; step <= 80; step++) dispatch('pointermove', x - step / 4, 1)
    dispatch('pointerup', x - 20, 0)
    return box.scrollLeft
  })
  assert.equal(offset, 20)
})

test('Mouse dragging stops on release even with no reduced motion preference', async t => {
  const page = await pageFor(t, { 'drag-scroll': '' })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.mouse.move(165, 65)
  await page.mouse.down()
  await page.mouse.move(105, 65, { steps: 4 })
  assert.equal(await page.evaluate(() => box.scrollLeft), 60)
  await page.mouse.up()
  await page.evaluate(() => frames(8))
  assert.equal(await page.evaluate(() => box.scrollLeft), 60)
})

test('A drag without a click leaves the next control press usable', async t => {
  const page = await pageFor(t, { 'drag-scroll': '' })
  const dragged = await page.evaluate(() => {
    const control = document.createElement('button')
    control.textContent = 'Apply'
    control.addEventListener('pointerdown', event => event.stopPropagation())
    control.addEventListener('click', () => { control.textContent = 'Applied' })
    box.firstElementChild.append(control)

    const { x, y } = box.getBoundingClientRect()
    const press = { bubbles: true, pointerId: 1, pointerType: 'mouse', button: 0, clientY: y + 12 }
    box.dispatchEvent(new PointerEvent('pointerdown', { ...press, buttons: 1, clientX: x + 100 }))
    box.dispatchEvent(new PointerEvent('pointermove', { ...press, buttons: 1, clientX: x + 120 }))
    const dragged = box.matches(':state(drag-scrolling)')
    window.dispatchEvent(new PointerEvent('pointerup', { ...press, buttons: 0, clientX: x + 120 }))
    return dragged
  })
  assert.equal(dragged, true)
  await page.getByRole('button', { name: 'Apply' }).click()
  assert.equal(await page.getByRole('button').innerText(), 'Applied')
})

test('Edge hover coalesces motion and skips computed style reads in the middle', async t => {
  const page = await pageFor(t, { 'drag-scroll': '', 'edge-scroll': '', fade: '' })
  const result = await page.evaluate(async () => {
    const { x, y, width } = box.getBoundingClientRect()
    const readRect = box.getBoundingClientRect.bind(box)
    const readStyle = window.getComputedStyle
    let boundsReads = 0
    let styleReads = 0
    box.getBoundingClientRect = () => { boundsReads++; return readRect() }
    window.getComputedStyle = (element, pseudo) => {
      if (element === box) styleReads++
      return readStyle(element, pseudo)
    }
    const move = clientX => box.dispatchEvent(new PointerEvent('pointermove', {
      bubbles: true, pointerType: 'mouse', clientX, clientY: y + 20,
    }))
    try {
      for (let offset = 30; offset <= 100; offset++) move(x + offset)
      await frames(2)
      const middle = [boundsReads, styleReads]
      move(x + 3)
      move(x + width - 3)
      await frames(2)
      return { middle, total: [boundsReads, styleReads], right: box.matches(':state(edge-scroll-right)') }
    } finally {
      window.getComputedStyle = readStyle
      delete box.getBoundingClientRect
    }
  })
  assert.deepEqual(result, { middle: [1, 0], total: [2, 1], right: true })
})

test('Only the faded horizontal edges scroll by half the visible width', async t => {
  const page = await pageFor(t, { 'drag-scroll': '', 'edge-scroll': '', fade: '' })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.evaluate(() => { box.style.border = '2px solid transparent' })
  await page.waitForFunction(() => box.matches(':state(hidden-end-x)'))
  const scrollLeft = () => page.evaluate(() => box.scrollLeft)
  const clickEdge = x => page.mouse.click(x, 72)
  const { x, width } = await page.locator('a-box').boundingBox()
  const leftBorder = x + 1
  const rightBorder = x + width - 1
  await page.evaluate(() => {
    window.edgeClicks = 0
    box.firstElementChild.addEventListener('click', () => edgeClicks++)
  })
  await clickEdge(25)
  assert.equal(await scrollLeft(), 0)
  await clickEdge(180)
  assert.equal(await scrollLeft(), 0, 'A click inside the visible content does not scroll')
  await page.mouse.move(rightBorder, 72)
  await page.waitForFunction(() => getComputedStyle(box).cursor === 'e-resize')
  await clickEdge(rightBorder)
  assert.equal(await scrollLeft(), 100)
  assert.equal(await page.evaluate(() => edgeClicks), 2, 'Only active edges consume clicks')
  await page.waitForFunction(() => box.matches(':state(hidden-start-x)'))
  await page.mouse.move(x + 2 + 15, 72)
  await page.waitForFunction(() => getComputedStyle(box).cursor === 'w-resize')
  await page.mouse.move(leftBorder, 72, { steps: 4 })
  await page.waitForFunction(() => getComputedStyle(box).cursor === 'w-resize')
  await clickEdge(leftBorder)
  assert.equal(await scrollLeft(), 0)
  await page.evaluate(() => { box.scrollLeft = box.scrollWidth })
  await clickEdge(215)
  assert.equal(await scrollLeft(), 400)
  await clickEdge(25)
  assert.equal(await scrollLeft(), 300)
  await page.evaluate(() => {
    box.dir = 'rtl'
    box.scrollLeft = 0
  })
  await clickEdge(215)
  assert.equal(await scrollLeft(), 0)
  await clickEdge(25)
  assert.equal(await scrollLeft(), -100)
  await clickEdge(215)
  assert.equal(await scrollLeft(), 0)
})

test('The narrow arrow strip takes precedence over controls it overlaps', async t => {
  const page = await pageFor(t, { 'drag-scroll': '', 'edge-scroll': '', fade: '' })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.evaluate(() => {
    const content = box.firstElementChild
    content.style.position = 'relative'
    content.innerHTML = '<button><span>Button</span></button><input><a href="#topic">Link</a><span role="button">Custom control</span><span>Pointer target</span>'
    window.controlClicks = []
    Array.from(content.children).forEach((control, index) => {
      Object.assign(control.style, {
        position: 'absolute', left: '175px', top: `${10 + index * 17}px`,
        width: '85px', height: '15px', padding: 0,
        cursor: control.localName === 'input' ? 'text' : 'pointer',
      })
      control.addEventListener('click', () => controlClicks.push(index))
    })
  })
  await page.waitForFunction(() => box.matches(':state(hidden-end-x)'))
  const { x, y, width } = await page.locator('a-box').boundingBox()
  const edgeX = x + width - 15
  const controlX = x + width - 17
  const cursor = (x, y) => page.evaluate(([x, y]) => getComputedStyle(document.elementFromPoint(x, y)).cursor, [x, y])

  for (let index = 0; index < 5; index++) {
    const controlY = y + 15 + index * 17
    await page.mouse.move(edgeX, controlY)
    await page.waitForFunction(() => box.matches(':state(edge-scroll-right)'))
    assert.equal(await cursor(edgeX, controlY), 'e-resize')
    await page.mouse.click(edgeX, controlY)
    assert.equal(await page.evaluate(() => box.scrollLeft), 100)
    assert.equal(await page.evaluate(() => controlClicks.length), index)
    await page.evaluate(() => { box.scrollLeft = 0 })
    await page.mouse.move(controlX, controlY)
    await page.waitForFunction(() => !box.matches(':state(edge-scroll-right)'))
    assert.equal(await cursor(controlX, controlY), index === 1 ? 'text' : 'pointer')
    await page.mouse.click(controlX, controlY)
    assert.equal(await page.evaluate(() => box.scrollLeft), 0)
  }
  assert.deepEqual(await page.evaluate(() => controlClicks), [0, 1, 2, 3, 4])
  assert.equal(new URL(page.url()).hash, '#topic')
})

test('A drag-scroll Box keeps its keyboard focus ring outside the fade mask', async t => {
  const page = await pageFor(t, { 'drag-scroll': '', fade: '', tabindex: '0' })
  const maskImage = () => page.evaluate(() => getComputedStyle(box).maskImage)
  assert.notEqual(await maskImage(), 'none')
  await page.evaluate(() => {
    const before = document.createElement('button')
    box.before(before)
    before.focus()
  })
  await page.keyboard.press('Tab')
  assert.deepEqual(await page.evaluate(() => ({
    keyboardFocus: box.matches(':focus-visible'),
    outlineWidth: getComputedStyle(box).outlineWidth,
    mask: getComputedStyle(box).maskImage,
  })), { keyboardFocus: true, outlineWidth: '2px', mask: 'none' })
  await page.keyboard.press('Shift+Tab')
  assert.notEqual(await maskImage(), 'none')
})

test('Box defaults to border-box dimensions while scroll states and snapshots stay current', async t => {
  const page = await pageFor(t, { observe: 'size', fade: '' })
  assert.deepEqual(await page.evaluate(async () => {
    box.scrollTop = 50
    box.scrollLeft = 30
    await frames()
    box.firstElementChild.style.height = '700px'
    await frames()
    return { count: events.length, scrollTop: box.measurement.scrollTop,
      hidden: box.matches(':state(hidden-start-y)'), truncated: box.isTruncated }
  }), { count: 1, scrollTop: 50, hidden: true, truncated: true })
  await page.evaluate(() => { box.style.width = '240px' })
  await page.waitForFunction(() => events.length === 2)
  const event = await page.evaluate(() => events.at(-1))
  assert.equal(event.current.width, 240)
  assert.equal(event.changed.width, 240)
  assert.equal(event.changed.scrollTop, 50, 'Delta compares against the last event, including ignored fields')
  assert.equal(event.changed.scrollHeight, 700)
  await page.evaluate(() => { box.style.border = '5px solid black' })
  await page.waitForFunction(() => events.at(-1).current.width === 250)
})

test('includeRectsFor adds relative descendant bounds to existing measurement reports', async t => {
  const page = await pageFor(t, { observe: 'size' })
  await page.evaluate(() => {
    box.style.border = '4px solid black'
    box.innerHTML = '<div class="target" style="position:absolute;left:18px;top:12px;width:40px;height:30px"></div>'
      + '<div class="target" style="position:absolute;left:70px;top:50px;width:25px;height:20px"></div>'
    box.setAttribute('include-rects-for', '.target')
  })
  await page.waitForFunction(() => events.length === 2)
  assert.deepEqual(await page.evaluate(() => ({ position: getComputedStyle(box).position,
    rects: events[1].current.rects })), {
    position: 'relative',
    rects: [
      { top: 16, right: 62, bottom: 46, left: 22, width: 40, height: 30 },
      { top: 54, right: 99, bottom: 74, left: 74, width: 25, height: 20 },
    ],
  })
  await page.evaluate(async () => { box.querySelector('.target').style.left = '28px'; await frames() })
  assert.equal(await page.evaluate(() => events.length), 2)
  await page.evaluate(() => { box.style.height = '120px' })
  await page.waitForFunction(() => events.length === 3)
  assert.deepEqual(await page.evaluate(() => ({ left: events[2].current.rects[0].left,
    changedLeft: events[2].changed.rects[0].left })), { left: 32, changedLeft: 32 })
  await page.evaluate(async () => { box.querySelectorAll('.target')[1].remove(); await frames() })
  assert.equal(await page.evaluate(() => events.length), 3)
  await page.evaluate(() => { box.style.height = '130px' })
  await page.waitForFunction(() => events.length === 4)
  assert.equal(await page.evaluate(() => events[3].current.rects.length), 1)
  assert.equal(await page.evaluate(() => events[3].changed.rects.length), 1)
  await page.evaluate(() => { box.style.height = '140px' })
  await page.waitForFunction(() => events.length === 5)
  assert.equal(await page.evaluate(() => 'rects' in events[4].changed), false)
  await page.evaluate(() => box.removeAttribute('include-rects-for'))
  assert.deepEqual(await page.evaluate(() => box.measurement.rects), [])
  await page.evaluate(async () => frames())
  assert.equal(await page.evaluate(() => events.length), 5)
})

test('includeRectsFor alone leaves Box idle while the getter stays current', async t => {
  const page = await pageFor(t, {})
  await page.evaluate(() => {
    box.innerHTML = '<div class="target" style="width:30px;height:20px"></div>'
    box.setAttribute('include-rects-for', '.target')
  })
  assert.deepEqual(await page.evaluate(async () => {
    box.querySelector('.target').style.width = '45px'
    await frames()
    return { events: events.length, rects: box.measurement.rects }
  }), { events: 0, rects: [{ top: 0, right: 45, bottom: 20, left: 0, width: 45, height: 20 }] })
})

test('JSX includeRectsFor adds rects without changing observation', async t => {
  const page = await pageFor(t, {})
  await page.evaluate(() => {
    box.remove()
    window.details = []
    renderBox({ includeRectsFor: 'div', observe: 'width', onMeasureChange: (_, detail) => details.push(detail) })
    window.box = document.querySelector('a-box')
  })
  await page.waitForFunction(() => details.length === 1)
  assert.deepEqual(await page.evaluate(() => ({ observe: box.getAttribute('observe'),
    includeRectsFor: box.getAttribute('include-rects-for'), matches: details[0].current.rects.length })),
  { observe: 'width', includeRectsFor: 'div', matches: 1 })
})

test('Ignored observation reads do not query matching descendant rects', async t => {
  const page = await pageFor(t, { observe: 'width', 'include-rects-for': '.target' })
  await page.evaluate(() => {
    box.innerHTML = '<div class="target" style="width:30px;height:20px"></div>'
    const target = box.querySelector('.target')
    window.targetRectReads = 0
    const read = target.getBoundingClientRect.bind(target)
    target.getBoundingClientRect = () => { targetRectReads++; return read() }
  })
  await page.evaluate(async () => { box.style.height = '120px'; await frames() })
  assert.deepEqual(await page.evaluate(() => ({ events: events.length, reads: targetRectReads })),
    { events: 1, reads: 0 })
  await page.evaluate(() => { box.style.width = '240px' })
  await page.waitForFunction(() => events.length === 2)
  assert.deepEqual(await page.evaluate(() => ({ reads: targetRectReads,
    rects: events[1].current.rects.length, changedHasRects: 'rects' in events[1].changed })),
  { reads: 1, rects: 1, changedHasRects: true })
})

test('Scroll observation includes updated descendant rects on each Box scroll report', async t => {
  const page = await pageFor(t, { observe: 'scroll', 'include-rects-for': '.target' })
  await page.evaluate(async () => {
    box.innerHTML = '<div class="target" style="height:600px">Content</div>'
    await frames()
  })
  assert.equal(await page.evaluate(() => events.length), 1)
  await page.evaluate(() => { box.scrollTop = 40 })
  await page.waitForFunction(() => events.length === 2)
  assert.deepEqual(await page.evaluate(() => ({ top: events[1].current.rects[0].top,
    scrollTop: events[1].current.scrollTop, changedHasRects: 'rects' in events[1].changed })),
  { top: -40, scrollTop: 40, changedHasRects: true })
  await page.evaluate(() => { box.scrollTop = 80 })
  await page.waitForFunction(() => events.length === 3)
  assert.equal(await page.evaluate(() => events[2].current.rects[0].top), -80)
})

test('Observe selects edge changes, all measurements, or disables observation', async t => {
  const page = await pageFor(t, { observe: 'edges' })
  await page.evaluate(() => { box.scrollTop = 20 })
  await page.waitForFunction(() => events.length === 2)
  await page.evaluate(async () => { box.scrollTop = 40; await frames() })
  assert.equal(await page.evaluate(() => events.length), 2)
  await page.evaluate(() => box.setAttribute('observe', 'all'))
  await page.waitForFunction(() => events.length === 3)
  await page.evaluate(() => { box.scrollTop = 60 })
  await page.waitForFunction(() => events.length === 4)
  assert.equal(await page.evaluate(() => events.at(-1).changed.scrollTop), 60)
  await page.evaluate(() => box.removeAttribute('observe'))
  await page.evaluate(async () => { box.style.width = '250px'; box.scrollTop = 80; await frames() })
  assert.equal(await page.evaluate(() => events.length), 4)
})

test('Throttling delivers the latest trailing snapshot and CSS states together', async t => {
  const page = await pageFor(t, { observe: 'all', fade: '', throttle: '250' })
  await page.evaluate(async () => {
    for (let i = 1; i <= 6; i++) {
      box.scrollTop = i * 10
      box.style.width = `${200 + i}px`
      await frames(1)
    }
  })
  assert.deepEqual(await page.evaluate(() => ({ count: events.length, hidden: box.matches(':state(hidden-start-y)') })),
    { count: 1, hidden: false })
  await page.waitForFunction(() => events.length === 2)
  const event = await page.evaluate(() => ({ last: events[1], interval: events[1].time - events[0].time,
    hidden: box.matches(':state(hidden-start-y)') }))
  assert.equal(event.last.current.width, 206)
  assert.equal(event.last.changed.scrollTop, 60)
  assert.equal(event.hidden, true)
  assert.ok(event.interval >= 240, `Unexpected interval: ${event.interval}`)
  await page.waitForTimeout(300)
  assert.equal(await page.evaluate(() => events.length), 2)
})

test('Throttling limits Box reads, descendant rect reads, and fade updates', async t => {
  const page = await pageFor(t, { observe: 'scroll', fade: '', throttle: '250', 'include-rects-for': 'div' })
  await page.evaluate(async () => {
    const target = box.querySelector('div')
    window.targetRectReads = 0
    window.boxRectReads = 0
    const read = target.getBoundingClientRect.bind(target)
    const readBox = box.getBoundingClientRect.bind(box)
    target.getBoundingClientRect = () => { targetRectReads++; return read() }
    box.getBoundingClientRect = () => { boxRectReads++; return readBox() }
    for (let i = 1; i <= 5; i++) {
      box.scrollTop = i * 10
      await frames(1)
    }
  })
  assert.deepEqual(await page.evaluate(() => ({ events: events.length, boxReads: boxRectReads,
    rectReads: targetRectReads, faded: box.matches(':state(hidden-start-y)') })),
  { events: 1, boxReads: 0, rectReads: 0, faded: false })
  await page.waitForFunction(() => events.length === 2)
  assert.deepEqual(await page.evaluate(() => ({ boxReads: boxRectReads, rectReads: targetRectReads,
    faded: box.matches(':state(hidden-start-y)'), scrollTop: events[1].current.scrollTop,
    rectTop: events[1].current.rects[0].top })),
  { boxReads: 2, rectReads: 1, faded: true, scrollTop: 50, rectTop: -50 })
})

test('A throttled change that returns to the reported value emits no duplicate', async t => {
  const page = await pageFor(t, { observe: 'size', throttle: '250' })
  await page.evaluate(async () => {
    box.style.width = '240px'
    await frames()
    box.style.width = '200px'
    await frames()
  })
  await page.waitForTimeout(350)
  assert.equal(await page.evaluate(() => events.length), 1)
})

test('Throttled rects and scroll offset come from the same final snapshot', async t => {
  const page = await pageFor(t, { observe: 'width', throttle: '250', 'include-rects-for': 'div' })
  await page.evaluate(async () => {
    box.style.width = '240px'
    await frames()
    box.scrollTop = 40
  })
  await page.waitForFunction(() => events.length === 2)
  assert.deepEqual(await page.evaluate(() => ({
    width: events[1].current.width,
    scrollTop: events[1].current.scrollTop,
    top: events[1].current.rects[0].top,
  })), { width: 240, scrollTop: 40, top: -40 })
})

test('Pending reports are cancelled on disconnect, observation stop, and viewport exit', async t => {
  for (const stop of ['disconnect', 'observe', 'viewport']) {
    const page = await pageFor(t, { observe: 'size', throttle: '250' })
    await page.evaluate(async stop => {
      box.style.width = '240px'
      await frames()
      if (stop === 'disconnect') box.remove()
      if (stop === 'observe') box.removeAttribute('observe')
      if (stop === 'viewport') box.style.marginTop = '2000px'
      await frames()
    }, stop)
    await page.waitForTimeout(350)
    assert.equal(await page.evaluate(() => events.length), 1, stop)
    await page.evaluate(stop => {
      if (stop === 'disconnect') document.querySelector('#mount').append(box)
      if (stop === 'observe') box.setAttribute('observe', 'size')
      if (stop === 'viewport') box.style.marginTop = '0'
    }, stop)
    await page.waitForFunction(() => events.length === 2)
    assert.equal(await page.evaluate(() => events[1].current.width), 240)
    await page.close()
  }
})

test('observe-offscreen keeps measurements active and can return to viewport pausing', async t => {
  const page = await pageFor(t, { observe: 'size', 'observe-offscreen': '' })
  await page.evaluate(async () => {
    box.style.marginTop = '2000px'
    await frames(4)
    box.style.width = '240px'
  })
  await page.waitForFunction(() => events.length === 2)
  assert.equal(await page.evaluate(() => events[1].current.width), 240)

  await page.evaluate(async () => {
    box.removeAttribute('observe-offscreen')
    await frames(4)
    box.style.width = '260px'
  })
  await page.waitForTimeout(100)
  assert.equal(await page.evaluate(() => events.length), 2)
  await page.evaluate(() => { box.style.marginTop = '0' })
  await page.waitForFunction(() => events.length === 3)
  assert.equal(await page.evaluate(() => events[2].current.width), 260)
})

test('Changing throttle preserves a pending change and invalid intervals stay frame-based', async t => {
  const page = await pageFor(t, { observe: 'size', throttle: '1000' })
  await page.evaluate(async () => {
    box.style.width = '240px'
    await frames()
    box.setAttribute('throttle', '0')
  })
  await page.waitForFunction(() => events.length === 2)
  assert.equal(await page.evaluate(() => events[1].changed.width), 240)
  for (const interval of ['-10', 'NaN', 'Infinity', 'nonsense']) {
    await page.evaluate(async interval => {
      box.setAttribute('throttle', interval)
      box.style.width = `${box.measurement.width + 1}px`
      await frames()
    }, interval)
  }
  assert.equal(await page.evaluate(() => events.length), 6)
  await page.waitForTimeout(1100)
  assert.equal(await page.evaluate(() => events.length), 6)
})

test('Truncation tooltips read unobserved Boxes on demand', async t => {
  const page = await pageFor(t, {})
  assert.deepEqual(await page.evaluate(async () => {
    let reads = 0
    const read = box.getBoundingClientRect.bind(box)
    box.getBoundingClientRect = () => { reads++; return read() }
    const tooltip = document.createElement('a-tooltip')
    tooltip.setAttribute('truncated-only', '')
    tooltip.textContent = 'Clipped content'
    box.append(tooltip)
    await frames()
    const idleReads = reads
    tooltip.show()
    const shown = tooltip.shadowRoot.querySelector('[popover]').matches(':popover-open')
    tooltip.remove()
    box.firstElementChild.style.cssText = 'width:40px;height:40px'
    box.append(tooltip)
    tooltip.show()
    const hidden = !tooltip.shadowRoot.querySelector('[popover]').matches(':popover-open')
    const truncated = box.isTruncated
    const afterRead = reads
    box.firstElementChild.style.height = '800px'
    await frames()
    return { idleReads, shown, hidden, truncated, idleAfterRead: reads === afterRead, events: events.length }
  }), { idleReads: 0, shown: true, hidden: true, truncated: false, idleAfterRead: true, events: 0 })
})

test('JSX Box serializes observation options and unwraps measurement events', async t => {
  const page = await pageFor(t, {})
  await page.evaluate(() => {
    box.remove()
    window.details = []
    renderBox({ observe: 'scroll', observeOffscreen: true, throttle: 100,
      onMeasureChange: (_, detail) => details.push(detail) })
    window.box = document.querySelector('a-box')
  })
  await page.waitForFunction(() => details.length === 1)
  assert.deepEqual(await page.evaluate(() => ['observe', 'observe-offscreen', 'throttle'].map(name => box.getAttribute(name))),
    ['scroll', '', '100'])
  await page.evaluate(() => { box.scrollTop = 40 })
  await page.waitForFunction(() => details.length === 2)
  assert.equal(await page.evaluate(() => details[1].changed.scrollTop), 40)
})

test('Width and height observation report only the selected dimension', async t => {
  for (const dimension of ['width', 'height']) {
    const page = await pageFor(t, { observe: dimension })
    await page.evaluate(async dimension => {
      box.style[dimension === 'width' ? 'height' : 'width'] = '250px'
      box.scrollTop = 30
      await frames()
    }, dimension)
    assert.equal(await page.evaluate(() => events.length), 1, dimension)
    await page.evaluate(dimension => { box.style[dimension] = '300px' }, dimension)
    await page.waitForFunction(() => events.length === 2)
    assert.equal(await page.evaluate(dimension => events[1].changed[dimension], dimension), 300)
    await page.close()
  }
})

test('Scroll, hidden edges, and overflow select independent triggers and combine with size', async t => {
  const page = await pageFor(t, { observe: 'scroll' })
  await page.evaluate(async () => { box.style.width = '220px'; await frames() })
  assert.equal(await page.evaluate(() => events.length), 1)
  await page.evaluate(() => { box.scrollTop = 20 })
  await page.waitForFunction(() => events.length === 2)
  await page.evaluate(() => box.setAttribute('observe', 'overflow'))
  await page.waitForFunction(() => events.length === 3)
  await page.evaluate(async () => { box.scrollTop = 40; await frames() })
  assert.equal(await page.evaluate(() => events.length), 3, 'Mid-scroll offsets are excluded from overflow')
  await page.evaluate(async () => { box.scrollTop = 500; await frames() })
  assert.equal(await page.evaluate(() => events.length), 3, 'Overflow does not report hidden-edge changes')
  await page.evaluate(() => box.setAttribute('observe', 'edges'))
  await page.waitForFunction(() => events.length === 4)
  await page.evaluate(() => { box.scrollTop = 480 })
  await page.waitForFunction(() => events.length === 5)
  assert.equal(await page.evaluate(() => events.at(-1).changed.hiddenEndY), true)
  await page.evaluate(async () => { box.scrollTop = 460; await frames() })
  assert.equal(await page.evaluate(() => events.length), 5, 'Hidden edges do not report each offset')
  await page.evaluate(() => box.setAttribute('observe', 'overflow'))
  await page.waitForFunction(() => events.length === 6)
  await page.evaluate(() => { box.firstElementChild.style.height = '700px' })
  await page.waitForFunction(() => events.length === 7)
  assert.equal(await page.evaluate(() => events.at(-1).changed.scrollHeight), 700)
  await page.evaluate(() => box.setAttribute('observe', 'size scroll'))
  await page.waitForFunction(() => events.length === 8)
  await page.evaluate(() => { box.style.width = '240px' })
  await page.waitForFunction(() => events.length === 9)
  await page.evaluate(() => { box.scrollTop = 60 })
  await page.waitForFunction(() => events.length === 10)
})

test('JSX context handlers preserve selected fields and default both handlers to size plus context', async t => {
  const page = await pageFor(t, {})
  await page.evaluate(() => {
    box.remove()
    window.details = []
    window.contexts = []
    window.handlers = { onMeasureChange: (_, detail) => details.push(detail),
      onContextChange: (_, detail) => contexts.push(detail) }
    renderBox({ ...handlers, observe: 'width' })
    window.box = document.querySelector('a-box')
  })
  await page.waitForFunction(() => details.length === 1 && contexts.length === 1)
  assert.equal(await page.evaluate(() => box.getAttribute('observe')), 'width context')
  await page.evaluate(async () => {
    box.style.height = '140px'
    box.scrollTop = 20
    await frames()
    box.tabIndex = 0
    box.focus()
  })
  await page.waitForFunction(() => contexts.at(-1).current.focusWithin)
  assert.equal(await page.evaluate(() => details.length), 1)
  await page.evaluate(() => { box.style.width = '240px' })
  await page.waitForFunction(() => details.length === 2)
  await page.evaluate(() => renderBox(handlers))
  await page.waitForFunction(() => details.length === 3)
  assert.equal(await page.evaluate(() => box.getAttribute('observe')), 'size context')
  await page.evaluate(async () => { box.scrollTop = 40; await frames() })
  assert.equal(await page.evaluate(() => details.length), 3)
  await page.evaluate(() => { box.style.height = '160px' })
  await page.waitForFunction(() => details.length === 4)
})

test('Fade alone updates CSS states without selecting measurement events', async t => {
  const page = await pageFor(t, { fade: '' })
  await page.evaluate(async () => { box.scrollTop = 30; await frames() })
  assert.equal(await page.evaluate(() => box.matches(':state(hidden-start-y)')), true)
  assert.equal(await page.evaluate(() => events.length), 0)
  await page.evaluate(() => box.setAttribute('observe', ''))
  await page.waitForFunction(() => events.length === 1)
  await page.evaluate(() => { box.scrollTop = 60 })
  await page.waitForFunction(() => events.length === 2)
})

test('Fade-only scroll reads coalesce and apply the final edge state', async t => {
  const page = await pageFor(t, { fade: '' })
  await page.clock.install()
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1_000)))
  await page.evaluate(() => {
    window.fadeReads = 0
    const read = box.getBoundingClientRect.bind(box)
    box.getBoundingClientRect = () => {
      fadeReads++
      return read()
    }
    window.scrollBox = top => {
      box.scrollTop = top
      box.dispatchEvent(new Event('scroll'))
    }
    scrollBox(30)
  })
  const state = () => page.evaluate(() => ({
    reads: fadeReads,
    hiddenEnd: box.matches(':state(hidden-end-y)'),
  }))
  await page.clock.runFor(20)
  assert.deepEqual(await state(), { reads: 1, hiddenEnd: true })

  await page.evaluate(() => scrollBox(500))
  await page.clock.runFor(20)
  assert.deepEqual(await state(), { reads: 1, hiddenEnd: true })
  await page.clock.runFor(80)
  assert.deepEqual(await state(), { reads: 2, hiddenEnd: false })

  await page.evaluate(() => { box.setAttribute('throttle', '0') })
  await page.clock.runFor(20)
  await page.evaluate(() => {
    fadeReads = 0
    scrollBox(30)
  })
  await page.clock.runFor(20)
  await page.evaluate(() => scrollBox(500))
  await page.clock.runFor(20)
  assert.deepEqual(await state(), { reads: 2, hiddenEnd: false })
})

test('Fade mask appears for hidden content and leaves after the edge clears', async t => {
  const page = await pageFor(t, {})
  const result = await page.evaluate(async () => {
    box.remove()
    window.box = document.createElement('a-box')
    box.setAttribute('fade', '')
    box.innerHTML = '<div style="height:50px">Content</div>'
    document.querySelector('#mount').append(box)
    await frames()
    const rest = { active: box.matches(':state(fade-mask-active)'), mask: getComputedStyle(box).maskImage }
    const transitions = []
    box.addEventListener('transitionrun', event => transitions.push(event.propertyName))

    box.firstElementChild.style.height = '600px'
    await new Promise(resolve => {
      const check = () => box.matches(':state(hidden-end-y)') ? resolve() : requestAnimationFrame(check)
      check()
    })
    const hidden = { active: box.matches(':state(fade-mask-active)'), mask: getComputedStyle(box).maskImage }
    await frames()

    box.firstElementChild.style.height = '50px'
    await new Promise(resolve => {
      const check = () => !box.matches(':state(hidden-end-y)') ? resolve() : requestAnimationFrame(check)
      check()
    })
    const exiting = box.matches(':state(fade-mask-active)')
    await new Promise(resolve => setTimeout(resolve, 180))
    const cleared = { active: box.matches(':state(fade-mask-active)'), mask: getComputedStyle(box).maskImage }
    return { rest, hidden, exiting, cleared, transitions }
  })
  assert.deepEqual(result.rest, { active: false, mask: 'none' })
  assert.equal(result.hidden.active, true)
  assert.notEqual(result.hidden.mask, 'none')
  assert.ok(result.transitions.includes('--box-fade-end-y-strength'))
  assert.equal(result.exiting, true)
  assert.deepEqual(result.cleared, { active: false, mask: 'none' })
})

test('Typed JSX observation arrays accept any order and duplicates', async t => {
  const page = await pageFor(t, {})
  await page.evaluate(() => {
    box.remove()
    window.details = []
    window.handler = (_, detail) => details.push(detail)
    renderBox({ observe: ['edges', 'size', 'edges'], onMeasureChange: handler })
    window.box = document.querySelector('a-box')
  })
  await page.waitForFunction(() => details.length === 1)
  assert.equal(await page.evaluate(() => box.getAttribute('observe')), 'edges size')
  await page.evaluate(async () => {
    renderBox({ observe: ['size', 'edges'], onMeasureChange: handler })
    await frames()
  })
  assert.equal(await page.evaluate(() => details.length), 1, 'Reordering does not reinitialize the selection')
  await page.evaluate(() => { box.scrollTop = 20 })
  await page.waitForFunction(() => details.length === 2)
  await page.evaluate(async () => { box.scrollTop = 40; await frames() })
  assert.equal(await page.evaluate(() => details.length), 2)
  await page.evaluate(() => { box.style.width = '240px' })
  await page.waitForFunction(() => details.length === 3)
})

test('Size skips content reads and overflow skips scroll reads; live changes release the listeners', async t => {
  const page = await pageFor(t, { observe: 'size' })
  await page.evaluate(() => {
    window.reads = 0
    const read = box.getBoundingClientRect.bind(box)
    box.getBoundingClientRect = () => { reads++; return read() }
  })
  assert.equal(await page.evaluate(async () => {
    box.scrollTop = 20
    box.firstElementChild.style.height = '700px'
    box.firstElementChild.textContent = 'Changed content'
    await frames()
    return reads
  }), 0)
  await page.evaluate(() => box.setAttribute('observe', 'overflow'))
  await page.waitForFunction(() => events.length === 2)
  await page.evaluate(async () => { await frames(); reads = 0; box.scrollTop = 40; await frames() })
  assert.equal(await page.evaluate(() => reads), 0)
  await page.evaluate(() => { box.firstElementChild.style.height = '800px' })
  await page.waitForFunction(() => events.length === 3)
  assert.ok(await page.evaluate(() => reads > 0))
  await page.evaluate(() => box.setAttribute('observe', 'edges'))
  await page.waitForFunction(() => events.length === 4)
  await page.evaluate(async () => { await frames(); reads = 0; box.scrollTop = 60; await frames() })
  assert.ok(await page.evaluate(() => reads > 0), 'Hidden edges still need scroll measurements')
  assert.equal(await page.evaluate(() => events.length), 4, 'Mid-scroll measurements produce no edge events')
  await page.evaluate(() => box.setAttribute('observe', 'size'))
  await page.waitForFunction(() => events.length === 5)
  await page.evaluate(async () => {
    await frames()
    reads = 0
    box.scrollTop = 80
    box.firstElementChild.style.height = '900px'
    box.firstElementChild.textContent = 'Changed again'
    await frames()
  })
  assert.equal(await page.evaluate(() => reads), 0, 'Returning to size stops both content and scroll observation')
})

test('Reordering equivalent observation tokens preserves the throttle window', async t => {
  const page = await pageFor(t, { observe: 'width height', throttle: '300' })
  await page.evaluate(async () => {
    box.style.width = '240px'
    await frames()
    box.setAttribute('observe', 'height width height')
    await frames()
  })
  assert.equal(await page.evaluate(() => events.length), 1)
  await page.waitForFunction(() => events.length === 2)
  assert.ok(await page.evaluate(() => events[1].time - events[0].time >= 290))
  assert.equal(await page.evaluate(() => events[1].changed.width), 240)
})
