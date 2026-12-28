// The pets of the questions page. One keeps each group company: it looks up when a question is
// opened, acts out some of them, and can be petted.

import { FRAMES } from "./cast.js";
import { draw, dress, FPS, who } from "./draw.js";

const pets = [...document.querySelectorAll(".faq .pet")].map((el, i) => {
  const pet = { el, group: el.closest(".ask"), act: el.dataset.move, from: i * -0.7, once: null };
  el.hidden = false;
  el.setAttribute("aria-label", `Pet ${who(el.dataset.who).name}`);
  el.addEventListener("click", () => react(pet, "petted"));
  for (const summary of pet.group.querySelectorAll("summary")) summary.addEventListener("click", () => { if (!summary.parentElement.open) react(pet, "notice"); });
  return pet;
});
let now = 0;
function react(pet, move) { pet.once = { move, from: now }; }

// Pictures load, and move, only when they are near.
const seen = new Set();
const near = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) {
    seen[isIntersecting ? "add" : "delete"](target);
    if (isIntersecting && !target.moves) dress(target, target.dataset.who);
  }
}, { rootMargin: "300px" });
pets.forEach((pet) => near.observe(pet.el));

requestAnimationFrame(function tick(ms) {
  now = ms / 1000;
  for (const pet of pets) {
    if (!seen.has(pet.el)) continue;
    if (pet.once && now - pet.once.from > FRAMES / FPS[pet.once.move]) pet.once = null;
    const act = pet.group.querySelector("details[open][data-act]")?.dataset.act ?? pet.el.dataset.move;
    if (act !== pet.act) { pet.act = act; pet.from = now; }
    draw(pet.el, pet.once?.move ?? act, now - (pet.once?.from ?? pet.from));
  }
  requestAnimationFrame(tick);
});
