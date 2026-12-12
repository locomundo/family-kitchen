// Rendered by gier (bin/gier render opencode, install and update); do not edit.
// Keeps .opencode/opencode.jsonc, the developer's own role models, in step with
// .gier/config.local: once when OpenCode loads the project, and again each time
// that file changes. All the logic is in bin/gier local-models.
import { spawn } from "node:child_process"
import { watch } from "node:fs"
import { join } from "node:path"

export default {
  id: "gier-models",
  setup(ctx) {
    const dir = ctx.location.directory
    const run = () => {
      try {
        spawn(join(dir, "bin", "gier"), ["local-models"], { cwd: dir, stdio: "ignore" }).on("error", () => {})
      } catch (err) {}
    }
    run()
    let watcher
    try {
      watcher = watch(join(dir, ".gier"), (kind, name) => {
        if (name === "config.local") run()
      })
      watcher.on("error", () => {})
    } catch (err) {}
    return () => {
      if (watcher) watcher.close()
    }
  },
}
