// Rendered by gier (bin/gier render pi, install and update); do not edit.
// Thin on purpose: it only shells out to gier. Each command in .pi/prompts is
// registered to send the output of `bin/gier prompt <name> <arguments>`, and the
// two roles are tools that run `bin/gier dispatch developer|review` with the
// brief on stdin. No command body lives here.
import { execFileSync } from "node:child_process"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

// the project's root: where bin/gier lives, even when Pi starts in a subfolder
const root = (() => {
  try {
    return execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim() || process.cwd()
  } catch (err) {
    return process.cwd()
  }
})()

const gier = (args: string[], input?: string): string => {
  try {
    return execFileSync(join(root, "bin", "gier"), args, { cwd: root, input, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
  } catch (err: any) {
    return String(err.stdout || "") + String(err.stderr || err.message)
  }
}

// read-only mode and the story worktree's rule: hand a Pi tool call to hooks/readonly-guard and
// hooks/worktree-guard in the Claude Code payload shape; a guard exits 2 to deny
const guard = (toolName: string, toolInput: unknown): string | undefined => {
  for (const hook of ["readonly-guard", "worktree-guard"]) {
    try {
      execFileSync(join(root, "hooks", hook), [], {
        cwd: root,
        input: JSON.stringify({ tool_name: toolName, tool_input: toolInput, cwd: process.cwd() }),
        encoding: "utf8",
      })
    } catch (err: any) {
      if (err.status === 2) return String(err.stderr || "denied: " + hook).trim()
    }
  }
  return undefined
}

const roles: Record<string, [string, string]> = {
  "gier-implementer": ["developer", "Runs one bounded task with the developer role (bin/gier dispatch developer) and returns its report."],
  "gier-reviewer": ["review", "Reviews one finished task with the review role (bin/gier dispatch review) and returns its verdict."],
}

export default function (pi: any) {
  // Pi's tool_call event carries toolName and input; returning { block: true, reason } stops the call
  pi.on("tool_call", async (event: any) => {
    const reason = guard(String(event.toolName), event.input || {})
    if (reason) return { block: true, reason }
  })
  const dir = join(root, ".pi", "prompts")
  // only gier's own prompts: the render's one-line body runs `bin/gier prompt <name>`; a team's prompt lacks it and is left alone
  const names = existsSync(dir)
    ? readdirSync(dir)
        .filter((f) => f.endsWith(".md"))
        .map((f) => f.slice(0, -3))
        .filter((n) => readFileSync(join(dir, n + ".md"), "utf8").includes("`bin/gier prompt " + n + " "))
    : []
  for (const name of names) {
    pi.registerCommand(name, {
      description: "gier: " + name + " (bin/gier prompt " + name + ")",
      handler: async (args: string) => {
        pi.sendUserMessage(gier(["prompt", name, ...(args || "").split(/\s+/).filter(Boolean)]))
      },
    })
  }
  for (const [tool, [role, description]] of Object.entries(roles)) {
    pi.registerTool({
      name: tool,
      label: tool,
      description,
      parameters: { type: "object", properties: { brief: { type: "string", description: "The whole brief for the role." } }, required: ["brief"] },
      async execute(_id: string, params: { brief: string }) {
        return { content: [{ type: "text", text: gier(["dispatch", role], params.brief) }], details: {} }
      },
    })
  }
}
