const words = ["Creative Strategist.", "Video Editor.", "Graphic Designer", "AI Ad Specialist."];
const typed = document.getElementById("typed");
const motion = matchMedia('(prefers-reduced-motion: reduce)');
let timer;
let wordIndex = 0;
let charIndex = 0;

function type() {
    if (charIndex === 0) {
        const article = words[wordIndex].trim().startsWith("AI") ? "an" : "a";
        typed.previousSibling.textContent = `I'm ${article} `;
    }
    if (charIndex < words[wordIndex].length) {
        typed.textContent += words[wordIndex][charIndex];
        charIndex++;
        timer = setTimeout(type, 100);
    } else {
        timer = setTimeout(erase, 1500);
    }
}

function erase() {
    if (charIndex > 0) {
        typed.textContent = words[wordIndex].substring(0, charIndex - 1);
        charIndex--;
        timer = setTimeout(erase, 50);
    } else {
        wordIndex = (wordIndex + 1) % words.length;
        timer = setTimeout(type, 500);
    }
}

function syncTitle() {
    clearTimeout(timer);
    wordIndex = 0;
    charIndex = 0;
    typed.previousSibling.textContent = "I'm a ";
    typed.textContent = motion.matches ? words[0] : "";
    if (!motion.matches) type();
}

document.addEventListener("DOMContentLoaded", () => {
    motion.addEventListener("change", syncTitle);
    syncTitle();
}, { once: true });