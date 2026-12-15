import { useId } from "react";

function SpriteCloud({ bolt = false }) {
  const uid = useId();
  const clipId = `aeCloudClip${uid.replace(/:/g, "")}`;

  return (
    <svg className="sprite-cloud" viewBox="0 0 520 176" aria-hidden="true">
      <defs>
        <clipPath id={clipId}>
          <rect x="58" y="84" width="404" height="46" rx="23" />
          <circle cx="150" cy="84" r="48" />
          <circle cx="266" cy="62" r="62" />
          <circle cx="372" cy="76" r="52" />
          <circle cx="84" cy="104" r="28" />
          <circle cx="442" cy="106" r="24" />
        </clipPath>
      </defs>

      <g fill="#fdf8e6">
        <rect x="52" y="78" width="416" height="58" rx="29" />
        <circle cx="150" cy="84" r="54" />
        <circle cx="266" cy="62" r="68" />
        <circle cx="372" cy="76" r="58" />
        <circle cx="84" cy="104" r="34" />
        <circle cx="442" cy="106" r="30" />
        <path d="M 58 110 C 40 117 18 127 4 136 C 26 136 46 132 62 127 Z" />
        <path d="M 462 112 C 480 119 502 129 516 138 C 494 138 474 134 458 129 Z" />
      </g>

      <g fill="#c0cde9" clipPath={`url(#${clipId})`}>
        <rect x="58" y="104" width="404" height="32" rx="16" />
        <circle cx="150" cy="104" r="50" />
        <circle cx="266" cy="84" r="62" />
        <circle cx="372" cy="96" r="54" />
        <circle cx="84" cy="120" r="30" />
        <circle cx="442" cy="122" r="26" />
      </g>

      {bolt && (
        <path
          className="nimbus-bolt"
          d="M 268 128 L 245 160 L 258 160 L 251 172 L 276 148 L 261 148 L 272 128 Z"
          fill="#f0a63c"
        />
      )}
    </svg>
  );
}

const SKY_CLOUDS = [
  { t: "6%", l: "-8%", w: "28%", dx: "-190px", dy: "-30px", o: 0.9, d: "21s" },
  {
    t: "10%",
    r: "-8%",
    w: "30%",
    dx: "200px",
    dy: "-22px",
    o: 0.88,
    d: "25s",
    bolt: true,
  },
  {
    t: "27%",
    l: "-4%",
    w: "18%",
    dx: "-150px",
    dy: "16px",
    o: 0.72,
    d: "18s",
    mid: "l",
  },
  {
    t: "31%",
    r: "-3%",
    w: "16%",
    dx: "165px",
    dy: "20px",
    o: 0.68,
    d: "23s",
    mid: "r",
  },
  { t: "4%", l: "26%", w: "11%", dx: "-90px", dy: "-46px", o: 0.55, d: "27s", inner: true },
  { t: "8%", r: "26%", w: "10%", dx: "95px", dy: "-40px", o: 0.52, d: "30s", inner: true },
];

export default function HeroClouds({ visible = true }) {
  return (
    <div
      className={`ae-hero-clouds ${visible ? "ae-hero-clouds--visible" : ""}`}
      aria-hidden="true"
    >
      {SKY_CLOUDS.map((c, i) => (
        <div
          key={i}
          className={[
            "sky-cloud",
            c.inner ? "sky-cloud--inner" : "",
            c.mid ? `sky-cloud--mid-${c.mid}` : "",
          ]
            .filter(Boolean)
            .join(" ")}
          style={{
            "--t": c.t,
            "--l": c.l ?? "auto",
            "--r": c.r ?? "auto",
            "--w": c.w,
            "--dx": c.dx,
            "--dy": c.dy,
            "--o": c.o,
          }}
        >
          <div className="sky-cloud-drift" style={{ animationDuration: c.d }}>
            <SpriteCloud bolt={c.bolt} />
          </div>
        </div>
      ))}
    </div>
  );
}
