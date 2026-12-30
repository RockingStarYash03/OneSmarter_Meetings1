import { Plus } from "lucide-react";
import type { ReactNode } from "react";

export function PageHeading({ eyebrow, title, description, onSchedule }: {
  eyebrow: string; title: string; description: ReactNode; onSchedule?: (() => void) | undefined;
}) {
  return <div className="page-heading">
    <div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p>{description}</p></div>
    {onSchedule && <button className="button primary" onClick={onSchedule}><Plus size={19}/>Schedule meeting</button>}
  </div>;
}
