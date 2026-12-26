import { fingerMoves, type Fingering } from '../music/chords'
import { type Finger, FINGER_NAMES, type Position, STRING_LETTERS, STRING_NAMES, STRINGS } from '../music/notes'
import { settings } from '../progress/store'

const ROW = 54
const TOP = 34
const R = 23

/** Fingers on the neck. `muted` is only given for chords, which also show open strings. */
export type Shape = { dots: Position[]; muted?: Fingering['muted'] }

interface Props {
  /** Where the fingers are, or should go now. */
  now: Shape | null
  /** The other end of the move, drawn faintly. */
  other?: Shape | null
  /** Whether `other` comes after `now` or before it. */
  otherIs?: 'next' | 'previous'
  frets?: number
  hideNumbers?: boolean
  /** Small diagram for lists: just the shape, with no names or numbers. */
  compact?: boolean
  label: string
}

const asFingering = (s: Shape | null | undefined): Fingering | null =>
  s
    ? { dots: s.dots.filter((d): d is Required<Position> => !!d.finger), muted: s.muted ?? [] }
    : null

export function Neck({ now, other, otherIs = 'next', frets = 5, hideNumbers, compact, label }: Props) {
  const { lefty } = settings.use()
  const WIDTH = compact ? 470 : 1000
  const NUT = compact ? 52 : 96
  const RIGHT = WIDTH - 10
  const fw = (RIGHT - NUT) / frets
  const flip = (x: number) => (lefty ? WIDTH - x : x)
  const x = (fret: number) => flip(fret === 0 ? NUT - 30 : NUT + (fret - 0.5) * fw)
  const y = (string: number) => TOP + (5 - string) * ROW
  const bottom = TOP + 5 * ROW

  const from = asFingering(otherIs === 'next' ? now : other)
  const to = asFingering(otherIs === 'next' ? other : now)
  const moves = other && now ? fingerMoves(from, to) : []
  const stays = moves.flatMap((m) => (m.kind === 'stay' ? [m.finger] : []))
  const ghosts = (other?.dots ?? []).filter((d) => !d.finger || !stays.includes(d.finger))

  return (
    <svg className="neck" viewBox={`0 0 ${WIDTH} ${bottom + (compact ? 34 : 58)}`} role="img" aria-label={label}>
      <defs>
        <marker id="tip" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto">
          <path d="M0 0 10 5 0 10z" className="arrow-tip" />
        </marker>
      </defs>
      <rect className="board" x={flip(lefty ? RIGHT : NUT)} y={TOP - 24} width={RIGHT - NUT} height={5 * ROW + 48} rx="6" />
      {[3, 5, 7, 9, 12].filter((f) => f <= frets).map((f) => (
        <circle key={f} className="inlay" cx={x(f)} cy={TOP + 2.5 * ROW} r="9" />
      ))}
      {Array.from({ length: frets }, (_, i) => (
        <line key={i} className="fret" x1={flip(NUT + (i + 1) * fw)} x2={flip(NUT + (i + 1) * fw)} y1={TOP - 24} y2={bottom + 24} />
      ))}
      <line className="nut" x1={flip(NUT)} x2={flip(NUT)} y1={TOP - 24} y2={bottom + 24} />
      {STRINGS.map((s) => (
        <g key={s}>
          <line
            className={`string${s < 3 ? ' wound' : ''}${now?.muted?.includes(s) ? ' off' : ''}`}
            x1={flip(NUT)}
            x2={flip(RIGHT)}
            y1={y(s)}
            y2={y(s)}
            strokeWidth={5 - s * 0.6}
          />
          {!compact && (
            <text className="string-name" x={flip(20)} y={y(s) + 8}>
              {STRING_LETTERS[s]}
            </text>
          )}
          {now?.muted && !now.dots.some((d) => d.string === s) && (
            <text className="open" x={x(0)} y={y(s) + 9}>
              {now.muted.includes(s) ? '×' : '○'}
            </text>
          )}
        </g>
      ))}
      {!hideNumbers && !compact &&
        Array.from({ length: frets }, (_, i) => (
          <text key={i} className="fret-number" x={x(i + 1)} y={bottom + 52}>
            {i + 1}
          </text>
        ))}

      {ghosts.map((d) => {
        // Nudge a ghost that would sit under another finger, so both can be read.
        const hidden = now?.dots.some((n) => n.string === d.string && n.fret === d.fret)
        const dx = hidden ? (lefty ? -1 : 1) * R * 1.5 : 0
        return (
          <g key={`g${d.finger ?? ''}${d.string}`} className={`ghost ${otherIs} finger-${d.finger}`} transform={`translate(${x(d.fret) + dx} ${y(d.string)})`}>
            <circle r={R - 2} />
            <text y="9">{d.finger}</text>
          </g>
        )
      })}
      {moves.map((m) => {
        if (m.kind !== 'move') return null
        const [x1, y1, x2, y2] = [x(m.from.fret), y(m.from.string), x(m.to.fret), y(m.to.string)]
        const len = Math.hypot(x2 - x1, y2 - y1)
        const [ux, uy] = [(x2 - x1) / len, (y2 - y1) / len]
        const gap = Math.min(R + 5, len / 2 - 4)
        return (
          <line
            key={`a${m.finger}`}
            className="arrow"
            x1={x1 + ux * gap}
            y1={y1 + uy * gap}
            x2={x2 - ux * gap}
            y2={y2 - uy * gap}
            markerEnd="url(#tip)"
          />
        )
      })}
      {now?.dots.map((d) => (
        <g key={`d${d.finger ?? ''}`} className={`dot finger-${d.finger}`} style={{ transform: `translate(${x(d.fret)}px, ${y(d.string)}px)` }}>
          {d.finger && stays.includes(d.finger) && <circle className="stay-ring" r={R + 7} />}
          <circle r={R} />
          <text y="9">{d.finger}</text>
          {d.finger && stays.includes(d.finger) && (
            <text className="stay-label" x={lefty ? -(R + 14) : R + 14} y="7" style={{ textAnchor: lefty ? 'end' : 'start' }}>
              stays
            </text>
          )}
        </g>
      ))}
    </svg>
  )
}

export function describeShape(name: string, f: Fingering) {
  const dots = f.dots.map((d) => `${FINGER_NAMES[d.finger]} on ${STRING_NAMES[d.string]} string fret ${d.fret}`)
  const muted = f.muted.length ? `. Do not play ${f.muted.map((s) => STRING_NAMES[s]).join(' or ')}` : ''
  return `${name}: ${dots.join(', ')}${muted}`
}

/** Colour key for the fretting hand. */
export function HandKey() {
  return (
    <ul className="hand-key" aria-label="Finger key">
      {(['I', 'M', 'R', 'L'] as Finger[]).map((f) => (
        <li key={f}>
          <span className={`key-dot finger-${f}`}>{f}</span> {FINGER_NAMES[f]}
        </li>
      ))}
    </ul>
  )
}
