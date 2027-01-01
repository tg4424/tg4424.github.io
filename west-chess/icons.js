// 介面圖示：全部自己畫的 SVG，粗描邊，和 3D 畫面同一種線條
const I='#1d1030', A='#ffc21a', R='#e8482f', C='#fff3d6', B='#c2703a', S='#c3d2e6', G='#3cb878', P='#2ea9e6';
const P0={
 coin:`<circle cx="32" cy="32" r="24" fill="${A}"/><circle cx="32" cy="32" r="17" fill="#ffd95a" stroke-width="3"/><path d="M39 25q-7-5-12 0t5 7t5 7t-12 1M32 17v30" fill="none"/>`,
 gear:`<path d="M27 6h10l2 8 6 3 8-3 5 9-6 5v8l6 5-5 9-8-3-6 3-2 8H27l-2-8-6-3-8 3-5-9 6-5v-8l-6-5 5-9 8 3 6-3Z" fill="${S}"/><circle cx="32" cy="32" r="9" fill="${I}"/>`,
 day:`<rect x="8" y="12" width="48" height="44" rx="7" fill="${C}"/><path d="M8 19q0-7 7-7h34q7 0 7 7v7H8Z" fill="${R}"/><path d="M20 6v11M44 6v11"/><path d="M32 29l3.5 7.5 8 .9-6 5.500 1.700 8L32 47l-7.200 3.900 1.700-8-6-5.500 8-.9Z" fill="${A}" stroke-width="3"/>`,
 poster:`<path d="M12 7l6 2 7-2 7 2 7-2 7 2 6-2v50l-6-2-7 2-7-2-7 2-7-2-6 2Z" fill="${C}"/><path d="M20 18h24" stroke="${R}" stroke-width="6"/><circle cx="32" cy="33" r="7" fill="${B}" stroke-width="3"/><path d="M20 29q12-9 24 0" fill="none"/><path d="M22 49h20" stroke-width="5"/>`,
 paint:`<path d="M10 34L34 10l20 20-24 24q-4 4-8 0L10 42q-4-4 0-8Z" fill="${P}"/><path d="M8 38L52 28 30 54q-4 4-8 0L10 42Z" fill="${R}"/><path d="M34 10l-8-5M52 34q8 11 2 16t-6-3 4-13Z" fill="${A}" stroke-width="3.5"/>`,
 book:`<path d="M8 12q14-4 24 4 10-8 24-4v40q-14-4-24 4-10-8-24-4Z" fill="${C}"/><path d="M32 16v40M15 23q6-1 10 2M15 32q6-1 10 2M49 23q-6-1-10 2M49 32q-6-1-10 2"/>`,
 back:`<path d="M38 10L16 32l22 22" fill="none" stroke="#fff" stroke-width="10"/>`,
 next:`<path d="M24 12l20 20-20 20" fill="none" stroke="currentColor" stroke-width="9"/>`,
 close:`<path d="M16 16l32 32M48 16L16 48" fill="none" stroke="currentColor" stroke-width="10"/>`,
 pause:`<path d="M22 14v36M42 14v36" stroke="#fff" stroke-width="11"/>`,
 map:`<path d="M6 16l17-7 18 7 17-7v39l-17 7-18-7-17 7Z" fill="${C}"/><path d="M23 9v39M41 16v39"/><path d="M12 36q8-9 14-3t14-3" fill="none" stroke="${R}" stroke-dasharray="4 7"/><path d="M46 21l8 8m0-8l-8 8" stroke="${R}" stroke-width="5"/>`,
 near:`<circle cx="27" cy="27" r="18" fill="${C}"/><path d="M41 41l14 14" stroke-width="10"/><path d="M27 19v16M19 27h16" stroke-width="5"/>`,
 swap:`<path d="M12 24h34M38 13l11 11-11 11M52 42H18M26 31L15 42l11 11" fill="none" stroke="currentColor" stroke-width="7"/>`,
 turn:`<path d="M15 7h34M15 57h34" stroke-width="8"/><path d="M19 8h26q1 14-9 24 10 10 9 24H19q-1-14 9-24-10-10-9-24Z" fill="${C}"/><path d="M24 17h16q-2 8-8 13-6-5-8-13ZM22 53q2-10 10-14 8 4 10 14Z" fill="${A}" stroke-width="3"/>`,
 clock:`<path d="M26 5h12M32 5v9" stroke-width="7"/><circle cx="32" cy="36" r="22" fill="${C}"/><path d="M32 36V14a22 22 0 0 1 19 33Z" fill="${R}" stroke-width="3"/><path d="M32 36V23M32 36l8 5" stroke-width="5"/>`,
 skull:`<path d="M12 29Q12 8 32 8t20 21q0 9-6 13v11H18V42q-6-4-6-13Z" fill="${C}"/><circle cx="24" cy="30" r="5" fill="${I}"/><circle cx="40" cy="30" r="5" fill="${I}"/><path d="M27 53v-6M37 53v-6"/>`,
 storm:`<path d="M10 14h44M15 25h36M21 36h25M27 46h13M31 55h5" stroke="${A}" stroke-width="7"/>`,
 star:`<path d="M32 5l8 17 18 2-13 13 3 19-16-9-16 9 3-19L6 24l18-2Z" fill="${A}"/>`,
 lock:`<path d="M20 28V20q0-12 12-12t12 12v8" fill="none" stroke-width="6"/><rect x="13" y="27" width="38" height="28" rx="6" fill="${A}"/><path d="M32 37v8" stroke-width="6"/>`,
 check:`<path d="M12 34l14 14 27-31" fill="none" stroke="currentColor" stroke-width="10"/>`,
 boots:`<path d="M17 7h20v26q19 3 19 15v6H17Z" fill="${B}"/><path d="M17 16h20" stroke="${A}" stroke-width="5"/><path d="M4 22h8M2 34h10M5 46h7"/>`,
 end:`<path d="M14 58V8" stroke-width="6"/><path d="M17 10h34l-8 11 8 11H17Z" fill="${C}"/><path d="M25 10h9v11h9l8 11H34V21h-9Z" fill="${I}" stroke="none"/>`,
 gun:`<path d="M12 50V26q0-9 8-14 8 5 8 14v24ZM36 50V26q0-9 8-14 8 5 8 14v24Z" fill="${A}"/><path d="M12 38h16v14H12ZM36 38h16v14H36Z" fill="${R}"/>`,
 rider:`<path d="M12 10q-3 44 20 46 23-2 20-46H41q2 32-9 33-11-1-9-33Z" fill="${S}"/><path d="M16 22h1M47 22h1M19 37h1M44 37h1M32 49h.1" stroke-width="5"/>`,
 hunter:`<path d="M4 32q28-34 56 0-28 34-56 0Z" fill="${C}"/><circle cx="32" cy="32" r="12" fill="${G}"/><circle cx="32" cy="32" r="5" fill="${I}"/>`,
 lasso:`<path d="M31 44Q18 60 8 52" fill="none" stroke="${I}" stroke-width="10"/><ellipse cx="36" cy="26" rx="21" ry="16" fill="none" stroke="${I}" stroke-width="13"/><ellipse cx="36" cy="26" rx="21" ry="16" fill="none" stroke="#ffd980" stroke-width="6"/><path d="M31 44Q18 60 8 52" fill="none" stroke="#ffd980" stroke-width="5"/>`,
 miner:`<path d="M12 28h11v28H12ZM26.5 28h11v28h-11ZM41 28h11v28H41Z" fill="${R}"/><path d="M9 37h46v9H9Z" fill="${A}"/><path d="M32 28q0-14 12-14" fill="none"/><path d="M50 4l2 6 6 1-5 4 2 6-5-3-5 3 1-6-5-4 7-1Z" fill="#ffe45c" stroke-width="3"/>`,
 doc:`<path d="M22 18v-6q0-4 4-4h12q4 0 4 4v6" fill="none" stroke-width="5"/><rect x="7" y="18" width="50" height="37" rx="7" fill="${C}"/><path d="M27 25h10v7h7v10h-7v7H27v-7h-7V32h7Z" fill="${R}" stroke-width="3"/>`,
 bear:`<path d="M13 20Q6 8 17 7q7 0 9 6 6-2 12 0 2-6 9-6 11 1 4 13 5 8 3 17Q50 55 32 56 14 55 10 37q-2-9 3-17Z" fill="#a8662e"/><path d="M22 42q0-9 10-9t10 9-10 10-10-10Z" fill="#f2c48a" stroke-width="3"/><path d="M28 38h8l-4 4Z" fill="${I}"/><path d="M21 27h.1M43 27h.1" stroke-width="7"/>`,
 magic:`<path d="M17 8h30l-3 32H20Z" fill="#4a3a8a"/><path d="M19 30h26l-1 11H20Z" fill="${R}" stroke-width="3"/><path d="M5 42q27 12 54 0-2 12-27 12T5 42Z" fill="#4a3a8a"/><path d="M54 6l2 6 6 2-6 2-2 6-2-6-6-2 6-2Z" fill="${A}" stroke-width="2.5"/>`,
 tap:`<path d="M26 40V14q0-6 5.500-6t5.500 6v16l12 3q7 2 6 9l-2 10q-1 6-8 6H33q-5 0-8-4L13 42q-3-4 1-7t8 1Z" fill="#fff"/>`,
 film:`<rect x="7" y="13" width="50" height="38" rx="6" fill="${P}"/><path d="M16 13v38M48 13v38M7 26h9M7 38h9M48 26h9M48 38h9" stroke-width="3"/><path d="M27 24l13 8-13 8Z" fill="${C}" stroke-width="3"/>`,
 phone:`<rect x="17" y="5" width="30" height="54" rx="6" fill="${C}"/><path d="M23 14h18v32H23Z" fill="${P}" stroke-width="3"/><path d="M31 53h2"/>`,
 pals:`<circle cx="21" cy="27" r="10" fill="#ffd9b0"/><path d="M5 55q0-15 16-15t16 15Z" fill="${R}"/><path d="M6 20h30M13 19q1-11 8-11t8 11" fill="${B}"/><circle cx="45" cy="31" r="9" fill="#ffd9b0"/><path d="M31 57q0-14 14-14t14 14Z" fill="${P}"/><path d="M31 25h28M38 24q1-10 7-10t7 10" fill="${A}"/>`,
 crown:`<path d="M8 50V18l13 12L32 10l11 20 13-12v32Z" fill="${A}"/>`,
 share:`<path d="M32 40V8M20 19L32 7l12 12" fill="none" stroke="currentColor" stroke-width="7"/><path d="M18 28H11v27h42V28h-7" fill="none" stroke="currentColor" stroke-width="7"/>`,
 badge:`<path d="M32 4l7.5 13.5L55 18l-7 14 7 14-15.5.5L32 60l-7.5-13.5L9 46l7-14-7-14 15.5-.5Z" fill="${A}"/><circle cx="32" cy="32" r="10" fill="#ffe07a" stroke-width="3"/>`
};
export const ico=(k,c='')=>`<svg class="ico ${c}" viewBox="0 0 64 64" stroke="${I}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round" fill="none" aria-hidden="true">${P0[k]||''}</svg>`;
window.ICO=ico; window.paintText();
document.querySelectorAll('[data-i]').forEach(e=>e.insertAdjacentHTML('afterbegin',ico(e.dataset.i)));
