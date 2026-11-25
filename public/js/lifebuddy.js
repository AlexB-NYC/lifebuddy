import Webslinger from './webslinger/src/core.js';
import initialize_auth from './auth.js';

export default class LifeBuddy extends Webslinger {
  constructor() {
    super();
  }

  async initialize() {
    await this.dom_ready();
    await this.insert('auth/login')
    initialize_auth();
  }
}