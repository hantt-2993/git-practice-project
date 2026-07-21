import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import yaml from 'yaml';

export class TestDataLoader {
  private data: Record<string, any>;
  // Data-driven (@cases): when set (via withRow), get() prefers this row's columns.
  private row?: Record<string, any>;

  private constructor(data: Record<string, any>) {
    this.data = data;
  }

  /**
   * Load test data for a screen/feature or flow/feature combination.
   *
   * Priority (later wins):
   * 1. {feature}.yaml — base data
   * 2. {feature}.{SUNGEN_ENV}.yaml — environment-specific (if SUNGEN_ENV set)
   *
   * Paths: screenName starting with "flows/" loads from qa/flows/, otherwise qa/screens/
   */
  static load(screenName: string, featureName: string): TestDataLoader {
    let baseDir: string;
    if (screenName.startsWith('flows/') || screenName.startsWith('api/')) {
      // flows/<flow> · api/<area> · api/flows/<flow> → qa/<screenName>/test-data
      baseDir = path.join(process.cwd(), 'qa', screenName, 'test-data');
    } else {
      baseDir = path.join(process.cwd(), 'qa', 'screens', screenName, 'test-data');
    }
    const env = process.env.SUNGEN_ENV;

    let data = loadYamlSync(path.join(baseDir, `${featureName}.yaml`)) || {};

    if (env) {
      const envData = loadYamlSync(path.join(baseDir, `${featureName}.${env}.yaml`));
      if (envData) data = deepMerge(data, envData);
    }

    data = resolveDynamicVars(data);

    return new TestDataLoader(data);
  }

  get(key: string): string {
    const value = this.resolve(key);
    if (value === undefined || value === null) {
      throw new Error(`Test data key not found: ${key}`);
    }
    return this.interpolate(String(value));
  }

  /**
   * Substitute embedded `{{ref}}` cross-references inside a resolved string value.
   * Each ref is looked up via resolve() (flat key, @cases row column, or dotted path),
   * so `expected_operator_id_label: 'ID : {{operator.id}}'` yields the real value at
   * runtime — matching the delivery report's substituteTestDataVars. `$`-prefixed
   * dynamic vars ({{$timestamp}} …) are already substituted at load time and never
   * match `[\w.]+`, so they are left untouched. Resolution recurses (a referenced value
   * may itself hold refs) up to a depth cap that guards against reference cycles; an
   * unknown or empty ref is left as the literal `{{ref}}` — never blanked.
   */
  private interpolate(value: string, depth: number = 0): string {
    if (depth > 10 || value.indexOf('{{') === -1) return value;
    return value.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (match, ref: string) => {
      const resolved = this.resolve(ref);
      if (resolved === undefined || resolved === null || resolved === '') return match;
      return this.interpolate(String(resolved), depth + 1);
    });
  }

  /**
   * Resolve a `{{...}}` reference to its raw value. Supports:
   *  - flat keys (incl. captured runtime vars stored under a literal dotted key);
   *  - `@cases` row columns (the current row wins);
   *  - structured paths over nested data AND `@query`-bound result arrays:
   *      `q.count` / `q.length`  → number of rows
   *      `q.first.col` / `q.last.col` / `q[2].col` → a specific row's column
   *      `q.col`                → shorthand for the first row's column
   */
  private resolve(key: string): any {
    // 1. Exact flat key — captured vars (set()) live under a literal, possibly dotted, key.
    if (this.row && key in this.row && this.row[key] !== undefined && this.row[key] !== null) {
      return this.row[key];
    }
    if (this.data[key] !== undefined && this.data[key] !== null) {
      return this.data[key];
    }
    // 2. Structured path: head from the row (cases) or shared data, then walk segments.
    const tokens = String(key).replace(/\[(\d+)\]/g, '.$1').split('.');
    let cur: any = (this.row && tokens[0] in this.row) ? this.row[tokens[0]] : this.data[tokens[0]];
    for (let i = 1; i < tokens.length && cur != null; i++) cur = TestDataLoader.step(cur, tokens[i]);
    return cur;
  }

  /** One navigation step over an array (with count/first/last/index/field-shorthand) or object. */
  private static step(cur: any, token: string): any {
    if (Array.isArray(cur)) {
      if (token === 'count' || token === 'length') return cur.length;
      if (token === 'first') return cur[0];
      if (token === 'last') return cur[cur.length - 1];
      if (/^\d+$/.test(token)) return cur[Number(token)];
      return cur[0] == null ? undefined : cur[0][token]; // shorthand: first row's field
    }
    if (cur && typeof cur === 'object') return cur[token];
    return undefined;
  }

  /**
   * Bind a raw value (e.g. an `@query` result array) under `key` so `{{key.…}}` paths resolve.
   * Unlike set(), the value is stored as-is (array/object), not coerced to a string.
   */
  bind(key: string, value: any): void {
    this.data[key] = value;
  }

  /**
   * Set a value at runtime (used by captured-variable steps:
   * `User remember [X] text as {{var}}`). Stored at top level so a later
   * `{{var}}` reference resolves via get().
   */
  set(key: string, value: string): void {
    this.data[key] = value;
  }

  /**
   * Data-driven (@cases): return the list of rows at `key` (after env-overlay merge),
   * each stamped with `__label` for the test title / report. Throws if missing or not a list.
   */
  cases(key: string): Array<Record<string, any>> {
    const list = this.data[key];
    if (!Array.isArray(list)) {
      throw new Error(`@cases dataset "${key}" not found or not a list in test-data (got ${typeof list}).`);
    }
    return list.map((row: any, i: number) => {
      const r: Record<string, any> = (row && typeof row === 'object' && !Array.isArray(row)) ? { ...row } : { value: row };
      r.__label = String(r.case ?? r.name ?? r.label ?? `row ${i + 1}`);
      return r;
    });
  }

  /**
   * Data-driven (@cases): a view whose get() prefers the given row's columns and falls
   * back to the shared data. Used inside the per-row test() loop.
   */
  withRow(row: Record<string, any>): TestDataLoader {
    const view = new TestDataLoader({ ...this.data }); // clone → per-row set() stays isolated
    view.row = row;
    return view;
  }
}

function loadYamlSync(filePath: string): Record<string, any> | null {
  if (!fs.existsSync(filePath)) return null;
  const content = fs.readFileSync(filePath, 'utf-8');
  return yaml.parse(content) || null;
}

function deepMerge(base: Record<string, any>, override: Record<string, any>): Record<string, any> {
  const result = { ...base };
  for (const [key, value] of Object.entries(override)) {
    if (value && typeof value === 'object' && !Array.isArray(value) &&
        result[key] && typeof result[key] === 'object' && !Array.isArray(result[key])) {
      result[key] = deepMerge(result[key], value);
    } else {
      result[key] = value;
    }
  }
  return result;
}

function resolveDynamicVars(data: Record<string, any>): Record<string, any> {
  const ts = String(Date.now());
  const uid = crypto.randomUUID();
  const now = new Date();
  const date = now.toISOString().split('T')[0];
  const datetime = now.toISOString();

  function resolveValue(value: any): any {
    if (typeof value === 'string') {
      return value.replace(/\{\{\$(\w+)(?::([^}]*))?\}\}/g, (match, name, args) => {
        switch (name) {
          case 'timestamp':
            return ts;
          case 'uuid':
            return uid;
          case 'random': {
            const [min, max] = (args || '1:9999').split(':').map(Number);
            return String(Math.floor(Math.random() * (max - min + 1)) + min);
          }
          case 'date':
            return date;
          case 'datetime':
            return datetime;
          default:
            return match;
        }
      });
    }
    if (Array.isArray(value)) {
      return value.map(resolveValue);
    }
    if (value && typeof value === 'object') {
      const resolved: Record<string, any> = {};
      for (const [k, v] of Object.entries(value)) {
        resolved[k] = resolveValue(v);
      }
      return resolved;
    }
    return value;
  }

  return resolveValue(data);
}
