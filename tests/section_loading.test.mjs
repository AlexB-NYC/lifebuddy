import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_SECTION_LOADING_TEXT,
  hide_section_loading,
  normalize_section_loading_text,
  show_section_loading,
} from '../public/js/section_loading.js';

class FakeElement {
  constructor(tagName) {
    this.tagName = tagName;
    this.attributes = new Map();
    this.children = [];
    this.className = '';
    this.hidden = false;
    this.parentNode = null;
    this.textContent = '';
    this.classList = {
      add: (...names) => {
        const next = new Set(this.className.split(/\s+/).filter(Boolean));
        names.forEach((name) => next.add(name));
        this.className = [...next].join(' ');
      },
      remove: (...names) => {
        const remove = new Set(names);
        this.className = this.className.split(/\s+/).filter((name) => name && !remove.has(name)).join(' ');
      },
      contains: (name) => this.className.split(/\s+/).includes(name),
    };
  }

  setAttribute(name, value) {
    this.attributes.set(name, String(value));
  }

  getAttribute(name) {
    return this.attributes.get(name) || null;
  }

  removeAttribute(name) {
    this.attributes.delete(name);
  }

  append(...children) {
    children.forEach((child) => {
      child.parentNode = this;
      this.children.push(child);
    });
  }

  prepend(child) {
    child.parentNode = this;
    this.children.unshift(child);
  }

  insertAdjacentElement(position, child) {
    if (position !== 'afterend' || !this.parentNode) return;
    const siblings = this.parentNode.children;
    const index = siblings.indexOf(this);
    child.parentNode = this.parentNode;
    siblings.splice(index + 1, 0, child);
  }

  querySelector(selector) {
    if (!selector.startsWith('.')) return null;
    const class_name = selector.slice(1);
    const visit = (node) => {
      if (node.classList?.contains(class_name)) return node;
      for (const child of node.children || []) {
        const found = visit(child);
        if (found) return found;
      }
      return null;
    };
    return visit(this);
  }
}

function with_fake_document(callback) {
  const original_document = globalThis.document;
  const section = new FakeElement('section');
  section.id = 'calendar-view';
  const status = new FakeElement('div');
  status.className = 'todo-states';
  section.append(status);

  globalThis.document = {
    getElementById(id) {
      return id === 'calendar-view' ? section : null;
    },
    createElement(tagName) {
      return new FakeElement(tagName);
    },
  };

  try {
    callback(section, status);
  } finally {
    if (original_document === undefined) delete globalThis.document;
    else globalThis.document = original_document;
  }
}

test('section loading text normalizes blank values', () => {
  assert.equal(normalize_section_loading_text(' Loading calendar... '), 'Loading calendar...');
  assert.equal(normalize_section_loading_text(''), DEFAULT_SECTION_LOADING_TEXT);
  assert.equal(normalize_section_loading_text(null), DEFAULT_SECTION_LOADING_TEXT);
});

test('show_section_loading inserts an accessible status after section status and can hide it', () => {
  with_fake_document((section, status) => {
    const loader = show_section_loading('calendar-view', { text: 'Loading calendar...' });

    assert.equal(section.children[0], status);
    assert.equal(section.children[1], loader);
    assert.equal(loader.getAttribute('role'), 'status');
    assert.equal(loader.getAttribute('aria-live'), 'polite');
    assert.equal(loader.getAttribute('aria-busy'), 'true');
    assert.equal(section.getAttribute('aria-busy'), 'true');
    assert.equal(section.classList.contains('is-section-loading'), true);
    assert.equal(loader.querySelector('.section-loading__text').textContent, 'Loading calendar...');

    show_section_loading(section, { text: 'Refreshing calendar...' });
    assert.equal(loader.querySelector('.section-loading__text').textContent, 'Refreshing calendar...');

    assert.equal(hide_section_loading(section), true);
    assert.equal(loader.hidden, true);
    assert.equal(loader.getAttribute('aria-busy'), 'false');
    assert.equal(section.getAttribute('aria-busy'), null);
    assert.equal(section.classList.contains('is-section-loading'), false);
  });
});
