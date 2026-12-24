import { Children, useEffect, useLayoutEffect, useRef, useState } from "react";
import "./FitList.css";

const PAGER_HEIGHT = 46;

// Shows as many items as fit in the space available, with ‹ 1/2 › buttons for
// the rest, so nobody has to scroll. Works for single columns and grids.
// The parent must be a flex column with a fixed height.
export default function FitList({ className = "", style, label = "items", children }) {
  const outerRef = useRef(null);
  const listRef = useRef(null);
  const [wanted, setWanted] = useState(0);
  const [pages, setPages] = useState(1);
  const page = Math.min(wanted, pages - 1);

  const layout = () => {
    const outer = outerRef.current, list = listRef.current;
    if (!outer || !list || !outer.clientHeight) return;
    const items = [...list.children];
    items.forEach(el => { el.style.display = ""; });
    if (!items.length) { setPages(1); return; }

    // Group items into rows; a grid has several items at the same height.
    const rows = [];
    items.forEach(el => {
      const top = el.offsetTop, bottom = top + el.offsetHeight;
      const row = rows[rows.length - 1];
      if (row && Math.abs(row.top - top) < 4) { row.items.push(el); row.bottom = Math.max(row.bottom, bottom); }
      else rows.push({ top, bottom, items: [el] });
    });

    const cs = getComputedStyle(list);
    const padding = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
    const height = rows[rows.length - 1].bottom - rows[0].top;
    const groups = [[]];
    if (height + padding <= outer.clientHeight + 1) {
      groups[0] = rows;
    } else {
      const room = outer.clientHeight - PAGER_HEIGHT - padding;
      rows.forEach(row => {
        const group = groups[groups.length - 1];
        if (group.length && row.bottom - group[0].top > room) groups.push([row]);
        else group.push(row);
      });
    }
    const current = Math.min(wanted, groups.length - 1);
    groups.forEach((group, i) => {
      if (i !== current) group.forEach(row => row.items.forEach(el => { el.style.display = "none"; }));
    });
    setPages(groups.length);
  };

  // Measure after every render, and again when the space or the font changes.
  const layoutRef = useRef(layout);
  useLayoutEffect(() => { layoutRef.current = layout; layout(); });
  useEffect(() => {
    const observer = new ResizeObserver(() => layoutRef.current());
    observer.observe(outerRef.current);
    document.fonts?.ready.then(() => layoutRef.current());
    return () => observer.disconnect();
  }, []);

  return (
    <div className="fit-list" ref={outerRef}>
      <div className={"fit-list-items " + className} style={style} ref={listRef}>
        {Children.toArray(children)}
      </div>
      {pages > 1 && (
        <div className="fit-pager" role="group" aria-label={`More ${label}`}>
          <button type="button" aria-label={`Previous ${label}`} disabled={page === 0} onClick={() => setWanted(page - 1)}>‹</button>
          <span aria-live="polite">{page + 1} / {pages}</span>
          <button type="button" aria-label={`Next ${label}`} disabled={page === pages - 1} onClick={() => setWanted(page + 1)}>›</button>
        </div>
      )}
    </div>
  );
}
