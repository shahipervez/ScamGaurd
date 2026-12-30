/** Three small moving pictures for the home page. Decoration: the words beside them say the same. */
export function Slips() {
  const ys = [62, 72, 82, 98, 108, 118], out = [10, 36, 60, 112, 140, 168];
  return (
    <svg className="trouble" viewBox="0 0 280 190" aria-hidden="true">
      {ys.map((y, i) => <g key={y}><path d={`M0 ${y}H134`} className="faint" /><path d={`M150 ${y}L184 90L280 ${out[i]}`} className="faint" />
        <path d={`M0 ${y}H142L184 90L280 ${out[i]}`} pathLength={100} className="run" style={{ animationDelay: `${-i * 0.7}s` }} /></g>)}
      <rect x="132" y="8" width="20" height="164" rx="2" className="wall" />
    </svg>
  );
}
export function Rush() {
  return (
    <svg className="trouble" viewBox="0 0 280 190" aria-hidden="true">
      {[14, 46, 78, 110, 142, 174].map((y, i) => <g key={y}><path d={`M0 ${y}H280`} className="faint" />
        <g className="comet" style={{ animationDuration: `${2.1 + (i * 37 % 5) * 0.42}s`, animationDelay: `${-i * 0.83}s` }}><path d={`M-64 ${y}h20`} opacity=".25" /><path d={`M-44 ${y}h20`} opacity=".55" /><path d={`M-24 ${y}h22`} /><circle cx="0" cy={y} r="3" /></g></g>)}
    </svg>
  );
}
export function Bounce() {
  return (
    <svg className="trouble" viewBox="0 0 280 190" aria-hidden="true">
      <path d="M46 14 238 28 42 74 238 98 42 132 238 152 78 178" className="faint" />
      <path d="M46 14 238 28 42 74 238 98 42 132 238 152 78 178" pathLength={100} className="run slow" />
      <rect x="20" y="8" width="20" height="174" rx="2" className="wall" /><rect x="240" y="8" width="20" height="174" rx="2" className="wall" />
      <circle r="5" className="ball" />
    </svg>
  );
}
