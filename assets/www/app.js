(function () {
  "use strict";

  var J = window.JoinerLayout;
  var computeLayout = J.computeLayout;

  var state = {
    tab: "join",
    items: [],
    direction: "horizontal",
    scale: "fit",
    gap: 0,
    padding: 0,
    background: "#ffffff",
    transparent: false,
    format: "png",
    quality: 0.92,
    baseMode: "join",
    uploadBase: null,
    overlays: [],
    selected: null
  };

  var $ = function (id) { return document.getElementById(id); };
  var AndroidBridge = window.AndroidJoiner || null;
  var canvas = $("canvas");
  var ctx = canvas.getContext("2d", { alpha: true });
  var stageEl = $("stage");
  var canvasWrap = $("canvas-wrap");
  var ovLayerEl = $("ov-layer");
  var emptyEl = $("overlay");
  var listEl = $("list");
  var emptyList = $("empty-list");
  var dimsEl = $("dims");
  var noticeEl = $("notice");
  var downloadBtn = $("download");
  var shareBtn = $("share");
  var copyBtn = $("copy");
  var clearBtn = $("clear");
  var qualityRow = $("quality-row");
  var busyEl = $("busy");
  var toastEl = $("toast");
  var dropzone = $("dropzone");
  var fileInput = $("file-input");
  var baseInput = $("base-input");
  var overlayInput = $("overlay-input");
  var basePick = $("base-pick");
  var overlayAdd = $("overlay-add");
  var ovListEl = $("ov-list");
  var ovEmptyEl = $("ov-empty");
  var selEmpty = $("sel-empty");
  var selControls = $("sel-controls");
  var selName = $("sel-name");
  var selOpacity = $("sel-opacity");
  var selOpacityOut = $("sel-opacity-out");
  var selRadius = $("sel-radius");
  var selRadiusOut = $("sel-radius-out");
  var selBorder = $("sel-border");
  var selBorderColor = $("sel-border-color");
  var selBorderWidth = $("sel-border-width");
  var selBorderWidthOut = $("sel-border-width-out");
  var selLock = $("sel-lock");
  var tabs = Array.prototype.slice.call(document.querySelectorAll("[role=\"tab\"]"));
  var selActBtns = Array.prototype.slice.call(document.querySelectorAll("[data-sel-act]"));
  var snapBtns = Array.prototype.slice.call(document.querySelectorAll("[data-snap]"));
  var baseBtns = Array.prototype.slice.call(document.querySelectorAll("[data-base]"));

  var uid = 0;
  var toastTimer = 0;
  var raf = 0;
  var pending = 0;
  var currentBase = null;
  var boxes = {};
  var drag = null;

  var HANDLE_LABELS = {
    nw: "top left",
    ne: "top right",
    sw: "bottom left",
    se: "bottom right"
  };

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove("show"); }, 2600);
  }

  function schedule() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(draw);
  }

  function imageFiles(fileList) {
    return Array.prototype.slice.call(fileList || []).filter(function (f) {
      return f && (f.type ? f.type.indexOf("image/") === 0 : /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(f.name || ""));
    });
  }

  /* ---------- Loading ---------- */

  function setBusy(delta) {
    pending = Math.max(0, pending + delta);
    busyEl.hidden = pending === 0;
  }

  function loadBitmap(file) {
    if (typeof createImageBitmap === "function") {
      return createImageBitmap(file, { imageOrientation: "from-image" }).then(function (bmp) {
        return { bitmap: bmp, w: bmp.width, h: bmp.height };
      }).catch(function () {
        return loadViaImage(file);
      });
    }
    return loadViaImage(file);
  }

  function loadViaImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        resolve({ bitmap: img, w: img.naturalWidth, h: img.naturalHeight });
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error("Could not decode " + (file.name || "image")));
      };
      img.src = url;
    });
  }

  /* ---------- Join images ---------- */

  function addFiles(fileList) {
    var files = imageFiles(fileList);
    if (!files.length) {
      toast("Pick image files (PNG, JPEG, WebP…)");
      return;
    }

    setBusy(files.length);

    var chain = Promise.resolve();
    files.forEach(function (file) {
      chain = chain.then(function () {
        return loadBitmap(file).then(function (res) {
          state.items.push({
            id: ++uid,
            name: file.name || "image",
            w: res.w,
            h: res.h,
            bitmap: res.bitmap,
            thumb: URL.createObjectURL(file)
          });
          renderList();
          schedule();
        }).catch(function (err) {
          console.warn(err);
          toast("Skipped " + (file.name || "an image") + " — can't read it.");
        }).then(function () {
          setBusy(-1);
        });
      });
    });
  }

  function renderList() {
    listEl.textContent = "";
    emptyList.hidden = state.items.length > 0;
    $("count").textContent = String(state.items.length);

    state.items.forEach(function (item, i) {
      var li = document.createElement("li");
      li.className = "item";

      var img = document.createElement("img");
      img.className = "thumb";
      img.src = item.thumb;
      img.alt = "";
      img.loading = "lazy";

      var info = document.createElement("div");
      info.className = "item-info";
      var name = document.createElement("span");
      name.className = "item-name";
      name.textContent = item.name;
      name.title = item.name;
      var meta = document.createElement("span");
      meta.className = "item-meta";
      meta.textContent = item.w + " × " + item.h;
      info.appendChild(name);
      info.appendChild(meta);

      var actions = document.createElement("div");
      actions.className = "item-actions";
      actions.appendChild(iconButton("up", "Move up", "↑", i === 0));
      actions.appendChild(iconButton("down", "Move down", "↓", i === state.items.length - 1));
      actions.appendChild(iconButton("remove", "Remove", "✕", false, true));

      li.appendChild(img);
      li.appendChild(info);
      li.appendChild(actions);
      li.dataset.id = String(item.id);
      listEl.appendChild(li);
    });

    clearBtn.disabled = state.items.length === 0 && state.overlays.length === 0 && !state.uploadBase;
    syncBaseUI();
    syncOutputButtons();
  }

  function iconButton(act, label, glyph, disabled, danger) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "icon-btn" + (danger ? " danger" : "");
    b.dataset.act = act;
    b.setAttribute("aria-label", label);
    b.title = label;
    b.textContent = glyph;
    b.disabled = !!disabled;
    return b;
  }

  listEl.addEventListener("click", function (e) {
    var btn = e.target.closest("button[data-act]");
    if (!btn) return;
    var li = btn.closest(".item");
    if (!li) return;
    var id = Number(li.dataset.id);
    var idx = state.items.findIndex(function (it) { return it.id === id; });
    if (idx < 0) return;

    var act = btn.dataset.act;
    if (act === "remove") {
      URL.revokeObjectURL(state.items[idx].thumb);
      state.items.splice(idx, 1);
    }
    if (act === "up" && idx > 0) {
      state.items.splice(idx - 1, 0, state.items.splice(idx, 1)[0]);
    }
    if (act === "down" && idx < state.items.length - 1) {
      state.items.splice(idx + 1, 0, state.items.splice(idx, 1)[0]);
    }
    renderList();
    schedule();
  });

  /* ---------- Base image (joined result or upload) ---------- */

  function getBase() {
    if (state.baseMode === "upload") {
      if (!state.uploadBase) return null;
      var fit = J.fitBase(state.uploadBase.w, state.uploadBase.h);
      return {
        kind: "upload",
        w: fit.w,
        h: fit.h,
        scale: fit.scale,
        bitmap: state.uploadBase.bitmap
      };
    }
    if (!state.items.length) return null;
    var layout = computeLayout(
      state.items.map(function (it) { return { w: it.w, h: it.h }; }),
      { direction: state.direction, scale: state.scale, gap: state.gap, padding: state.padding }
    );
    return {
      kind: "join",
      w: layout.width,
      h: layout.height,
      scale: layout.scale,
      layout: layout,
      pieces: layout.pieces
    };
  }

  function loadBaseFile(file) {
    if (!file) return;
    if (file.type && file.type.indexOf("image/") !== 0) {
      toast("Pick an image file.");
      return;
    }
    loadBitmap(file).then(function (res) {
      if (state.uploadBase) URL.revokeObjectURL(state.uploadBase.thumb);
      state.uploadBase = {
        id: ++uid,
        name: file.name || "base image",
        w: res.w,
        h: res.h,
        bitmap: res.bitmap,
        thumb: URL.createObjectURL(file)
      };
      state.baseMode = "upload";
      syncBaseUI();
      schedule();
      toast("Base image set");
    }).catch(function () {
      toast("Couldn't read that image.");
    });
  }

  function syncBaseUI() {
    baseBtns.forEach(function (b) {
      var on = b.dataset.base === state.baseMode;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });

    var status = "";
    if (state.baseMode === "join") {
      if (state.items.length) {
        var lay = computeLayout(
          state.items.map(function (it) { return { w: it.w, h: it.h }; }),
          { direction: state.direction, scale: state.scale, gap: state.gap, padding: state.padding }
        );
        status = "Joined result · " + lay.width + " × " + lay.height + " px";
      } else {
        status = "No join images yet — add some in Join, or upload a base image.";
      }
    } else {
      status = state.uploadBase
        ? state.uploadBase.name + " · " + state.uploadBase.w + " × " + state.uploadBase.h + " px"
        : "No base image yet — choose one below.";
    }
    $("base-status").textContent = status;
    $("join-base-note").hidden = state.baseMode !== "upload";
    overlayAdd.classList.toggle("is-disabled", !getBase());
    updateEmptyText();
  }

  /* ---------- Overlays ---------- */

  function getOverlay(id) {
    for (var i = 0; i < state.overlays.length; i++) {
      if (state.overlays[i].id === id) return state.overlays[i];
    }
    return null;
  }

  function getSelected() {
    return state.selected == null ? null : getOverlay(state.selected);
  }

  function addOverlayFiles(fileList) {
    if (!getBase()) {
      toast("Add a base first — upload one or add images in Join.");
      return;
    }
    var files = imageFiles(fileList);
    if (!files.length) {
      toast("Pick image files (PNG, JPEG, WebP…)");
      return;
    }

    var chain = Promise.resolve();
    files.forEach(function (file) {
      chain = chain.then(function () {
        return loadBitmap(file).then(function (res) {
          var base = getBase();
          if (!base) {
            toast("Add a base first — upload one or add images in Join.");
            return;
          }
          var aspect = J.overlayAspect(res.w, res.h, base.w, base.h);
          var rect = J.newOverlayRect(aspect, state.overlays.length);
          var ov = {
            id: ++uid,
            name: file.name || "image",
            nw: res.w,
            nh: res.h,
            bitmap: res.bitmap,
            thumb: URL.createObjectURL(file),
            x: rect.x,
            y: rect.y,
            w: rect.w,
            h: rect.h,
            opacity: 1,
            radius: 0,
            borderOn: false,
            borderWidth: 4,
            borderColor: "#ffffff",
            lockAspect: true
          };
          state.overlays.push(ov);
          state.selected = ov.id;
          clearBtn.disabled = false;
          renderOverlayList();
          renderOverlayLayer();
          syncSelectedPanel(true);
          schedule();
        }).catch(function (err) {
          console.warn(err);
          toast("Skipped " + (file.name || "an image") + " — can't read it.");
        });
      });
    });
  }

  function renderOverlayList() {
    ovListEl.textContent = "";
    $("ov-count").textContent = String(state.overlays.length);
    ovEmptyEl.hidden = state.overlays.length > 0;

    for (var i = state.overlays.length - 1; i >= 0; i--) {
      (function (i) {
        var o = state.overlays[i];
        var isSel = o.id === state.selected;
        var li = document.createElement("li");
        li.className = "item" + (isSel ? " selected" : "");
        li.dataset.id = String(o.id);

        var sel = document.createElement("button");
        sel.type = "button";
        sel.className = "item-select";
        sel.dataset.act = "select";
        sel.setAttribute("aria-pressed", isSel ? "true" : "false");
        sel.setAttribute("aria-label", "Select overlay " + o.name);

        var img = document.createElement("img");
        img.className = "thumb";
        img.src = o.thumb;
        img.alt = "";
        img.loading = "lazy";

        var info = document.createElement("div");
        info.className = "item-info";
        var name = document.createElement("span");
        name.className = "item-name";
        name.textContent = o.name;
        name.title = o.name;
        var meta = document.createElement("span");
        meta.className = "item-meta";
        meta.textContent = o.nw + " × " + o.nh;
        info.appendChild(name);
        info.appendChild(meta);

        sel.appendChild(img);
        sel.appendChild(info);

        var actions = document.createElement("div");
        actions.className = "item-actions";
        actions.appendChild(iconButton("forward", "Bring forward", "↑", i === state.overlays.length - 1));
        actions.appendChild(iconButton("back", "Send back", "↓", i === 0));
        actions.appendChild(iconButton("remove", "Delete overlay", "✕", false, true));

        li.appendChild(sel);
        li.appendChild(actions);
        ovListEl.appendChild(li);
      })(i);
    }
  }

  ovListEl.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-act]");
    if (!btn) return;
    var li = btn.closest(".item");
    if (!li) return;
    var id = Number(li.dataset.id);
    var idx = state.overlays.findIndex(function (o) { return o.id === id; });
    if (idx < 0) return;
    var act = btn.dataset.act;
    if (act === "select") { selectOverlay(id); return; }
    if (act === "remove") { removeOverlay(idx); return; }
    if (act === "forward") { moveLayer(idx, 1); return; }
    if (act === "back") { moveLayer(idx, -1); return; }
  });

  function renderOverlayLayer() {
    Object.keys(boxes).forEach(function (key) {
      var keep = state.overlays.some(function (o) { return String(o.id) === key; });
      if (!keep) {
        var old = boxes[key];
        if (old && old.parentNode) old.parentNode.removeChild(old);
        delete boxes[key];
      }
    });

    state.overlays.forEach(function (o) {
      var box = boxes[o.id];
      if (!box) {
        box = document.createElement("div");
        box.className = "ov-box";
        box.dataset.id = String(o.id);
        box.tabIndex = 0;
        box.setAttribute("role", "group");
        box.setAttribute("aria-label", "Overlay: " + o.name + ". Arrow keys move it, Delete removes it.");
        ["nw", "ne", "sw", "se"].forEach(function (h) {
          var b = document.createElement("button");
          b.type = "button";
          b.className = "handle " + h;
          b.dataset.handle = h;
          b.setAttribute("aria-label", "Resize from " + HANDLE_LABELS[h]);
          box.appendChild(b);
        });
        boxes[o.id] = box;
      }
      ovLayerEl.appendChild(box);
      positionBox(o);
    });

    syncBoxSelection();
  }

  function positionBox(o) {
    var box = boxes[o.id];
    if (!box) return;
    box.style.left = (o.x * 100) + "%";
    box.style.top = (o.y * 100) + "%";
    box.style.width = (o.w * 100) + "%";
    box.style.height = (o.h * 100) + "%";
  }

  function syncBoxSelection() {
    state.overlays.forEach(function (o) {
      var box = boxes[o.id];
      if (box) box.classList.toggle("selected", o.id === state.selected);
    });
  }

  function selectOverlay(id) {
    if (id != null && !getOverlay(id)) id = null;
    if (state.selected === id) { syncBoxSelection(); return; }
    state.selected = id;
    renderOverlayList();
    syncBoxSelection();
    syncSelectedPanel(true);
    if (id != null) {
      var box = boxes[id];
      if (box) {
        try { box.focus({ preventScroll: true }); } catch (err) { box.focus(); }
      }
    }
  }

  function moveLayer(index, dir) {
    var target = index + dir;
    if (index < 0 || target < 0 || target >= state.overlays.length) return;
    var tmp = state.overlays[index];
    state.overlays[index] = state.overlays[target];
    state.overlays[target] = tmp;
    renderOverlayList();
    renderOverlayLayer();
    syncSelectedPanel(true);
    schedule();
  }

  function removeOverlay(index) {
    var o = state.overlays[index];
    if (!o) return;
    URL.revokeObjectURL(o.thumb);
    state.overlays.splice(index, 1);
    if (state.selected === o.id) {
      var next = state.overlays[Math.min(index, state.overlays.length - 1)];
      state.selected = next ? next.id : null;
    }
    renderOverlayList();
    renderOverlayLayer();
    syncSelectedPanel(true);
    syncClearButton();
    schedule();
  }

  /* ---------- Selected overlay panel ---------- */

  function syncBorderInputs(o) {
    selBorderWidth.disabled = !o.borderOn;
    selBorderColor.disabled = !o.borderOn;
  }

  function syncSelectedPanel(resetValues) {
    var o = getSelected();
    selEmpty.hidden = !!o;
    selControls.hidden = !o;
    selName.textContent = o ? o.name : "";
    if (!o) return;

    if (resetValues) {
      selOpacity.value = Math.round(o.opacity * 100);
      selOpacityOut.textContent = selOpacity.value + "%";
      selRadius.value = Math.round(o.radius * 100);
      selRadiusOut.textContent = selRadius.value + "%";
      selBorder.checked = !!o.borderOn;
      selBorderWidth.value = o.borderWidth;
      selBorderWidthOut.textContent = o.borderWidth + " px";
      selBorderColor.value = o.borderColor;
      selLock.checked = !!o.lockAspect;
      syncBorderInputs(o);
    }

    var idx = state.overlays.indexOf(o);
    var n = state.overlays.length;
    selActBtns.forEach(function (btn) {
      var act = btn.dataset.selAct;
      btn.disabled = (act === "back" && idx <= 0) || (act === "forward" && idx >= n - 1);
    });
  }

  selOpacity.addEventListener("input", function () {
    var o = getSelected();
    if (!o) return;
    o.opacity = Number(selOpacity.value) / 100;
    selOpacityOut.textContent = selOpacity.value + "%";
    schedule();
  });

  selRadius.addEventListener("input", function () {
    var o = getSelected();
    if (!o) return;
    o.radius = Number(selRadius.value) / 100;
    selRadiusOut.textContent = selRadius.value + "%";
    schedule();
  });

  selBorder.addEventListener("change", function () {
    var o = getSelected();
    if (!o) return;
    o.borderOn = selBorder.checked;
    syncBorderInputs(o);
    schedule();
  });

  selBorderWidth.addEventListener("input", function () {
    var o = getSelected();
    if (!o) return;
    o.borderWidth = Number(selBorderWidth.value);
    selBorderWidthOut.textContent = selBorderWidth.value + " px";
    schedule();
  });

  selBorderColor.addEventListener("input", function () {
    var o = getSelected();
    if (!o) return;
    o.borderColor = selBorderColor.value;
    schedule();
  });

  selLock.addEventListener("change", function () {
    var o = getSelected();
    if (!o) return;
    o.lockAspect = selLock.checked;
    if (o.lockAspect && currentBase) {
      var r = J.fitOverlay(o, J.overlayAspect(o.nw, o.nh, currentBase.w, currentBase.h));
      o.x = r.x;
      o.y = r.y;
      o.w = r.w;
      o.h = r.h;
      positionBox(o);
    }
    schedule();
  });

  snapBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var o = getSelected();
      if (!o) return;
      var r = J.snapOverlay(o, btn.dataset.snap);
      o.x = r.x;
      o.y = r.y;
      o.w = r.w;
      o.h = r.h;
      positionBox(o);
      schedule();
    });
  });

  selActBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var o = getSelected();
      if (!o) return;
      var idx = state.overlays.indexOf(o);
      var act = btn.dataset.selAct;
      if (act === "back") moveLayer(idx, -1);
      else if (act === "forward") moveLayer(idx, 1);
      else if (act === "delete") removeOverlay(idx);
    });
  });

  /* ---------- Overlay pointer interaction ---------- */

  ovLayerEl.addEventListener("pointerdown", function (e) {
    var box = e.target.closest ? e.target.closest(".ov-box") : null;
    if (!box) {
      if (e.target === ovLayerEl && state.selected != null) selectOverlay(null);
      return;
    }
    if (e.pointerType === "mouse" && e.button !== 0) return;

    var id = Number(box.dataset.id);
    var o = getOverlay(id);
    if (!o || !currentBase) return;

    if (state.selected !== id) selectOverlay(id);

    var handleEl = e.target.closest(".handle");
    var cRect = canvas.getBoundingClientRect();
    if (cRect.width <= 0 || cRect.height <= 0) return;

    drag = {
      id: id,
      pointerId: e.pointerId,
      mode: handleEl ? "resize" : "move",
      handle: handleEl ? handleEl.dataset.handle : "se",
      startX: e.clientX,
      startY: e.clientY,
      startRect: { x: o.x, y: o.y, w: o.w, h: o.h },
      dispW: cRect.width,
      dispH: cRect.height,
      aspect: J.overlayAspect(o.nw, o.nh, currentBase.w, currentBase.h),
      target: handleEl || box
    };

    try { drag.target.setPointerCapture(e.pointerId); } catch (err) {}
    box.classList.add("dragging");
    e.preventDefault();
  });

  window.addEventListener("pointermove", function (e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    var o = currentBase ? getOverlay(drag.id) : null;
    if (!o) { endDrag(e); return; }

    var dx = (e.clientX - drag.startX) / drag.dispW;
    var dy = (e.clientY - drag.startY) / drag.dispH;
    var r = drag.mode === "move"
      ? J.moveOverlay(drag.startRect, dx, dy)
      : J.resizeOverlay(drag.startRect, drag.handle, dx, dy, drag.aspect, o.lockAspect);

    o.x = r.x;
    o.y = r.y;
    o.w = r.w;
    o.h = r.h;
    positionBox(o);
    schedule();
    e.preventDefault();
  });

  function endDrag(e) {
    if (!drag || (e && e.pointerId !== drag.pointerId)) return;
    var box = boxes[drag.id];
    if (box) box.classList.remove("dragging");
    try { drag.target.releasePointerCapture(drag.pointerId); } catch (err) {}
    drag = null;
  }

  window.addEventListener("pointerup", endDrag);
  window.addEventListener("pointercancel", endDrag);

  ovLayerEl.addEventListener("keydown", function (e) {
    var box = e.target.closest ? e.target.closest(".ov-box") : null;
    if (!box) return;
    var id = Number(box.dataset.id);
    var o = getOverlay(id);
    if (!o || !currentBase) return;

    var isHandle = !!(e.target.classList && e.target.classList.contains("handle"));

    if (e.key === "Enter" || e.key === " ") {
      if (!isHandle) {
        e.preventDefault();
        selectOverlay(id);
      }
      return;
    }

    if ((e.key === "Delete" || e.key === "Backspace") && !isHandle) {
      e.preventDefault();
      removeOverlay(state.overlays.indexOf(o));
      return;
    }

    if (e.key === "Escape" && !isHandle) {
      selectOverlay(null);
      box.blur();
      return;
    }

    var step = e.shiftKey ? 0.05 : 0.01;
    var dx = 0;
    var dy = 0;
    if (e.key === "ArrowLeft") dx = -step;
    else if (e.key === "ArrowRight") dx = step;
    else if (e.key === "ArrowUp") dy = -step;
    else if (e.key === "ArrowDown") dy = step;
    else return;

    e.preventDefault();
    if (state.selected !== id) selectOverlay(id);

    var cur = { x: o.x, y: o.y, w: o.w, h: o.h };
    var r;
    if (isHandle) {
      r = J.resizeOverlay(
        cur,
        e.target.dataset.handle,
        dx,
        dy,
        J.overlayAspect(o.nw, o.nh, currentBase.w, currentBase.h),
        o.lockAspect
      );
    } else {
      r = J.moveOverlay(cur, dx, dy);
    }
    o.x = r.x;
    o.y = r.y;
    o.w = r.w;
    o.h = r.h;
    positionBox(o);
    schedule();
  });

  /* ---------- Tabs ---------- */

  function updateEmptyText() {
    var p = emptyEl.querySelector("p");
    if (!p) return;
    p.textContent = state.tab === "add"
      ? "Choose a base image in the Add image tab to start placing overlays."
      : "Add two or more images to see the joined result.";
  }

  function setTab(name, focus) {
    if (name !== "join" && name !== "add") return;
    state.tab = name;
    tabs.forEach(function (t) {
      var on = t.dataset.tab === name;
      t.setAttribute("aria-selected", on ? "true" : "false");
      t.tabIndex = on ? 0 : -1;
      t.classList.toggle("active", on);
      if (on && focus) t.focus();
    });
    $("panel-join").hidden = name !== "join";
    $("panel-add").hidden = name !== "add";
    document.body.dataset.tab = name;
    updateEmptyText();
  }

  tabs.forEach(function (t, i) {
    t.addEventListener("click", function () { setTab(t.dataset.tab); });
    t.addEventListener("keydown", function (e) {
      var next = null;
      if (e.key === "ArrowRight") next = tabs[(i + 1) % tabs.length];
      else if (e.key === "ArrowLeft") next = tabs[(i - 1 + tabs.length) % tabs.length];
      else if (e.key === "Home") next = tabs[0];
      else if (e.key === "End") next = tabs[tabs.length - 1];
      if (next) {
        e.preventDefault();
        setTab(next.dataset.tab, true);
      }
    });
  });

  /* ---------- Drawing (base + overlays) ---------- */

  function roundedRect(c, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    c.beginPath();
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y);
    c.arcTo(x + w, y, x + w, y + r, r);
    c.lineTo(x + w, y + h - r);
    c.arcTo(x + w, y + h, x + w - r, y + h, r);
    c.lineTo(x + r, y + h);
    c.arcTo(x, y + h, x, y + h - r, r);
    c.lineTo(x, y + r);
    c.arcTo(x, y, x + r, y, r);
    c.closePath();
  }

  function paintOverlay(o) {
    var W = canvas.width;
    var H = canvas.height;
    var x = o.x * W;
    var y = o.y * H;
    var w = o.w * W;
    var h = o.h * H;
    if (w < 1 || h < 1) return;

    var rpx = o.radius * Math.min(w, h);

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, o.opacity));
    roundedRect(ctx, x, y, w, h, rpx);
    ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    try { ctx.drawImage(o.bitmap, x, y, w, h); } catch (err) { console.warn(err); }
    ctx.restore();

    if (o.borderOn && o.borderWidth > 0) {
      var bw = Math.min(o.borderWidth, Math.min(w, h) / 2);
      if (bw > 0.2) {
        ctx.save();
        ctx.strokeStyle = o.borderColor;
        ctx.lineWidth = bw;
        roundedRect(ctx, x + bw / 2, y + bw / 2, w - bw, h - bw, Math.max(0, rpx - bw / 2));
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  function draw() {
    var base = getBase();
    currentBase = base;

    if (!base || !base.w) {
      currentBase = null;
      canvas.width = 0;
      canvas.height = 0;
      canvas.hidden = true;
      canvasWrap.hidden = true;
      emptyEl.hidden = false;
      dimsEl.textContent = "No images yet";
      noticeEl.textContent = "";
      updateEmptyText();
      syncOutputButtons();
      return;
    }

    canvasWrap.hidden = false;
    canvas.hidden = false;
    canvas.width = base.w;
    canvas.height = base.h;
    canvasWrap.style.setProperty("--ar", base.w / base.h);
    emptyEl.hidden = true;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (base.kind === "join") {
      if (!state.transparent || state.format === "jpeg") {
        ctx.fillStyle = state.transparent ? "#ffffff" : state.background;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      base.pieces.forEach(function (p) {
        var item = state.items[p.index];
        try { ctx.drawImage(item.bitmap, p.x, p.y, p.w, p.h); } catch (err) { console.warn(err); }
      });
    } else {
      if (state.format === "jpeg") {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      try { ctx.drawImage(base.bitmap, 0, 0, base.w, base.h); } catch (err) { console.warn(err); }
    }

    state.overlays.forEach(function (o) {
      if (o.lockAspect) {
        var r = J.fitOverlay(o, J.overlayAspect(o.nw, o.nh, base.w, base.h));
        o.x = r.x;
        o.y = r.y;
        o.w = r.w;
        o.h = r.h;
      }
      positionBox(o);
      paintOverlay(o);
    });

    dimsEl.textContent = base.w + " × " + base.h + " px · " +
      (base.kind === "upload" ? "uploaded base" : "joined result");

    if (base.scale < 1) {
      noticeEl.textContent = "Scaled down to " + (Math.round(base.scale * 1000) / 10) +
        "% to stay within canvas limits.";
    } else {
      noticeEl.textContent = "";
    }

    syncOutputButtons();
  }

  /* ---------- Output ---------- */

  function mime() {
    return state.format === "jpeg" ? "image/jpeg" : "image/png";
  }

  function ext() {
    return state.format === "jpeg" ? "jpg" : "png";
  }

  function filename() {
    var d = new Date();
    var p = function (n) { return String(n).padStart(2, "0"); };
    var stamp = d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + "-" + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
    var prefix = state.baseMode === "upload" ? "image" : "joined-" + state.direction;
    return prefix + "-" + stamp + "." + ext();
  }

  function hasOutput() {
    return !!currentBase && canvas.width > 0;
  }

  function syncOutputButtons() {
    var ok = hasOutput();
    downloadBtn.disabled = !ok;
    copyBtn.disabled = !ok || !supportsCopy();
    shareBtn.disabled = !ok || !supportsShare();
  }

  function toBlob() {
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (blob) resolve(blob);
        else reject(new Error("Export failed"));
      }, mime(), state.quality);
    });
  }

  function toBase64(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () {
        var s = String(reader.result || "");
        resolve(s.slice(s.indexOf(",") + 1));
      };
      reader.onerror = function () { reject(reader.error || new Error("Read failed")); };
      reader.readAsDataURL(blob);
    });
  }

  function download() {
    if (!hasOutput()) return;
    toBlob().then(function (blob) {
      if (AndroidBridge && AndroidBridge.saveImage) {
        return toBase64(blob).then(function (b64) {
          var where = null;
          try { where = AndroidBridge.saveImage(b64, blob.type || mime(), filename()); } catch (err) { where = null; }
          toast(where ? "Saved to " + where : "Couldn't save the image.");
        });
      }
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = filename();
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
      toast("Saved " + filename());
    }).catch(function () {
      toast("Couldn't create the image.");
    });
  }

  function supportsShare() {
    return !!(AndroidBridge && AndroidBridge.shareImage) || (!!navigator.canShare && !!window.File);
  }

  function share() {
    if (!hasOutput()) return;
    toBlob().then(function (blob) {
      if (AndroidBridge && AndroidBridge.shareImage) {
        return toBase64(blob).then(function (b64) {
          var ok = false;
          try { ok = AndroidBridge.shareImage(b64, blob.type || mime(), filename()); } catch (err) { ok = false; }
          if (!ok) toast("Sharing isn't available — use Save image.");
        });
      }
      var file = new File([blob], filename(), { type: blob.type });
      if (!navigator.canShare || !navigator.canShare({ files: [file] })) {
        toast("Sharing isn't available — use Save image.");
        return;
      }
      navigator.share({ files: [file], title: "Image" }).catch(function () {});
    }).catch(function () {
      toast("Couldn't create the image.");
    });
  }

  function supportsCopy() {
    return !!(AndroidBridge && AndroidBridge.copyImage) || !!(navigator.clipboard && window.ClipboardItem);
  }

  function copy() {
    if (!hasOutput()) return;
    toBlob().then(function (blob) {
      if (AndroidBridge && AndroidBridge.copyImage) {
        return toBase64(blob).then(function (b64) {
          var ok = false;
          try { ok = AndroidBridge.copyImage(b64, blob.type || mime(), filename()); } catch (err) { ok = false; }
          toast(ok ? "Copied to clipboard" : "Copy isn't available — use Save image.");
        });
      }
      var data = {};
      data[blob.type] = blob;
      return navigator.clipboard.write([new ClipboardItem(data)]).then(function () {
        toast("Copied to clipboard");
      }, function () {
        toast("Copy isn't available — use Save image.");
      });
    }).catch(function () {
      toast("Copy isn't available — use Save image.");
    });
  }

  /* ---------- Controls ---------- */

  fileInput.addEventListener("change", function (e) {
    addFiles(e.target.files);
    e.target.value = "";
  });

  baseInput.addEventListener("change", function (e) {
    loadBaseFile(e.target.files && e.target.files[0]);
    e.target.value = "";
  });

  overlayInput.addEventListener("change", function (e) {
    addOverlayFiles(e.target.files);
    e.target.value = "";
  });

  dropzone.addEventListener("keydown", function (e) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      fileInput.click();
    }
  });

  [[basePick, baseInput], [overlayAdd, overlayInput]].forEach(function (pair) {
    pair[0].addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        pair[1].click();
      }
    });
  });

  ["dragenter", "dragover"].forEach(function (ev) {
    dropzone.addEventListener(ev, function (e) {
      e.preventDefault();
      dropzone.classList.add("over");
    });
  });

  ["dragleave", "dragend"].forEach(function (ev) {
    dropzone.addEventListener(ev, function (e) {
      if (!dropzone.contains(e.relatedTarget)) dropzone.classList.remove("over");
    });
  });

  dropzone.addEventListener("drop", function (e) {
    e.preventDefault();
    dropzone.classList.remove("over");
    if (e.dataTransfer && e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
  });

  function dropTarget(el, cls) {
    ["dragenter", "dragover"].forEach(function (ev) {
      el.addEventListener(ev, function (e) {
        if (state.tab !== "add") return;
        e.preventDefault();
        el.classList.add(cls);
      });
    });
    el.addEventListener("dragleave", function (e) {
      if (!el.contains(e.relatedTarget)) el.classList.remove(cls);
    });
    el.addEventListener("drop", function (e) {
      el.classList.remove(cls);
      if (state.tab !== "add") return;
      e.preventDefault();
      if (e.dataTransfer && e.dataTransfer.files.length) addOverlayFiles(e.dataTransfer.files);
    });
  }
  dropTarget(stageEl, "drop-over");
  dropTarget(overlayAdd, "over");

  document.addEventListener("paste", function (e) {
    if (!e.clipboardData) return;
    var files = Array.prototype.slice.call(e.clipboardData.files || []);
    if (!files.length) return;
    if (state.tab === "add") addOverlayFiles(files);
    else addFiles(files);
  });

  document.querySelectorAll("[data-direction]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      state.direction = btn.dataset.direction;
      document.querySelectorAll("[data-direction]").forEach(function (b) {
        var on = b === btn;
        b.classList.toggle("active", on);
        b.setAttribute("aria-pressed", on ? "true" : "false");
      });
      syncBaseUI();
      schedule();
    });
  });

  document.querySelectorAll("[data-scale]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      state.scale = btn.dataset.scale;
      document.querySelectorAll("[data-scale]").forEach(function (b) {
        var on = b === btn;
        b.classList.toggle("active", on);
        b.setAttribute("aria-pressed", on ? "true" : "false");
      });
      syncBaseUI();
      schedule();
    });
  });

  baseBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var mode = btn.dataset.base;
      if (mode === "upload" && !state.uploadBase) {
        state.baseMode = "upload";
        syncBaseUI();
        schedule();
        baseInput.click();
        return;
      }
      if (state.baseMode !== mode) {
        state.baseMode = mode;
        syncBaseUI();
        schedule();
      }
    });
  });

  $("use-join-base").addEventListener("click", function () {
    if (state.baseMode === "join") return;
    state.baseMode = "join";
    syncBaseUI();
    schedule();
  });

  function bindRange(id, outId, key) {
    var input = $(id);
    var out = $(outId);
    input.addEventListener("input", function () {
      state[key] = Number(input.value);
      out.textContent = input.value + " px";
      syncBaseUI();
      schedule();
    });
  }
  bindRange("gap", "gap-out", "gap");
  bindRange("pad", "pad-out", "padding");

  $("bg").addEventListener("input", function (e) {
    state.background = e.target.value;
    schedule();
  });

  $("transparent").addEventListener("change", function (e) {
    state.transparent = e.target.checked;
    $("bg").disabled = state.transparent;
    schedule();
  });

  $("format").addEventListener("change", function (e) {
    state.format = e.target.value;
    qualityRow.hidden = state.format !== "jpeg";
    schedule();
  });

  $("quality").addEventListener("input", function (e) {
    state.quality = Number(e.target.value) / 100;
    $("quality-out").textContent = e.target.value + "%";
    schedule();
  });

  downloadBtn.addEventListener("click", download);
  shareBtn.addEventListener("click", share);
  copyBtn.addEventListener("click", copy);

  function syncClearButton() {
    clearBtn.disabled = state.items.length === 0 && state.overlays.length === 0 && !state.uploadBase;
  }

  clearBtn.addEventListener("click", function () {
    state.items.forEach(function (it) { URL.revokeObjectURL(it.thumb); });
    state.overlays.forEach(function (o) { URL.revokeObjectURL(o.thumb); });
    if (state.uploadBase) URL.revokeObjectURL(state.uploadBase.thumb);
    state.items = [];
    state.overlays = [];
    state.uploadBase = null;
    state.selected = null;
    state.baseMode = "join";
    renderList();
    renderOverlayList();
    renderOverlayLayer();
    syncSelectedPanel(true);
    syncBaseUI();
    syncClearButton();
    schedule();
    toast("Cleared");
  });

  /* ---------- Init ---------- */

  window.addEventListener("error", function (e) {
    console.error(e.error || e.message);
    toast("Something went wrong — try reloading.");
  });

  renderList();
  renderOverlayList();
  renderOverlayLayer();
  syncSelectedPanel(true);
  syncBaseUI();
  syncClearButton();
  setTab("join");
  draw();
})();
