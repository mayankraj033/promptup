// Thin contour lines trace two ribbons behind the editor. No animation loop or canvas.
export default function Waves() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1440 500"
      preserveAspectRatio="none"
      width="100%"
      height="100%"
    >
      <defs>
        <linearGradient id="ribbon">
          <stop stopColor="#737aff" />
          <stop offset=".15" stopColor="#b779ff" />
          <stop offset=".38" stopColor="#b779ff" stopOpacity="0" />
          <stop offset=".62" stopColor="#ef8fff" stopOpacity="0" />
          <stop offset=".87" stopColor="#fa8be1" />
          <stop offset="1" stopColor="#ffa17c" />
        </linearGradient>
      </defs>
      <g fill="none" stroke="url(#ribbon)" strokeWidth=".9">
        {Array.from({ length: 53 }, (_, i) => (
          <path
            key={i}
            opacity={0.17 + 0.45 * Math.sin((i / 52) * Math.PI)}
            d={`M-50 ${120 + i * 5} C160 ${132 + i * 8} 140 ${410 - i * 6} 370 ${325 - i * 2} S875 440 1040 ${280 + i * 2} S1320 ${140 + i * 7} 1490 ${360 - i * 5}`}
          />
        ))}
      </g>
    </svg>
  );
}
