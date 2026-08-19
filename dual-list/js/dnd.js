// Pointer-based drag and drop: one code path for mouse, pen and touch.
// A placeholder holds the gap, so the drop index is read straight off the DOM.
//
// On phones only one list is on screen, so the list tabs double as drop targets:
// drag onto a tab to file the card there, or hover it briefly to switch lists and
// place the card by hand.

const THRESHOLD = 4;        // px of movement before a press becomes a drag
const EDGE = 72;            // px from the board edge where auto-scroll kicks in
const HOVER_SWITCH = 450;   // ms hovering a tab before it switches lists

export function enableDragAndDrop(board, { tabs, onDrop, onCancel, onShowBucket }) {
  let drag = null;
  let frame = 0;
  let hoverTimer = 0;

  const cardsIn = (list) => list.querySelector('.cards');
  const listFor = (bucket) => board.querySelector(`.list[data-bucket="${bucket}"]`);

  function isInteractive(target) {
    return Boolean(target.closest('button, input, textarea, select, a, [contenteditable="true"]'));
  }

  function onPointerDown(event) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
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
      y: event.clientY,
      lifted: false,
      list: null,
      placeholder: null,
      tab: null,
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
    navigator.vibrate?.(8);
    frame = requestAnimationFrame(tick);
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
    drag.y = event.clientY;
    moveTo(event.clientX, event.clientY);

    const under = document.elementFromPoint(event.clientX, event.clientY);
    const tab = under?.closest('.tab');
    if (tab) {
      hoverTab(tab);
      return;
    }
    clearTab();

    const list = under?.closest('.list');
    if (list && list !== drag.list) showList(list);
    reposition(drag.y);
  }

  function hoverTab(tab) {
    if (drag.tab === tab) return;
    clearTab();
    drag.tab = tab;
    tab.classList.add('drop-active');
    // Linger on a tab and it opens that list, so the card can be placed precisely.
    hoverTimer = setTimeout(() => {
      const list = listFor(tab.dataset.tab);
      if (!list || !drag) return;
      onShowBucket?.(tab.dataset.tab);
      showList(list);
      cardsIn(list).append(drag.placeholder);
    }, HOVER_SWITCH);
  }

  function clearTab() {
    clearTimeout(hoverTimer);
    drag.tab?.classList.remove('drop-active');
    drag.tab = null;
  }

  function showList(list) {
    drag.list?.classList.remove('drop-active');
    drag.list = list;
    list.classList.add('drop-active');
  }

  // Slot the placeholder before the first card whose midpoint sits below the cursor.
  function reposition(y) {
    const container = cardsIn(drag.list);
    const siblings = [...container.querySelectorAll('.card')];
    const before = siblings.find((card) => y < card.getBoundingClientRect().top + card.offsetHeight / 2);
    if (before) container.insertBefore(drag.placeholder, before);
    else container.append(drag.placeholder);
  }

  // Auto-scroll the board while a card is held near its top or bottom edge.
  function tick() {
    if (!drag?.lifted) return;
    const rect = board.getBoundingClientRect();
    let velocity = 0;
    if (drag.y < rect.top + EDGE) velocity = -Math.ceil((rect.top + EDGE - drag.y) / 5);
    else if (drag.y > rect.bottom - EDGE) velocity = Math.ceil((drag.y - (rect.bottom - EDGE)) / 5);

    if (velocity && !drag.tab) {
      const before = board.scrollTop;
      board.scrollTop += velocity;
      if (board.scrollTop !== before) reposition(drag.y);
    }
    frame = requestAnimationFrame(tick);
  }

  function settle(session) {
    const { card, placeholder, list } = session;
    card.classList.remove('lifted');
    card.style.width = card.style.left = card.style.top = '';
    list?.classList.remove('drop-active');
    session.tab?.classList.remove('drop-active');
    placeholder?.replaceWith(card);
    document.body.style.userSelect = '';
  }

  function onPointerUp() {
    if (!drag) return;
    const session = drag;
    teardown();
    if (!session.lifted) return;

    // Dropped straight onto a tab: file it at the end of that list.
    const droppedOnTab = session.tab?.dataset.tab;
    const bucket = droppedOnTab || session.list.dataset.bucket;
    const index = droppedOnTab ? -1 : [...cardsIn(session.list).children].indexOf(session.placeholder);

    settle(session);
    onDrop(session.id, bucket, index);
  }

  function cancel() {
    if (!drag) return;
    const session = drag;
    teardown();
    if (!session.lifted) return;
    settle(session);
    onCancel?.(); // repaint from state — the card is sitting wherever it was released
  }

  function onEscape(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      cancel();
    }
  }

  function teardown() {
    clearTimeout(hoverTimer);
    cancelAnimationFrame(frame);
    drag = null;
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', cancel);
    window.removeEventListener('keydown', onEscape, true);
  }

  board.addEventListener('pointerdown', onPointerDown);
  // A press that starts on a tab is a tap, not a drag — nothing to hook there.
  tabs?.addEventListener('contextmenu', (event) => drag?.lifted && event.preventDefault());
}
