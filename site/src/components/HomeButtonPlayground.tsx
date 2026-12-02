import { Button, Icon, Input, Switch, Tabs, Text, type ButtonProps, type IconProps, type TabOption } from '@antadesign/anta'
import { useEffect, useRef, useState } from 'preact/hooks'
import styles from './HomeButtonPlayground.module.css'

type Priority = Extract<ButtonProps['priority'], 'primary' | 'secondary' | 'tertiary'>
type Size = NonNullable<ButtonProps['size']>

const tones = ['neutral', 'brand', 'info', 'success', 'warning', 'critical'] as const
const backgrounds = ['bg-1', 'bg-2', 'bg-3', 'bg-4'] as const
const icons = [
  { shape: 'check', label: 'Check' },
  { shape: 'x', label: 'Close' },
  { shape: 'send', label: 'Send' },
  { shape: 'download', label: 'Download' },
  { shape: 'sparkles', label: 'Sparkles' },
  { shape: 'tag', label: 'Tag' },
] satisfies { shape: IconProps['shape']; label: string }[]

const priorities: TabOption[] = ['primary', 'secondary', 'tertiary'].map(value => ({ value, label: value }))
const sizes: TabOption[] = ['small', 'medium', 'large'].map(value => ({ value, label: value }))

interface PreviewState {
  tone: typeof tones[number] | 'custom'
  icon?: IconProps['shape']
  trailing: boolean
  label: string
  priority: Priority
  size: Size
  loading: boolean
  disabled: boolean
}

const opening: PreviewState = {
  tone: 'neutral',
  icon: 'send',
  trailing: false,
  label: '',
  priority: 'secondary',
  size: 'medium',
  loading: false,
  disabled: false,
}

interface DemoStep {
  target: string
  changes?: Partial<PreviewState>
  hold?: number
}

const demoTimeScale = 3
const cursorTravel = 270 * demoTimeScale
const hoverTime = 140
const pressTime = 120
const previewButton = '[data-demo-preview]'
const labelInput = '[data-demo-label]'
const demoSteps: DemoStep[] = [
  { target: previewButton },
  { target: labelInput, changes: { label: 'Save draft' } },
  { target: '[aria-label="Button priority"] [value="tertiary"]', changes: { priority: 'tertiary' } },
  { target: '[aria-label="info"]', changes: { tone: 'info' } },
  { target: '[aria-label="Check"]', changes: { icon: 'check' } },
  { target: '[aria-label="Check"]', changes: { icon: undefined } },
  { target: '[aria-label="Send"]', changes: { icon: 'send' } },
  { target: '[aria-label="Trailing"]', changes: { trailing: true } },
  { target: labelInput, changes: { label: 'Ship it' } },
  { target: '[aria-label="Button priority"] [value="primary"]', changes: { priority: 'primary' } },
  { target: '[aria-label="Button size"] [value="large"]', changes: { size: 'large' } },
  { target: '[aria-label="Custom button color"]', changes: { tone: 'custom' }, hold: 480 },
  { target: previewButton },
  { target: '[aria-label="Loading"]', changes: { loading: true }, hold: 650 },
  { target: '[aria-label="Loading"]', changes: { loading: false } },
  { target: '[aria-label="Disabled"]', changes: { disabled: true }, hold: 500 },
  { target: '[aria-label="Disabled"]', changes: { disabled: false } },
  { target: '[aria-label="Trailing"]', changes: { trailing: false } },
  { target: '[aria-label="neutral"]', changes: { tone: 'neutral' } },
  { target: '[aria-label="Button priority"] [value="secondary"]', changes: { priority: 'secondary' } },
  { target: labelInput, changes: { label: '' } },
  { target: '[aria-label="Button size"] [value="small"]', changes: { size: 'small' }, hold: 150 },
  { target: '[aria-label="Button size"] [value="medium"]', changes: { size: 'medium' }, hold: 500 },
]

function quoteJsx(value: string) {
  return '"' + value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;') + '"'
}

export default function HomeButtonPlayground() {
  const root = useRef<HTMLElement>(null)
  const nextStep = useRef<number | undefined>(undefined)
  const [playing, setPlaying] = useState(true)
  const [visible, setVisible] = useState(false)
  const [mouseOver, setMouseOver] = useState(false)
  const [cursor, setCursor] = useState<{ x: number; y: number; pressed: boolean }>()
  const [preview, setPreview] = useState(opening)
  const [background, setBackground] = useState<typeof backgrounds[number]>('bg-1')
  const [customColor, setCustomColor] = useState('#e5489d')
  const { tone, icon, trailing, label, priority, size, loading, disabled } = preview
  const updatePreview = (changes: Partial<PreviewState>) => setPreview(current => ({ ...current, ...changes }))
  const running = playing && visible && !mouseOver

  useEffect(() => {
    const element = root.current
    if (!element) return

    setMouseOver(matchMedia('(any-hover: hover)').matches && element.matches(':hover'))

    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const respectMotion = () => {
      if (motion.matches) setPlaying(false)
    }
    respectMotion()
    motion.addEventListener('change', respectMotion)

    let inView = false
    const updateVisibility = () => setVisible(inView && !document.hidden)
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.intersectionRatio >= 0.5
      updateVisibility()
    }, { threshold: 0.5 })
    observer.observe(element)
    document.addEventListener('visibilitychange', updateVisibility)
    return () => {
      observer.disconnect()
      motion.removeEventListener('change', respectMotion)
      document.removeEventListener('visibilitychange', updateVisibility)
    }
  }, [])

  useEffect(() => {
    const element = root.current
    if (!running || !element) return

    let highlighted: HTMLElement | undefined
    let timer = window.setTimeout(move, nextStep.current === undefined ? 400 * demoTimeScale : 0)

    function move() {
      highlighted?.removeAttribute('data-demo-interaction')
      const index = nextStep.current ?? 0
      nextStep.current = index
      const following = (index + 1) % demoSteps.length
      const step = demoSteps[index]
      const target = element?.querySelector<HTMLElement>(step.target)
      const bounds = element?.getBoundingClientRect()
      if (!bounds) return
      if (!target) {
        setCursor(undefined)
        nextStep.current = following
        timer = window.setTimeout(move, cursorTravel)
        return
      }

      const rect = target.getBoundingClientRect()
      let x = rect.left + rect.width / 2
      if (target.getAttribute('role') === 'switch') {
        const style = getComputedStyle(target)
        const inset = parseFloat(style.paddingInlineEnd) + 13
        x = style.direction === 'rtl' ? rect.left + inset : rect.right - inset
      }
      const point = { x: x - bounds.left, y: rect.top + rect.height / 2 - bounds.top }
      setCursor({ ...point, pressed: false })
      timer = window.setTimeout(() => {
        highlighted = target
        target.setAttribute('data-demo-interaction', 'hover')
        timer = window.setTimeout(() => {
          target.setAttribute('data-demo-interaction', 'active')
          setCursor({ ...point, pressed: true })
          timer = window.setTimeout(() => {
            target.setAttribute('data-demo-interaction', 'hover')
            if (step.changes) setPreview(current => ({ ...current, ...step.changes }))
            nextStep.current = following
            timer = window.setTimeout(move, (step.hold ?? 200) * demoTimeScale - hoverTime - pressTime)
          }, pressTime)
        }, hoverTime)
      }, cursorTravel)
    }

    return () => {
      window.clearTimeout(timer)
      highlighted?.removeAttribute('data-demo-interaction')
    }
  }, [running])

  function stopForInteraction(event: Event) {
    if (event.target instanceof Element && event.target.closest('[data-preview-background-picker]')) return
    setPlaying(false)
  }

  const buttonTone = tone === 'custom' ? customColor : tone
  const buttonLabel = label.trim() ? label : undefined
  const props: [name: string, value: string | boolean | undefined][] = [
    ['tone', buttonTone],
    ['priority', priority],
    ['size', size],
    [trailing ? 'iconTrailing' : 'icon', icon],
    buttonLabel ? ['label', buttonLabel] : ['aria-label', 'Preview button'],
    ['loading', loading],
    ['disabled', disabled],
  ]
  const attributes = props
    .filter(([, value]) => value !== undefined && value !== false)
    .map(([name, value]) => ({ name, literal: typeof value === 'string' ? quoteJsx(value) : undefined }))

  return (
    <section
      ref={root}
      className={styles.playground}
      aria-label="Button playground"
      data-no-search
      onPointerEnter={event => {
        if (event.pointerType !== 'mouse') return
        setMouseOver(true)
        setCursor(current => current && { ...current, pressed: false })
      }}
      onPointerLeave={event => {
        if (event.pointerType === 'mouse') setMouseOver(false)
      }}
      onPointerDownCapture={stopForInteraction}
      onFocusCapture={stopForInteraction}
    >
      <div className={styles.preview} style={{ '--preview-background': `var(--${background})` }}>
        <div className={styles.previewHeader}>
          <Text className={styles.previewLabel} size="small" priority="quaternary" aria-disabled="true">Button component demo, key options</Text>
          <div className={styles.backgroundPicker} role="group" aria-label="Preview background" data-preview-background-picker>
            {backgrounds.map(surface => (
              <Button
                key={surface}
                className={styles.backgroundSwatch}
                style={{ ['--swatch-background' as string]: `var(--${surface})` }}
                size="small"
                round
                icon="check"
                aria-label={surface}
                aria-pressed={surface === background}
                title={surface}
                onClick={() => setBackground(surface)}
              />
            ))}
          </div>
        </div>
        <div className={styles.stage}>
          <Button
            data-demo-preview
            tone={buttonTone}
            {...(priority === 'tertiary' ? { priority: 'tertiary' as const } : { priority })}
            size={size}
            icon={trailing ? undefined : icon}
            iconTrailing={trailing ? icon : undefined}
            label={buttonLabel}
            aria-label={buttonLabel ? undefined : 'Preview button'}
            loading={loading}
            disabled={disabled}
          />
        </div>
        <code className={styles.code} data-no-copy>
          {'<'}<span className={styles.codeTag}>Button</span>
          {attributes.map(({ name, literal }) => (
            <span key={name}>
              {' '}{name}{literal && (<>{'='}<span className={styles.codeString}>{literal}</span></>)}
            </span>
          ))}
          {' />'}
        </code>
      </div>
      <div className={styles.controls}>
        <div className={styles.cell}>
          <div className={styles.cellHeading}><span>Tone</span><span className={styles.cellValue}>{buttonTone}</span></div>
          <div className={styles.choices} role="group" aria-label="Button tone">
            {tones.map(value => (
              <Button
                key={value}
                className={styles.swatch}
                priority="primary"
                size="small"
                round
                tone={value}
                icon="check"
                aria-label={value}
                aria-pressed={value === tone}
                title={value}
                selected={value === tone}
                onClick={() => updatePreview({ tone: value })}
              />
            ))}
            <div className={styles.customSwatch} data-selected={tone === 'custom' ? '' : undefined}>
              <Icon shape="check" size={14} />
              <input
                type="color"
                value={customColor}
                aria-label="Custom button color"
                title="Custom button color"
                onClick={() => updatePreview({ tone: 'custom' })}
                onInput={event => {
                  setCustomColor(event.currentTarget.value)
                  updatePreview({ tone: 'custom' })
                }}
              />
            </div>
          </div>
        </div>

        <div className={styles.cell}>
          <div className={styles.cellHeading}>
            <span>Icon</span>
            <Switch
              className={styles.trailing}
              label="Trailing"
              labelPosition="start"
              size="small"
              round
              tone="brand"
              toneScope="selected"
              checked={trailing}
              onStateChange={(_, { next }) => updatePreview({ trailing: next })}
            />
          </div>
          <div className={styles.choices} role="group" aria-label="Button icon">
            {icons.map(({ shape, label }) => (
              <Button
                key={shape}
                priority="tertiary"
                size="small"
                round
                icon={shape}
                aria-label={label}
                aria-pressed={shape === icon}
                title={label}
                selected={shape === icon}
                onClick={() => setPreview(current => ({ ...current, icon: current.icon === shape ? undefined : shape }))}
              />
            ))}
          </div>
        </div>

        <div className={`${styles.cell} ${styles.labelCell}`}>
          <div className={styles.cellHeading}><span>Label</span></div>
          <Input data-demo-label aria-label="Button label" size="small" value={label} onValueChange={(_, { value }) => updatePreview({ label: value })} />
        </div>

        <div className={styles.cell}>
          <div className={styles.cellHeading}><span>Priority</span><span className={styles.cellValue}>{priority}</span></div>
          <Tabs label="Button priority" size="small" round fill value={priority} options={priorities} onStateChange={(_, { next }) => {
            if (next) updatePreview({ priority: next as Priority })
          }} />
        </div>

        <div className={styles.cell}>
          <div className={styles.cellHeading}><span>Size</span><span className={styles.cellValue}>{size}</span></div>
          <Tabs label="Button size" size="small" round fill value={size} options={sizes} onStateChange={(_, { next }) => {
            if (next) updatePreview({ size: next as Size })
          }} />
        </div>

        <div className={styles.toggles}>
          <Switch
            className={styles.toggleRow}
            label="Loading"
            labelPosition="start"
            size="small"
            round
            tone="brand"
            toneScope="selected"
            checked={loading}
            onStateChange={(_, { next }) => updatePreview({ loading: next })}
          />
          <Switch
            className={styles.toggleRow}
            label="Disabled"
            labelPosition="start"
            size="small"
            round
            tone="brand"
            toneScope="selected"
            checked={disabled}
            onStateChange={(_, { next }) => updatePreview({ disabled: next })}
          />
        </div>
      </div>
      {cursor && (
        <div
          className={styles.cursor}
          aria-hidden="true"
          data-pressed={running && cursor.pressed ? '' : undefined}
          style={{
            '--demo-time-scale': demoTimeScale,
            transform: `translate3d(${cursor.x}px, ${cursor.y}px, 0)`,
            visibility: running ? undefined : 'hidden',
          }}
        >
          <svg width="22" height="22" viewBox="0 0 22 22">
            <path
              d="M0 0 8 18 0 14 -8 18 Z"
              transform="translate(1.5 1.5) rotate(-40)"
              fill="black"
              stroke="white"
              stroke-width="1.5"
              stroke-linejoin="round"
            />
          </svg>
        </div>
      )}
    </section>
  )
}
