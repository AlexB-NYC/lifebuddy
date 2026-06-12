const modal_controllers = new WeakMap();
let active_controller = null;
let keydown_is_bound = false;

function visible_modal_exists() {
  return !!document.querySelector('.modal-backdrop:not([hidden])');
}

function focus_target(target) {
  const element = typeof target === 'function' ? target() : target;
  window.setTimeout(() => element?.focus(), 0);
}

function ensure_keydown_listener() {
  if (keydown_is_bound) return;
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && active_controller?.is_open()) active_controller.close();
  });
  keydown_is_bound = true;
}

export function setup_modal({
  modal,
  open_button = null,
  close_button = null,
  cancel_button = null,
  form = null,
  focus_on_open = null,
  return_focus_to = null,
  reset_on_close = false,
  on_open = null,
  on_close = null,
} = {}) {
  if (!modal) return null;
  if (modal_controllers.has(modal)) return modal_controllers.get(modal);
  ensure_keydown_listener();

  let previous_focus = null;
  const controller = {
    is_open() {
      return !modal.hidden;
    },
    open() {
      previous_focus = document.activeElement;
      modal.hidden = false;
      document.body.classList.add('has-open-modal');
      active_controller = controller;
      on_open?.();
      focus_target(focus_on_open);
    },
    close({ reset_form = reset_on_close, return_focus = true } = {}) {
      if (modal.hidden) return;
      modal.hidden = true;
      if (!visible_modal_exists()) document.body.classList.remove('has-open-modal');
      if (active_controller === controller) active_controller = null;
      if (reset_form) form?.reset();
      on_close?.();
      if (return_focus) focus_target(return_focus_to || previous_focus || open_button);
    },
  };

  open_button?.addEventListener('click', () => controller.open());
  close_button?.addEventListener('click', () => controller.close());
  cancel_button?.addEventListener('click', () => controller.close());
  modal.addEventListener('click', (event) => {
    if (event.target === modal) controller.close();
  });

  modal_controllers.set(modal, controller);
  return controller;
}
