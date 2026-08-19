// Pointer-based drag and drop: one code path for mouse, pen, and touch.
// A placeholder holds the gap so the drop index is read straight off the DOM.

const THRESHOLD = 4; // px of movement before a press becomes a drag

export function enableDragAndDrop(board, { onDrop, onCancel }) {
  let drag = null;

  const cardsIn = (list) => list.querySelector('.cards');

  function isInteractive(target) {
    return Boolean(target.closest('button, input, textarea, select, a, [contenteditable="true"], [contenteditable="plaintext-only"]'));
  }

  function onPointerDown(event) {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    const card = event.target.closest('.card');
    if (!card) return;

    const fromGrip = Boolean(event.target.closest('.grip'));
    // Touch keeps its native scrolling unless the press starts on the grip.
    if (!fromGrip && (event.pointerType === 'touch' || isInteractive(event.target))) return;

    drag = {
      card,
      id: card.dataset.id,
      startX: event.clientX,
      startY: event.clientY,
      lifted: false,
      list: null,
      placeholder: null,
      offsetX: 0,
      offsetY: 0,
    };
    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('keydown', onEscape, true);
  }

  function lift(event) {
    const { card } = drag;
    const rect = card.getBoundingClientRect();

    const placeholder = document.createElement('li');
    placeholder.className = 'placeholder';
    placeholder.style.height = `${rect.height}px`;
    card.after(placeholder);

    drag.placeholder = placeholder;
    drag.list = card.closest('.list');
    drag.offsetX = event.clientX - rect.left;
    drag.offsetY = event.clientY - rect.top;

    card.style.width = `${rect.width}px`;
    card.classList.add('lifted');
    document.body.append(card);
    moveTo(event.clientX, event.clientY);

    drag.list.classList.add('drop-active');
    document.body.style.userSelect = 'none';
    drag.lifted = true;
  }

  function moveTo(x, y) {
    drag.card.style.left = `${x - drag.offsetX}px`;
    drag.card.style.top = `${y - drag.offsetY}px`;
  }

  function onPointerMove(event) {
    if (!drag) return;
    if (!drag.lifted) {
      if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < THRESHOLD) return;
      lift(event);
    }
    event.preventDefault();
    moveTo(event.clientX, event.clientY);

    const under = document.elementFromPoint(event.clientX, event.clientY);
    const list = under?.closest('.list');
    if (list && list !== drag.list) {
      drag.list.classList.remove('drop-active');
      drag.list = list;
      list.classList.add('drop-active');
    }
    reposition(event.clientY);
  }

  // Slot the placeholder before the first card whose midpoint sits below the cursor.
  function reposition(y) {
    const container = cardsIn(drag.list);
    const siblings = [...container.querySelectorAll('.card')];
    const before = siblings.find((card) => y < card.getBoundingClientRect().top + card.offsetHeight / 2);
    if (before) container.insertBefore(drag.placeholder, before);
    else container.append(drag.placeholder);
  }

  function settle(session) {
    const { card, placeholder, list } = session;
    card.classList.remove('lifted');
    card.style.width = card.style.left = card.style.top = '';
    list?.classList.remove('drop-active');
    placeholder?.replaceWith(card);
    document.body.style.userSelect = '';
  }

  function onPointerUp() {
    if (!drag) return;
    const session = drag;
    teardown();
    if (!session.lifted) return;

    const bucket = session.list.dataset.bucket;
    const index = [...cardsIn(session.list).children].indexOf(session.placeholder);
    settle(session);
    onDrop(session.id, bucket, index);
  }

  function cancel() {
    if (!drag) return;
    const session = drag;
    teardown();
    if (!session.lifted) return;
    settle(session);
    onCancel?.(); // repaint from state — the card is sitting wherever it was dropped
  }

  function onEscape(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      cancel();
    }
  }

  function teardown() {
    drag = null;
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', cancel);
    window.removeEventListener('keydown', onEscape, true);
  }

  board.addEventListener('pointerdown', onPointerDown);
}
