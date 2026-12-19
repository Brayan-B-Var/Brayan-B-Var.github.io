/* RotatingText (React Bits style), ported to plain JavaScript.
   The hero line rolls to the next text letter by letter, with a staggered slide.
   Reduced-motion visitors see the first text only. */
(function () {
  var el = document.querySelector("[data-rotate]");
  if (!el) return;
  var texts = JSON.parse(el.getAttribute("data-rotate") || "[]");
  if (!texts.length) return;

  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var interval = Number(el.getAttribute("data-interval")) || 2400;
  var stagger = 0.022;                      // seconds between letters
  var index = 0;

  el.setAttribute("aria-label", texts[0]);
  el.textContent = "";
  var box = document.createElement("span");
  box.className = "rt-box";
  box.setAttribute("aria-hidden", "true");
  el.appendChild(box);

  function letters(text) {
    var row = document.createElement("span");
    row.className = "rt-row";
    text.split("").forEach(function (ch) {
      var span = document.createElement("span");
      span.className = "rt-char";
      span.textContent = ch === " " ? "\u00a0" : ch;
      row.appendChild(span);
    });
    return row;
  }

  box.appendChild(letters(texts[0]));
  if (reduce || texts.length < 2) return;

  function swap(nextText) {
    var old = box.querySelector(".rt-row");
    if (old) {
      old.classList.add("rt-out");
      Array.prototype.forEach.call(old.children, function (c, i) {
        c.animate(
          [{ transform: "translateY(0)", opacity: 1 }, { transform: "translateY(-115%)", opacity: 0 }],
          { duration: 380, delay: i * stagger * 1000, easing: "cubic-bezier(.5,0,.75,0)", fill: "forwards" }
        );
      });
      setTimeout(function () { old.remove(); }, 380 + old.children.length * stagger * 1000 + 40);
    }
    var incoming = letters(nextText);
    box.appendChild(incoming);
    Array.prototype.forEach.call(incoming.children, function (c, i) {
      c.animate(
        [{ transform: "translateY(115%)", opacity: 0 }, { transform: "translateY(0)", opacity: 1 }],
        { duration: 620, delay: i * stagger * 1000, easing: "cubic-bezier(.2,.7,.2,1)", fill: "backwards" }
      );
    });
    el.setAttribute("aria-label", nextText);
  }

  setInterval(function () {
    if (document.hidden) return;
    index = (index + 1) % texts.length;
    swap(texts[index]);
  }, interval);
})();
