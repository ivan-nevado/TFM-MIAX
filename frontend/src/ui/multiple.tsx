// The choice of multiple, with what the chosen one means. Every page that shows them uses this one.
import { MULTIPLES } from "../engine/catalog.ts";
import { Seg, Tip } from "./parts.tsx";

/** `value` and `of` are positions in MULTIPLES. */
export function MultipleSeg<T extends number>({ value, onChange, of = [0, 1, 2] as T[] }: { value: T; onChange: (v: T) => void; of?: T[] }) {
  return <div className="with-tip"><Seg label="Múltiplo" value={value} onChange={onChange} options={of.map((i) => ({ v: i, t: MULTIPLES[i].name }))} /><Tip text={MULTIPLES[value].help} /></div>;
}
