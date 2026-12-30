type Press = OffscreenCanvasRenderingContext2D;

function compass(p: Press) {
  p.translate(384, 242);
  for (const radius of [16, 45, 73, 80, 83]) {
    p.beginPath();
    p.arc(0, 0, radius, 0, Math.PI * 2);
    p.stroke();
  }
  for (let i = 0; i < 96; i++) {
    p.rotate(Math.PI / 48);
    p.fillRect(-0.45, 74, 0.9, i % 3 ? 2 : 6);
    if (i % 6) continue;
    const length = i % 24 === 0 ? 73 : i % 12 === 0 ? 60 : 39;
    p.beginPath();
    p.moveTo(0, 0);
    p.lineTo(6.5, 14);
    p.lineTo(0, length);
    p.closePath();
    p.fill();
    p.lineTo(-6.5, 14);
    p.lineTo(0, length);
    p.stroke();
  }
  p.font = 'bold 10px Georgia, serif';
  for (const letter of ['N', 'E', 'S', 'W']) {
    p.fillText(letter, 0, -88);
    p.rotate(Math.PI / 2);
  }
}

function estuary(p: Press) {
  p.translate(384, 243);
  p.save();
  p.beginPath();
  p.arc(0, 0, 89, 0, Math.PI * 2);
  p.stroke();
  p.clip();
  for (let i = 0; i < 18; i++) {
    const y = 24 + i * 3.9;
    const wave = Math.sin(i * 1.314);
    p.fillRect(-90, y, 83 + 7 * wave, 0.9);
    p.fillRect(10 + 12 * wave, y, 94, 0.9);
  }
  p.beginPath();
  p.arc(27, -39, 18, 0, Math.PI * 2);
  p.stroke();
  for (let i = 0; i < 16; i++) {
    const a = i * 0.146 + 0.317;
    p.beginPath();
    p.moveTo(27 + Math.cos(a) * 20, -39 - Math.sin(a) * 20);
    p.lineTo(27 + Math.cos(a) * 59, -39 - Math.sin(a) * 59);
    p.stroke();
  }
  for (let i = 0; i < 14; i++) {
    const y = i * 2 - 7;
    p.fillRect(-99, y, 70 + Math.sin(i) * 3 + 2 * i, 1);
    p.fillRect(61 - 1.72 * i + Math.sin(i * 2) * 3, y, 48, 0.92);
  }
  for (const points of [
    [-16, 21, 29, 21, 22, 26, -10, 26],
    [7, 17, 7, -23, 26, 17],
    [3, 17, 3, -7, -12, 17],
    [-53, 8, -50, -36, -45, -36, -41, 8],
    [-55, -43, -48, -50, -40, -43],
    [2, 50, 29, 50, 16, 52],
  ]) {
    p.beginPath();
    for (let i = 0; i < points.length; i += 2) p.lineTo(points[i]!, points[i + 1]!);
    p.fill();
  }
  p.strokeRect(-52, -43, 9, 6);
  p.fillRect(-54, -38, 13, 1.5);
  p.fillRect(5, -30, 0.8, 51);
  p.restore();
  p.beginPath();
  p.arc(0, 0, 93, 0, Math.PI * 2);
  p.stroke();
}

export function journalPress(p: Press, desk: boolean) {
  p.save();
  p.globalCompositeOperation = 'lighter';
  p.fillStyle = p.strokeStyle = desk ? '#00f' : '#0f0';
  for (let i = 0; i < 24; i++) {
    p.globalAlpha = 0.24 + 0.17 * Math.sin(i * 4.36);
    p.fillRect(0, 5 + i * 2, 512, i % 6 === 0 ? 1.5 : 1);
  }
  p.globalAlpha = 1;
  p.textAlign = 'center';
  p.font = 'bold 9px Georgia, serif';
  p.fillText(desk ? 'A I R   N A V I G A T I O N' : 'T H E   I N L A N D   S E A', 128, 102);
  p.fillText(desk ? 'P L A T E    V I' : 'P L A T E    I V', 384, 102);
  for (const x of [128, 384]) {
    p.fillRect(x - 98, 111, 196, 1);
    p.fillRect(x - 98, 390, 196, 0.85);
    p.fillText(String((desk ? 68 : 42) + (x === 128 ? 0 : 1)), x, 407);
  }
  p.font = 'italic 22px Georgia, serif';
  p.fillText(desk ? 'By the stars' : 'Across the sound', 128, 148);
  p.font = '11px Georgia, serif';
  p.textAlign = 'left';
  const text = desk
    ? [
        'On the third night the wind fell away and the haze at the horizon lifted. One by one, the lights of the coast winked out below us.',
        'The cabin lamps were hooded. Through the glass ahead the sky was suddenly full of stars. Our pilot drew a faint pencil line across the chart.',
        'Much later I found that chart in a drawer. I had forgotten how small a line it was, and how much sea lay on either side.',
      ]
    : [
        'At daybreak the islands were still blue. A single white sail crossed the narrow channel where the tide had turned.',
        'From our height the lighthouse looked no taller than a match. On the far shore the first windows caught the sun, one after another.',
        'We ate our breakfast by the glass. By the time the tea had cooled the sail was a bright speck in the wake of the morning.',
      ];
  let y = 178;
  for (const paragraph of text) {
    let line = '';
    for (const word of paragraph.split(' ')) {
      const candidate = line ? line + ' ' + word : word;
      if (p.measureText(candidate).width > 191) {
        p.fillText(line, 32, y);
        line = word;
        y += 13.1;
      } else line = candidate;
    }
    p.fillText(line, 32, y);
    y += 19.1;
  }
  p.textAlign = 'center';
  p.font = 'italic 13px Georgia, serif';
  p.fillText(desk ? 'The compass rose' : 'Morning in the strait', 384, 366);
  if (desk) compass(p);
  else estuary(p);
  p.restore();
}

export function postcardPress(p: Press) {
  p.save();
  p.globalCompositeOperation = 'lighter';
  p.fillStyle = p.strokeStyle = '#0f0';
  p.save();
  p.translate(9, 454);
  p.rotate(-0.017);
  p.font = "23px 'Bradley Hand', 'Segoe Print', 'URW Chancery L', cursive";
  p.fillText('This morning I swam', 0, 21, 224);
  p.fillText('above the clouds.', 13, 47, 206);
  p.restore();
  p.translate(290, 482);
  p.font = 'bold 14px Georgia, serif';
  p.textAlign = 'center';
  p.fillText('AIR MAIL', 0, 5);
  p.translate(128, 0);
  p.strokeRect(-36, -24, 72, 48);
  p.beginPath();
  p.arc(18, -10, 8, 0, 2 * Math.PI);
  p.stroke();
  p.beginPath();
  p.moveTo(-32, -13);
  p.lineTo(-24, -7);
  p.bezierCurveTo(9, -17, 32, -4, 29, 0);
  p.bezierCurveTo(26, 5, 0, 9, -24, 0);
  p.lineTo(-32, 6);
  p.closePath();
  p.fill();
  p.fillRect(2, 5, 13, 2);
  for (let j = 0; j < 5; j++) p.fillRect(2 + 3 * j, 7, 1, 2);
  for (let i = 0; i < 4; i++) {
    p.fillRect(-34, 10 + 3 * i, 27 + 4 * Math.sin(i * 2), 1);
    p.fillRect(9 - 2 * i, 10 + 3 * i, 25 + 2 * i, 1);
  }
  p.restore();
}
