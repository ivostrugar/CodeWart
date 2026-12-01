import { useMemo, useState } from "react";
import type { FileDiff, FileTag } from "../types";
import { TAG_LABEL } from "../util";
import { ChevronDown, ChevronRight, ListIcon, TreeIcon } from "./Icons";
import { Segmented } from "./Segmented";

type Mode = "list" | "tree";
const MODE_KEY = "codewart.filesMode";

function loadMode(): Mode {
  try {
    return localStorage.getItem(MODE_KEY) === "list" ? "list" : "tree";
  } catch {
    return "tree";
  }
}

/** A folder in the tree view; chains of single folders are merged ("src/components"). */
interface Dir {
  name: string;
  path: string;
  dirs: Dir[];
  files: FileDiff[];
  additions: number;
  deletions: number;
}

const byName = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: "base", numeric: true });
const baseName = (p: string) => p.slice(p.lastIndexOf("/") + 1);

function buildTree(files: FileDiff[]): Dir {
  type Node = { dirs: Map<string, Node>; files: FileDiff[] };
  const root: Node = { dirs: new Map(), files: [] };
  for (const f of files) {
    const parts = f.path.split("/");
    let n = root;
    for (const part of parts.slice(0, -1)) {
      let next = n.dirs.get(part);
      if (!next) n.dirs.set(part, (next = { dirs: new Map(), files: [] }));
      n = next;
    }
    n.files.push(f);
  }
  const make = (n: Node, name: string, path: string): Dir => {
    // Merge a folder that only holds one folder into it.
    while (name && n.files.length === 0 && n.dirs.size === 1) {
      const [child, next] = [...n.dirs][0];
      name = `${name}/${child}`;
      path = `${path}/${child}`;
      n = next;
    }
    const dirs = [...n.dirs]
      .map(([k, v]) => make(v, k, path ? `${path}/${k}` : k))
      .sort((a, b) => byName(a.name, b.name));
    const own = [...n.files].sort((a, b) => byName(baseName(a.path), baseName(b.path)));
    const sum = (k: "additions" | "deletions") => dirs.reduce((t, d) => t + d[k], 0) + own.reduce((t, f) => t + f[k], 0);
    return { name, path, dirs, files: own, additions: sum("additions"), deletions: sum("deletions") };
  };
  return make(root, "", "");
}

interface Props {
  visible: FileDiff[];
  hidden: { file: FileDiff; reason: FileTag }[];
  showHidden: boolean;
  onShowHidden: (v: boolean) => void;
  active: string | null;
  onPick: (path: string) => void;
}

const STATUS: Record<FileDiff["status"], { l: string; c: string }> = {
  added: { l: "A", c: "var(--add)" },
  deleted: { l: "D", c: "var(--del)" },
  modified: { l: "M", c: "var(--muted)" },
  renamed: { l: "R", c: "var(--mod)" },
  copied: { l: "C", c: "var(--mod)" },
};

function Row({ f, on, onPick, why, depth }: { f: FileDiff; on: boolean; onPick: () => void; why?: string; depth?: number }) {
  const s = STATUS[f.status];
  return (
    <button
      className={`f${on ? " on" : ""}${why ? " hid" : ""}`}
      onClick={onPick}
      title={f.oldPath ? `${f.oldPath} → ${f.path}` : f.path}
      style={depth !== undefined ? { paddingLeft: 10 + depth * 14 } : undefined}
    >
      <span className="st" style={{ color: s.c }}>{s.l}</span>
      <span className="p grow">
        <bdi>{depth !== undefined ? baseName(f.path) : f.path}</bdi>
      </span>
      {why ? (
        <span className="why">{why}</span>
      ) : (
        <span className="num">
          {f.binary ? (
            <span className="faint">bin</span>
          ) : (
            <>
              {f.additions > 0 && <span className="add-c">+{f.additions}</span>} {f.deletions > 0 && <span className="del-c">−{f.deletions}</span>}
            </>
          )}
        </span>
      )}
    </button>
  );
}

function TreeDir({
  dir,
  depth,
  closed,
  onToggle,
  active,
  onPick,
}: {
  dir: Dir;
  depth: number;
  closed: Set<string>;
  onToggle: (path: string) => void;
  active: string | null;
  onPick: (path: string) => void;
}) {
  const open = !dir.name || !closed.has(dir.path);
  const inner = dir.name ? depth + 1 : depth;
  return (
    <>
      {dir.name && (
        <button className="f dir" style={{ paddingLeft: 6 + depth * 14 }} onClick={() => onToggle(dir.path)} aria-expanded={open} title={dir.path}>
          <span className="fchev">{open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}</span>
          <span className="p grow">
            <bdi>{dir.name}</bdi>
          </span>
          {!open && (
            <span className="num">
              {dir.additions > 0 && <span className="add-c">+{dir.additions}</span>} {dir.deletions > 0 && <span className="del-c">−{dir.deletions}</span>}
            </span>
          )}
        </button>
      )}
      {open && (
        <>
          {dir.dirs.map((d) => (
            <TreeDir key={d.path} dir={d} depth={inner} closed={closed} onToggle={onToggle} active={active} onPick={onPick} />
          ))}
          {dir.files.map((f) => (
            <Row key={f.path} f={f} depth={inner} on={active === f.path} onPick={() => onPick(f.path)} />
          ))}
        </>
      )}
    </>
  );
}

export function FilesPane({ visible, hidden, showHidden, onShowHidden, active, onPick }: Props) {
  const [hiddenOpen, setHiddenOpen] = useState(false);
  const [mode, setModeState] = useState<Mode>(loadMode);
  const setMode = (m: Mode) => {
    setModeState(m);
    try {
      localStorage.setItem(MODE_KEY, m);
    } catch {
      /* storage unavailable */
    }
  };
  const [closed, setClosed] = useState<Set<string>>(() => new Set());
  const toggleDir = (path: string) =>
    setClosed((c) => {
      const n = new Set(c);
      if (!n.delete(path)) n.add(path);
      return n;
    });
  const tree = useMemo(() => (mode === "tree" ? buildTree(visible) : null), [mode, visible]);
  return (
    <aside className="pane fl files" aria-label="Changed files">
      <div className="panehead">
        <h2 className="h2">Files</h2>
        <span className="m grow">{visible.length}</span>
        <Segmented<Mode>
          label="File list layout"
          value={mode}
          onChange={setMode}
          options={[
            { value: "tree", icon: <TreeIcon />, title: "Grouped by folder" },
            { value: "list", icon: <ListIcon />, title: "Plain list" },
          ]}
        />
      </div>
      <div className="list">
        {tree ? (
          <TreeDir dir={tree} depth={0} closed={closed} onToggle={toggleDir} active={active} onPick={onPick} />
        ) : (
          visible.map((f) => <Row key={f.path} f={f} on={active === f.path} onPick={() => onPick(f.path)} />)
        )}
        {visible.length === 0 && <div className="m" style={{ padding: "4px 18px" }}>No files</div>}
        {hidden.length > 0 && (
          <>
            <div className="hidhead">
              <button className="linkbtn" style={{ textDecoration: "none", color: "var(--muted)", fontSize: 13 }} onClick={() => setHiddenOpen((o) => !o)}>
                Hidden ({hidden.length}) {hiddenOpen ? "▾" : "▸"}
              </button>
              <button className="linkbtn" onClick={() => onShowHidden(!showHidden)}>
                {showHidden ? "hide again" : `show ${hidden.length}`}
              </button>
            </div>
            {(hiddenOpen || showHidden) &&
              hidden.map(({ file, reason }) => (
                <Row
                  key={file.path}
                  f={file}
                  on={active === file.path}
                  why={TAG_LABEL[reason]}
                  onPick={() => {
                    if (!showHidden) onShowHidden(true);
                    onPick(file.path);
                  }}
                />
              ))}
          </>
        )}
      </div>
    </aside>
  );
}
