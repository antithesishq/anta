import { Button, Icon, Input, Switch, Tabs, type ButtonProps, type IconProps, type TabOption } from '@antadesign/anta'
import { useState } from 'preact/hooks'
import styles from './HomeButtonPlayground.module.css'

type Priority = Extract<ButtonProps['priority'], 'primary' | 'secondary' | 'tertiary'>
type Size = NonNullable<ButtonProps['size']>

const tones = ['neutral', 'brand', 'info', 'success', 'warning', 'critical'] as const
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

function quoteJsx(value: string) {
  return '"' + value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;') + '"'
}

export default function HomeButtonPlayground() {
  const [customColor, setCustomColor] = useState('#e5489d')
  const [tone, setTone] = useState<typeof tones[number] | 'custom'>('custom')
  const [icon, setIcon] = useState<IconProps['shape']>('send')
  const [showIcon, setShowIcon] = useState(true)
  const [label, setLabel] = useState('Ship it')
  const [priority, setPriority] = useState<Priority>('primary')
  const [size, setSize] = useState<Size>('large')
  const [loading, setLoading] = useState(false)
  const [disabled, setDisabled] = useState(false)

  const buttonTone = tone === 'custom' ? customColor : tone
  const buttonIcon = showIcon ? icon : undefined
  const emptyButton = !label && !buttonIcon
  const code = [
    '<Button',
    `tone=${quoteJsx(buttonTone)}`,
    `priority=${quoteJsx(priority)}`,
    `size=${quoteJsx(size)}`,
    buttonIcon && `icon=${quoteJsx(buttonIcon)}`,
    label && `label=${quoteJsx(label)}`,
    emptyButton && 'aria-label="Preview button"',
    loading && 'loading',
    disabled && 'disabled',
    '/>',
  ].filter(Boolean).join(' ')

  return (
    <section className={styles.playground} aria-label="Button playground" data-no-search>
      <div className={styles.preview}>
        <div className={styles.stage}>
          <Button
            tone={buttonTone}
            priority={priority}
            size={size}
            icon={buttonIcon}
            label={label || undefined}
            aria-label={emptyButton ? 'Preview button' : undefined}
            loading={loading}
            disabled={disabled}
          />
        </div>
        <code className={styles.code} title={code}>{code}</code>
      </div>
      <div className={styles.controls}>
        <div className={styles.cell}>
          <div className={styles.cellHeading}><span>Tone</span><span>{buttonTone}</span></div>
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
                onClick={() => setTone(value)}
              />
            ))}
            <div className={styles.customSwatch} data-selected={tone === 'custom' ? '' : undefined}>
              <Icon shape="check" size={14} />
              <input
                type="color"
                value={customColor}
                aria-label="Custom button color"
                title="Custom button color"
                onClick={() => setTone('custom')}
                onInput={event => {
                  setCustomColor(event.currentTarget.value)
                  setTone('custom')
                }}
              />
            </div>
          </div>
        </div>

        <div className={styles.cell}>
          <div className={styles.cellHeading}>
            <span>Icon</span>
            <Switch aria-label="Show icon" size="small" round tone="brand" checked={showIcon} onStateChange={(_, { next }) => setShowIcon(next)} />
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
                disabled={!showIcon}
                onClick={() => setIcon(shape)}
              />
            ))}
          </div>
        </div>

        <div className={styles.cell}>
          <div className={styles.cellHeading}><span>Label</span></div>
          <Input aria-label="Button label" size="small" value={label} onValueChange={(_, { value }) => setLabel(value)} />
        </div>

        <div className={styles.cell}>
          <div className={styles.cellHeading}><span>Priority</span><span>{priority}</span></div>
          <Tabs label="Button priority" size="small" round fill value={priority} options={priorities} onStateChange={(_, { next }) => {
            if (next) setPriority(next as Priority)
          }} />
        </div>

        <div className={styles.cell}>
          <div className={styles.cellHeading}><span>Size</span><span>{size}</span></div>
          <Tabs label="Button size" size="small" round fill value={size} options={sizes} onStateChange={(_, { next }) => {
            if (next) setSize(next as Size)
          }} />
        </div>

        <div className={styles.toggles}>
          <div className={styles.toggleRow}>
            <span>Loading</span>
            <Switch aria-label="Loading" size="small" round tone="brand" toneScope="selected" checked={loading} onStateChange={(_, { next }) => setLoading(next)} />
          </div>
          <div className={styles.toggleRow}>
            <span>Disabled</span>
            <Switch aria-label="Disabled" size="small" round tone="brand" toneScope="selected" checked={disabled} onStateChange={(_, { next }) => setDisabled(next)} />
          </div>
        </div>
      </div>
    </section>
  )
}
