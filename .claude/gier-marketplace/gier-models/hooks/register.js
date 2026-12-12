// Rendered by gier (bin/gier render claude, install and update); do not edit.
// A role start for gier's developer or review role runs on the model that
// .gier/config.local names for it on Claude Code (its last developer=claude:
// or review=claude: line); without one, the role file's model applies.
export function register(on) {
  on('agent.spawn', { subagentType: ['gier-implementer', 'gier-reviewer'] }, async ($, e, next) => {
    const role = e.subagentType === 'gier-implementer' ? 'developer' : 'review'
    let model = ''
    try {
      const text = await $.fs.read('.gier/config.local')
      for (const line of String(text).split('\n')) {
        if (line.startsWith(role + '=claude:')) model = line.slice(role.length + 8).trim()
      }
    } catch (err) {}
    return model ? next({ ...e, model }) : next(e)
  })
}
