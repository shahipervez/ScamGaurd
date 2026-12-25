import { memo } from "react";
import { rosette } from "~/lib/guilloche";

/** A verdict's or cluster's own pattern. Decoration only: the words next to it carry the meaning. */
export const Rosette = memo(function Rosette({ seed, size = 96, className = "" }: { seed: string; size?: number; className?: string }) {
  return (
    <svg className={`rosette ${className}`} viewBox="0 0 200 200" width={size} height={size} aria-hidden="true">
      {rosette(seed).map((d, i) => <path key={i} d={d} />)}
    </svg>
  );
});
