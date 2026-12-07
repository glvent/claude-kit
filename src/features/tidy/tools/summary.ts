// What a finished tool call folds into and opens to, worked out from its tool,
// input and output alone. No drawing here.
import { glyph } from "../../../tokens/glyph.ts";

// How a line of an open row is coloured.
export type Tone = 'dim' | 'add' | 'remove' | 'error'

// `hang`: the line wraps at word breaks, its later rows indented this many cells.
export type BodyLine = { text: string; tone?: Tone; hang?: number }

export type Summary = {
  // The folded row's left column: the tool.
  tag: string
  // The folded row's words after it: the call's description, or its target.
  label: string
  // Lines an edit added and removed, drawn on the right of the folded row.
  stat: { added: number; removed: number } | null
  // A failed command's exit code, drawn as `exit 1`.
  exit?: number
  // What the open row draws first, dim: the command, the path, the query.
  head: BodyLine[]
  // What the open row draws after it: the output, the diff, the file.
  body: BodyLine[]
  // Drawn with the engine's highlighter in place of `head` or `body`: the
  // command, the file read, the diff.
  headCode?: Code
  bodyCode?: Code
}

// Source the engine's highlighter draws: its language named or inferred from
// `path`, numbered from `startLine` in a gutter, or under `diff` unified-diff hunks.
export type Code = { source: string; language?: string; path?: string; startLine?: number; format?: 'diff' }

// The most lines of input an open row draws before an ellipsis.
const MAX_HEAD = 6

const EDIT_TOOLS = new Set(['Edit', 'MultiEdit', 'Write', 'NotebookEdit'])

// The note the Bash row draws on a line of its own after a `cd`.
const CWD_RESET = /(?:^|\n)Shell cwd was reset to .+$/

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null

const str = (v: unknown) => (typeof v === 'string' ? v : '')

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

const splitLines = (text: string) => {
  const trimmed = text.replace(/^\s*\n/, '').trimEnd()
  return trimmed === '' ? [] : trimmed.split('\n')
}

// A file's content as its lines; the newline that ends it starts no line.
const contentLines = (content: string) => content.replace(/\n$/, '').split('\n')

const baseOf = (path: string) => path.split('/').filter(Boolean).at(-1) ?? path

// The folder a file sits in, as `hooks/`; '' for a bare name.
const folderOf = (path: string) => {
  const parts = path.split('/').filter(Boolean)
  return parts.length > 1 ? `${parts.at(-2)}/` : ''
}

// The command on one line: its first line, without leading `cd <dir> &&` or
// `cd <dir>;` steps, and an ellipsis when more lines follow.
const shortCommand = (command: string) => {
  const [first = '', ...rest] = command.trim().split('\n')
  const line = first
    .replace(/^(?:cd\s+(?:"[^"]*"|'[^']*'|\S+?)\s*(?:&&|;)\s*)+/, '')
    .replace(/\s+/g, ' ')
    .trim()
  return rest.length > 0 ? `${line} ${glyph.ellipsis}` : line
}

// The lines of what a Bash call printed, stdout then stderr, without the
// cwd-reset note or blank edges.
const outputLines = (output: unknown) => {
  if (typeof output === 'string') return splitLines(output.replace(CWD_RESET, ''))
  if (!isRecord(output)) return []
  const text = [output.stdout, output.stderr]
    .map(s => str(s).replace(CWD_RESET, ''))
    .filter(s => s.trim() !== '')
    .join('\n')
  return splitLines(text)
}

// A tool's output as text: a string, text blocks, or a `result`, `content`
// or `stdout` field; failing those, its JSON.
const textOf = (output: unknown): string => {
  if (output === undefined || output === null) return ''
  if (typeof output === 'string') return output
  if (Array.isArray(output)) {
    const texts = output.map(b => (isRecord(b) && typeof b.text === 'string' ? b.text : null))
    if (texts.every(t => t !== null)) return texts.join('\n')
  }
  if (isRecord(output)) {
    for (const key of ['result', 'content', 'stdout', 'text', 'message']) {
      const v = output[key]
      if (typeof v === 'string') return v
      if (Array.isArray(v)) return textOf(v)
    }
  }
  try {
    return JSON.stringify(output, null, 2) ?? ''
  } catch {
    return String(output)
  }
}

// An edit's patch as tinted lines, and the lines it added and removed; null
// when the output carries no patch.
const patchOf = (output: unknown) => {
  if (!isRecord(output) || !Array.isArray(output.structuredPatch)) return null
  const lines: BodyLine[] = []
  let added = 0
  let removed = 0
  output.structuredPatch.forEach((hunk, i) => {
    if (i > 0) lines.push({ text: glyph.ellipsis, tone: 'dim' })
    for (const line of isRecord(hunk) && Array.isArray(hunk.lines) ? hunk.lines : []) {
      if (typeof line !== 'string') continue
      if (line.startsWith('+')) {
        added++
        lines.push({ text: line, tone: 'add' })
      } else if (line.startsWith('-')) {
        removed++
        lines.push({ text: line, tone: 'remove' })
      } else {
        lines.push({ text: line, tone: 'dim' })
      }
    }
  })
  return { lines, stat: { added, removed } }
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)

// An edit's patch as unified-diff hunks for the highlighter; null when a hunk
// carries no line numbers.
const diffOf = (output: unknown) => {
  if (!isRecord(output) || !Array.isArray(output.structuredPatch)) return null
  const out: string[] = []
  for (const hunk of output.structuredPatch) {
    if (!isRecord(hunk) || !Array.isArray(hunk.lines)) return null
    const [a, b, c, d] = [hunk.oldStart, hunk.oldLines, hunk.newStart, hunk.newLines].map(num)
    if (a === null || b === null || c === null || d === null) return null
    out.push(`@@ -${a},${b} +${c},${d} @@`, ...hunk.lines.filter(l => typeof l === 'string'))
  }
  return out.length > 0 ? out.join('\n') : null
}

// A diff cut to its first `max` lines, each hunk's header counting the lines
// it keeps, so the cut diff still parses.
export const cutDiff = (source: string, max: number) => {
  const lines = source.split('\n').slice(0, max)
  lines.forEach((line, h) => {
    const m = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line)
    if (!m) return
    let old = 0
    let added = 0
    for (let j = h + 1; j < lines.length && !lines[j]!.startsWith('@@'); j++) {
      const mark = lines[j]![0]
      if (mark === '\\') continue
      if (mark !== '+') old++
      if (mark !== '-') added++
    }
    lines[h] = `@@ -${m[1]},${old} +${m[2]},${added} @@`
  })
  return lines.join('\n')
}

// The tool's name as a row says it: an MCP tool's own name, without its server.
export const toolName = (tool: string) => {
  const m = /^mcp__(.+?)__(.+)$/.exec(tool)
  return m?.[2] ?? tool
}

// The most cells a tool's name takes on a row.
export const MAX_TAG = 8

// A tool's name short enough for a row: its first word when longer
// (`AskUserQuestion` is `Ask`, `search_files` is `search`).
const tagOf = (name: string) =>
  name.length <= MAX_TAG ? name : (/^[A-Za-z][a-z0-9]*/.exec(name)?.[0] ?? name).slice(0, MAX_TAG)

const quoted = (s: string) => `"${s.replace(/\s+/g, ' ').trim()}"`

// The input as `key: value` lines, for a tool with no summary of its own.
const inputLines = (input: unknown): string[] => {
  if (!isRecord(input)) return []
  return Object.entries(input).flatMap(([key, v]) => {
    const value = typeof v === 'string' ? v : JSON.stringify(v)
    const [first = '', ...rest] = (value ?? '').split('\n')
    return [`${key}: ${first}`, ...rest.map(r => `  ${r}`)]
  })
}

// The first short string the input holds, which names what a tool acted on.
const firstString = (input: unknown) => {
  if (!isRecord(input)) return ''
  const v = Object.values(input).find(x => typeof x === 'string' && x.trim() !== '')
  return typeof v === 'string' ? (v.split('\n')[0] ?? '').trim() : ''
}

const capHead = (lines: string[]): BodyLine[] => {
  const shown = lines.slice(0, MAX_HEAD).map(text => ({ text, tone: 'dim' as const }))
  return lines.length > MAX_HEAD
    ? [...shown, { text: `${glyph.ellipsis} +${plural(lines.length - MAX_HEAD, 'line')}`, tone: 'dim' }]
    : shown
}

const plain = (lines: string[], tone?: Tone): BodyLine[] => lines.map(text => ({ text, tone }))

// An AskUserQuestion call: its label the questions' headers, and its input each
// question in full with its options under it, the picked ones marked. The body
// holds only what the marks cannot show: a typed answer and a note.
const askOf = (input: Record<string, unknown>, output: unknown): Summary => {
  const questions = Array.isArray(input.questions) ? input.questions.filter(isRecord) : []
  const o = isRecord(output) ? output : {}
  const answers = isRecord(o.answers) ? o.answers : {}
  const notes = isRecord(o.annotations) ? o.annotations : {}
  const head: BodyLine[] = []
  const body: BodyLine[] = []
  questions.forEach((q, n) => {
    const question = str(q.question).trim()
    const header = str(q.header).trim() || `Question ${n + 1}`
    const options = Array.isArray(q.options) ? q.options.filter(isRecord) : []
    const labels = options.map(opt => str(opt.label).trim())
    const answer = str(answers[question]).trim()
    // A multi-select answer joins its picks with `, `.
    const picks = answer === '' ? [] : labels.includes(answer) ? [answer] : answer.split(', ')
    const isPicked = (label: string) => picks.includes(label)
    const [mark, picked] = q.multiSelect === true ? [glyph.checkOff, glyph.checkOn] : [glyph.radioOff, glyph.radioOn]

    if (n > 0) head.push({ text: '' })
    head.push({ text: question, hang: 0 })
    options.forEach((opt, k) => {
      const label = labels[k]!
      const description = str(opt.description).replace(/\s+/g, ' ').trim()
      head.push({
        text: `  ${isPicked(label) ? picked : mark} ${label}${description ? ` ${glyph.metaSeparator} ${description}` : ''}`,
        tone: isPicked(label) ? 'add' : 'dim',
        hang: 4,
      })
    })

    const typed = picks.filter(p => !labels.includes(p)).join(', ')
    if (typed) body.push({ text: `${header}: ${typed}`, hang: 2 })
    const note = isRecord(notes[question]) ? str(notes[question].notes).trim() : ''
    if (note) body.push({ text: `${header} note: ${note}`, tone: 'dim', hang: 2 })
  })
  const headers = questions.map(q => str(q.header).trim()).filter(Boolean)
  return {
    tag: 'Ask',
    label: headers.length > 0 ? headers.join(` ${glyph.metaSeparator} `) : str(questions[0]?.question).split('\n')[0]!.trim(),
    stat: null,
    head,
    body,
  }
}

export const summarize = (
  tool: string,
  input: unknown,
  output: unknown,
  isErrored: boolean,
): Summary => {
  const i = isRecord(input) ? input : {}
  const path = str(i.file_path) || str(i.notebook_path) || str(i.path)
  const description = str(i.description).trim()

  const base = ((): Summary => {
    if (tool === 'Bash') {
      const command = str(i.command).trim()
      const lines = outputLines(output)
      return {
        tag: 'Bash',
        label: description || shortCommand(command),
        stat: null,
        head: plain(
          command.split('\n').map((l, n) => (n === 0 ? `$ ${l}` : `  ${l}`)),
          'dim',
        ),
        body: plain(lines),
        headCode: command ? { source: command, language: 'bash' } : undefined,
      }
    }

    if (tool === 'Read') {
      const file = isRecord(output) && isRecord(output.file) ? output.file : {}
      const content = str(file.content)
      const lines = content ? content.split('\n') : splitLines(textOf(output))
      const range = typeof i.offset === 'number' ? `:${i.offset}` : ''
      return {
        tag: 'Read',
        label: `${folderOf(path)}${baseOf(path)}`,
        stat: null,
        head: plain([`${path}${range}`], 'dim'),
        body: plain(lines),
        // Only a file's own content is code; anything else read is drawn plain.
        bodyCode: content && path ? { source: content.replace(/\n$/, ''), path } : undefined,
      }
    }

    if (EDIT_TOOLS.has(tool)) {
      // A Write that creates a file carries an empty patch; count its content.
      const found = patchOf(output)
      const patch = found && found.lines.length > 0 ? found : null
      const created =
        isRecord(output) && output.type === 'create' && typeof output.content === 'string'
          ? contentLines(output.content)
          : tool === 'Write' && !patch
            ? contentLines(str(i.content))
            : null
      return {
        tag: tool === 'Write' ? 'Write' : 'Edit',
        label: `${folderOf(path)}${baseOf(path)}`,
        stat: patch?.stat ?? (created ? { added: created.length, removed: 0 } : null),
        head: plain([path], 'dim'),
        body:
          patch?.lines ??
          (created ? created.map(l => ({ text: `+${l}`, tone: 'add' as const })) : []),
        // A new file is drawn as code numbered from 1, not as a hunk of `+` lines.
        bodyCode: ((): Code | undefined => {
          if (patch) {
            const source = diffOf(output)
            return source ? { source, path, format: 'diff' } : undefined
          }
          return created ? { source: created.join('\n'), path, startLine: 1 } : undefined
        })(),
      }
    }

    if (tool === 'Grep' || tool === 'Glob') {
      const o = isRecord(output) ? output : {}
      const files = Array.isArray(o.filenames) ? o.filenames.filter(f => typeof f === 'string') : []
      const lines = str(o.content) ? splitLines(str(o.content)) : files
      return {
        tag: tool,
        label: [quoted(str(i.pattern)), path && `in ${folderOf(path) || baseOf(path)}`].filter(Boolean).join(' '),
        stat: null,
        head: plain([[str(i.pattern), path && `in ${path}`, str(i.glob) && `(${str(i.glob)})`].filter(Boolean).join(' ')], 'dim'),
        body: plain(lines),
      }
    }

    if (tool === 'WebFetch' || tool === 'WebSearch') {
      const target = str(i.url) || str(i.query)
      const lines = splitLines(textOf(output))
      let host = ''
      try {
        host = new URL(str(i.url)).host
      } catch {}
      return {
        tag: tool === 'WebFetch' ? 'Fetch' : 'Search',
        label: tool === 'WebFetch' ? host || target : quoted(target),
        stat: null,
        head: capHead([target, ...str(i.prompt).split('\n').filter(Boolean)]),
        body: plain(lines),
      }
    }

    if (tool === 'Agent' || tool === 'Task') {
      const lines = splitLines(textOf(output))
      return {
        tag: 'Agent',
        label: [str(i.subagent_type), description].filter(Boolean).join(': '),
        stat: null,
        head: capHead(str(i.prompt).split('\n')),
        body: plain(lines),
      }
    }

    if (tool === 'AskUserQuestion' && Array.isArray(i.questions)) return askOf(i, output)

    if (tool === 'TodoWrite' && Array.isArray(i.todos)) {
      const todos = i.todos.filter(isRecord)
      return {
        tag: 'Todos',
        label: 'update',
        stat: null,
        head: [],
        body: todos.map(t => ({
          text: `${t.status === 'completed' ? glyph.todoDone : t.status === 'in_progress' ? glyph.todoActive : glyph.todoWaiting} ${str(t.content)}`,
          tone: t.status === 'completed' ? ('dim' as const) : undefined,
        })),
      }
    }

    const lines = splitLines(textOf(output))
    const target = firstString(input)
    return {
      tag: tagOf(toolName(tool)),
      label: description || target || toolName(tool),
      stat: null,
      head: capHead(inputLines(input)),
      body: plain(lines),
    }
  })()

  // A failed call's output is the error text the model read; a failed
  // command's names its exit code.
  if (!isErrored) return base
  const error = splitLines(textOf(output))
  const code = /\bexit code (\d+)/i.exec(error.slice(0, 3).join('\n'))
  return {
    ...base,
    stat: null,
    exit: code ? Number(code[1]) : undefined,
    body: plain(error, 'error'),
    bodyCode: undefined,
  }
}
