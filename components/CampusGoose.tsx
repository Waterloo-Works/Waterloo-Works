type Scene = "labs" | "home" | "login" | "search";

export function CampusGoose({ scene, className }: { scene: Scene; className?: string }) {
  return (
    <svg viewBox="0 0 304 170" aria-hidden="true" className={className}>
      <g stroke="hsl(var(--foreground))" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <g strokeWidth="1.05" opacity=".6">
            <path d="M11 149q90-2 176-1l105 .4M34 154l47-1m13 1 65-.5m19 0 89-1.2M85 158h28m104-1 19-.6"/>
          </g>
          <ellipse cx="191" cy="144" rx="94" ry="4" fill="hsl(var(--foreground))" opacity=".09" stroke="none"/>
          <path d="M153 147c-1-24 23-33 28-54 3-12-1-23-8-28-8-6-20-10-20-23 0-15 10-24 27-25 18-1 31 9 32 24 .5 10-7 22-6 37 1 10 5 18 15 22 19 9 39 15 64-2-3 14-11 23-18 29l12-1q-8 12-29 21Z" fill="#fff8e9" stroke="hsl(var(--foreground))" strokeWidth="2.3"/>
          <path d="M172 67c-10-5-20-11-19-25 0-15 10-24 27-25 18-1 31 9 32 24 0 10-7 22-6 37 1 10 5 18 15 22l-9 3-8 1-4-3-2 4-6-2-2 3-6-1-4 1-4-1c7-15 8-29-4-38Z" fill="#25211e" stroke="#25211e" strokeWidth="1.4"/>
          <path d="M179 111q9-4 17-1M186 115l8-2m-8 5 5-1m-16 6-6 5m3 2-5 5" stroke="#796652" opacity=".65"/>
          <path d="M158 55c4 1 9 2 14-1 5-3 14-12 23-7 7 5-3 15-9 17q-16 7-28-9Z" fill="#fff8e9" stroke="none"/>
          <path d="M200 54q-2 8-12 14m12-8-4 5m-36-35 6-5m2 0 5-3m28 55q-2 8 3 16m-8-10 3 8m-7-4 2 4" opacity=".52" stroke="#e7d6bd" strokeWidth="1.3"/>
          <path d="M155 44c-8 0-14 8-29 13-4 2-4 6 1 7 15 2 27-2 37-10Z" fill="#f7bd54" stroke="#2f261d" strokeWidth="2.1"/>
          <path d="M125 61q21 1 33-10m-12 0 3-1" stroke="#352719" strokeWidth="1.4"/>
          <path d="M149 43l7-3 5 2 2 9-9-3Z" fill="#25211e" stroke="#25211e"/>
          <path d="M182 34q17-7 29-7l2 7q-12 1-28 8Z" fill="#c88739" stroke="#201c18" strokeWidth="1.6"/>
          <path d="M193 32l1 7m2-8 1 6m6-8 1 6" stroke="#3a2c1d" strokeWidth="1.1"/>
          <g transform="rotate(-9 166 39)">
            <ellipse cx="150" cy="38" rx="7.8" ry="12.2" fill="#f5b74c" stroke="#2c241e" strokeWidth="2.1"/>
            <ellipse cx="150.5" cy="38" rx="4.7" ry="8.9" fill="#ffeac0" stroke="#655341" strokeWidth="1.2"/>
            <path d="M147 34l2-2m-1 6 4-5" stroke="#fff" strokeWidth="1.8"/>
            <path d="M154 36q4-3 8 0v4q-4-3-8 .5Z" fill="#eb9e3e" stroke="#37291c" strokeWidth="1.2"/>
            <circle cx="173" cy="38" r="15" fill="#f2ad43" stroke="#26221d" strokeWidth="2.3"/>
            <circle cx="173" cy="38" r="11.4" fill="#fff2d7" stroke="#5f482b" strokeWidth="1.4"/>
            <path d="M165 42a10 10 0 0 0 17-1" stroke="#edd5a2" strokeWidth="1.9"/>
            <ellipse cx="170.5" cy="39" rx="3" ry="4.6" fill="#2d2621" stroke="none"/>
            <circle cx="171.5" cy="37" r="1" fill="#fff" stroke="none"/>
            <path d="M165 35l4-5m-4 10 8-10m4 15 4-4" stroke="#fff" strokeWidth="2"/>
          </g>
          <path d="M211 98c22 3 47 24 74 0-2 10-9 21-18 29l12-1q-11 14-30 21h-65q9-9 10-25c1-10 6-21 17-24Z" stroke="#392d23" strokeWidth="2.1" fill="#ded1b9"/>
          <path d="M267 122c-7 13-18 22-30 25h-12l3-6-9 5-8-3-8 3-7-3-4-6c8 2 13-8 14-15Z" fill="#ab9b85" stroke="#443629" strokeWidth="1.5"/>
          <path d="M194 132c3-15 4-27 19-30 17-4 35 23 68 4-6 18-24 26-39 26l4-4q-12 8-24 7l2-4c-9 9-22 10-30 1Z" fill="#ab9b85" stroke="#3b322a" strokeWidth="2"/>
          <path d="M242 116q20 4 31-4-3 9-23 14l4-5q-11 6-22 7l5-6q-9 6-17 5l5-6q-6 5-13 4m-7 4c5 3 15 1 19-3m-20-10q4-6 9-5m-10 10 6-5m5 3 4-4m-10 15 4-1m20 10 5-4m-1 7 6-6m8 5 8-7m-10 4 4-4m11-16 4-3" stroke="#493b2d" strokeWidth="1.35"/>
          <path d="M195 142l5 5m1-6 5 6m1-4 3 4m6-6 4 4m34-17 6-2m-3 4 5-2m-47-21 10 2m-6 2 11 4" stroke="#f2dfbc" strokeWidth="1.35"/>
          {scene === "labs" ? <>
          <g strokeWidth="1.9">
            <path d="M61 79v20l-23 38q-5 10 6 10h53q10 0 5-9L78 99V79" fill="hsl(var(--background))"/>
            <path d="M56 77c0-3 4-3 6-3h17q5 0 5 3t-4 3H60q-4 0-4-3Z" fill="hsl(var(--background))"/>
            <path d="M52 121c8-6 15-6 22-3 5 2 11 3 16 1l10 20q3 6-4 6H44q-6 0-3-6Z" fill="#f7bd54" stroke="none"/>
            <path d="M50 119q9-6 20-2t20 1M65 86v11l-7 12" strokeWidth="1.35"/>
            <path d="M75 95h-4m4-5h-2m11 38h5m-3 6h6m-10-11h2" stroke="#573d22" strokeWidth="1.3"/>
            <path d="M55 123l-7 13m12-15-3 6" stroke="#fff6d6" strokeWidth="2.9"/>
            <path d="M114 99l5 5v37q0 6 6 6h18q6 0 6-6v-37l3-5Z" fill="hsl(var(--background))"/>
            <path d="M121 120q5 2 13 0t13 0v21q0 4-4 4h-18q-4 0-4-4Z" fill="#95b8a4" stroke="none"/>
            <path d="M119 119q8 2 15 0t15 0m-1-11h-6m6 5h-3m3 13h-6m6 6h-3m3 6h-6m-18-31v7" strokeWidth="1.1"/>
            <path d="M125 123v15" stroke="#e9f2da" strokeWidth="2.3"/>
            <path d="M130 100l-18-27q-3-4 0-5t5 3l18 29Z" fill="#ded1b9" strokeWidth="1.5"/>
          </g>
          <g strokeWidth="1.3">
            <circle cx="82" cy="59" r="7" fill="#f7bd54"/><circle cx="63" cy="44" r="4.6" fill="hsl(var(--background))"/>
            <circle cx="93" cy="26" r="3.7" fill="hsl(var(--background))"/><circle cx="67" cy="66" r="2.3"/>
            <circle cx="74" cy="108" r="2.8"/><circle cx="65" cy="132" r="3.2" stroke="#9c692f"/><circle cx="75" cy="125" r="1.5" stroke="#9c692f"/>
            <path d="M78 58q1-3 4-3" stroke="#fff2be" strokeWidth="2.2"/>
            <path d="M26 98v12m-6-6h12m78-65v9m-4-5h8m126 31v10m-5-5h10m-11-49 7-7m-4 16 11-2m-24-15 2-7M29 131l-6-2m9-4-3-5" strokeWidth="1.8"/>
            <path d="M38 49q1 10 9 10-8 1-9 11-1-10-9-11 8-1 9-10Zm226-5q1 8 7 9-6 1-7 9-1-8-7-9 6-1 7-9Z" fill="#f7bd54"/>
          </g>

          </> : <Desk scene={scene} />}
        </g>
    </svg>
  );
}

export function EventsArt({ className }: { className?: string }) {
  return <svg viewBox="0 0 80 56" aria-hidden="true" className={className}>
    <g stroke="#352c24" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" transform="rotate(-7 40 26)">
          <path d="M22 11h34l15 37H36Z" fill="#d4c4ac"/>
          <path d="M20 8h38l-3 39H12Z" fill="#fdf3e0"/>
          <path d="M20 8h38l-1 11H18Z" fill="#ed9456"/>
          <path d="M27 12q-1-10 2-10t2 6m14 4q-1-10 2-10t2 6M23 26h3m5 0h3m5 0h3m5 0h2M22 33h3m13 0h3m5 0h2M21 40h3m5 0h3m5 0h3" fill="none"/>
          <path d="M36 32c0 6-10 7-9 1 1-5 9-7 9-1Z" fill="#ed9456"/>
        </g>
  </svg>;
}

export function DirectoryArt({ className }: { className?: string }) {
  return <svg viewBox="0 0 80 56" aria-hidden="true" className={className}>
    <g stroke="#352c24" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
          <rect width="51" height="34" rx="5" x="17" y="9" fill="#d8c9b3" transform="rotate(11 42 26)"/>
          <g transform="rotate(-8 37 31)">
            <rect x="9" y="13" width="54" height="35" rx="4" fill="#fff5e5"/>
            <rect x="14" y="19" width="20" height="23" rx="3" fill="#79b08b"/>
            <path d="M18 42q0-9 6-9t6 9Z" fill="#fdf2df"/><circle cx="24" cy="28.5" r="4.5" fill="#fdf2df"/>
            <path d="M40 23h16m-16 5h12m-12 7h15m-15 4h7M38 16V9q0-3 3-3t3 3v10a2 2 0 0 1-4 0v-5" fill="none"/>
          </g>
        </g>
  </svg>;
}

export function ResourcesArt({ className }: { className?: string }) {
  return <svg viewBox="0 0 80 56" aria-hidden="true" className={className}>
    <g stroke="#352c24" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" transform="rotate(-5 40 28)">
          <path d="M9 37h54l6 5-13 10H13q-7-5-4-15Z" fill="#86abdf"/>
          <path d="M14 38l44 1 10-7v10l-11 7H14q-4-5 0-11Z" fill="#ffefd4"/>
          <path d="M14 35h45l11-5-1 3-11 7H13q-6 4 0 12-11-4-3-15Z" fill="#86abdf"/>
          <path d="M17 21h45l7 7-12 8H16q-6-7 1-15Z" fill="#e0b779"/>
          <path d="M23 22l37 1 7-4v9l-8 5H23q-6-5 0-11Z" fill="#fff7ec"/>
          <path d="M12 13h45v11H12q-7-5 0-11Z" fill="#86abdf"/>
          <path d="M14 13h40L65 7v11l-11 5H14q-3-4 0-10Z" fill="#fff5e2"/>
          <path d="M11 13 25 5h42L54 14H12Zm16 5 7-1v12l-4-4-3 3Z" fill="#86abdf"/>
          <path d="m41 18 11 0m-12 10 13 .4M24 44h28" stroke="#988168" strokeWidth="1"/>
        </g>
  </svg>;
}

export function InboxArt({ className }: { className?: string }) {
  return <svg viewBox="0 0 80 56" aria-hidden="true" className={className}>
    <Letter />
  </svg>;
}

function Letter() {
  return <g stroke="#352c24" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" transform="rotate(7 39 30)">
          <path d="M12 22 37 4q2-2 5 0l25 18v26H12Z" fill="#b097cc"/>
          <rect x="19" y="10" width="41" height="34" rx="2" fill="#fff6e8"/>
          <path d="M26 16h25m-25 6h19m-19 5h21"/>
          <path d="m12 21 27 17 28-17v28H12Z" fill="#b097cc"/>
          <path d="m12 49 22-14m33 14L45 35"/>
        </g>;
}

function Desk({ scene }: { scene: Exclude<Scene, "labs"> }) {
  return <>
    <g strokeWidth="1.7">
      <path d="M100 30v12m-6-6h12m125-4 8-8m0 17 10-3m-27-15 1-9M44 64l-7-6m6 16-10-1"/>
      <path fill="#fbc857" d="M257 56q.5 10 8 11-8 1-8 10-1-9-9-10 8-1 9-11ZM64 28q.5 8 7 9-7 1-7 8-1-7-7-8 6-1 7-9Z"/>
    </g>
    {scene === "login" ? <>
      <path d="M16 95q18 12 30 1t-8-10q-16 6 9 33" strokeDasharray="3 5" strokeWidth="1.7"/>
      <g transform="translate(31 66) scale(1.55) rotate(-18 39 32)">
        <Letter />
      </g>
      <path d="m106 84 9 7 11-14" stroke="#438766" strokeWidth="4"/>
    </> : scene === "search" ? <>
      <g transform="rotate(-8 96 110)" strokeWidth="2.2" stroke="#352c24">
        <rect x="39" y="69" width="85" height="73" rx="6" fill="#fff3d9"/>
        <path d="M50 81h34m-34 9h58m-58 10h37m-37 10h46m-46 10h28" stroke="#ae936e"/>
        <path d="m103 113 31 26q7 4 11-4l-36-29" fill="#b67a46"/>
        <circle cx="96" cy="94" r="26" fill="#f4c16a"/>
        <circle cx="96" cy="94" r="20" fill="#daebe5"/>
        <path d="m84 95 8 7 15-16" strokeWidth="3.5" stroke="#30745b"/>
      </g>
    </> : <g stroke="#36291f" strokeWidth="2.3">
      <path d="M61 82q-2-6 4-6h81q5 0 6 5l16 57H79Z" fill="#f0c37e"/>
      <path d="M66 81h80l15 52H81Z" fill="#ffdfab" stroke="none"/>
      <path d="M79 137h114q0 10-8 10H87q-6 0-8-10Z" fill="#fff3df"/>
      <path d="M97 108q10 0 12-8 3 7 13 8-8 1-10 10-4-9-15-10Z" fill="#fff7e3" strokeWidth="1.6"/>
      <path d="M19 114h34l-3 26q-1 8-13 7h-4q-10 0-11-8Z" fill="#a1c2ae"/>
      <path d="M20 120q-14-3-10 8 2 6 11 6M31 108q6-6 1-12t1-11m8 23q6-5 2-11" stroke="currentColor" strokeWidth="1.6"/>
      <path d="M129 117l7 6 9-11" stroke="#8b603e"/>
    </g>}
  </>;
}
