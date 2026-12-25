/**
 * Guards the texts: English and Hindi have the same keys and placeholders, and every fixed key
 * that a component asks for exists. Keys built at run time (t(`x.${y}`)) are not covered.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import en from "../../../messages/en.json";
import hi from "../../../messages/hi.json";

type Tree = { [k: string]: string | Tree };
const flat = (t: Tree, prefix = ""): [string, string][] =>
  Object.entries(t).flatMap(([k, v]) => (typeof v === "string" ? [[prefix + k, v] as [string, string]] : flat(v, `${prefix}${k}.`)));
const EN = new Map(flat(en as Tree));
const HI = new Map(flat(hi as Tree));
const placeholders = (s: string) => [...new Set([...s.matchAll(/\{(\w+)[,}]/g)].map((m) => m[1]))].sort();

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? sources(join(dir, e.name)) : /\.tsx?$/.test(e.name) && !e.name.includes(".test.") ? [join(dir, e.name)] : [],
  );
}

describe("messages", () => {
  it("has the same keys in both languages", () => {
    expect([...HI.keys()].sort()).toEqual([...EN.keys()].sort());
  });
  it("uses the same placeholders in both languages", () => {
    const wrong = [...EN].filter(([k, v]) => placeholders(v).join() !== placeholders(HI.get(k) ?? "").join()).map(([k]) => k);
    expect(wrong).toEqual([]);
  });
  it("defines every key the components use", () => {
    const missing: string[] = [];
    for (const file of sources(join(process.cwd(), "src"))) {
      // One component at a time: the same short name (t) can mean another namespace in the next one.
      for (const part of readFileSync(file, "utf8").split(/\n(?=(?:export )?(?:default )?(?:async )?function )/)) {
        for (const [, name, ns] of part.matchAll(/const (\w+) = (?:await )?(?:useTranslations|getTranslations)\("([^"]+)"\)/g)) {
          for (const [, key] of part.matchAll(new RegExp(`\\b${name}(?:\\.rich)?\\("([^"]+)"`, "g"))) {
            if (!EN.has(`${ns}.${key}`)) missing.push(`${file.split("/src/")[1]}: ${ns}.${key}`);
          }
        }
      }
    }
    expect(missing).toEqual([]);
  });
});
