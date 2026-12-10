import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  BacklogError,
  Conflict,
  type Changes,
  type RawSnapshot,
  type Source,
  type Store,
} from "@/lib/backlog/items";

export class LocalStore implements Store {
  constructor(private readonly root: string) {}

  async load(): Promise<RawSnapshot> {
    const itemFiles: Record<string, string> = {};
    const names = await readdir(path.join(this.root, "items")).catch(() => [] as string[]);
    for (const name of names) {
      itemFiles[name] = await readFile(path.join(this.root, "items", name), "utf-8");
    }
    const indexHtml = await readFile(path.join(this.root, "index.html"), "utf-8").catch(() => null);
    const hasReadme = await readFile(path.join(this.root, "README.md")).then(
      () => true,
      () => false,
    );
    return { base: null, itemFiles, indexHtml, hasReadme };
  }

  async commit(changes: Changes): Promise<void> {
    for (const [rel, value] of Object.entries(changes)) {
      const file = path.join(this.root, rel);
      if (value === null) {
        await rm(file, { force: true });
      } else {
        await mkdir(path.dirname(file), { recursive: true });
        await writeFile(file, value);
      }
    }
  }

  async readBytes(rel: string): Promise<Uint8Array | null> {
    return readFile(path.join(this.root, rel)).then(
      (b) => new Uint8Array(b),
      () => null,
    );
  }

  describe(): Source {
    return { kind: "local", path: this.root };
  }
}

const API = "https://api.github.com";

const LOAD_QUERY = `query($owner: String!, $name: String!, $ref: String!, $items: String!, $index: String!, $readme: String!) {
  repository(owner: $owner, name: $name) {
    ref(qualifiedName: $ref) { target { oid } }
    items: object(expression: $items) { ... on Tree { entries { name object { ... on Blob { text } } } } }
    index: object(expression: $index) { ... on Blob { text } }
    readme: object(expression: $readme) { ... on Blob { oid } }
  }
}`;

interface LoadResult {
  data?: {
    repository: {
      ref: { target: { oid: string } } | null;
      items: { entries: { name: string; object: { text: string | null } | null }[] } | null;
      index: { text: string | null } | null;
      readme: { oid: string } | null;
    } | null;
  };
  errors?: { message: string }[];
}

/** Commits to one branch of a GitHub repo through the Git Data API: one commit per change. */
export class GitHubStore implements Store {
  constructor(
    private readonly token: string,
    private readonly repo: string,
    private readonly branch: string,
    private readonly dir: string,
  ) {}

  private async call(method: string, url: string, body?: unknown): Promise<Response> {
    let res: Response;
    try {
      res = await fetch(url.startsWith("http") ? url : `${API}${url}`, {
        method,
        headers: {
          Authorization: `Bearer ${this.token}`,
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        cache: "no-store",
      });
    } catch {
      throw new BacklogError("Couldn't reach GitHub to save feedback.", 502);
    }
    return res;
  }

  private async json<T>(method: string, url: string, body?: unknown): Promise<T> {
    const res = await this.call(method, url, body);
    if (!res.ok) throw new BacklogError(`GitHub refused the request (${res.status}).`, 502);
    return (await res.json()) as T;
  }

  async load(): Promise<RawSnapshot> {
    const [owner, name] = this.repo.split("/");
    const result = await this.json<LoadResult>("POST", "/graphql", {
      query: LOAD_QUERY,
      variables: {
        owner,
        name,
        ref: `refs/heads/${this.branch}`,
        items: `${this.branch}:${this.dir}/items`,
        index: `${this.branch}:${this.dir}/index.html`,
        readme: `${this.branch}:${this.dir}/README.md`,
      },
    });
    const repo = result.data?.repository;
    if (!repo) throw new BacklogError("GitHub couldn't find the backlog repository.", 502);
    const itemFiles: Record<string, string> = {};
    for (const entry of repo.items?.entries ?? []) {
      if (entry.object?.text != null) itemFiles[entry.name] = entry.object.text;
    }
    return {
      base: repo.ref?.target.oid ?? null,
      itemFiles,
      indexHtml: repo.index?.text ?? null,
      hasReadme: repo.readme != null,
    };
  }

  async commit(changes: Changes, message: string, base: string | null): Promise<void> {
    const r = `/repos/${this.repo}/git`;
    const baseTree = base
      ? (await this.json<{ tree: { sha: string } }>("GET", `${r}/commits/${base}`)).tree.sha
      : undefined;

    const tree = [];
    for (const [rel, value] of Object.entries(changes)) {
      const entryPath = `${this.dir}/${rel}`;
      if (value === null) {
        if (baseTree) tree.push({ path: entryPath, mode: "100644", type: "blob", sha: null });
        continue;
      }
      const content = Buffer.from(typeof value === "string" ? Buffer.from(value, "utf-8") : value).toString("base64");
      const blob = await this.json<{ sha: string }>("POST", `${r}/blobs`, { content, encoding: "base64" });
      tree.push({ path: entryPath, mode: "100644", type: "blob", sha: blob.sha });
    }

    const newTree = await this.json<{ sha: string }>("POST", `${r}/trees`, {
      ...(baseTree ? { base_tree: baseTree } : {}),
      tree,
    });
    const commit = await this.json<{ sha: string }>("POST", `${r}/commits`, {
      message,
      tree: newTree.sha,
      parents: base ? [base] : [],
    });

    // The first commit creates the branch as an orphan, so it never shares history with main.
    const res = base
      ? await this.call("PATCH", `${r}/refs/heads/${this.branch}`, { sha: commit.sha, force: false })
      : await this.call("POST", `${r}/refs`, { ref: `refs/heads/${this.branch}`, sha: commit.sha });
    if (res.status === 422) throw new Conflict();
    if (!res.ok) throw new BacklogError(`GitHub refused the commit (${res.status}).`, 502);
  }

  async readBytes(rel: string): Promise<Uint8Array | null> {
    const url = `${API}/repos/${this.repo}/contents/${this.dir}/${rel}?ref=${encodeURIComponent(this.branch)}`;
    let res: Response;
    try {
      res = await fetch(url, {
        headers: { Authorization: `Bearer ${this.token}`, Accept: "application/vnd.github.raw" },
        cache: "no-store",
      });
    } catch {
      throw new BacklogError("Couldn't reach GitHub.", 502);
    }
    if (res.status === 404) return null;
    if (!res.ok) throw new BacklogError(`GitHub refused the request (${res.status}).`, 502);
    return new Uint8Array(await res.arrayBuffer());
  }

  describe(): Source {
    return {
      kind: "github",
      repo: this.repo,
      branch: this.branch,
      folder: this.dir,
      url: `https://github.com/${this.repo}/tree/${this.branch}/${this.dir}`,
    };
  }
}

/** GitHub when configured; a local ./backlog folder in development; otherwise off. */
export function getBacklogStore(): Store | null {
  const dir = process.env.BACKLOG_DIR || "backlog";
  const token = process.env.BACKLOG_GITHUB_TOKEN;
  const repo = process.env.BACKLOG_REPO;
  if (token && repo) {
    return new GitHubStore(token, repo, process.env.BACKLOG_BRANCH || "backlog", dir);
  }
  if (process.env.NODE_ENV !== "production") {
    return new LocalStore(path.resolve(process.cwd(), dir));
  }
  return null;
}
