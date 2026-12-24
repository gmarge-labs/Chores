// Phones show one list at a time; wider screens show them side by side and
// hide these tabs (see fit-screen.css).
export default function LaneTabs({ lanes, active, onChange }) {
  return (
    <div className="lane-tabs" role="group" aria-label="Choose a list">
      {lanes.map(({ label, count }, i) => (
        <button key={label} type="button" aria-pressed={active === i}
          className={"lane-tab" + (active === i ? " active" : "")} onClick={() => onChange(i)}>
          {label}{count > 0 && <span className="lane-tab-count">{count}</span>}
        </button>
      ))}
    </div>
  );
}
