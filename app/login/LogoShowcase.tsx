'use client';

/* Sign-in showcase: the VMIND logo floating over a lit pedestal.
   Source mockup: rapports/vitrine-vmind.html. Pure SVG and CSS, no dependency. */

const LOGO = '/LOGO-VMIND.png';

const CSS = `
.lv-hero{position:relative;width:100%;max-width:420px;aspect-ratio:480/310;margin:0 auto;}
.lv-hero>svg,.lv-hero>.lv-logo{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none;}
.lv-float{position:absolute;left:29.75%;width:38%;top:6%;height:58.8%;animation:lv-float 4.5s ease-in-out infinite;}
.lv-float img{width:100%;height:100%;display:block;filter:drop-shadow(0 10px 24px rgba(0,229,200,.28));}
.lv-sheen{position:absolute;inset:0;-webkit-mask:url(${LOGO}) center/contain no-repeat;mask:url(${LOGO}) center/contain no-repeat;
  background:linear-gradient(110deg,transparent 42%,rgba(255,255,255,.85) 50%,transparent 58%) no-repeat;background-size:260% 100%;
  mix-blend-mode:screen;animation:lv-sheen 8s ease-in-out infinite;}
@keyframes lv-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-8.2%)}}
@keyframes lv-sheen{0%,55%{background-position:130% 0}85%,100%{background-position:-30% 0}}
.lv-pool{animation:lv-pool 4.5s ease-in-out infinite;transform-origin:240px 228px;transform-box:view-box;}
@keyframes lv-pool{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.55;transform:scale(.86)}}
.lv-breath{animation:lv-breath 7s ease-in-out infinite;}
@keyframes lv-breath{0%,100%{opacity:.75}50%{opacity:1}}
.lv-spin{animation:lv-spin 60s linear infinite;transform-origin:0 0;}
.lv-spinr{animation:lv-spin 90s linear infinite reverse;transform-origin:0 0;}
@keyframes lv-spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.lv-hero *{animation:none!important}}
`;

export default function LogoShowcase() {
  return (
    <div className="lv-hero">
      {/* Raw CSS: as a text child, React would escape the ">" selectors and hydration would fail. */}
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <svg viewBox="0 0 480 310" aria-hidden="true">
        <defs>
          <radialGradient id="lv-halo" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#00E5C8" stopOpacity=".22"/><stop offset=".6" stopColor="#00E5C8" stopOpacity=".05"/><stop offset="1" stopColor="#00E5C8" stopOpacity="0"/></radialGradient>
          <radialGradient id="lv-floorFade" cx="50%" cy="20%" r="70%"><stop offset="0" stopColor="#fff"/><stop offset=".55" stopColor="#fff" stopOpacity=".5"/><stop offset="1" stopColor="#fff" stopOpacity="0"/></radialGradient>
          <mask id="lv-floorMask"><rect x="-80" y="190" width="640" height="140" fill="url(#lv-floorFade)"/></mask>
          <linearGradient id="lv-cone" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor="#7FFFEA" stopOpacity=".42"/><stop offset=".5" stopColor="#00E5C8" stopOpacity=".15"/><stop offset="1" stopColor="#00E5C8" stopOpacity="0"/></linearGradient>
          <linearGradient id="lv-strand" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor="#CFFFF6" stopOpacity=".9"/><stop offset="1" stopColor="#CFFFF6" stopOpacity="0"/></linearGradient>
          <filter id="lv-soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="7"/></filter>
          <filter id="lv-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
          <linearGradient id="lv-sideLow" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#01040a"/><stop offset=".42" stopColor="#0c1e2b"/><stop offset=".5" stopColor="#16303d"/><stop offset=".58" stopColor="#0c1e2b"/><stop offset="1" stopColor="#01040a"/></linearGradient>
          <linearGradient id="lv-sideTop" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#02060c"/><stop offset=".45" stopColor="#10273a"/><stop offset=".5" stopColor="#1b3a4a"/><stop offset=".55" stopColor="#10273a"/><stop offset="1" stopColor="#02060c"/></linearGradient>
          <radialGradient id="lv-face" cx="50%" cy="40%" r="60%"><stop offset="0" stopColor="#0e2230"/><stop offset="1" stopColor="#060e18"/></radialGradient>
          <radialGradient id="lv-poolG"><stop offset="0" stopColor="#CFFFF6" stopOpacity=".55"/><stop offset=".35" stopColor="#00E5C8" stopOpacity=".25"/><stop offset="1" stopColor="#00E5C8" stopOpacity="0"/></radialGradient>
          <linearGradient id="lv-rimFade" x1="0" x2="1"><stop offset="0" stopColor="#00E5C8" stopOpacity="0"/><stop offset=".5" stopColor="#7FFFEA" stopOpacity=".8"/><stop offset="1" stopColor="#00E5C8" stopOpacity="0"/></linearGradient>
          <linearGradient id="lv-glassLight" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#00E5C8" stopOpacity="0"/><stop offset=".3" stopColor="#7FFFEA" stopOpacity=".5"/><stop offset=".5" stopColor="#CFFFF6"/><stop offset=".7" stopColor="#7FFFEA" stopOpacity=".5"/><stop offset="1" stopColor="#00E5C8" stopOpacity="0"/></linearGradient>
        </defs>
      
        {/* ambient halo behind the logo */}
        <ellipse className="lv-breath" cx="240" cy="92" rx="190" ry="120" fill="url(#lv-halo)"/>
      
        {/* floor: perspective lines and engraved orbits, fading into the night */}
        <g mask="url(#lv-floorMask)" stroke="#00E5C8" fill="none">
          <ellipse cx="240" cy="262" rx="250" ry="42" strokeOpacity=".12" strokeWidth=".7"/>
          <ellipse cx="240" cy="262" rx="318" ry="56" strokeOpacity=".08" strokeWidth=".6" strokeDasharray="2 7"/>
          <g transform="translate(240 262) scale(1 .17)"><g className="lv-spinr"><circle r="285" strokeOpacity=".16" strokeWidth="1.4" strokeDasharray="1 9"/></g></g>
        </g>
      
        {/* data streams flowing into the pedestal */}
        <g fill="none" strokeLinecap="round">
          <path id="lv-s1" d="M-30,298 C40,292 70,270 92,258" stroke="#00E5C8" strokeOpacity=".1"/>
          <path id="lv-s2" d="M510,298 C440,292 410,270 388,258" stroke="#00E5C8" strokeOpacity=".1"/>
          <path id="lv-s3" d="M60,214 C100,226 120,236 128,246" stroke="#00E5C8" strokeOpacity=".07"/>
          <path id="lv-s4" d="M420,214 C380,226 360,236 352,246" stroke="#00E5C8" strokeOpacity=".07"/>
          <g stroke="#CFFFF6" strokeWidth="1.6" filter="url(#lv-glow)" pathLength="100">
            <use href="#lv-s1" strokeDasharray="9 120" pathLength="100"><animate attributeName="stroke-dashoffset" values="9;-110" dur="3.6s" begin="0s" repeatCount="indefinite"/></use>
            <use href="#lv-s2" strokeDasharray="9 120" pathLength="100"><animate attributeName="stroke-dashoffset" values="9;-110" dur="3.6s" begin="1.8s" repeatCount="indefinite"/></use>
            <use href="#lv-s3" strokeDasharray="12 120" pathLength="100" strokeOpacity=".6"><animate attributeName="stroke-dashoffset" values="12;-110" dur="4.4s" begin=".9s" repeatCount="indefinite"/></use>
            <use href="#lv-s4" strokeDasharray="12 120" pathLength="100" strokeOpacity=".6"><animate attributeName="stroke-dashoffset" values="12;-110" dur="4.4s" begin="2.9s" repeatCount="indefinite"/></use>
          </g>
        </g>
      
        {/* soft glow the pedestal casts on the floor */}
        <ellipse cx="240" cy="278" rx="230" ry="30" fill="#00E5C8" opacity=".09" filter="url(#lv-soft)"/>
      
        {/* lower tier */}
        <path d="M44,248 A196,30 0 0,0 436,248 L436,262 A196,30 0 0,1 44,262 Z" fill="url(#lv-sideLow)"/>
        <path d="M44,262 A196,30 0 0,0 436,262" fill="none" stroke="#00E5C8" strokeOpacity=".16" strokeWidth=".7"/>
        <ellipse cx="240" cy="248" rx="196" ry="30" fill="url(#lv-face)"/>
        <ellipse cx="240" cy="248" rx="182" ry="27.6" fill="none" stroke="#00E5C8" strokeOpacity=".1" strokeWidth=".6" strokeDasharray="1 6"/>
        {/* the pulse falls down the step, and the glass side lights as it passes */}
        <ellipse cx="240" cy="248" rx="150" ry="22.5" fill="none" stroke="#7FFFEA" strokeWidth=".9" strokeOpacity="0">
          <animate attributeName="rx" values="93;194;194" keyTimes="0;.5;1" calcMode="spline" keySplines="0.25 0.5 0.45 1;0 0 1 1" dur="4.8s" begin="0s" repeatCount="indefinite"/>
          <animate attributeName="ry" values="14.2;29.6;29.6" keyTimes="0;.5;1" calcMode="spline" keySplines="0.25 0.5 0.45 1;0 0 1 1" dur="4.8s" begin="0s" repeatCount="indefinite"/>
          <animate attributeName="stroke-opacity" values=".3;.18;0;0" keyTimes="0;.3;.5;1" dur="4.8s" begin="0s" repeatCount="indefinite"/></ellipse>
        <ellipse cx="240" cy="248" rx="150" ry="22.5" fill="none" stroke="#7FFFEA" strokeWidth=".9" strokeOpacity="0">
          <animate attributeName="rx" values="93;194;194" keyTimes="0;.5;1" calcMode="spline" keySplines="0.25 0.5 0.45 1;0 0 1 1" dur="4.8s" begin="1.6s" repeatCount="indefinite"/>
          <animate attributeName="ry" values="14.2;29.6;29.6" keyTimes="0;.5;1" calcMode="spline" keySplines="0.25 0.5 0.45 1;0 0 1 1" dur="4.8s" begin="1.6s" repeatCount="indefinite"/>
          <animate attributeName="stroke-opacity" values=".3;.18;0;0" keyTimes="0;.3;.5;1" dur="4.8s" begin="1.6s" repeatCount="indefinite"/></ellipse>
        <ellipse cx="240" cy="248" rx="150" ry="22.5" fill="none" stroke="#7FFFEA" strokeWidth=".9" strokeOpacity="0">
          <animate attributeName="rx" values="93;194;194" keyTimes="0;.5;1" calcMode="spline" keySplines="0.25 0.5 0.45 1;0 0 1 1" dur="4.8s" begin="3.2s" repeatCount="indefinite"/>
          <animate attributeName="ry" values="14.2;29.6;29.6" keyTimes="0;.5;1" calcMode="spline" keySplines="0.25 0.5 0.45 1;0 0 1 1" dur="4.8s" begin="3.2s" repeatCount="indefinite"/>
          <animate attributeName="stroke-opacity" values=".3;.18;0;0" keyTimes="0;.3;.5;1" dur="4.8s" begin="3.2s" repeatCount="indefinite"/></ellipse>
        <path d="M44,248 A196,30 0 0,0 436,248 L436,262 A196,30 0 0,1 44,262 Z" fill="url(#lv-glassLight)" opacity=".08">
          <animate attributeName="opacity" values=".08;.08;.42;.08" keyTimes="0;.3;.5;1" calcMode="spline" keySplines="0 0 1 1;.4 0 .6 1;.4 0 .6 1" dur="1.6s" repeatCount="indefinite"/></path>
        <path d="M44,262 A196,30 0 0,0 436,262" fill="none" stroke="#7FFFEA" strokeWidth=".9" strokeOpacity=".1">
          <animate attributeName="stroke-opacity" values=".1;.1;.55;.1" keyTimes="0;.32;.52;1" calcMode="spline" keySplines="0 0 1 1;.4 0 .6 1;.4 0 .6 1" dur="1.6s" repeatCount="indefinite"/></path>
        {/* light leaking from under the top tier */}
        <ellipse cx="240" cy="243" rx="158" ry="24" fill="none" stroke="#00E5C8" strokeOpacity=".45" strokeWidth="5" filter="url(#lv-soft)"/>
        <path d="M44,248 A196,30 0 0,0 436,248" fill="none" stroke="url(#lv-rimFade)" strokeWidth="1"/>
        <path d="M46,250 A194,29.6 0 0,0 434,250" fill="none" stroke="#fff" strokeOpacity=".1" strokeWidth=".6"/>
        <path d="M44,248 A196,30 0 0,1 436,248" fill="none" stroke="#7FFFEA" strokeOpacity=".1" strokeWidth=".6"/>
      
        {/* top tier */}
        <path d="M90,228 A150,22 0 0,0 390,228 L390,240 A150,22 0 0,1 90,240 Z" fill="url(#lv-sideTop)"/>
        <path d="M90,240 A150,22 0 0,0 390,240" fill="none" stroke="#00E5C8" strokeOpacity=".3" strokeWidth=".7"/>
        <ellipse cx="240" cy="228" rx="150" ry="22" fill="url(#lv-face)"/>
        {/* engraved dial on the top face */}
        <g transform="translate(240 228) scale(1 .1467)" fill="none" stroke="#00E5C8">
          <g className="lv-spin"><circle r="118" strokeOpacity=".2" strokeWidth="5" strokeDasharray=".8 11.55"/></g>
          <circle r="96" strokeOpacity=".08" strokeWidth="1"/>
          <g className="lv-spinr"><circle r="70" strokeOpacity=".14" strokeWidth="1.2" strokeDasharray="30 14"/></g>
        </g>
        {/* glowing inlay groove */}
        <ellipse cx="240" cy="228" rx="138" ry="20.2" fill="none" stroke="#00E5C8" strokeOpacity=".3" strokeWidth="3" filter="url(#lv-glow)"/>
        <ellipse cx="240" cy="228" rx="138" ry="20.2" fill="none" stroke="#9FFFF0" strokeOpacity=".75" strokeWidth=".7"/>
        {/* the light source and its slow ripples */}
        <ellipse cx="240" cy="228" rx="26" ry="3.8" fill="none" stroke="#7FFFEA" strokeWidth=".8"><animate attributeName="rx" values="26;150" dur="4.8s" begin="0s" repeatCount="indefinite"/><animate attributeName="ry" values="3.8;22" dur="4.8s" begin="0s" repeatCount="indefinite"/><animate attributeName="stroke-opacity" values=".55;.16" dur="4.8s" begin="0s" repeatCount="indefinite"/></ellipse>
        <ellipse cx="240" cy="228" rx="26" ry="3.8" fill="none" stroke="#7FFFEA" strokeWidth=".8"><animate attributeName="rx" values="26;150" dur="4.8s" begin="1.6s" repeatCount="indefinite"/><animate attributeName="ry" values="3.8;22" dur="4.8s" begin="1.6s" repeatCount="indefinite"/><animate attributeName="stroke-opacity" values=".55;.16" dur="4.8s" begin="1.6s" repeatCount="indefinite"/></ellipse>
        <ellipse cx="240" cy="228" rx="26" ry="3.8" fill="none" stroke="#7FFFEA" strokeWidth=".8"><animate attributeName="rx" values="26;150" dur="4.8s" begin="3.2s" repeatCount="indefinite"/><animate attributeName="ry" values="3.8;22" dur="4.8s" begin="3.2s" repeatCount="indefinite"/><animate attributeName="stroke-opacity" values=".55;.16" dur="4.8s" begin="3.2s" repeatCount="indefinite"/></ellipse>
        <ellipse cx="240" cy="228" rx="30" ry="4.4" fill="#CFFFF6" opacity=".55" filter="url(#lv-glow)"/>
        <path d="M90,228 A150,22 0 0,0 390,228" fill="none" stroke="url(#lv-rimFade)" strokeWidth="1.2"/>
        <path d="M92,230 A148,21.6 0 0,0 388,230" fill="none" stroke="#fff" strokeOpacity=".14" strokeWidth=".6"/>
        <path d="M90,228 A150,22 0 0,1 390,228" fill="none" stroke="#7FFFEA" strokeOpacity=".16" strokeWidth=".7"/>
      
        {/* light pool under the floating logo */}
        <ellipse className="lv-pool" cx="240" cy="228" rx="78" ry="11" fill="url(#lv-poolG)"/>
      
        {/* column of light rising from the dais */}
        <path className="lv-breath" d="M150,228 C178,160 205,90 214,18 L266,18 C275,90 302,160 330,228 Z" fill="url(#lv-cone)" filter="url(#lv-soft)"/>
        <g stroke="url(#lv-strand)" strokeWidth=".7" fill="none" strokeLinecap="round" opacity=".8">
          <path d="M206,226 L222,40" strokeDasharray="26 180"><animate attributeName="stroke-dashoffset" values="206;0" dur="5.5s" repeatCount="indefinite"/></path>
          <path d="M240,228 L240,30" strokeDasharray="40 160"><animate attributeName="stroke-dashoffset" values="200;0" dur="4.2s" begin="1.2s" repeatCount="indefinite"/></path>
          <path d="M274,226 L258,40" strokeDasharray="26 180"><animate attributeName="stroke-dashoffset" values="206;0" dur="6.3s" begin="2.4s" repeatCount="indefinite"/></path>
        </g>
      
        {/* dust rising in the light */}
        <g fill="#CFFFF6">
          <circle cx="205" r="0.5"><animate attributeName="cy" values="226;40" dur="7s" begin="0s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;.85;0" dur="7s" begin="0s" repeatCount="indefinite"/></circle>
          <circle cx="242" r="1.2"><animate attributeName="cy" values="226;40" dur="12s" begin="-1.3s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;.85;0" dur="12s" begin="-1.3s" repeatCount="indefinite"/></circle>
          <circle cx="209" r="0.9"><animate attributeName="cy" values="226;40" dur="11s" begin="-2.6s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;.85;0" dur="11s" begin="-2.6s" repeatCount="indefinite"/></circle>
          <circle cx="246" r="0.6"><animate attributeName="cy" values="226;40" dur="10s" begin="-3.9s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;.85;0" dur="10s" begin="-3.9s" repeatCount="indefinite"/></circle>
          <circle cx="213" r="1.3"><animate attributeName="cy" values="226;40" dur="9s" begin="-5.2s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;.85;0" dur="9s" begin="-5.2s" repeatCount="indefinite"/></circle>
          <circle cx="250" r="1.0"><animate attributeName="cy" values="226;40" dur="8s" begin="-6.5s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;.85;0" dur="8s" begin="-6.5s" repeatCount="indefinite"/></circle>
          <circle cx="217" r="0.7"><animate attributeName="cy" values="226;40" dur="7s" begin="-0.8s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;.85;0" dur="7s" begin="-0.8s" repeatCount="indefinite"/></circle>
          <circle cx="254" r="1.4"><animate attributeName="cy" values="226;40" dur="12s" begin="-9.1s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;.85;0" dur="12s" begin="-9.1s" repeatCount="indefinite"/></circle>
          <circle cx="221" r="1.1"><animate attributeName="cy" values="226;40" dur="11s" begin="-10.4s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;.85;0" dur="11s" begin="-10.4s" repeatCount="indefinite"/></circle>
          <circle cx="258" r="0.8"><animate attributeName="cy" values="226;40" dur="10s" begin="-1.7s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;.85;0" dur="10s" begin="-1.7s" repeatCount="indefinite"/></circle>
          <circle cx="225" r="0.5"><animate attributeName="cy" values="226;40" dur="9s" begin="-4s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;.85;0" dur="9s" begin="-4s" repeatCount="indefinite"/></circle>
          <circle cx="262" r="1.2"><animate attributeName="cy" values="226;40" dur="8s" begin="-6.3s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;.85;0" dur="8s" begin="-6.3s" repeatCount="indefinite"/></circle>
          <circle cx="229" r="0.9"><animate attributeName="cy" values="226;40" dur="7s" begin="-1.6s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;.85;0" dur="7s" begin="-1.6s" repeatCount="indefinite"/></circle>
          <circle cx="266" r="0.6"><animate attributeName="cy" values="226;40" dur="12s" begin="-4.9s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;.85;0" dur="12s" begin="-4.9s" repeatCount="indefinite"/></circle>
          <circle cx="233" r="1.3"><animate attributeName="cy" values="226;40" dur="11s" begin="-7.2s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;.85;0" dur="11s" begin="-7.2s" repeatCount="indefinite"/></circle>
          <circle cx="270" r="1.0"><animate attributeName="cy" values="226;40" dur="10s" begin="-9.5s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;.85;0" dur="10s" begin="-9.5s" repeatCount="indefinite"/></circle>
        </g>
      </svg>
      <div className="lv-logo">
        <div className="lv-float">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={LOGO} alt="VMIND" />
          <div className="lv-sheen" />
        </div>
      </div>
    </div>
  );
}
