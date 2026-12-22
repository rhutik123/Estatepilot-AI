export function Brand() {
  return (
    <div className="brand">
      <svg width="36" height="36" viewBox="0 0 40 40" aria-hidden="true">
        <path
          fill="currentColor"
          d="M2 14 20 3l18 11-6.5 4L20 11 8.5 18zM2 24l18-11 6.5 4L2 32z"
        />
        <path
          fill="#34bea3"
          d="m12 28 17-10 7 4-17 10-7-4Zm10 6 14-8v8l-7 4z"
        />
      </svg>
      EstatePilot<small>AI</small>
    </div>
  );
}

// A layered city illustration. Each balcony wraps around the same two facades.
function Tower({ x, y, scale }: { x: number; y: number; scale: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path fill="#163e49" d="M-60 20v-39l45-21 55 23v50Z" />
      <path fill="#dfac80" d="M-60 20v-39l45-21V9Z" />
      {Array.from({ length: 18 }, (_, i) => {
        const left = 65 - i * 5,
          right = 92 - i * 7;
        return (
          <g key={i} transform={`translate(0 ${i * 58})`}>
            <g transform={`skewY(${(-Math.atan(left / 148) * 180) / Math.PI})`}>
              <rect x="-148" width="148" height="59" fill="#f8dfb7" />
              <rect x="-139" y="7" width="131" height="46" fill="#39666a" />
              {[0, 1, 2, 3].map((k) => (
                <rect
                  key={k}
                  x={-136 + k * 32}
                  y="9"
                  width="28"
                  height="40"
                  fill={(i + k) % 4 === 0 ? "#f6b474" : "#7da3a0"}
                />
              ))}
              <path d="M-153 38H0V58H-153Z" fill="#f6d7aa" opacity=".53" />
              <path
                d="M-153 36H0M-102 36V55M-51 36V55"
                fill="none"
                stroke="#fff0d2"
                strokeWidth="2"
              />
              <rect x="-155" y="51" width="155" height="9" fill="#ffedc7" />
            </g>
            <g transform={`skewY(${(Math.atan(right / 230) * 180) / Math.PI})`}>
              <rect width="230" height="59" fill="#163946" />
              {Array.from({ length: 7 }, (_, j) => (
                <rect
                  key={j}
                  x={6 + j * 32}
                  y="6"
                  width="27"
                  height="46"
                  fill={
                    (i * 7 + j * 5) % 13 === 2
                      ? "#ffcb89"
                      : j % 3 === 1
                        ? "#386673"
                        : "#235160"
                  }
                />
              ))}
              <path d="M0 36H237V58H0Z" fill="#539899" opacity=".48" />
              <path
                d="M0 36H237M58 36V55M116 36V55M174 36V55"
                stroke="#85b7ac"
                fill="none"
                strokeWidth="2"
              />
              <path d="M0 51H237V60H0Z" fill="#517d80" />
              <path d="M184 0H219V59H184Z" fill="#183746" />
            </g>
          </g>
        );
      })}
    </g>
  );
}
export function City() {
  return (
    <svg
      className="city"
      viewBox="0 0 760 940"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#126272" />
          <stop offset=".42" stopColor="#83c5bd" />
          <stop offset=".7" stopColor="#fce1b4" />
        </linearGradient>
        <linearGradient id="shade" x2="0" y2="1">
          <stop stopColor="#092d36" stopOpacity="0" />
          <stop offset="1" stopColor="#092d36" stopOpacity=".84" />
        </linearGradient>
      </defs>
      <rect width="760" height="940" fill="url(#sky)" />
      <circle cx="263" cy="400" r="143" fill="#ffde9d" />
      <path d="M0 500Q82 460 156 495T365 470T780 460V810H0" fill="#66a8a5" />
      {[0, 1].map((layer) => (
        <g key={layer} fill={layer ? "#346974" : "#579194"}>
          {Array.from({ length: 26 }, (_, i) => {
            const h = 55 + ((i * 71 + layer * 63) % 166);
            return (
              <rect
                key={i}
                x={i * 31}
                y={670 + layer * 100 - h}
                width={22 + (i % 6) * 3}
                height={h + 170}
              />
            );
          })}
        </g>
      ))}
      <Tower x={-26} y={466} scale={0.81} />
      <Tower x={264} y={578} scale={0.61} />
      <Tower x={565} y={197} scale={1.23} />
      <rect y="592" width="760" height="348" fill="url(#shade)" />
      <g fill="none" stroke="#153f46" strokeWidth="3" strokeLinecap="round">
        <path d="M136 205q12-3 18 5 6-13 19-12M205 183q8-1 13 4 5-8 12-7M181 230q7-1 10 3 4-7 11-6" />
      </g>
    </svg>
  );
}
