/* RotatingText (React Bits, JS-CSS variant), ported to plain JavaScript.
   Source dependency "motion" is replaced by the browser's Web Animations API.
   Configuration: slide, direction up, purple highlight, staggered from the last letter. */
(function () {
  // Every [data-rotate] element rotates on its own
  Array.prototype.forEach.call(document.querySelectorAll("[data-rotate]"), mount);

  function mount(host) {
  if (!host) return;

  var texts = JSON.parse(host.getAttribute("data-rotate") || "[]");
  if (!texts.length) return;

  var CONFIG = {
    effect: "slide",
    direction: "up",
    highlight: host.getAttribute("data-highlight") === "true",
    highlightColor: host.getAttribute("data-highlight-color") || "#a855f7",
    staggerFrom: "last",
    staggerDuration: Number(host.getAttribute("data-stagger")) || 0.025,
    splitLevelClassName: "rt-split",
    rotationInterval: Number(host.getAttribute("data-interval")) || 2000
  };

  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var index = 0;
  var busy = false;

  // Readable text colour for a highlight colour (same rule as the component)
  function readableText(hex) {
    var m = /^#([0-9a-f]{6})$/i.exec(hex || "");
    if (!m) return "";
    var rgb = [0, 2, 4].map(function (i) { return parseInt(m[1].slice(i, i + 2), 16) / 255; });
    var lin = rgb.map(function (c) { return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
    var L = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
    return L > 0.3 ? "#0b0b0c" : "#ffffff";
  }

  // Build the letters of one text, grouped into words (as the component does)
  function buildLine(text) {
    var line = document.createElement("span");
    line.className = "text-rotate text-rotate-lines-row";
    var words = text.split(" ");
    var total = 0;
    words.forEach(function (w) { total += Array.from(w).length; });
    var chars = [];
    var charIndex = 0;
    words.forEach(function (word, wi) {
      var group = document.createElement("span");
      group.className = "text-rotate-word " + CONFIG.splitLevelClassName;
      Array.from(word).forEach(function (ch) {
        var span = document.createElement("span");
        span.className = "text-rotate-element";
        span.textContent = ch;
        span.dataset.delay = String(delayFor(charIndex, total));
        group.appendChild(span);
        chars.push(span);
        charIndex++;
      });
      line.appendChild(group);
      if (wi !== words.length - 1) {
        var space = document.createElement("span");
        space.className = "text-rotate-space";
        space.textContent = " ";
        line.appendChild(space);
      }
    });
    return { line: line, chars: chars };
  }

  // Stagger order: "last" starts from the final letter
  function delayFor(i, total) {
    if (CONFIG.staggerFrom === "last") return (total - 1 - i) * CONFIG.staggerDuration;
    return i * CONFIG.staggerDuration;
  }

  // Build the component's structure
  host.textContent = "";
  host.setAttribute("aria-label", texts[0]);
  var root = document.createElement("span");
  root.className = "text-rotate" + (CONFIG.highlight ? " text-rotate-highlight" : "");
  root.setAttribute("aria-hidden", "true");
  var content = document.createElement("span");
  content.className = CONFIG.highlight ? "text-rotate-highlight-content" : "text-rotate-current";
  root.appendChild(content);
  host.appendChild(root);

  if (CONFIG.highlight) {
    root.style.backgroundColor = CONFIG.highlightColor;
    root.style.color = readableText(CONFIG.highlightColor);
  }

  var first = buildLine(texts[0]);
  content.appendChild(first.line);
  if (CONFIG.highlight) {
    root.style.width = content.offsetWidth + 1 + "px";
    root.style.transition = "width 0.45s cubic-bezier(0.2, 0.7, 0.2, 1)";
  }
  if (reduce || texts.length < 2) return;

  function enter(chars) {
    chars.forEach(function (c) {
      c.animate(
        [{ transform: "translateY(100%)", opacity: 0 }, { transform: "translateY(0)", opacity: 1 }],
        { duration: 650, delay: Number(c.dataset.delay) * 1000, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)", fill: "backwards" }
      );
    });
  }

  // Returns how long the exit takes, so the next text waits for it (animatePresenceMode "wait")
  function exit(chars) {
    var longest = 0;
    chars.forEach(function (c) {
      var delay = Number(c.dataset.delay) * 1000;
      longest = Math.max(longest, delay + 400);
      c.animate(
        [{ transform: "translateY(0)", opacity: 1 }, { transform: "translateY(-120%)", opacity: 0 }],
        { duration: 400, delay: delay, easing: "cubic-bezier(0.5, 0, 0.75, 0)", fill: "forwards" }
      );
    });
    return longest;
  }

  function swap(nextText) {
    if (busy) return;
    busy = true;
    var old = content.querySelector(".text-rotate-lines-row");
    var outTime = 0;
    if (old) {
      var oldChars = old.querySelectorAll(".text-rotate-element");
      outTime = exit(Array.prototype.slice.call(oldChars));
    }
    setTimeout(function () {
      if (old) old.remove();
      var next = buildLine(nextText);
      content.appendChild(next.line);
      enter(next.chars);
      if (CONFIG.highlight) root.style.width = content.offsetWidth + 1 + "px";
      host.setAttribute("aria-label", nextText);
      busy = false;
    }, outTime + 40);
  }

  setInterval(function () {
    if (document.hidden || busy) return;
    index = (index + 1) % texts.length;
    swap(texts[index]);
  }, CONFIG.rotationInterval);
  }
})();
