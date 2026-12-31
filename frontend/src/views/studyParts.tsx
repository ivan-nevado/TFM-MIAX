// Pieces shared by the four parts of the study.
import type { ReactNode } from "react";
import { ModelTag } from "../ui/parts.tsx";

export interface Hyp { text: string; verdict: "yes" | "no"; detail: string }

export function Hyps({ items }: { items: Hyp[] }) {
  return (
    <ul className="hyps">
      {items.map((h) => (
        <li key={h.text}>
          <div><p>{h.text}</p><small>{h.detail}</small></div>
          <span className={`verdict-chip ${h.verdict}`}>{h.verdict === "yes" ? "Se cumple" : "No se cumple"}</span>
        </li>
      ))}
    </ul>
  );
}

export function Head({ id, letter, question, lead, model }: { id: string; letter: string; question: string; lead: string; model?: string }) {
  return (
    <header className="study-head" id={id}>
      <h2>{question}<span className="study-tag" aria-label={`Parte ${letter}`}>{letter}</span></h2>
      <p>{lead}</p>
      {model && <ModelTag id={model} />}
    </header>
  );
}

export const Block = ({ title, children }: { title: string; children: ReactNode }) => <div><h3>{title}</h3><div className="study-text">{children}</div></div>;
