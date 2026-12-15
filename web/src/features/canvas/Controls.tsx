import {
  ArrowUpRight,
  Circle,
  Diamond,
  Hand,
  MousePointer2,
  Square,
  StickyNote,
  Type,
  type LucideIcon,
} from 'lucide-react'
import type { Kind } from './model'

export type Tool = 'select' | 'pan' | 'arrow' | Kind
const tools: [Tool, string, LucideIcon][] = [
  ['select', 'Select', MousePointer2],
  ['pan', 'Pan', Hand],
  ['rectangle', 'Rectangle', Square],
  ['ellipse', 'Ellipse', Circle],
  ['diamond', 'Diamond', Diamond],
  ['sticky', 'Sticky note', StickyNote],
  ['text', 'Text', Type],
  ['arrow', 'Arrow', ArrowUpRight],
]

type ActionProps = {
  label: string
  icon: LucideIcon
  active?: boolean
  disabled?: boolean
  run: () => void
}
export function Action({ label, icon: Icon, active, disabled, run }: ActionProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={run}
    >
      <Icon size={17} aria-hidden />
    </button>
  )
}

export function Tools({
  tool,
  choose,
  full,
  arrowFull,
}: {
  tool: Tool
  choose: (tool: Tool) => void
  full: boolean
  arrowFull: boolean
}) {
  return (
    <div className="tc-controls" role="group" aria-label="Drawing tools">
      {tools.map(([key, label, icon]) => (
        <Action
          key={key}
          label={label}
          icon={icon}
          active={key === tool}
          disabled={key === 'arrow' ? arrowFull : key !== 'pan' && key !== 'select' && full}
          run={() => choose(key)}
        />
      ))}
    </div>
  )
}
