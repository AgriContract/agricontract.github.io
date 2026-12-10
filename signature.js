// Use the same coordinate system for the input pad, the contract and its paper copy.
function signatureLine(points) {
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
  line.setAttribute('points', points.map(point => point.join(',')).join(' '));
  return line;
}

function signatureGraphic(strokes, label) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [name, value] of Object.entries({
    viewBox: '0 0 600 200', fill: 'none', stroke: 'currentColor', 'stroke-width': 3,
    'stroke-linecap': 'round', 'stroke-linejoin': 'round', role: 'img',
    'aria-label': label, class: 'signature-mark'
  })) svg.setAttribute(name, value);
  for (const points of strokes) svg.append(signatureLine(points));
  return svg;
}
