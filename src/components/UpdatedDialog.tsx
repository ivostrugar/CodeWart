import { useEffect, useState } from "react";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import type { CliStatus } from "../types";
import { isWindows, tildify } from "../util";

const RAW = "https://raw.githubusercontent.com/ivostrugar/CodeWart";

/** Quote a path for sh, keeping a leading ~ expandable. */
function shPath(p: string): string {
  const t = tildify(p);
  return t.startsWith("~/") ? `~/"${t.slice(2)}"` : `"${t}"`;
}

function commands(version: string, cli: CliStatus | null) {
  const ref = `v${version}`;
  const skillUrl = `${RAW}/${ref}/skills/codewart-review/SKILL.md`;
  if (isWindows) {
    return {
      cli: null,
      skill: [
        `New-Item -Force -ItemType Directory "$HOME\\.claude\\skills\\codewart-review" | Out-Null`,
        `Invoke-WebRequest ${skillUrl} -OutFile "$HOME\\.claude\\skills\\codewart-review\\SKILL.md"`,
      ].join("\n"),
    };
  }
  const path = cli?.installed ? cli.path : "~/.local/bin/wart";
  const wart = shPath(path);
  const alias = shPath(path.replace(/wart$/, "codewart"));
  return {
    cli: [
      `curl -fsSL -o ${wart} ${RAW}/${ref}/scripts/wart && chmod +x ${wart}`,
      `cp ${wart} ${alias}`,
    ].join("\n"),
    skill: [
      `mkdir -p ~/.claude/skills/codewart-review`,
      `curl -fsSL -o ~/.claude/skills/codewart-review/SKILL.md \\`,
      `  ${skillUrl}`,
    ].join("\n"),
  };
}

function CopyBlock({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await writeText(text);
    } catch {
      await navigator.clipboard.writeText(text).catch(() => {});
    }
    setDone(true);
    window.setTimeout(() => setDone(false), 1500);
  };
  return (
    <div className="updcode">
      <pre>{text}</pre>
      <button className="btn sm" onClick={copy}>
        {done ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

/**
 * Shown once after the app was updated: what it refreshed by itself, and
 * commands for installs it can't reach (other machines, other skill folders).
 */
export function UpdatedDialog({
  version,
  refreshed,
  cli,
  onReinstallCli,
  onClose,
}: {
  version: string;
  refreshed: string[];
  cli: CliStatus | null;
  onReinstallCli: () => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  const cmd = commands(version, cli);
  return (
    <div className="modalbg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="upd-title">
        <h2 id="upd-title">CodeWart updated to {version}</h2>
        {refreshed.length > 0 ? (
          <p>
            Brought up to date for this version: {refreshed.map((f) => tildify(f)).join(", ")}.
          </p>
        ) : (
          <p>
            New versions of the <code>wart</code> command and the Claude Code skill may have come with it.
          </p>
        )}
        <p className="muted">Installed them somewhere else, or on another machine? Update them with:</p>
        {cmd.cli ? (
          <>
            <h3>
              <code>wart</code> command
            </h3>
            <CopyBlock text={cmd.cli} />
          </>
        ) : (
          <p>
            <button className="linkbtn" onClick={onReinstallCli}>
              Reinstall the wart command
            </button>
          </p>
        )}
        <h3>Claude Code skill</h3>
        <CopyBlock text={cmd.skill} />
        <p className="m">From a checkout of the repo: make install-cli install-skill</p>
        <div className="modalfoot">
          <button className="btn pri" onClick={onClose} autoFocus>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
