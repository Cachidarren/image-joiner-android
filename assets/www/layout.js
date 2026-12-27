(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.JoinerLayout = factory();
})(typeof self !== "undefined" ? self : this, function () {
  var MAX_SIDE = 16384;
  var MAX_PIXELS = 80e6;

  function computeLayout(items, opts) {
    opts = opts || {};
    var horizontal = (opts.direction || "horizontal") === "horizontal";
    var gap = Math.max(0, Math.round(Number(opts.gap) || 0));
    var pad = Math.max(0, Math.round(Number(opts.padding) || 0));
    var fit = opts.scale !== "original";
    var n = items.length;

    if (!n) return { width: 0, height: 0, scale: 1, pieces: [] };

    var sizes = items.map(function (it) {
      return { w: Math.max(1, it.w), h: Math.max(1, it.h) };
    });

    if (fit) {
      if (horizontal) {
        var H = Math.max.apply(null, sizes.map(function (s) { return s.h; }));
        sizes = sizes.map(function (s) {
          return { w: Math.max(1, Math.round((s.w * H) / s.h)), h: H };
        });
      } else {
        var W = Math.max.apply(null, sizes.map(function (s) { return s.w; }));
        sizes = sizes.map(function (s) {
          return { w: W, h: Math.max(1, Math.round((s.h * W) / s.w)) };
        });
      }
    }

    var along = sizes.reduce(function (a, s) {
      return a + (horizontal ? s.w : s.h);
    }, 0) + gap * (n - 1);
    var cross = Math.max.apply(null, sizes.map(function (s) {
      return horizontal ? s.h : s.w;
    }));

    var rawW = horizontal ? along + pad * 2 : cross + pad * 2;
    var rawH = horizontal ? cross + pad * 2 : along + pad * 2;

    var k = 1;
    if (rawW > MAX_SIDE) k = Math.min(k, MAX_SIDE / rawW);
    if (rawH > MAX_SIDE) k = Math.min(k, MAX_SIDE / rawH);
    var px = rawW * rawH;
    if (px > MAX_PIXELS) k = Math.min(k, Math.sqrt(MAX_PIXELS / px));

    var g = Math.round(gap * k);
    var p = Math.round(pad * k);
    var scaled = sizes.map(function (s) {
      return { w: Math.max(1, Math.round(s.w * k)), h: Math.max(1, Math.round(s.h * k)) };
    });

    var totalAlong = scaled.reduce(function (a, s) {
      return a + (horizontal ? s.w : s.h);
    }, 0) + g * (n - 1);
    var totalCross = Math.max.apply(null, scaled.map(function (s) {
      return horizontal ? s.h : s.w;
    }));

    var width = horizontal ? totalAlong + p * 2 : totalCross + p * 2;
    var height = horizontal ? totalCross + p * 2 : totalAlong + p * 2;

    var pieces = [];
    var cursor = p;
    for (var i = 0; i < n; i++) {
      var s = scaled[i];
      var x = horizontal ? cursor : Math.round((width - s.w) / 2);
      var y = horizontal ? Math.round((height - s.h) / 2) : cursor;
      pieces.push({ index: i, x: x, y: y, w: s.w, h: s.h });
      cursor += (horizontal ? s.w : s.h) + g;
    }

    return { width: width, height: height, scale: k, pieces: pieces, fitted: fit };
  }

  /* ---------- Overlay geometry (all rects are fractions of the base: 0..1) ---------- */

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function fitBase(w, h) {
    w = Math.max(1, w);
    h = Math.max(1, h);
    var k = 1;
    if (w > MAX_SIDE) k = Math.min(k, MAX_SIDE / w);
    if (h > MAX_SIDE) k = Math.min(k, MAX_SIDE / h);
    if (w * h * k * k > MAX_PIXELS) k = Math.min(k, Math.sqrt(MAX_PIXELS / (w * h)));
    var round = k < 1 ? Math.floor : Math.round;
    return {
      w: Math.max(1, Math.min(MAX_SIDE, round(w * k))),
      h: Math.max(1, Math.min(MAX_SIDE, round(h * k))),
      scale: k
    };
  }

  // Relative width/height ratio (w / h in base fractions) that keeps the image's pixel aspect.
  function overlayAspect(nw, nh, baseW, baseH) {
    if (!nw || !nh || !baseW || !baseH) return 1;
    return (nw * baseH) / (nh * baseW);
  }

  function moveOverlay(rect, dx, dy) {
    var w = clamp(rect.w, 0, 1);
    var h = clamp(rect.h, 0, 1);
    return {
      x: clamp(rect.x + dx, 0, Math.max(0, 1 - w)),
      y: clamp(rect.y + dy, 0, Math.max(0, 1 - h)),
      w: w,
      h: h
    };
  }

  function snapOverlay(rect, where) {
    var w = clamp(rect.w, 0, 1);
    var h = clamp(rect.h, 0, 1);
    var x = 0;
    var y = 0;
    if (where === "center") {
      x = (1 - w) / 2;
      y = (1 - h) / 2;
    } else {
      if (where === "tr" || where === "br") x = 1 - w;
      if (where === "bl" || where === "br") y = 1 - h;
    }
    return { x: x, y: y, w: w, h: h };
  }

  // Force the pixel aspect ratio, shrinking if needed, and keep the rect inside the base.
  function fitOverlay(rect, aspect) {
    var a = aspect > 0 ? aspect : 1;
    var w = clamp(rect.w, 0.001, 1);
    var h = w / a;
    if (h > 1) { h = 1; w = a; }
    if (w > 1) { w = 1; h = 1 / a; }
    return {
      x: clamp(rect.x, 0, Math.max(0, 1 - w)),
      y: clamp(rect.y, 0, Math.max(0, 1 - h)),
      w: w,
      h: h
    };
  }

  function newOverlayRect(aspect, index) {
    var a = aspect > 0 ? aspect : 1;
    var w = 0.32;
    var h = w / a;
    if (h > 0.7) { h = 0.7; w = h * a; }
    if (w > 0.6) { w = 0.6; h = w / a; }
    var step = Math.abs(Math.round(Number(index) || 0)) % 6;
    var off = step === 0 ? 0 : (step % 2 ? 1 : -1) * Math.ceil(step / 2) * 0.045;
    return {
      x: clamp((1 - w) / 2 + off, 0, 1 - w),
      y: clamp((1 - h) / 2 + off, 0, 1 - h),
      w: w,
      h: h
    };
  }

  // handle: "nw" | "ne" | "sw" | "se"; dx/dy: pointer delta in base fractions.
  function resizeOverlay(start, handle, dx, dy, aspect, locked, minSize) {
    var min = minSize || 0.02;
    var a = aspect > 0 ? aspect : 1;
    var hName = String(handle || "se").toLowerCase();
    var west = hName.indexOf("w") >= 0;
    var north = hName.indexOf("n") >= 0;

    var anchorX = west ? start.x + start.w : start.x;
    var anchorY = north ? start.y + start.h : start.y;
    var maxW = Math.max(0, west ? anchorX : 1 - anchorX);
    var maxH = Math.max(0, north ? anchorY : 1 - anchorY);

    var sx = (west ? -1 : 1) * dx;
    var sy = (north ? -1 : 1) * dy;

    var w;
    var h;
    if (locked) {
      var rw = sx / Math.max(start.w, 1e-4);
      var rh = sy / Math.max(start.h, 1e-4);
      if (Math.abs(rw) >= Math.abs(rh)) {
        w = start.w * (1 + rw);
        h = w / a;
      } else {
        h = start.h * (1 + rh);
        w = h * a;
      }
      w = clamp(w, min, Math.max(min, maxW));
      h = w / a;
      if (h > maxH) { h = maxH; w = h * a; }
      if (h < Math.min(min, maxH)) {
        h = Math.min(min, maxH);
        w = h * a;
        if (w > maxW) { w = maxW; h = w / a; }
      }
    } else {
      w = clamp(start.w + sx, min, Math.max(min, maxW));
      h = clamp(start.h + sy, min, Math.max(min, maxH));
    }

    w = Math.max(0.0005, w);
    h = Math.max(0.0005, h);

    return {
      x: west ? anchorX - w : anchorX,
      y: north ? anchorY - h : anchorY,
      w: w,
      h: h
    };
  }

  return {
    computeLayout: computeLayout,
    MAX_SIDE: MAX_SIDE,
    MAX_PIXELS: MAX_PIXELS,
    fitBase: fitBase,
    overlayAspect: overlayAspect,
    moveOverlay: moveOverlay,
    snapOverlay: snapOverlay,
    fitOverlay: fitOverlay,
    newOverlayRect: newOverlayRect,
    resizeOverlay: resizeOverlay
  };
});
