// One optical scale, used as a decorative corner detail on all three clients.
const ticks = Array.from(
  { length: 72 },
  (_, n) =>
    `<path transform="rotate(${5 * n} 160 160)" d="M160 8v${n % 6 === 0 ? 14 : 6}"/>`,
).join("");
export const field = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320" fill="none" stroke="currentColor" stroke-width="1">
<circle cx="160" cy="160" r="157"/>
<circle cx="160" cy="160" r="122"/>
<circle cx="160" cy="160" r="116" stroke-dasharray="2 6"/>
<path d="M140 160h40M160 140v40M0 160h78M242 160h78M160 0v78M160 242v78"/>
<circle cx="160" cy="160" r="87" stroke-width="17" stroke-opacity=".23"/>
${ticks}
</svg>`;
