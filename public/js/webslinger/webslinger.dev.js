/*! Webslinger v0.2.2 | development build | MIT License */
(() => {
  var __create = Object.create;
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getProtoOf = Object.getPrototypeOf;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __require = /* @__PURE__ */ ((x) => typeof require !== "undefined" ? require : typeof Proxy !== "undefined" ? new Proxy(x, {
    get: (a, b) => (typeof require !== "undefined" ? require : a)[b]
  }) : x)(function(x) {
    if (typeof require !== "undefined") return require.apply(this, arguments);
    throw Error('Dynamic require of "' + x + '" is not supported');
  });
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
    // If the importer is in node compatibility mode or this is not an ESM
    // file that has been converted to a CommonJS file using a Babel-
    // compatible transform (i.e. "__esModule" has not been set), then set
    // "default" to the CommonJS "module.exports" for node compatibility.
    isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
    mod
  ));
  var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

  // src/logger.js
  var format_message = (component, level, event2) => `[Webslinger][${component}][${level.toUpperCase()}] ${event2}`;
  var write = (component, level, event2, details) => {
    const message = format_message(component, level, event2);
    const args = details === void 0 ? [message] : [message, details];
    if (level === "error") {
      console.error(...args);
      return;
    }
    if (level === "warn") {
      console.warn(...args);
      return;
    }
    console.log(...args);
  };
  var create_logger = (component) => Object.freeze({
    debug: (event2, details) => write(component, "debug", event2, details),
    info: (event2, details) => write(component, "info", event2, details),
    warn: (event2, details) => write(component, "warn", event2, details),
    error: (event2, details) => write(component, "error", event2, details)
  });
  var describe_url = (value) => {
    const url = String(value ?? "");
    const separator_index = url.search(/[?#]/);
    return separator_index === -1 ? url : url.slice(0, separator_index);
  };

  // src/dataman.js
  var logger = create_logger("Dataman");
  var Dataman = class {
    constructor() {
      __publicField(this, "b64_decode", (str) => {
        logger.debug("Base64 string decoded", {
          encoded_size: str?.length ?? 0
        });
        return new TextDecoder().decode(Uint8Array.from(atob(str), (c) => c.charCodeAt(0)));
      });
      __publicField(this, "b64_encode", (str) => {
        return btoa(new TextDecoder("utf-8").decode(new TextEncoder().encode(str)));
      });
      __publicField(this, "jsonify", (form) => {
        if (typeof form === "string") {
          logger.debug("Form selector received", {
            selector_length: form.length
          });
        }
        const obj = {};
        const others = Array();
        const dynamic_add = Array();
        const elements = form.querySelectorAll("input, select, textarea");
        for (var i = 0; i < elements.length; ++i) {
          const element = elements[i];
          const name = element.name;
          const value = element.value;
          if (name !== "") {
            if (element.type == "checkbox") {
              obj[name] = element.checked;
            } else if (element.type == "radio") {
              if (element.checked) {
                obj[name] = element.value;
              }
            } else if (element.type == "select-multiple") {
              obj[name] = JSON.stringify(self.getSelectValues(element));
            } else if (element.classList.contains("dynamic_add")) {
              dynamic_add.push(element.value);
            } else {
              if (name) {
                if (value != "") {
                  obj[name] = value;
                }
              }
            }
          }
        }
        return obj;
      });
      __publicField(this, "sha256", async (message) => {
        const msgBuffer = new TextEncoder().encode(message);
        const hashBuffer = await crypto.subtle.digest("SHA-256", msgBuffer);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        const hashHex = hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
        return hashHex;
      });
      this.gen = {
        token: this.token
      };
      this.parse = {
        json: this.parse_json
      };
    }
    parse_json(str) {
      try {
        return JSON.parse(str);
      } catch (err) {
        return str;
      }
    }
    crc32(r) {
      for (var a, o = [], c = 0; c < 256; c++) {
        a = c;
        for (var f = 0; f < 8; f++) a = 1 & a ? 3988292384 ^ a >>> 1 : a >>> 1;
        o[c] = a;
      }
      for (var n = -1, t = 0; t < r.length; t++) n = n >>> 8 ^ o[255 & (n ^ r.charCodeAt(t))];
      return ((-1 ^ n) >>> 0).toString(16);
    }
    token() {
      return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
    }
    obj_blob(obj) {
      const jsonString = JSON.stringify(obj);
      logger.debug("Object converted to JSON blob", {
        key_count: obj && typeof obj === "object" ? Object.keys(obj).length : 0,
        json_size: jsonString.length
      });
      const blob = new Blob([jsonString], { type: "application/json" });
      return blob;
    }
  };
  var dataman_default = Dataman;

  // src/ajax.js
  var logger2 = create_logger("Ajax");
  var Ajax = class {
    constructor(session_token = "anonymous") {
      __publicField(this, "_form_encode", (data, use_session_token = true) => {
        var query = [];
        if (typeof data === "string") {
          if (data) {
            query.push(data);
          }
        } else if (typeof URLSearchParams !== "undefined" && data instanceof URLSearchParams) {
          for (const [key2, value] of data.entries()) {
            if (use_session_token && key2 === "session_token") {
              continue;
            }
            query.push(encodeURIComponent(key2) + "=" + encodeURIComponent(value));
          }
        } else if (data != null) {
          for (var key in data) {
            if (use_session_token && key === "session_token") {
              continue;
            }
            query.push(encodeURIComponent(key) + "=" + encodeURIComponent(data[key]));
          }
        }
        if (use_session_token) {
          query.push("session_token=" + encodeURIComponent(this.session_token));
        }
        return query.join("&");
      });
      __publicField(this, "_append_query_param", (url, key, value) => {
        const string_url = String(url);
        const hash_index = string_url.indexOf("#");
        const hash = hash_index === -1 ? "" : string_url.slice(hash_index);
        const base_url = hash_index === -1 ? string_url : string_url.slice(0, hash_index);
        const separator = base_url.includes("?") ? base_url.endsWith("?") || base_url.endsWith("&") ? "" : "&" : "?";
        return `${base_url}${separator}${encodeURIComponent(key)}=${encodeURIComponent(value)}${hash}`;
      });
      __publicField(this, "ipfs", async (ipfs_hash) => {
        const url = `${this.ipfs_gateway}${ipfs_hash}`;
        try {
          const response = await fetch(url);
          const content_type = response.headers.get("content-type");
          switch (content_type.toLowerCase()) {
            case "application/json; charset=utf-8":
            case "text/html; charset=utf-8":
            case "application/json":
              return response.json();
              break;
            default:
              return response.blob();
              break;
          }
        } catch (error) {
          logger2.error("IPFS fetch failed", {
            gateway: describe_url(this.ipfs_gateway),
            hash_length: String(ipfs_hash ?? "").length,
            error
          });
        }
      });
      this.session_token = session_token;
      this.dataman = new dataman_default();
      this.ipfs_gateway = "https://gateway.ipfs-upload.com/ipfs/";
    }
    async go(url, data = {}, method = "POST", request_options = {}) {
      const {
        form_encode = true,
        use_session_token = true
      } = request_options ?? {};
      const request_method = String(method).toUpperCase();
      const has_body = request_method !== "GET" && request_method !== "HEAD";
      let request_url = url;
      const fetch_options = {
        method: request_method,
        credentials: "same-origin"
      };
      if (has_body) {
        if (form_encode) {
          fetch_options.headers = {
            "Content-type": "application/x-www-form-urlencoded"
          };
          fetch_options.body = this._form_encode(data, use_session_token);
        } else {
          fetch_options.body = data;
        }
      }
      if (use_session_token && (!has_body || !form_encode)) {
        request_url = this._append_query_param(request_url, "session_token", this.session_token);
      }
      logger2.debug("Request started", {
        method: request_method,
        url: describe_url(request_url),
        has_body,
        form_encode,
        use_session_token
      });
      const response = await fetch(request_url, fetch_options);
      if (!response.ok) {
        const error_text = await response.text();
        logger2.warn("Request failed", {
          method: request_method,
          url: describe_url(request_url),
          status: response.status,
          response_size: error_text.length
        });
        throw new Error(`HTTP error! status: ${response.status} | response: ${error_text}`);
      }
      logger2.debug("Request completed", {
        method: request_method,
        url: describe_url(request_url),
        status: response.status
      });
      return await response.text();
    }
    async head(url, request_options = {}) {
      return this.go(url, {}, "HEAD", request_options);
    }
    async blob(url, blob) {
      try {
        const response = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/octet-stream"
          },
          body: blob
        });
        if (!response.ok) {
          const errorText = await response.text();
          const errorHeaders = JSON.stringify([...response.headers]);
          throw new Error(`HTTP error! status: ${response.status}
Response Text: ${errorText}
Headers: ${errorHeaders}`);
        }
        return await response.json();
      } catch (error) {
        logger2.error("Blob upload failed", {
          url: describe_url(url),
          blob_size: blob?.size ?? null,
          error
        });
        throw error;
      }
    }
    async json(url, data = {}, request_options = {}) {
      const result2 = await this.go(url, data, "POST", request_options);
      try {
        return JSON.parse(result2);
      } catch (err) {
        return result2;
      }
    }
    async post(url, data, request_options = {}) {
      return await this.json(url, data, request_options);
    }
    async form(url, formData) {
      const self3 = this;
      var xhr = new XMLHttpRequest();
      xhr.onreadystatechange = function() {
        if (xhr.readyState == 4) {
          logger2.debug("Form request completed", {
            url: describe_url(url),
            status: xhr.status,
            response_size: xhr.responseText?.length ?? 0
          });
          result = self3.parseJSON(xhr.responseText);
          return result;
        }
      };
      xhr.open("POST", url, true);
      xhr.send(formData);
    }
  };
  var ajax_default = Ajax;

  // src/template.js
  var logger3 = create_logger("Template");
  function Template(str) {
    const stringObj = new String(str);
    return new Proxy(stringObj, {
      get(target, prop) {
        if (prop === "interpolate") {
          return function(params, template, identifiers = []) {
            try {
              let parser = new DOMParser();
              let doc = parser.parseFromString(target, "text/html");
              let elements = doc.querySelectorAll("[data-access]");
              elements.forEach((element) => {
                let access = element.getAttribute("data-access");
                if (!identifiers.includes(access)) {
                  element.parentNode.removeChild(element);
                }
              });
              let serializer = new XMLSerializer();
              let preInterpolatedString = serializer.serializeToString(doc);
              preInterpolatedString = preInterpolatedString.replace(/<!DOCTYPE html>.*<body>/, "");
              preInterpolatedString = preInterpolatedString.replace(/<\/body>.*<\/html>/, "");
              const names = Object.keys(params);
              const vals = Object.values(params);
              const scope = new Proxy(Object.assign({}, params), {
                has() {
                  return true;
                },
                // prevents ReferenceError for missing identifiers
                get(obj, prop2) {
                  if (typeof prop2 === "symbol") return void 0;
                  if (prop2 in obj) return obj[prop2];
                  return `[MISSING ${String(prop2)}]`;
                }
              });
              const parsed_template = new Function("scope", `with (scope) { return \`${preInterpolatedString}\`; }`)(scope);
              return parsed_template;
            } catch (error) {
              logger3.error("Interpolation failed", {
                template,
                source_size: String(target).length,
                error
              });
            }
          };
        }
        if (typeof target[prop] === "function") {
          return target[prop].bind(target);
        }
        return target[prop];
      }
    });
  }

  // src/cipher.js
  var logger4 = create_logger("Cipher");
  var self2;
  var Cipher = class {
    constructor() {
      __publicField(this, "arrayBufferToBase64", (buffer) => {
        let binary = "";
        const bytes = new Uint8Array(buffer);
        const len = bytes.byteLength;
        for (let i = 0; i < len; i++) {
          binary += String.fromCharCode(bytes[i]);
        }
        return window.btoa(binary);
      });
      __publicField(this, "base64ToArrayBuffer", (base64) => {
        const binaryString = window.atob(base64);
        const len = binaryString.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }
        return bytes.buffer;
      });
      this.blind_salt = "6Hz344tz7MHsCJ7uajdiJQ==";
      this.blind_iv = "/ZHFzyvlrcHbl9xnk06LWA==";
    }
    getEntropy(callback) {
      logger4.info("Entropy collection started");
      const crypto2 = window.crypto || window.mscrypto;
      let finals = new Uint32Array(8);
      self2.counter = null;
      finals = self2.csprng_entropy(finals, crypto2);
      finals = self2.timing_entropy(finals, crypto2);
      finals = self2.mouse_entropy(finals, crypto2, callback);
    }
    csprng_entropy(buf, crypto2) {
      let csprng = new Uint32Array(8);
      crypto2.getRandomValues(csprng);
      for (let i = 0; i < 8; i++) {
        buf[i] = csprng[i];
      }
      return buf;
    }
    timing_entropy(buf, crypto2) {
      let timings = new Uint32Array(256);
      for (let i = 0; i < 256; i++) {
        let start_a = performance.now();
        let j = 0, a = 0;
        while (performance.now() === start_a) {
          a = Math.sin(a + i + j);
          j++;
        }
        timings[i] = j;
      }
      crypto2.subtle.digest("SHA-256", timings).then(function(hash) {
        const results = new Uint32Array(hash);
        for (let i = 0; i < results.length; i++) {
          buf[i] ^= results[i];
        }
      }).catch(function(error) {
        logger4.error("Timing entropy digest failed", { error });
      });
      return buf;
    }
    mouse_entropy(buf, crypto2, callback) {
      let coords = new Uint32Array(256);
      let mouseEntropy = function(e) {
        self2.counter = self2.counter || 0;
        this.lastInputTime = this.lastInputTime || (/* @__PURE__ */ new Date()).getTime();
        var percent = Math.ceil(self2.counter / 255 * 100);
        if (percent > 100) {
          percent = 100;
        }
        if (document.getElementById("entropy_progress_bar")) {
          document.getElementById("entropy_progress_bar").style.width = percent + "%";
          document.getElementById("entropy_progress_bar").textContent = percent + "%";
        }
        if (self2.counter > 255) {
          self2.counter = 0;
          window.removeEventListener("mousemove", mouseEntropy);
          window.removeEventListener("touchmove", mouseEntropy);
          crypto2.subtle.digest("SHA-256", coords).then(function(hash) {
            const results = new Uint32Array(hash);
            for (let i = 0; i < results.length; i++) {
              buf[i] ^= results[i];
            }
          }).catch(function(error) {
            logger4.error("Pointer entropy digest failed", { error });
          });
          let hex = "";
          for (let i = 0; i < buf.length; i++) {
            hex += ("00000000" + Number(buf[i]).toString(16)).slice(-8);
          }
          this.hex = hex;
          logger4.info("Entropy collection completed", {
            entropy_bits: hex.length * 4
          });
          callback(hex);
        } else {
          coords[self2.counter] = window.screen.width * e.y + e.x;
          var timeStamp = (/* @__PURE__ */ new Date()).getTime();
          if (timeStamp - this.lastInputTime > 20) {
            self2.counter++;
            this.lastInputTime = (/* @__PURE__ */ new Date()).getTime();
          }
        }
      };
      window.addEventListener("mousemove", mouseEntropy);
      window.addEventListener("touchmove", mouseEntropy);
      return buf;
    }
    async deriveKey(passphrase, salt, keyLength = 256) {
      const keyMaterial = await window.crypto.subtle.importKey(
        "raw",
        new TextEncoder().encode(passphrase),
        { name: "PBKDF2" },
        false,
        ["deriveKey"]
      );
      return window.crypto.subtle.deriveKey(
        {
          name: "PBKDF2",
          salt: new TextEncoder().encode(salt),
          iterations: 1e5,
          hash: "SHA-256"
        },
        keyMaterial,
        { name: "AES-CBC", length: keyLength },
        false,
        ["encrypt", "decrypt"]
      );
    }
    async blind_encrypt(data, keystring) {
      const iv = this.base64ToArrayBuffer(this.blind_iv);
      const salt = this.base64ToArrayBuffer(this.blind_salt);
      const key = await this.deriveKey(keystring, salt);
      logger4.debug("Blind encryption started", {
        input_size: data?.byteLength ?? data?.length ?? null
      });
      return this.encrypt(data, key, iv);
    }
    async blind_decrypt(ciphertext, keystring) {
      const iv = this.base64ToArrayBuffer(this.blind_iv);
      const salt = this.base64ToArrayBuffer(this.blind_salt);
      const key = await this.deriveKey(keystring, salt);
      logger4.debug("Blind decryption started", {
        ciphertext_size: ciphertext?.byteLength ?? ciphertext?.length ?? null
      });
      return this.decrypt(ciphertext, key, iv);
    }
    async encrypt(data, key, iv) {
      const encrypted = await window.crypto.subtle.encrypt(
        {
          name: "AES-CBC",
          iv
        },
        key,
        new TextEncoder().encode(data)
      );
      return encrypted;
    }
    async decrypt(ciphertext, key, iv) {
      const decrypted = await window.crypto.subtle.decrypt(
        {
          name: "AES-CBC",
          iv
        },
        key,
        ciphertext
      );
      return new TextDecoder().decode(decrypted);
    }
    base64ToBlob(base64, contentType = "", sliceSize = 512) {
      logger4.debug("Base64 payload converted to blob", {
        encoded_size: base64?.length ?? 0,
        content_type: contentType || "unspecified",
        slice_size: sliceSize
      });
      const byteCharacters = atob(base64);
      const byteArrays = [];
      for (let offset = 0; offset < byteCharacters.length; offset += sliceSize) {
        const slice = byteCharacters.slice(offset, offset + sliceSize);
        const byteNumbers = new Array(slice.length);
        for (let i = 0; i < slice.length; i++) {
          byteNumbers[i] = slice.charCodeAt(i);
        }
        const byteArray = new Uint8Array(byteNumbers);
        byteArrays.push(byteArray);
      }
      const blob = new Blob(byteArrays, { type: contentType });
      return blob;
    }
    blobToBase64(blob) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    }
    async stringToArrayBuffer(inputString) {
      const encoder = new TextEncoder();
      const data = encoder.encode(inputString);
      const hashBuffer = await crypto.subtle.digest("SHA-256", data);
      const truncatedHashBuffer = hashBuffer.slice(0, 16);
      const arrayBuffer = new Uint8Array(truncatedHashBuffer);
      return arrayBuffer;
    }
    // function base64ToUint8Array(base64) {
    //     const binaryString = window.atob(base64);
    //     const len = binaryString.length;
    //     const bytes = new Uint8Array(len);
    //     for (let i = 0; i < len; i++) {
    //         bytes[i] = binaryString.charCodeAt(i);
    //     }
    //     return bytes;
    // }
  };
  var cipher_default = Cipher;

  // src/quantum.js
  var logger5 = create_logger("Quantum");
  var Quantum = class extends ajax_default {
    constructor(session_token, encryption_data = null) {
      super(session_token);
      this.active_uploads = {};
      this.finished_uploads = {};
      this.progress_data = {};
      this.progress_hook = null;
      this.encryption_data = encryption_data;
      this.chunk_size = 1e6;
      this.upload_path = "/api/quantum/upload";
      this.cipher = new cipher_default();
      this.file_types = {
        png: "image/png",
        pdf: "application/pdf",
        jpeg: "image/jpeg",
        jpg: "image/jpeg",
        json: "text/plain"
      };
    }
    async reconstruct(blob, file_token, ext) {
      logger5.info("File reconstruction started", {
        encrypted_size: blob?.size ?? null,
        extension: ext,
        has_file_token: Boolean(file_token)
      });
      const readBlobAsText = (blob2) => {
        return new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = function(e) {
            resolve(e.target.result);
          };
          reader.onerror = function(e) {
            reject(e);
          };
          reader.readAsText(blob2);
        });
      };
      try {
        const blobText = await readBlobAsText(blob);
        logger5.debug("Encrypted file read", {
          encoded_size: blobText.length
        });
        this.active_uploads[file_token] = {
          encrypted: blobText,
          decrypted: "",
          size: blob.size,
          current: 0,
          total: 0,
          ext
        };
        const reconstruct = await this.receive_file(file_token);
        logger5.info("File reconstruction completed", {
          output_size: reconstruct?.size ?? null,
          output_type: reconstruct?.type || "unspecified"
        });
        return reconstruct;
      } catch (error) {
        logger5.error("File reconstruction failed", { error });
        throw error;
      }
    }
    async receive_file(file_token) {
      const file = this.active_uploads[file_token];
      const total_chunks = Math.ceil(file.size / this.chunk_size);
      let current_chunk = 0;
      logger5.info("Encrypted file receive started", {
        file_size: file.size,
        total_chunks,
        extension: file.ext
      });
      this.active_uploads[file_token].total = total_chunks;
      file.status = "uploading";
      while (current_chunk < total_chunks) {
        let chunk_result = await this.receive_chunk(file_token, current_chunk);
        logger5.debug("File chunk received", {
          chunk_index: current_chunk,
          chunk_size: chunk_result?.length ?? chunk_result?.byteLength ?? null,
          total_chunks
        });
        this.active_uploads[file_token].decrypted += chunk_result;
        current_chunk++;
        this.active_uploads[file_token].current = current_chunk;
      }
      const base64 = file.decrypted.substring(file.decrypted.indexOf(",") + 1);
      const mime_type = this.file_types[file.ext];
      const file_blob = this.cipher.base64ToBlob(base64, mime_type);
      logger5.info("Encrypted file receive completed", {
        output_size: file_blob.size,
        mime_type: mime_type || "unspecified",
        total_chunks
      });
      return file_blob;
    }
    async receive_chunk(file_token, current_chunk) {
      const file = this.active_uploads[file_token];
      const start = current_chunk * this.chunk_size;
      const stop = start + this.chunk_size;
      logger5.debug("Decrypting received chunk", {
        chunk_index: current_chunk,
        start,
        stop,
        encryption_configured: Boolean(this.encryption_data)
      });
      const new_blob = file.encrypted.slice(start, stop);
      const decrypted_blob = await this.decrypt_chunk(new_blob, this.active_uploads[file_token].type);
      return decrypted_blob;
    }
    async decrypt_chunk(blob, mimetype) {
      logger5.debug("Chunk decryption started", {
        encoded_size: blob?.length ?? blob?.byteLength ?? null,
        mime_type: mimetype || "unspecified"
      });
      const encryptedBuffer = await this.cipher.base64ToArrayBuffer(blob);
      const fileSaltBuffer = await this.cipher.stringToArrayBuffer(this.encryption_data.fileSalt);
      const fileKeyBuffer = await this.cipher.deriveKey(this.encryption_data.priv_key, fileSaltBuffer);
      const fileIVBuffer = await this.cipher.stringToArrayBuffer(this.encryption_data.fileIV);
      try {
        const decrypted_data = await this.cipher.decrypt(encryptedBuffer, fileKeyBuffer, fileIVBuffer);
        logger5.debug("Chunk decryption completed", {
          output_size: decrypted_data?.length ?? null
        });
        return decrypted_data;
      } catch (error) {
        logger5.error("Chunk decryption failed", { error });
      }
    }
    async batch(files, path, progress_hook = () => {
    }) {
      logger5.info("Upload batch started", {
        file_count: Object.keys(files ?? {}).length,
        path,
        has_progress_hook: typeof progress_hook === "function",
        encryption_enabled: Boolean(this.encryption_data)
      });
      this.progress_hook = progress_hook;
      this.path = path;
      const upload_results = {};
      for (let file_token in files) {
        const file = files[file_token].file;
        logger5.debug("File queued", {
          file_size: file?.size ?? null,
          file_type: file?.type || "unspecified"
        });
        this.active_uploads[file_token] = file;
        this.active_uploads[file_token].current = 0;
        this.active_uploads[file_token].total = 0;
        files[file_token].status = "queued";
        this.progress_data = this.progress_hook(this.active_uploads);
        const upload_result = await this.send_file(file_token);
        upload_results[file_token] = upload_result;
      }
      logger5.info("Upload batch completed", {
        file_count: Object.keys(upload_results).length
      });
      return upload_results;
    }
    async send_file(file_token) {
      const file = this.active_uploads[file_token];
      const total_chunks = Math.ceil(file.size / this.chunk_size);
      let current_chunk = 0;
      logger5.info("File upload started", {
        file_size: file.size,
        file_type: file.type || "unspecified",
        total_chunks,
        encryption_enabled: Boolean(this.encryption_data)
      });
      this.active_uploads[file_token].total = total_chunks;
      file.status = "uploading";
      while (current_chunk < total_chunks) {
        let chunk_result = await this.send_chunk(file_token, current_chunk);
        logger5.debug("File chunk uploaded", {
          chunk_index: current_chunk,
          total_chunks,
          response_type: typeof chunk_result
        });
        current_chunk++;
        this.active_uploads[file_token].current = current_chunk;
        this.progress_hook(this.active_uploads);
      }
      const filename = this.encryption_data ? `${file.name}.encrypted` : file.name;
      const directory = file.directory ?? "";
      const path = this.path;
      const finalize_url = `${this.upload_path}?action=finish&file_token=${file_token}&session_token=${this.session_token}`;
      const result2 = await this.json(finalize_url, { filename, directory, path });
      this.active_uploads[file_token].status = "finished";
      this.progress_hook(this.active_uploads);
      logger5.info("File upload completed", {
        file_size: file.size,
        total_chunks,
        encrypted: Boolean(this.encryption_data)
      });
      return result2;
    }
    async send_chunk(file_token, current_chunk) {
      const file = this.active_uploads[file_token];
      const start = current_chunk * this.chunk_size;
      const stop = start + this.chunk_size;
      const upload_url = `${this.upload_path}?action=chunk&index=${current_chunk}&file_token=${file_token}&session_token=${this.session_token}&path=${this.path}`;
      const blob = file.slice(start, stop);
      logger5.debug("Chunk upload started", {
        chunk_index: current_chunk,
        chunk_size: blob.size,
        encryption_enabled: Boolean(this.encryption_data)
      });
      if (this.encryption_data) {
        const encrypted_blob = await this.encrypt_chunk(blob, this.active_uploads[file_token].type);
        try {
          const result2 = await this.blob(upload_url, encrypted_blob);
          return result2;
        } catch (error) {
          logger5.error("Encrypted chunk upload failed", {
            chunk_index: current_chunk,
            error
          });
          throw error;
        }
      } else {
        try {
          const result2 = await this.blob(upload_url, blob);
          return result2;
        } catch (error) {
          logger5.error("Chunk upload failed", {
            chunk_index: current_chunk,
            error
          });
          throw error;
        }
      }
    }
    async encrypt_chunk(blob, mimetype) {
      const b64Uri = await this.blobToBase64(blob);
      const comma = b64Uri.indexOf(",");
      const b64Data = comma !== -1 ? b64Uri.slice(comma + 1) : b64Uri;
      const saltBuf = await this.cipher.stringToArrayBuffer(this.encryption_data.fileSalt);
      const keyBuf = await this.cipher.deriveKey(this.encryption_data.priv_key, saltBuf);
      const ivBuf = await this.cipher.stringToArrayBuffer(this.encryption_data.fileIV);
      const encBuf = await this.cipher.encrypt(b64Data, keyBuf, ivBuf);
      const encB64 = this.cipher.arrayBufferToBase64(encBuf) + "\n";
      return new Blob([encB64], { type: "" });
    }
    async blobToBase64(blob) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    }
    async finalize(file_token) {
      const finalize_url = `${this.upload_path}/finish/${file_token}`;
      try {
        const filename = this.encryption_data ? `${this.active_uploads[file_token].name}.encrypted` : this.active_uploads[file_token].name;
        const result2 = await this.json(finalize_url, { filename });
        this.active_uploads[file_token].status = "finished";
        this.progress_hook(this.active_uploads);
        logger5.info("Upload finalized", {
          encryption_enabled: Boolean(this.encryption_data),
          active_upload_count: Object.keys(this.active_uploads).length
        });
        return result2;
      } catch (error) {
        logger5.error("Upload finalization failed", { error });
      }
    }
  };
  var quantum_default = Quantum;

  // src/passkey.js
  var logger6 = create_logger("Passkey");
  var mediation_values = /* @__PURE__ */ new Set(["silent", "optional", "required", "conditional"]);
  var PasskeyError = class extends Error {
    constructor(code, message, { cause } = {}) {
      super(message);
      this.name = "PasskeyError";
      this.code = code;
      this.cause_name = cause?.name || cause?.constructor?.name || null;
    }
  };
  var is_buffer_source = (value) => value instanceof ArrayBuffer || ArrayBuffer.isView(value);
  var clone_view = (value) => {
    if (value instanceof ArrayBuffer) {
      return value.slice(0);
    }
    if (ArrayBuffer.isView(value)) {
      return value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength);
    }
    return value;
  };
  var bytes_from_buffer_source = (value) => {
    if (value instanceof ArrayBuffer) {
      return new Uint8Array(value);
    }
    if (ArrayBuffer.isView(value)) {
      return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
    }
    throw new PasskeyError("invalid_options", "Expected a BufferSource value.");
  };
  var has_nonempty_extensions = (options) => options?.extensions && Object.keys(options.extensions).length > 0;
  var clone_value = (value) => {
    if (is_buffer_source(value)) {
      return clone_view(value);
    }
    if (Array.isArray(value)) {
      return value.map(clone_value);
    }
    if (value && typeof value === "object") {
      return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, clone_value(entry)]));
    }
    return value;
  };
  var clone_extensions = (extensions) => extensions && Object.keys(extensions).length ? clone_value(extensions) : void 0;
  var copy_descriptor = (descriptor) => ({
    ...descriptor,
    id: typeof descriptor.id === "string" ? decode_base64url(descriptor.id) : clone_view(descriptor.id),
    transports: descriptor.transports ? [...descriptor.transports] : descriptor.transports
  });
  var copy_buffer_fields = (value) => {
    if (is_buffer_source(value)) {
      return encode_base64url(value);
    }
    if (Array.isArray(value)) {
      return value.map(copy_buffer_fields);
    }
    if (value && typeof value === "object") {
      return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, copy_buffer_fields(entry)]));
    }
    return value;
  };
  var encode_base64url = (value) => {
    const bytes = bytes_from_buffer_source(value);
    let binary = "";
    for (const byte of bytes) {
      binary += String.fromCharCode(byte);
    }
    return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
  };
  var decode_base64url = (value) => {
    if (typeof value !== "string") {
      throw new PasskeyError("invalid_options", "Expected a Base64URL string.");
    }
    if (!/^[A-Za-z0-9_-]*={0,2}$/.test(value) || /=/.test(value.slice(0, -2))) {
      throw new PasskeyError("invalid_options", "Invalid Base64URL string.");
    }
    const unpadded = value.replace(/=+$/, "");
    if (unpadded.length % 4 === 1) {
      throw new PasskeyError("invalid_options", "Invalid Base64URL string.");
    }
    const padded = unpadded.replaceAll("-", "+").replaceAll("_", "/") + "=".repeat((4 - unpadded.length % 4) % 4);
    try {
      const binary = atob(padded);
      const bytes = new Uint8Array(binary.length);
      for (let index = 0; index < binary.length; index += 1) {
        bytes[index] = binary.charCodeAt(index);
      }
      return bytes.buffer;
    } catch (error) {
      throw new PasskeyError("invalid_options", "Invalid Base64URL string.", { cause: error });
    }
  };
  var Passkey = class {
    constructor({ credentials = globalThis.navigator?.credentials ?? null, public_key_credential = globalThis.PublicKeyCredential ?? null, secure_context = globalThis.isSecureContext === true } = {}) {
      __publicField(this, "supported", () => this.secure_context === true && Boolean(this.public_key_credential) && Boolean(this.credentials) && typeof this.credentials.create === "function" && typeof this.credentials.get === "function");
      __publicField(this, "_assert_supported", () => {
        if (this.secure_context !== true) {
          throw new PasskeyError("insecure_context", "WebAuthn requires a secure browser context.");
        }
        if (!this.supported()) {
          throw new PasskeyError("unsupported", "The required browser credential APIs are unavailable.");
        }
      });
      __publicField(this, "platform_available", async () => this._probe("platform_available", "isUserVerifyingPlatformAuthenticatorAvailable"));
      __publicField(this, "conditional_mediation_available", async () => this._probe("conditional_mediation_available", "isConditionalMediationAvailable"));
      __publicField(this, "_probe", async (probe_name, method_name) => {
        logger6.debug("Capability probe started", { probe_name });
        if (!this.supported() || typeof this.public_key_credential?.[method_name] !== "function") {
          logger6.debug("Capability probe completed", { probe_name, available: false });
          return false;
        }
        try {
          const available = await this.public_key_credential[method_name]();
          logger6.debug("Capability probe completed", { probe_name, available: Boolean(available) });
          return Boolean(available);
        } catch (error) {
          logger6.debug("Capability probe failed", { probe_name, error_name: error?.name || error?.constructor?.name || "Error" });
          return false;
        }
      });
      __publicField(this, "parse_creation_options", (json_options) => {
        if (typeof json_options?.challenge === "string") {
          if (typeof this.public_key_credential?.parseCreationOptionsFromJSON === "function") {
            return this.public_key_credential.parseCreationOptionsFromJSON(json_options);
          }
          if (has_nonempty_extensions(json_options)) {
            throw new PasskeyError("json_extension_parsing_unsupported", "JSON extension parsing requires native browser support.");
          }
          return {
            ...json_options,
            challenge: decode_base64url(json_options.challenge),
            user: { ...json_options.user, id: decode_base64url(json_options.user?.id) },
            excludeCredentials: json_options.excludeCredentials?.map(copy_descriptor),
            extensions: clone_extensions(json_options.extensions)
          };
        }
        if (is_buffer_source(json_options?.challenge)) {
          return {
            ...json_options,
            challenge: clone_view(json_options.challenge),
            user: { ...json_options.user, id: clone_view(json_options.user?.id) },
            excludeCredentials: json_options.excludeCredentials?.map(copy_descriptor),
            extensions: clone_extensions(json_options.extensions)
          };
        }
        throw new PasskeyError("invalid_options", "Invalid registration options.");
      });
      __publicField(this, "parse_request_options", (json_options) => {
        if (typeof json_options?.challenge === "string") {
          if (typeof this.public_key_credential?.parseRequestOptionsFromJSON === "function") {
            return this.public_key_credential.parseRequestOptionsFromJSON(json_options);
          }
          if (has_nonempty_extensions(json_options)) {
            throw new PasskeyError("json_extension_parsing_unsupported", "JSON extension parsing requires native browser support.");
          }
          return {
            ...json_options,
            challenge: decode_base64url(json_options.challenge),
            allowCredentials: json_options.allowCredentials?.map(copy_descriptor),
            extensions: clone_extensions(json_options.extensions)
          };
        }
        if (is_buffer_source(json_options?.challenge)) {
          return {
            ...json_options,
            challenge: clone_view(json_options.challenge),
            allowCredentials: json_options.allowCredentials?.map(copy_descriptor),
            extensions: clone_extensions(json_options.extensions)
          };
        }
        throw new PasskeyError("invalid_options", "Invalid authentication options.");
      });
      __publicField(this, "create", async (public_key_options, { signal } = {}) => {
        this._assert_supported();
        const publicKey = this.parse_creation_options(public_key_options);
        const request = signal ? { publicKey, signal } : { publicKey };
        logger6.info("Registration operation started");
        try {
          const credential = await this.credentials.create(request);
          if (!credential) {
            throw new PasskeyError("no_credential", "The browser credential operation returned null.");
          }
          logger6.info("Registration operation completed");
          return credential;
        } catch (error) {
          logger6.error("Operation failed", { operation: "create", error_name: error?.name || error?.constructor?.name || "Error" });
          throw error;
        }
      });
      __publicField(this, "get", async (public_key_options, { signal, mediation } = {}) => {
        this._assert_supported();
        if (mediation !== void 0 && !mediation_values.has(mediation)) {
          throw new PasskeyError("invalid_mediation", "The requested mediation value is unsupported.");
        }
        const publicKey = this.parse_request_options(public_key_options);
        const request = { publicKey };
        if (signal) {
          request.signal = signal;
        }
        if (mediation) {
          request.mediation = mediation;
        }
        logger6.info("Authentication operation started");
        try {
          const credential = await this.credentials.get(request);
          if (!credential) {
            throw new PasskeyError("no_credential", "The browser credential operation returned null.");
          }
          logger6.info("Authentication operation completed");
          return credential;
        } catch (error) {
          logger6.error("Operation failed", { operation: "get", error_name: error?.name || error?.constructor?.name || "Error" });
          throw error;
        }
      });
      __publicField(this, "serialize", (credential) => {
        if (typeof credential?.toJSON === "function") {
          const json = credential.toJSON();
          if (json && typeof json === "object") {
            return json;
          }
        }
        if (credential?.type !== "public-key" || !credential.rawId || !credential.response) {
          throw new PasskeyError("invalid_credential", "The supplied object is not a serializable public-key credential.");
        }
        const response = credential.response;
        const output = {
          id: credential.id,
          rawId: encode_base64url(credential.rawId),
          type: credential.type,
          response: {},
          clientExtensionResults: copy_buffer_fields(credential.getClientExtensionResults?.() ?? {})
        };
        if (credential.authenticatorAttachment != null) {
          output.authenticatorAttachment = credential.authenticatorAttachment;
        }
        if (response.attestationObject) {
          output.response.clientDataJSON = encode_base64url(response.clientDataJSON);
          output.response.attestationObject = encode_base64url(response.attestationObject);
          output.response.transports = response.getTransports?.() ?? [];
          const authenticatorData = response.getAuthenticatorData?.();
          if (authenticatorData) {
            output.response.authenticatorData = encode_base64url(authenticatorData);
          }
          const publicKey = response.getPublicKey?.();
          if (publicKey) {
            output.response.publicKey = encode_base64url(publicKey);
          }
          const algorithm = response.getPublicKeyAlgorithm?.();
          if (typeof algorithm === "number") {
            output.response.publicKeyAlgorithm = algorithm;
          }
          return output;
        }
        if (response.authenticatorData && response.signature) {
          output.response.clientDataJSON = encode_base64url(response.clientDataJSON);
          output.response.authenticatorData = encode_base64url(response.authenticatorData);
          output.response.signature = encode_base64url(response.signature);
          output.response.userHandle = response.userHandle == null ? null : encode_base64url(response.userHandle);
          return output;
        }
        throw new PasskeyError("invalid_credential", "The supplied object is not a serializable public-key credential.");
      });
      this.credentials = credentials;
      this.public_key_credential = public_key_credential;
      this.secure_context = secure_context;
    }
  };
  var passkey_default = Passkey;

  // src/pin.js
  var logger7 = create_logger("PIN");
  var PINCODE = class {
    constructor() {
      this.PINS = [];
      this.active = 0;
      this.create = false;
      this.pin_class = "pin_input";
      this.active_class = "active_pin";
      this.mobile_pin_id = "mobile_pin_input";
      this.pin_mask = "\u25CF";
      this.pinHandlers = [];
      this.mask = true;
      this.html = `<div class="pin_entry_message">Enter pin:</div><div class="pin_row"><div class="${this.pin_class} active_pin"></div><div class="${this.pin_class}"></div><div class="${this.pin_class}"></div><div class="${this.pin_class}"></div><div class="${this.pin_class}"></div><div class="${this.pin_class}"></div><input type="number" pattern="\\d\\*" class="mobile_${this.pin_class}" id="mobile_${this.pin_class}"></div>`;
      this.new = `<div class="pin_block"><div class="pin_entry_message">Create pin:</div><div class="pin_row"><div class="${this.pin_class} active_pin"></div><div class="${this.pin_class}"></div><div class="${this.pin_class}"></div><div class="${this.pin_class}"></div><div class="${this.pin_class}"></div><div class="${this.pin_class}"></div></div><div class="pin_block"><div class="pin_entry_message" style="margin-top:15px;">Confirm pin:</div><div class="pin_row"><div class="${this.pin_class}"></div><div class="${this.pin_class}"></div><div class="${this.pin_class}"></div><div class="${this.pin_class}"></div><div class="${this.pin_class}"></div><div class="${this.pin_class}"></div><input type="number" pattern="\\d\\*" class="mobile_${this.pin_class}"></div><input type="number" pattern="\\d\\*" class="mobile_${this.pin_class}"></div></div>`;
    }
    init(create = false, callback = null) {
      return new Promise((resolve, reject) => {
        this.init_resolve = resolve;
        this.active = 0;
        this.callback = callback;
        this.create = create;
        if (true) {
          const pin_input = document.getElementsByClassName(`mobile_${this.pin_class}`)[0];
          const pins = [...document.getElementsByClassName(this.pin_class)];
          this.pinClickHandler = (pin_box) => {
            return () => {
              pin_input.focus();
            };
          };
          pins.forEach((pin_box) => {
            const handler = this.pinClickHandler(pin_box);
            pin_box.onclick = handler;
            this.pinHandlers.push(handler);
          });
          this.inputHandler = this.mobileInput.bind(this);
          pin_input.addEventListener("input", this.inputHandler);
          this.keydownHandler = this.input.bind(this);
          document.addEventListener("keydown", this.keydownHandler);
        }
      });
    }
    async mobileInput(e) {
      let pins = document.getElementsByClassName(this.pin_class);
      let thisPIN;
      const pin_limit = this.create ? 11 : 5;
      const value = e.target.value;
      if (value.length > this.active && this.active <= pin_limit) {
        const newChar = value.charAt(this.active);
        thisPIN = pins[this.active];
        thisPIN.classList.remove(this.active_class);
        this.PINS[this.active] = newChar;
        thisPIN.innerHTML = this.pin_mask || newChar.toUpperCase();
        ++this.active;
        if (this.active <= pin_limit) {
          pins[this.active].classList.add(this.active_class);
        } else {
          const pin_action = this.submit();
          const pin_string = await pin_action(this.callback);
          this.init_resolve(pin_string);
        }
      } else if (value.length < this.active) {
        this.active = value.length;
        for (let i = 0; i < pins.length; i++) {
          thisPIN = pins[i];
          thisPIN.classList.remove(this.active_class);
          if (i < this.active) {
            this.PINS[i] = value.charAt(i);
            thisPIN.innerHTML = this.pin_mask || value.charAt(i).toUpperCase();
          } else {
            thisPIN.innerHTML = "";
          }
        }
        pins[this.active].classList.add(this.active_class);
      }
    }
    reset() {
      const pins = [...document.getElementsByClassName(this.pin_class)];
      pins.forEach((pin_box, index) => {
        pin_box.onclick = null;
      });
      if (this.keydownHandler) {
        document.removeEventListener("keydown", this.keydownHandler);
      }
      const pin_input = document.getElementsByClassName(`mobile_${this.pin_class}`)[0];
      if (this.inputHandler) {
        pin_input.removeEventListener("input", this.inputHandler);
      }
      this.PINS = [];
      this.active = 0;
      this.disable_inputs();
    }
    disable_inputs(disabled = true) {
      const inputs = [...document.getElementsByTagName("input")];
      let affected_count = 0;
      for (const input of inputs) {
        switch (input.type) {
          case "text":
          case "number":
            if (input.id !== "mobile_pin_input") {
              input.disabled = disabled;
              affected_count++;
            }
        }
      }
      logger7.debug("Page inputs toggled", {
        disabled,
        affected_count
      });
    }
    async input(e) {
      let pins = document.getElementsByClassName(this.pin_class);
      let thisPIN;
      const pin_limit = this.create ? 11 : 5;
      switch (e.key) {
        case "Backspace":
        case "ArrowLeft":
          if (this.active > pin_limit) {
            this.active = pin_limit;
            pins[this.active].classList.add(this.active_class);
            pins[this.active].innerHTML = "";
          } else if (this.active < 1) {
            this.active = 0;
            pins[this.active].classList.add(this.active_class);
            pins[this.active].innerHTML = "";
          } else {
            thisPIN = pins[this.active];
            thisPIN.classList.remove(this.active_class);
            --this.active;
            if (pins[this.active]) {
              thisPIN = pins[this.active];
              thisPIN.classList.add(this.active_class);
              thisPIN.innerHTML = "";
            }
          }
          break;
        case "Enter":
          break;
        default:
          if (e.key.length === 1 && this.active < pin_limit + 1) {
            thisPIN = pins[this.active];
            thisPIN.classList.remove(this.active_class);
            this.PINS[this.active] = e.key;
            thisPIN.innerHTML = this.pin_mask || e.key.toUpperCase();
            ++this.active;
            const pin_action = this.submit();
            if (this.active > pin_limit) {
              const pin_string = await pin_action(this.callback);
              this.init_resolve(pin_string);
            } else {
              pins[this.active].classList.add(this.active_class);
            }
          }
          break;
      }
    }
    submit() {
      return (async () => {
        const PINCODE2 = [];
        const pins = this.PINS;
        for (let i = 0; i < 6; i++) {
          PINCODE2.push(pins[i]);
        }
        const pin_string = PINCODE2.join("");
        if (this.create) {
          const CONFIRM_PIN = [];
          for (let i = 6; i < 12; i++) {
            CONFIRM_PIN.push(pins[i]);
          }
          const confirm_string = CONFIRM_PIN.join("");
          return { pin_code: pin_string, confirm_code: confirm_string };
        } else {
          return pin_string;
        }
      }).bind(this);
    }
  };
  var pin_default = PINCODE;

  // src/autocomplete.js
  var logger8 = create_logger("Autocomplete");
  var Autocomplete = class {
    constructor(haystack, needle, internal = true, threshold = 0, filter = true) {
      __publicField(this, "init", (callback = null) => {
        logger8.info("Initialized", {
          haystack_size: this.haystack?.length ?? 0,
          threshold: this.threshold,
          internal: this.internal
        });
        this.callback = callback;
        this.needle.addEventListener("input", this.check);
        this.needle.addEventListener("keydown", this.navigate);
        if (this.threshold === 0) {
          this.first_check();
        }
      });
      __publicField(this, "create", () => {
        if (!this.container) {
          const container = document.createElement("div");
          container.className = "autocomplete_list";
          this.container = container;
          this.needle.insertAdjacentElement("afterend", this.container);
          this.displayed = true;
        }
      });
      __publicField(this, "first_check", () => {
        const value = this.needle.value;
        if (value.length >= this.threshold) {
          if (this.displayed) {
            this.container.innerHTML = "";
          } else {
            this.create();
          }
          const filtered_haystack = this.haystack.filter(
            (item) => item.toLowerCase().includes(value.toLowerCase())
          );
          logger8.debug("Suggestions updated", {
            query_length: value.length,
            result_count: filtered_haystack.length,
            initial_check: true
          });
          this.disp(filtered_haystack);
          if (filtered_haystack.length === 1) {
            const suggestion = filtered_haystack[0];
            this.prefill(suggestion, value);
          }
        } else {
          if (this.container) {
            this.container.remove();
            this.container = null;
            this.displayed = false;
          }
        }
      });
      __publicField(this, "check", (e) => {
        const value = e.target.value;
        if (value.length >= this.threshold) {
          if (this.displayed) {
            this.container.innerHTML = "";
          } else {
            this.create();
          }
          const filtered_haystack = this.haystack.filter(
            (item) => item.toLowerCase().includes(value.toLowerCase())
          );
          logger8.debug("Suggestions updated", {
            query_length: value.length,
            result_count: filtered_haystack.length,
            initial_check: false
          });
          this.disp(filtered_haystack);
          if (filtered_haystack.length === 1) {
            const suggestion = filtered_haystack[0];
            this.prefill(suggestion, value);
          }
        } else {
          if (this.container) {
            this.container.remove();
            this.container = null;
            this.displayed = false;
          }
        }
      });
      __publicField(this, "prefill", (suggestion, value) => {
        const remainingText = suggestion.slice(value.length);
        this.needle.value = value + remainingText;
        this.needle.setSelectionRange(value.length, value.length + remainingText.length);
        this.needle.addEventListener("keydown", (e) => {
          if (e.key === "Tab") {
            this.clear({});
            this.needle.setSelectionRange(suggestion.length, suggestion.length);
          } else if (e.key === "Backspace" || e.key === "Delete") {
            this.needle.value = value;
            this.needle.setSelectionRange(value.length, value.length);
          }
        }, { once: true });
      });
      __publicField(this, "disp", (current_haystack) => {
        if (current_haystack.length > 0) {
          if (!this.container) {
            this.create();
          }
          this.container.innerHTML = "";
          current_haystack.forEach((text, index) => {
            const button = document.createElement("button");
            button.textContent = text;
            button.classList = "autocomplete-item";
            button.addEventListener("click", this.select);
            this.container.appendChild(button);
          });
          this.currentIndex = -1;
        } else {
          if (this.container) {
            this.container.remove();
            this.container = null;
            this.displayed = false;
          }
        }
      });
      __publicField(this, "navigate", (e) => {
        if (!this.container) return;
        const items = Array.from(this.container.querySelectorAll("button"));
        if (items.length === 0) return;
        if (e.key === "ArrowDown") {
          e.preventDefault();
          this.currentIndex = (this.currentIndex + 1) % items.length;
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          this.currentIndex = (this.currentIndex - 1 + items.length) % items.length;
        } else if (e.key === "Enter" && this.currentIndex >= 0) {
          e.preventDefault();
          items[this.currentIndex].click();
        }
        items.forEach((item, index) => {
          item.classList.toggle("active_item", index === this.currentIndex);
        });
      });
      __publicField(this, "select", (e) => {
        this.needle.value = e.target.textContent;
        logger8.info("Suggestion selected", {
          selected_length: this.needle.value.length
        });
        if (this.container) {
          this.container.remove();
          this.container = null;
          this.displayed = false;
        }
        if (this.callback) {
          this.callback(this.needle.value);
        }
      });
      __publicField(this, "clear", (e) => {
        const relatedTarget = e ? e.relatedTarget : null;
        if (relatedTarget && this.container && this.container.contains(relatedTarget)) {
          return;
        }
        if (this.container) {
          this.container.remove();
          this.container = null;
          this.displayed = false;
        }
        this.needle.removeEventListener("input", this.check);
      });
      this.haystack = haystack;
      this.needle = needle;
      this.internal = internal;
      this.threshold = threshold;
      this.container = null;
      this.displayed = false;
      this.currentIndex = -1;
    }
  };
  var autocomplete_default = Autocomplete;

  // src/events.js
  var logger9 = create_logger("Events");
  var Events = class _Events {
    constructor(namespace = "") {
      this.ns = namespace ? String(namespace) : "";
      this._map = /* @__PURE__ */ new Map();
      this._emitted_once = /* @__PURE__ */ new Set();
    }
    _key(ev) {
      return this.ns ? `${this.ns}:${ev}` : ev;
    }
    on(event2, fn, opts = {}) {
      if (typeof fn !== "function") throw new TypeError("Listener must be a function");
      const key = this._key(event2);
      let set = this._map.get(key);
      if (!set) this._map.set(key, set = /* @__PURE__ */ new Set());
      set.add(fn);
      if (opts.signal instanceof AbortSignal) {
        if (opts.signal.aborted) {
          set.delete(fn);
        } else {
          const abortHandler = () => {
            this.off(event2, fn);
            opts.signal.removeEventListener("abort", abortHandler);
          };
          opts.signal.addEventListener("abort", abortHandler, { once: true });
        }
      }
      return () => this.off(event2, fn);
    }
    once(event2, fn) {
      const off = this.on(event2, (...args) => {
        try {
          fn(...args);
        } finally {
          off();
        }
      });
      return off;
    }
    off(event2, fn) {
      const key = this._key(event2);
      const set = this._map.get(key);
      if (!set) return false;
      const had = set.delete(fn);
      if (set.size === 0) this._map.delete(key);
      return had;
    }
    clear(event2) {
      if (!event2) {
        this._map.clear();
        return;
      }
      const key = this._key(event2);
      this._map.delete(key);
    }
    emit_once(event2, ...args) {
      const key = this._key(event2);
      if (this._emitted_once.has(key)) return false;
      this._emitted_once.add(key);
      return this.emit(event2, ...args);
    }
    emit(event2, ...args) {
      let ok = false;
      const key = this._key(event2);
      const call = (k) => {
        const set = this._map.get(k);
        if (!set || set.size === 0) return false;
        [...set].forEach((fn) => {
          try {
            fn(...args);
          } catch (error) {
            logger9.error("Listener failed", { event: k, error });
          }
        });
        return true;
      };
      logger9.debug("Event emitted", {
        event: key,
        listener_count: this._map.get(key)?.size ?? 0,
        wildcard_listener_count: this._map.get(this._key("*"))?.size ?? 0,
        argument_count: args.length
      });
      ok = call(key) || ok;
      ok = call(this._key("*")) || ok;
      try {
        window.dispatchEvent(
          new CustomEvent(key, {
            detail: args.length <= 1 ? args[0] : args
          })
        );
      } catch (error) {
        logger9.error("DOM dispatch failed", { event: key, error });
      }
      return ok;
    }
    async emitAsync(event2, ...args) {
      const key = this._key(event2);
      const set = this._map.get(key);
      if (!set || set.size === 0) return false;
      logger9.debug("Async event emitted", {
        event: key,
        listener_count: set.size,
        argument_count: args.length
      });
      await Promise.all([...set].map(async (fn) => {
        try {
          return await fn(...args);
        } catch (error) {
          logger9.error("Async listener failed", { event: key, error });
        }
      }));
      return true;
    }
    waitFor(event2, { timeout = 0, predicate = null, signal = null } = {}) {
      return new Promise((resolve, reject) => {
        const controller = new AbortController();
        const compositeAbort = (reason) => {
          controller.abort();
          reject(reason instanceof Error ? reason : new Error(String(reason)));
        };
        if (signal instanceof AbortSignal) {
          if (signal.aborted) return compositeAbort("aborted");
          signal.addEventListener("abort", () => compositeAbort("aborted"), { once: true });
        }
        let timer = null;
        if (timeout > 0) {
          timer = setTimeout(() => compositeAbort(new Error("waitFor timeout")), timeout);
        }
        const off = this.on(event2, (...args) => {
          try {
            if (predicate && !predicate(...args)) return;
            if (timer) clearTimeout(timer);
            off();
            resolve(args.length <= 1 ? args[0] : args);
          } catch (e) {
            if (timer) clearTimeout(timer);
            off();
            reject(e);
          }
        }, { signal: controller.signal });
      });
    }
    // create a namespaced child emitter that prefixes events
    child(ns) {
      return new _Events(this._key(ns));
    }
  };

  // src/core.js
  var logger10 = create_logger("Core");
  var Webslinger = class {
    constructor(namespace = "webslinger") {
      __publicField(this, "dom_ready", () => document.readyState === "loading" ? new Promise((r) => document.addEventListener("DOMContentLoaded", r, { once: true })) : Promise.resolve());
      __publicField(this, "defer_complete", (label = "anonymous") => {
        const token = Symbol(label);
        let settled = false;
        let resolve_promise;
        let reject_promise;
        const promise = new Promise((resolve, reject) => {
          resolve_promise = resolve;
          reject_promise = reject;
        });
        const remove = () => {
          this._completeDeferrals.delete(token);
        };
        const deferral = {
          label,
          promise,
          release: () => {
            if (settled) {
              return false;
            }
            settled = true;
            remove();
            resolve_promise(true);
            this.evt.emit("complete:deferred:released", {
              instance: this,
              label,
              pending: this._completeDeferrals.size
            });
            logger10.debug("Completion deferral released", {
              label,
              pending_count: this._completeDeferrals.size
            });
            return true;
          },
          reject: (error = new Error(`Complete deferral failed: ${label}`)) => {
            if (settled) {
              return false;
            }
            settled = true;
            remove();
            reject_promise(error);
            this.evt.emit("complete:deferred:rejected", {
              instance: this,
              label,
              error,
              pending: this._completeDeferrals.size
            });
            logger10.error("Completion deferral rejected", {
              label,
              pending_count: this._completeDeferrals.size,
              error
            });
            return true;
          }
        };
        this._completeDeferrals.set(token, deferral);
        logger10.debug("Completion deferred", {
          label,
          pending_count: this._completeDeferrals.size
        });
        this.evt.emit("complete:deferred", {
          instance: this,
          label,
          pending: this._completeDeferrals.size
        });
        return deferral;
      });
      __publicField(this, "_wait_for_complete_deferrals", async () => {
        while (this._completeDeferrals.size) {
          const pending = [...this._completeDeferrals.values()].map((deferral) => deferral.promise);
          await Promise.all(pending);
        }
      });
      __publicField(this, "_emit_complete", async () => {
        try {
          await this._wait_for_complete_deferrals();
          this.evt.emit("complete", { instance: this });
          logger10.info("Complete lifecycle emitted");
          return true;
        } catch (error) {
          this.evt.emit("complete:error", {
            instance: this,
            error
          });
          logger10.error("Complete lifecycle failed", { error });
          return false;
        }
      });
      __publicField(this, "auto_render", async (root = document) => {
        await this.dom_ready();
        const scope = typeof root === "string" ? this.get(root) : root;
        if (!scope) {
          this.evt.emit_once("rendered", { instance: this });
          await this._emit_complete();
          return;
        }
        while (true) {
          const mounts = [...scope.querySelectorAll("[data-template][render]")];
          if (!mounts.length) {
            break;
          }
          const prereq = [];
          const normal = [];
          for (const el of mounts) {
            const mode = el.getAttribute("render");
            (mode === "prereq" ? prereq : normal).push(el);
          }
          logger10.debug("Auto-render batch discovered", {
            mount_count: mounts.length,
            prerequisite_count: prereq.length,
            normal_count: normal.length
          });
          for (const el of prereq) {
            await this._render_mount(el);
          }
          this.evt.emit_once("rendered", { instance: this });
          const normal_promises = normal.map((el) => this._render_mount(el));
          if (normal_promises.length) {
            await Promise.allSettled(normal_promises);
          }
        }
        this.evt.emit_once("rendered", { instance: this });
        await this._emit_complete();
      });
      __publicField(this, "unpreload", async () => {
        await this.dom_ready();
        await document.fonts?.ready;
        requestAnimationFrame(() => {
          document.documentElement.classList.remove("preload");
        });
      });
      __publicField(this, "_repo_mod", null);
      __publicField(this, "_load_repo", async () => {
        if (this._repo_mod) return this._repo_mod;
        try {
          this._repo_mod = await import("/data/repo.js?");
          logger10.debug("Shared data repository loaded", {
            export_count: Object.keys(this._repo_mod ?? {}).length
          });
          return this._repo_mod;
        } catch (error) {
          this._repo_mod = null;
          logger10.debug("Shared data repository unavailable", {
            error_name: error?.name ?? "Error"
          });
          return null;
        }
      });
      __publicField(this, "_load_dataset", async (src) => {
        if (!src) return null;
        const key = src;
        const repo = await this._load_repo();
        const from_repo = repo?.[key];
        if (Array.isArray(from_repo)) {
          logger10.debug("Dataset loaded from shared repository", {
            dataset: key,
            row_count: from_repo.length
          });
          return from_repo;
        }
        try {
          const mod = await import(`/data/${key}.js?`);
          const from_default = mod?.default;
          if (Array.isArray(from_default)) {
            logger10.debug("Dataset loaded from default export", {
              dataset: key,
              row_count: from_default.length
            });
            return from_default;
          }
          const from_named = mod?.[key];
          if (Array.isArray(from_named)) {
            logger10.debug("Dataset loaded from named export", {
              dataset: key,
              row_count: from_named.length
            });
            return from_named;
          }
          logger10.warn("Dataset export is not an array", { dataset: key });
          return null;
        } catch (error) {
          logger10.error("Dataset load failed", { dataset: key, error });
          return null;
        }
      });
      __publicField(this, "_render_mount", async (el) => {
        const template = el.getAttribute("data-template");
        const dataset = el.getAttribute("data-dataset");
        if (!template) {
          return false;
        }
        el.removeAttribute("render");
        if (dataset) {
          const rows = await this._load_dataset(dataset);
          if (!Array.isArray(rows)) {
            return true;
          }
          this.empty(el);
          for (const row of rows) {
            await this.insert(template, el, row, false);
          }
          return true;
        }
        await this.insert(template, el, {}, true);
        return true;
      });
      __publicField(this, "interval", {
        active: /* @__PURE__ */ new Set(),
        make: (...args) => {
          var newInterval = setInterval(...args);
          this.interval.active.add(newInterval);
          return newInterval;
        },
        clear: (id) => {
          this.interval.active.delete(id);
          return clearInterval(id);
        },
        clearAll: () => {
          for (var id of this.interval.active) {
            this.clear(id);
          }
          this.evt.emit("intervals:cleared");
        }
      });
      __publicField(this, "load_external", async (script_list) => {
        const scripts = Array.isArray(script_list) ? script_list : [script_list];
        for (let src of scripts) {
          await new Promise((resolve, reject) => {
            const script = document.createElement("script");
            script.onload = () => {
              logger10.info("External script loaded", {
                url: describe_url(src)
              });
              this.evt.emit("script:loaded", src);
              resolve();
            };
            script.onerror = (error) => {
              logger10.error("External script failed", {
                url: describe_url(src),
                error
              });
              this.evt.emit("script:error", src, error);
              reject(error);
            };
            script.src = `${src}?`;
            document.head.appendChild(script);
          });
        }
        logger10.info("External script batch completed", {
          script_count: scripts.length
        });
        this.evt.emit("scripts:done", scripts);
        return true;
      });
      __publicField(this, "initialized", () => {
        return true;
      });
      __publicField(this, "tokenizer", (str) => {
        if (str) {
          return this.dataman.crc32(str);
        } else {
          return this.dataman.token();
        }
      });
      __publicField(this, "clipboard", (str) => {
        return async (e) => {
          return navigator.clipboard.writeText(str).then(() => {
            logger10.info("Clipboard write completed", {
              content_length: str?.length ?? 0
            });
          });
        };
      });
      __publicField(this, "autocomplete", (haystack, needle, internal, threshold) => {
        const this_auto = new autocomplete_default(haystack, needle, internal, threshold);
        return this_auto;
      });
      __publicField(this, "gen_qr", (text, size = 250) => {
        const qr_elem = document.createElement("div");
        qr_elem.className = "qr_div";
        this.qr.render({ text, size }, qr_elem);
        return qr_elem;
      });
      __publicField(this, "copy_init", (copy_elem, str) => {
        if (typeof copy_elem === "string") {
          copy_elem = this.get(copy_elem);
        }
        logger10.debug("Copy control initialized", {
          element_found: Boolean(copy_elem),
          content_length: str?.length ?? 0
        });
        copy_elem.addEventListener("click", () => {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            logger10.debug("Using Clipboard API");
            this.clipboard(str)();
          } else {
            const text_area = document.createElement("textarea");
            text_area.value = str;
            text_area.style.position = "fixed";
            text_area.style.top = 0;
            text_area.style.left = 0;
            text_area.style.width = "1px";
            text_area.style.height = "1px";
            text_area.style.padding = 0;
            text_area.style.border = "none";
            text_area.style.outline = "none";
            text_area.style.boxShadow = "none";
            text_area.style.background = "transparent";
            document.body.appendChild(text_area);
            text_area.focus();
            text_area.select();
            let success = false;
            try {
              success = document.execCommand("copy");
              logger10.info("Fallback clipboard write completed", { success });
            } catch (err) {
              logger10.error("Fallback clipboard write failed", { error: err });
            }
          }
          const copy_msg = document.createElement("div");
          copy_msg.innerHTML = "Copied!";
          copy_msg.className = "copy_msg";
          copy_elem.appendChild(copy_msg);
          setTimeout(() => {
            this.app.destroy(copy_msg);
          }, 1500);
        });
      });
      __publicField(this, "_each", (elem, context = document, fn) => {
        if (typeof fn !== "function") {
          return false;
        }
        if (typeof context === "string") {
          context = this.get(context);
        }
        if (!context) {
          context = document;
        }
        if (typeof elem === "string") {
          elem = this.get(elem, context);
        }
        if (!elem) {
          return false;
        }
        const list = Array.isArray(elem) ? elem : elem && elem.length && typeof elem !== "string" ? [...elem] : [elem];
        list.forEach((el) => el && el.nodeType && fn(el));
        return true;
      });
      __publicField(this, "prepend", (elem, data, context = document) => this._each(elem, context, (el) => {
        if (data == null) {
          return;
        }
        if (typeof data === "string") el.insertAdjacentHTML("afterbegin", data);
        else if (data.nodeType) el.prepend(data);
      }));
      __publicField(this, "append", (elem, data, context = document) => this._each(elem, context, (el) => {
        if (data == null) {
          return;
        }
        if (typeof data === "string") el.insertAdjacentHTML("beforeend", data);
        else if (data.nodeType) el.appendChild(data);
      }));
      __publicField(this, "insertBefore", (elem, data, context = document) => this._each(elem, context, (el) => {
        if (typeof data !== "string") {
          return;
        }
        el.insertAdjacentHTML("beforebegin", data);
      }));
      __publicField(this, "invade", (elem, content, context = document) => this._each(elem, context, (el) => {
        if (content == null) {
          el.innerHTML = "";
          return;
        }
        if (typeof content === "string") {
          el.innerHTML = content;
          return;
        }
        if (!(content instanceof Node)) {
          el.innerHTML = "";
          return;
        }
        el.innerHTML = "";
        el.appendChild(content);
      }));
      __publicField(this, "destroy", (elem, context = document) => this._each(elem, context, (el) => {
        const target = el.parentNode && el.parentNode.classList.contains("elem_container") ? el.parentNode : el;
        if (target.parentNode) target.parentNode.removeChild(target);
      }));
      __publicField(this, "empty", (elem, context = document) => this._each(elem, context, (el) => {
        el.innerHTML = "";
      }));
      __publicField(this, "dialog", async (template, data, close_check = false) => {
        if (!this.get(`#${this.dialog_content_id}`)) {
          this.append("body", this.pre_dialogHTML);
        }
        const resultHTML = await this.render(template, data);
        this.openDialog(resultHTML);
        this.invade("#dialog_exit", "X");
        if (!window.close_dialog) {
          window.close_dialog = this.enable_dialog(close_check);
        } else if (close_check) {
          window.close_dialog = this.enable_dialog(close_check);
        }
      });
      __publicField(this, "alpha_sort", (elems_id, result_list_id, reverse = false, search_tag = "data-sort", to_upper = true) => {
      });
      __publicField(this, "openDialog", (content) => {
        if (this.get("#dialog_content")) {
          this.invade("#dialog_content", content);
        } else {
          this.append("body", content);
        }
      });
      __publicField(this, "close_dialog", () => {
        this.destroy("#dialog_container");
      });
      __publicField(this, "enable_dialog", (close_check) => {
        return function() {
          if (close_check) {
            if (close_check()) {
              this.destroy("#dialog_container");
            }
          } else {
            this.destroy("#dialog_container");
          }
        }.bind(this);
      });
      __publicField(this, "async_upload", async (input_id = ".async_file", single = true, callback = null) => {
        return new Promise((resolve) => {
          let file = null;
          const async_forms = this.get(".async_form");
          async_forms?.forEach((form) => {
            const submitHandler = (e) => {
            };
            form.addEventListener("submit", submitHandler);
          });
          const file_inputs = this.get(input_id);
          logger10.debug("Async upload controls initialized", {
            selector: input_id,
            single,
            input_count: file_inputs?.length ?? (file_inputs ? 1 : 0)
          });
          file_inputs?.forEach((input) => {
            const changeHandler = () => {
              const this_file = input.files[0];
              file = this_file;
              if (single) {
                input.removeEventListener("change", changeHandler);
              }
              input.value = "";
              if (callback) {
                callback(this_file);
              }
              resolve(this_file);
            };
            input.addEventListener("change", changeHandler);
          });
        });
      });
      __publicField(this, "async_options", async (option_field = "data-option", clickHandler = null) => {
        return new Promise((resolve) => {
          const focus_input = this.get(".focus_input");
          if (focus_input) {
            this.get(".focus_input")[0].focus();
          }
          const async_forms = this.get(".async_form");
          logger10.debug("Async form options initialized", {
            form_count: async_forms?.length ?? (async_forms ? 1 : 0)
          });
          async_forms?.forEach((form) => {
            const submitHandler = (e) => {
              e.preventDefault();
              const form_data = this.dataman.jsonify(form);
              resolve(form_data);
              form.removeEventListener("submit", submitHandler);
            };
            form.addEventListener("submit", submitHandler);
          });
          const options = this.get(".async_option");
          logger10.debug("Async click options initialized", {
            option_count: options?.length ?? (options ? 1 : 0),
            option_field
          });
          options?.forEach((option) => {
            const clickHandler2 = () => {
              const selected_option = option.getAttribute(option_field);
              resolve(selected_option);
              option.removeEventListener("click", clickHandler2);
            };
            option.addEventListener("click", clickHandler2);
          });
        });
      });
      __publicField(this, "load_script", async (script_list) => {
        const scripts = Array.isArray(script_list) ? script_list : [script_list];
        for (let src of scripts) {
          await new Promise((resolve, reject) => {
            const script = document.createElement("script");
            script.onload = () => {
              logger10.info("Script loaded", {
                url: describe_url(src)
              });
              resolve();
            };
            script.onerror = (error) => {
              logger10.error("Script failed", {
                url: describe_url(src),
                error
              });
              reject(error);
            };
            script.src = `${src}?`;
            document.head.appendChild(script);
          });
        }
        logger10.info("Script batch completed", {
          script_count: scripts.length
        });
        return true;
      });
      this.template_dir = "interface";
      this.evt = new Events(namespace);
      this.dataman = new dataman_default();
      const session_check = sessionStorage.getItem("session_token");
      this.session_token = session_check || this.dataman.token();
      sessionStorage.setItem("session_token", this.session_token);
      this.ajax = new ajax_default(this.session_token);
      this.pre_dialogHTML = `<div id="dialog_container"><div id="dialog_overlay" onclick="window.close_dialog();"></div><div id="dialog_content_container"><div id="dialog_exit" onclick="window.close_dialog();"></div><div id="dialog_content"></div></div></div>`;
      this.dialog_content_id = "dialog_content";
      this.template_cache = {};
      this.quantum = new quantum_default(this.session_token);
      this.cipher = new cipher_default();
      this.passkey = new passkey_default();
      this.pin = new pin_default();
      this.qr = {};
      this.events = this.evt;
      this._completeDeferrals = /* @__PURE__ */ new Map();
      logger10.info("Instance initialized", {
        namespace,
        restored_session: Boolean(session_check)
      });
      window.addEventListener("dragover", function(e) {
        e = e || event;
        e.preventDefault();
      }, false);
      window.addEventListener("drop", function(e) {
        e = e || event;
        e.preventDefault();
      }, false);
      queueMicrotask(async () => {
        this.evt.once("rendered", async () => {
          await this.unpreload();
        });
        logger10.info("Ready lifecycle started");
        this.evt.emit("ready", { instance: this });
        await this.auto_render();
      });
    }
    get(string, context = document) {
      if (typeof context === "string") {
        context = this.get(context);
      }
      if (!context) {
        context = document;
      }
      if (context.length && !context.querySelectorAll) {
        context = context[0] || document;
      }
      if (typeof string !== "string") {
        return string;
      }
      if (!string) {
        return null;
      }
      let elems;
      try {
        elems = context.querySelectorAll(string);
      } catch (error) {
        logger10.warn("Invalid DOM selector", {
          selector: string,
          error
        });
        return null;
      }
      if (elems.length === 0) {
        return null;
      }
      if (elems.length === 1 && string.charAt(0) !== ".") {
        return elems[0];
      }
      return [].slice.call(elems);
    }
    async render(template, data = {}) {
      const exists = this.template_cache[template] !== void 0;
      const result2 = !exists ? await this.ajax.go(`/${this.template_dir}/${template}.html`, {}, "GET") : this.template_cache[template];
      this.template_cache[template] = result2;
      const thisTemplate = Template(result2);
      var content = thisTemplate.interpolate(data, template);
      return content;
    }
    async insert(template, elem, data = {}, invade = true, prepend = false) {
      if (typeof elem === "string") {
        elem = this.get(elem);
      }
      const resultHTML = await this.render(template, data);
      if (invade) {
        this.invade(elem, resultHTML);
        return data;
      } else {
        if (prepend) {
          this.prepend(elem, resultHTML);
          return data;
        } else {
          this.append(elem, resultHTML);
          return data;
        }
      }
    }
  };
  var core_default = Webslinger;

  // src/browser.js
  globalThis.Webslinger = core_default;
})();
