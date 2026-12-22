/**
 * How wide a run of text is, without a browser.
 *
 * Three things need to know before anything is drawn: the height a card will
 * have (its sublabel wraps), the size of a wire's label (it has to fit between
 * the cards), and where the SVG export breaks its lines. Counting characters
 * gets all three slightly wrong, so these are the advance widths of the faces
 * the cards are set in — Neuron Forma and Neuron Syntax, printable ASCII from
 * the space on, in thousandths of the type size, read from the fonts.
 */
const FACES = {
  'forma-400': { other: 600, w: `240 193 263 756 560 683 665 143 292 292 437 615 186 314 193 428 564 380 514 524 544 523 544 494 544 544 193 188 500 651 485 474 912 592 554 674 654 506 481 693 614 189 468 501 378 764 644 714 554 714 553 543 494 584 592 856 559 543 564 381 592 381 566 660 231 535 544 521 544 539 320 544 534 193 206 467 189 864 534 544 544 544 321 445 334 534 490 745 480 490 454 416 262 416 467`, more: { '·': 193, '…': 523, '→': 1000, '–': 609, '—': 796, '×': 579, '←': 1000, '↔': 1000 } },
  'forma-600': { other: 620, w: `214 225 328 798 589 746 700 176 330 330 466 607 225 350 225 437 600 420 550 560 580 560 580 530 580 580 225 225 526 664 510 510 946 640 590 713 690 542 517 729 650 225 505 560 414 800 680 750 590 750 600 580 530 620 640 900 620 600 600 447 680 446 612 711 244 571 580 560 580 575 356 580 570 225 240 522 225 900 570 580 580 580 357 482 370 570 540 790 540 540 490 457 278 457 533`, more: { '·': 225, '…': 626, '→': 1000, '–': 632, '—': 834, '×': 603, '←': 1000, '↔': 1000 } },
  'syntax-400': { other: 570, w: `570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 599 553 538 553 525 535 548 570 492 495 588 510 594 570 570 548 570 554 557 610 556 588 617 609 626 564 570 570 570 570 570 570 554 585 513 585 554 531 560 570 485 454 584 272 658 570 570 585 585 465 526 495 570 532 629 539 554 490 570 570 570 570`, more: { '→': 570, '↔': 1000 } },
  'syntax-600': { other: 570, w: `570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 570 635 554 566 568 523 538 557 570 504 527 605 522 608 570 588 557 588 569 577 610 562 626 624 632 644 564 570 570 570 570 570 570 569 586 531 585 553 547 518 570 515 436 598 283 644 570 570 586 585 473 537 504 570 584 640 592 602 516 570 570 570 570`, more: { '→': 570, '↔': 1000 } },
};
for (const f of Object.values(FACES)) f.w = f.w.split(' ').map(Number);

/** @param {string} face 'forma-400' | 'forma-600' | 'syntax-400' | 'syntax-600' · @param tracking letter-spacing in em */
export function textWidth(text, face, size, tracking = 0) {
  const f = FACES[face];
  let sum = 0, n = 0;
  for (const ch of String(text ?? '')) { sum += f.w[ch.charCodeAt(0) - 32] ?? f.more[ch] ?? f.other; n++; }
  return (sum / 1000 + n * tracking) * size;
}

/** Greedy line breaks at `max` px, where the browser would take them: after a space or a hyphen. */
export function wrapText(text, face, size, max) {
  const lines = [];
  for (const para of String(text ?? '').split('\n')) {
    let cur = '';
    for (const word of para.match(/[^\s-]*-+|[^\s-]+\s*|\s+/g) ?? ['']) {
      if (cur && textWidth((cur + word).trimEnd(), face, size) > max) { lines.push(cur.trimEnd()); cur = ''; }
      cur += cur ? word : word.trimStart();
      // a word longer than the line breaks inside itself (overflow-wrap: anywhere)
      while (textWidth(cur.trimEnd(), face, size) > max && cur.trimEnd().length > 1) {
        let i = cur.length - 1;
        while (i > 1 && textWidth(cur.slice(0, i), face, size) > max) i--;
        lines.push(cur.slice(0, i)); cur = cur.slice(i);
      }
    }
    lines.push(cur.trimEnd());
  }
  return lines;
}

/** The text, cut with an ellipsis when it is wider than `max` px; empty when not even a few letters fit. */
export function fitText(text, face, size, max, tracking = 0) {
  const s = String(text ?? '');
  if (textWidth(s, face, size, tracking) <= max) return s;
  let i = s.length;
  while (i > 0 && textWidth(s.slice(0, i).trimEnd() + '…', face, size, tracking) > max) i--;
  return i > 2 ? s.slice(0, i).trimEnd() + '…' : '';
}
