// Pipe.tsx
// A single scalable pipe (top or bottom) with cap; color via props.
// Comments in English.
type PipeProps = {
  x: number;
  y: number;
  width: number;
  height: number;
  color?: string; // body fill
  stroke?: string; // outline color
  capHeight?: number; // cap thickness
  capWidth?: number; // explicit cap width (optional). If omitted, auto = width + 2*capOverhang
  capOverhang?: number; // how much the cap extends beyond body on each side
  flip?: boolean; // true for bottom pipe (cap at the top edge of this SVG)
  className?: string;
};

export default function Pipe({
  x,
  y,
  width,
  height,
  color = "var(--monad-berry)",
  stroke = "var(--monad-off-white)",  // Changed to var(--monad-off-white)
  capHeight = 22,
  capWidth, // optional explicit width
  capOverhang = 10, // default: cap extends 10px per side
  flip = false,
  className,
}: PipeProps) {
  // do not render invalid sizes
  if (height <= 0 || width <= 0) return null;

  // compute cap geometry
  const capH = Math.min(capHeight, height);
  // flip=true means this SVG is the bottom pipe, whose cap sits at its top (y=0)
  const capY = flip ? 0 : height - capH;

  // if capWidth provided -> center it; else overhang equally
  const autoCapW = width + 2 * capOverhang;
  const capW = Math.max(capWidth ?? autoCapW, width); // never smaller than body
  const capX = capWidth !== undefined ? (width - capW) / 2 : -capOverhang;
  
  // Calculate extended viewBox to include cap overflow
  const extendedWidth = Math.max(width, capW);
  const extendedX = Math.min(0, capX);
  const extendedWidthFinal = extendedWidth - extendedX;
  
  // Calculate SVG position to keep pipe body at original x position
  const svgLeft = x + extendedX;

  return (
    <svg
      className={className}
      style={{ position: "absolute", left: x + extendedX, top: y, overflow: "visible" }} // allow cap to extend out
      width={extendedWidthFinal}
      height={height}
      viewBox={`0 0 ${extendedWidthFinal} ${height}`}
    >
      {/* body */}
      <rect
        x={-extendedX}
        y="0"
        width={width}
        height={height}
        rx="4"
        fill={color}
        stroke={stroke}
        strokeWidth="2"
      />

      {/* cap (lip) */}
      <rect
        x={capX - extendedX}
        y={capY}
        width={capW}
        height={capH}
        rx="4"
        fill={color}
        stroke={stroke}
        strokeWidth="2"
      />

      {/* subtle inner highlight for body only (exclude the cap area) */}
      {height > capH + 4 && (
        <rect
          x={2}
          y={flip ? capH + 2 : 2}
          width={width - 4}
          height={height - capH - 4}
          rx="3"
          fill="rgba(255,255,255,0.05)"
        />
      )}
    </svg>
  );
}