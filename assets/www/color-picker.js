(function () {
  "use strict";

  var SWATCHES = [
    "#ffffff", "#f5f6f7", "#d9dce1", "#a7adb7", "#6b7280", "#3b3f46", "#16181d", "#000000",
    "#fde8e8", "#ffe8d6", "#fff4c2", "#e6f6d9", "#d9f5ef", "#dbe9ff", "#e8e3ff", "#fbe4f5",
    "#e5484d", "#ff5b26", "#f76808", "#ffb224", "#ffd60a", "#46a758", "#30a46c", "#12a594",
    "#0b7bd6", "#4f6df5", "#6e56cf", "#8e4ec6", "#d6409f", "#e93d82", "#c62a2a", "#9aa81f",
    "#7f1d1d", "#7c2d12", "#831843", "#4c1d95", "#1e3a8a", "#064e3b", "#374151", "#111827"
  ];

  function norm(v) {
    v = String(v || "").trim();
    if (/^#[0-9a-f]{3}$/i.test(v)) {
      v = "#" + v.charAt(1) + v.charAt(1) + v.charAt(2) + v.charAt(2) + v.charAt(3) + v.charAt(3);
    }
    return /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : "#ffffff";
  }

  var modal = document.createElement("div");
  modal.className = "cp-modal";
  modal.hidden = true;
  modal.innerHTML =
    '<div class="cp-backdrop"></div>' +
    '<div class="cp-sheet" role="dialog" aria-modal="true" aria-label="Pick a colour">' +
      '<div class="cp-head"><span class="cp-title">Colour</span><button type="button" class="cp-done">Done</button></div>' +
      '<div class="cp-grid"></div>' +
      '<div class="cp-custom">' +
        '<input class="cp-hex" type="text" inputmode="text" autocapitalize="characters" autocomplete="off" spellcheck="false" maxlength="7" placeholder="#rrggbb" aria-label="Hex colour" />' +
        '<button type="button" class="cp-apply">Apply</button>' +
      '</div>' +
    '</div>';
  document.body.appendChild(modal);

  var grid = modal.querySelector(".cp-grid");
  var hex = modal.querySelector(".cp-hex");
  var cur = null;

  function markSelected() {
    var val = cur ? cur.color() : "";
    Array.prototype.forEach.call(grid.children, function (b) {
      var on = b.dataset.color === val;
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }

  function close() {
    if (modal.hidden) return;
    modal.hidden = true;
    cur = null;
  }

  function open(input) {
    cur = {
      input: input,
      color: function () { return norm(input.value); }
    };
    hex.value = input.value;
    markSelected();
    modal.hidden = false;
  }

  SWATCHES.forEach(function (c) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "cp-sw";
    b.dataset.color = c;
    b.style.background = c;
    b.setAttribute("aria-label", c);
    b.addEventListener("click", function () {
      if (!cur) return;
      hex.value = c;
      applyColor(c);
    });
    grid.appendChild(b);
  });

  function applyColor(v) {
    if (!cur) return;
    var clean = String(v || "").trim();
    if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(clean)) {
      hex.classList.add("bad");
      setTimeout(function () { hex.classList.remove("bad"); }, 700);
      return;
    }
    clean = norm(clean);
    hex.value = clean;
    cur.input.value = clean;
    cur.input.dispatchEvent(new Event("input", { bubbles: true }));
    markSelected();
  }

  modal.querySelector(".cp-backdrop").addEventListener("click", close);
  modal.querySelector(".cp-done").addEventListener("click", close);
  modal.querySelector(".cp-apply").addEventListener("click", function () {
    applyColor(hex.value);
    hex.blur();
  });
  hex.addEventListener("keydown", function (e) {
    if (e.key === "Enter") {
      e.preventDefault();
      applyColor(hex.value);
      hex.blur();
    }
  });

  function enhance(input) {
    if (input.dataset.cpReady) return;
    input.dataset.cpReady = "1";

    var color = norm(input.value);
    var disabled = !!input.disabled;

    Object.defineProperty(input, "value", {
      configurable: true,
      get: function () { return color; },
      set: function (v) {
        color = norm(v);
        sync();
      }
    });
    Object.defineProperty(input, "disabled", {
      configurable: true,
      get: function () { return disabled; },
      set: function (v) {
        disabled = !!v;
        sync();
        if (disabled && cur && cur.input === input) close();
      }
    });

    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "cp-btn";
    btn.setAttribute("aria-label", input.getAttribute("aria-label") || "Choose colour");
    btn.innerHTML = '<span class="cp-dot"></span>';
    var dot = btn.querySelector(".cp-dot");

    function sync() {
      dot.style.background = color;
      btn.disabled = disabled;
    }
    sync();
    btn.addEventListener("click", function () {
      if (disabled) return;
      open(input);
    });
    input.parentNode.insertBefore(btn, input.nextSibling);
    input.classList.add("cp-native");
  }

  Array.prototype.forEach.call(document.querySelectorAll('input[type="color"]'), enhance);
})();
