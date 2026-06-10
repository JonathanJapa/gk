'use client'

const PHASES = [
  { value: 'default',      label: 'Mentoria'      },
  { value: 'briefing',     label: 'ARCHON-01'     },
  { value: 'techbriefing', label: 'Empire Forge'  },
  { value: 'design',       label: 'Design'        },
  { value: 'build',        label: 'Build'         },
  { value: 'ship',         label: 'Ship'          },
] as const

type Phase = (typeof PHASES)[number]['value']

interface PhaseSelectorProps {
  phase: Phase
  onChange: (phase: Phase) => void
  compact?: boolean
}

export default function PhaseSelector({ phase, onChange, compact = false }: PhaseSelectorProps) {
  if (compact) {
    return (
      <select
        value={phase}
        onChange={(e) => onChange(e.target.value as Phase)}
        className="bg-stone-800 border border-stone-700 text-stone-300 text-sm rounded px-2 py-1 focus:outline-none focus:border-emerald-700"
      >
        {PHASES.map((p) => (
          <option key={p.value} value={p.value}>
            {p.label}
          </option>
        ))}
      </select>
    )
  }

  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-stone-500 text-[10px] font-mono uppercase tracking-widest mb-1">
        Fase
      </span>
      {PHASES.map((p) => {
        const active = p.value === phase
        return (
          <button
            key={p.value}
            onClick={() => onChange(p.value)}
            className={[
              'text-left text-sm px-3 py-1.5 rounded transition-colors',
              active
                ? 'bg-emerald-900/40 text-emerald-300 font-medium'
                : 'text-stone-400 hover:bg-stone-800 hover:text-stone-200',
            ].join(' ')}
          >
            {p.label}
          </button>
        )
      })}
    </div>
  )
}
