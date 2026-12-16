// Tiny arithmetic evaluator for recomputing numerical answers in code. No eval, no identifiers
// beyond a fixed allow-list, so a model-written expression can't execute anything.

type Token = { t: "num"; v: number } | { t: "op"; v: string } | { t: "id"; v: string };

const FUNCS: Record<string, (x: number) => number> = {
  sqrt: Math.sqrt,
  ln: Math.log,
  log: Math.log10,
  exp: Math.exp,
  abs: Math.abs,
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
};
const CONSTS: Record<string, number> = { pi: Math.PI, e: Math.E };

function tokenize(src: string): Token[] {
  const s = src.replace(/×|·|⋅/g, "*").replace(/÷/g, "/").replace(/−|–/g, "-").replace(/\*\*/g, "^").replace(/\s+/g, "").toLowerCase();
  const out: Token[] = [];
  let i = 0;
  while (i < s.length) {
    const rest = s.slice(i);
    const num = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/.exec(rest);
    if (num) {
      out.push({ t: "num", v: Number(num[0]) });
      i += num[0].length;
      continue;
    }
    const id = /^[a-z]+/.exec(rest);
    if (id) {
      out.push({ t: "id", v: id[0] });
      i += id[0].length;
      continue;
    }
    const ch = s[i] ?? "";
    if ("+-*/^()".includes(ch)) {
      out.push({ t: "op", v: ch });
      i++;
      continue;
    }
    throw new Error(`unexpected character "${ch}"`);
  }
  return out;
}

/** Returns the value, or null when the expression is empty, malformed, or not finite. */
export function evaluate(expression: string): number | null {
  try {
    const tokens = tokenize(expression);
    let pos = 0;
    const peek = () => tokens[pos];
    const eat = (v: string) => {
      const tk = tokens[pos];
      if (tk && tk.t === "op" && tk.v === v) {
        pos++;
        return true;
      }
      return false;
    };

    const parseExpr = (): number => {
      let left = parseTerm();
      for (;;) {
        if (eat("+")) left += parseTerm();
        else if (eat("-")) left -= parseTerm();
        else return left;
      }
    };
    const parseTerm = (): number => {
      let left = parsePow();
      for (;;) {
        if (eat("*")) left *= parsePow();
        else if (eat("/")) left /= parsePow();
        else return left;
      }
    };
    const parsePow = (): number => {
      const base = parseUnary();
      return eat("^") ? Math.pow(base, parsePow()) : base;
    };
    const parseUnary = (): number => {
      if (eat("-")) return -parseUnary();
      if (eat("+")) return parseUnary();
      return parsePrimary();
    };
    const parsePrimary = (): number => {
      const tk = peek();
      if (!tk) throw new Error("unexpected end");
      pos++;
      if (tk.t === "num") return tk.v;
      if (tk.t === "id") {
        const fn = FUNCS[tk.v];
        if (fn) {
          if (!eat("(")) throw new Error("function needs (");
          const arg = parseExpr();
          if (!eat(")")) throw new Error("missing )");
          return fn(arg);
        }
        const c = CONSTS[tk.v];
        if (c !== undefined) return c;
        throw new Error(`unknown name ${tk.v}`);
      }
      if (tk.v === "(") {
        const inner = parseExpr();
        if (!eat(")")) throw new Error("missing )");
        return inner;
      }
      throw new Error(`unexpected ${tk.v}`);
    };

    const value = parseExpr();
    if (pos !== tokens.length) return null;
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

/** Equal within a relative tolerance (default 1%), with a small absolute floor for values near zero. */
export function closeEnough(a: number, b: number, relTol = 0.01): boolean {
  return Math.abs(a - b) <= Math.max(1e-9, relTol * Math.max(Math.abs(a), Math.abs(b)));
}
