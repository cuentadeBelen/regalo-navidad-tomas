"use strict";
/* ============================================================
NAVIDAD DE TOMÁS
SCRIPT PRINCIPAL
Compatible con el index.html proporcionado.
============================================================ */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
/* ============================================================
1. CONFIGURACIÓN Y RECURSOS
============================================================ */
const CONFIG = {
initialMoney: 20000,
maxNeed: 120,
// La pérdida total sigue siendo 15 puntos por minuto, pero se reparte
  // en pequeños pasos cada segundo para que las barras bajen suavemente.
  needDecrease: 0.25,
  needInterval: 1000,
xpPerLevel: 100,
petXP: 5,
bathDuration: 5000,
litterDuration: 4000,
sleepDuration: 90000,
messageInterval: 15 * 60 * 1000,
saveInterval: 30000,
saveKey: "navidadDeTomasSave_v2",
prices: {
normalFood: 200,
goldenFood: 500,
premiumBowl: 1000,
sharkCostume: 500,
beeCostume: 500,
sunglasses: 300,
nameCollar: 300
}
};
const ASSETS = {
egg: "assets/huevo/normal_chicken_egg_openable.glb",
cat: "assets/Nacido/gato_siames_lowpoly_rig.glb",
purr: "assets/sonidosGato/ronroneo.mp3",
meow: "assets/sonidosGato/maullo.mp3",
meowInsistent: "assets/sonidosGato/maullo-insistente.mp3",
springWalk: "assets/escenario-paseos/paseo-primavera.jpg"
};
const $ = (selector, parent = document) =>
parent.querySelector(selector);
const $$ = (selector, parent = document) =>
[...parent.querySelectorAll(selector)];
const getElement = id => document.getElementById(id);
function setText(id, value) {
const element = getElement(id);
if (element) element.textContent = value;
}
function setVisible(element, visible) {
if (!element) return;
element.classList.toggle("hidden", !visible);
if (element.hasAttribute("aria-hidden")) {
element.setAttribute("aria-hidden", String(!visible));
}
}
function clamp(value, min = 0, max = CONFIG.maxNeed) {
return Math.max(min, Math.min(max, value));
}
function formatMoney(value) {
return "$" + Math.floor(value).toLocaleString("es-UY");
}
function randomItem(array) {
return array[Math.floor(Math.random() * array.length)];
}
function announce(message) {
const element = getElement("live-announcer");
if (!element) return;
element.textContent = "";
setTimeout(() => {
element.textContent = message;
}, 30);
}
/* ============================================================
2. ESTADO
============================================================ */
function createInitialState() {
return {
playerName: "",
catName: "",
contactName: "Belen",
money: CONFIG.initialMoney,
hunger: CONFIG.maxNeed,
hygiene: CONFIG.maxNeed,
sleep: CONFIG.maxNeed,
level: 1,
xp: 0,
gameDay: 1,
catAgeDays: 0,
normalFood: 0,
goldenFood: 0,
clothes: [],
accessories: [],
bowls: 1,
premiumBowl: false,
premiumBowlUses: 0,
equippedClothes: null,
equippedAccessories: null,
scene: "home",
eggClicks: 0,
letterRead: false,
giftOpened: false,
phoneTutorialCompleted: false,
tutorialCompleted: false,
started: false,
dead: false,
storyStage: "intro",
lastNeedTick: Date.now(),
lastMessageTime: Date.now(),
lastFoodReward: Date.now(),
lastSaved: Date.now(),
unreadMessages: false,
notifications: [],
messages: [],
gameTimePlayed: 0
};
}
let state = createInitialState();
let currentScene = "home";
let currentPhonePage = "home";
let currentShopCategory = "food";
let currentWardrobeCategory = "clothes";
let phoneTutorialIndex = 0;
let gameTutorialIndex = 0;
let gameIntervals = [];
let currentAction = null;
let giftAnimationRunning = false;
let eggHatching = false;
let walkArea = "garden";
// Conserva la ubicación original del escenario 3D del gato.
let catStageHomeParent = null;
let catStageHomeNextSibling = null;
let audioContext = null;
/* ============================================================
3. GUARDADO Y CARGA
============================================================ */
function saveGame(showMessage = false) {
if (!state.playerName) return;
state.lastSaved = Date.now();
try {
localStorage.setItem(
CONFIG.saveKey,
JSON.stringify(state)
);
if (showMessage) {
setVisible(getElement("save-modal"), true);
}
} catch (error) {
console.error("No se pudo guardar la partida:", error);
if (showMessage) {
showNotice(
"Error al guardar",
"El navegador no permitió guardar el progreso.",
"⚠️"
);
}
}
}
function loadSavedGame() {
try {
const raw = localStorage.getItem(CONFIG.saveKey);
if (!raw) return false;
const saved = JSON.parse(raw);
if (
!saved ||
typeof saved !== "object" ||
!saved.playerName
) {
return false;
}
state = {
...createInitialState(),
...saved
};
state.hunger = clamp(state.hunger);
state.hygiene = clamp(state.hygiene);
state.sleep = clamp(state.sleep);
state.notifications = Array.isArray(state.notifications)
? state.notifications
: [];
state.messages = Array.isArray(state.messages)
? state.messages
: [];
state.clothes = Array.isArray(state.clothes)
? state.clothes
: [];
state.accessories = Array.isArray(state.accessories)
? state.accessories
: [];
return true;
} catch (error) {
console.error("Error cargando la partida:", error);
return false;
}
}
function deleteSavedGame() {
try {
localStorage.removeItem(CONFIG.saveKey);
} catch (error) {
console.warn("No se pudo borrar la partida:", error);
}
}
/* ============================================================
4. PANTALLAS
============================================================ */
const SCREEN_IDS = [
"screen-intro",
"screen-door",
"screen-phone-tutorial",
"screen-gift",
"screen-egg",
"screen-cat-name",
"screen-game-tutorial",
"screen-game",
"screen-game-over"
];
function showScreen(screenId) {
SCREEN_IDS.forEach(id => {
const screen = getElement(id);
if (screen) {
screen.classList.toggle("active", id === screenId);
}
});
}
/* ============================================================
5. NOMBRES
============================================================ */
function updatePlayerNames() {
$$("[data-player-name]").forEach(element => {
element.textContent = state.playerName || "...";
});
setText("hud-player-name", state.playerName || "Jugador");
setText("hud-cat-name", state.catName || "Tu gatito");
}
function updateContactName() {
const name = state.contactName || "Belen";
setText("messages-contact-name", name);
const avatar = $(".contact-avatar");
if (avatar) {
avatar.textContent = name.charAt(0).toUpperCase();
}
}
/* ============================================================
6. INICIO Y REINICIO
============================================================ */
function initializeGame() {
const form = getElement("player-name-form");
form?.addEventListener("submit", event => {
event.preventDefault();
const input = getElement("player-name-input");
const name = input?.value.trim() || "";
if (!name) {
setText(
"player-name-error",
"Escribe tu nombre para continuar."
);
input?.focus();
return;
}
const hasSaved = loadSavedGame();
if (
hasSaved &&
state.playerName.toLowerCase() === name.toLowerCase()
) {
state.playerName = name;
updatePlayerNames();
restoreVisualState();
if (state.dead) {
showScreen("screen-game-over");
return;
}
if (state.started) {
showScreen("screen-game");
currentScene = state.scene || "home";
changeScene(currentScene);
updateHUD();
startGameSystems();
return;
}
if (state.catName) {
showScreen("screen-game-tutorial");
gameTutorialIndex = 0;
renderGameTutorial();
load3DModels();
return;
}
if (state.giftOpened) {
if (state.eggClicks >= 4) {
showScreen("screen-cat-name");
} else {
showScreen("screen-egg");
restoreEggCracks();
}
load3DModels();
return;
}
if (state.phoneTutorialCompleted) {
showScreen("screen-gift");
restoreGiftState();
return;
}
// Si se recargó durante la introducción, se repite la secuencia
// de los tres golpes y el tutorial, sin perder el nombre.
showScreen("screen-door");
setTimeout(playDoorKnocks, 500);
return;
}
state = createInitialState();
state.playerName = name;
state.storyStage = "door";
updatePlayerNames();
saveGame();
showScreen("screen-door");
setTimeout(playDoorKnocks, 500);
});
getElement("restart-game-button")?.addEventListener(
"click",
restartGame
);
}
function restartGame() {
stopGameSystems();
deleteSavedGame();
state = createInitialState();
currentScene = "home";
currentAction = null;
showScreen("screen-intro");
const input = getElement("player-name-input");
if (input) input.value = "";
setText("player-name-error", "");
updatePlayerNames();
}
/* ============================================================
7. SONIDOS
============================================================ */
function getAudioContext() {
if (!audioContext) {
const AudioContextClass =
window.AudioContext || window.webkitAudioContext;
if (!AudioContextClass) return null;
audioContext = new AudioContextClass();
}
if (audioContext.state === "suspended") {
audioContext.resume().catch(() => {});
}
return audioContext;
}
function playKnockSound(intensity = 0.6) {
const context = getAudioContext();
if (!context) return;
const oscillator = context.createOscillator();
const gain = context.createGain();
oscillator.type = "triangle";
oscillator.frequency.setValueAtTime(115, context.currentTime);
oscillator.frequency.exponentialRampToValueAtTime(
55,
context.currentTime + 0.09
);
gain.gain.setValueAtTime(intensity, context.currentTime);
gain.gain.exponentialRampToValueAtTime(
0.001,
context.currentTime + 0.12
);
oscillator.connect(gain);
gain.connect(context.destination);
oscillator.start();
oscillator.stop(context.currentTime + 0.13);
}
function playCrackSound() {
const context = getAudioContext();
if (!context) return;
const duration = 0.12;
const bufferSize = context.sampleRate * duration;
const buffer = context.createBuffer(
1,
bufferSize,
context.sampleRate
);
const data = buffer.getChannelData(0);
for (let i = 0; i < bufferSize; i++) {
data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
}
const source = context.createBufferSource();
const gain = context.createGain();
source.buffer = buffer;
gain.gain.setValueAtTime(0.35, context.currentTime);
gain.gain.exponentialRampToValueAtTime(
0.001,
context.currentTime + duration
);
source.connect(gain);
gain.connect(context.destination);
source.start();
}
function playAudio(id, duration = 0) {
const soundPaths = {
"sound-purr": ASSETS.purr,
"sound-meow": ASSETS.meow,
"sound-meow-insistent": ASSETS.meowInsistent
};
const path = soundPaths[id];
if (!path) {
console.warn("Sonido no encontrado:", id);
return;
}
// Reutiliza el audio si ya existe.
let audio = document.getElementById(id);
if (!audio) {
audio = new Audio(path);
audio.id = id;
audio.preload = "auto";
}
try {
audio.pause();
audio.currentTime = 0;
// El maullido queda bastante más suave; el ronroneo conserva
// presencia sin superar el volumen de los demás sonidos.
audio.volume = id === "sound-meow" || id === "sound-meow-insistent"
? 0.18
: 0.62;
const promise = audio.play();
promise?.catch(error => {
console.warn("No se pudo reproducir el sonido:", error);
});
if (duration > 0) {
setTimeout(() => {
audio.pause();
audio.currentTime = 0;
}, duration);
}
} catch (error) {
console.warn("Error de audio:", error);
}
}
function playDoorKnocks() {
const caption = getElement("door-knock-caption");
const knocks = [
{ time: 300, strength: 0.4, text: "toc..." },
{ time: 1250, strength: 0.6, text: "toc..." },
{ time: 2350, strength: 0.85, text: "¡TOC!" }
];
knocks.forEach(knock => {
setTimeout(() => {
playKnockSound(knock.strength);
if (caption) caption.textContent = knock.text;
const door = getElement("front-door");
door?.animate(
[
{ transform: "translateX(0)" },
{ transform: "translateX(-3px)" },
{ transform: "translateX(2px)" },
{ transform: "translateX(0)" }
],
{ duration: 180, easing: "ease-out" }
);
}, knock.time);
});
// El tutorial aparece tres segundos después del último golpe.
setTimeout(showPhoneTutorial, 5350);
}
/* ============================================================
8. TUTORIAL DEL TELÉFONO
============================================================ */
const phoneTutorialSteps = [
{
title: "Tu teléfono",
text: "Desde aquí podrás comprar comida, ropa y muebles para tu gatito. También recibirás avisos y mensajes."
},
{
title: "La tienda",
text: "En la tienda encontrarás alimentos, ropa, accesorios y muebles para tu compañero."
},
{
title: "Mensajes y clima",
text: "Podrás consultar los mensajes, los avisos, la hora y el clima antes de salir a pasear."
}
];
function showPhoneTutorial() {
state.storyStage = "phone-tutorial";
saveGame();
showScreen("screen-phone-tutorial");
phoneTutorialIndex = 0;
renderPhoneTutorial();
}
function renderPhoneTutorial() {
const step = phoneTutorialSteps[phoneTutorialIndex];
if (!step) return;
setText(
"phone-tutorial-step",
`PASO ${phoneTutorialIndex + 1} DE ${phoneTutorialSteps.length}`
);
setText("phone-tutorial-title", step.title);
setText("phone-tutorial-text", step.text);
setText(
"phone-tutorial-next",
phoneTutorialIndex === phoneTutorialSteps.length - 1
? "Terminar ✓"
: "Siguiente →"
);
}
function finishPhoneTutorial() {
state.phoneTutorialCompleted = true;
state.storyStage = "gift";
addNotification(
"🎁",
"Un regalo para ti",
"Han dejado un regalo en tu puerta."
);
showScreen("screen-gift");
restoreGiftState();
saveGame();
setTimeout(() => {
announce("Han dejado un regalo en tu puerta.");
}, 300);
}
getElement("phone-tutorial-next")?.addEventListener("click", () => {
if (phoneTutorialIndex < phoneTutorialSteps.length - 1) {
phoneTutorialIndex++;
renderPhoneTutorial();
} else {
finishPhoneTutorial();
}
});
getElement("phone-tutorial-skip")?.addEventListener(
"click",
finishPhoneTutorial
);
/* ============================================================
9. CARTA Y REGALO
============================================================ */
function openLetter() {
const modal = getElement("letter-modal");
setVisible(modal, true);
const closeButton = getElement("letter-close");
if (closeButton) {
closeButton.style.visibility = "hidden";
window.setTimeout(() => {
if (modal && !modal.classList.contains("hidden")) {
closeButton.style.visibility = "visible";
}
}, 1000);
}
const heading = $("#letter-heading");
if (heading) {
const name = heading.querySelector("[data-player-name]");
if (name) name.textContent = state.playerName;
}
}
function closeLetter() {
setVisible(getElement("letter-modal"), false);
state.letterRead = true;
state.storyStage = "gift-ready";
const gift = getElement("gift-object");
if (gift) {
gift.classList.remove("gift-locked");
gift.style.opacity = "1";
gift.style.cursor = "pointer";
gift.setAttribute("role", "button");
gift.setAttribute("tabindex", "0");
gift.setAttribute("aria-label", "Abrir regalo");
}
setText("gift-caption", "¡Ahora puedes abrir tu regalo!");
saveGame();
}
function openGift() {
if (
!state.letterRead ||
giftAnimationRunning ||
state.giftOpened
) {
return;
}
const gift = getElement("gift-object");
if (!gift) return;
giftAnimationRunning = true;
state.storyStage = "opening-gift";
setText("gift-caption", "¿Qué habrá dentro?");
gift.animate(
[
{ transform: "translateX(0) rotate(0)" },
{ transform: "translateX(-5px) rotate(-2deg)" },
{ transform: "translateX(5px) rotate(2deg)" },
{ transform: "translateX(0) rotate(0)" }
],
{ duration: 650, iterations: 2 }
);
setTimeout(() => {
const bow = $(".gift-bow", gift);
const lid = $(".gift-box-lid", gift);
const ribbons = $$(".gift-ribbon-vertical, .gift-ribbon-horizontal", gift);
ribbons.forEach(ribbon => {
ribbon.animate(
[
{ transform: "translateY(0) rotate(0)", opacity: 1 },
{ transform: "translateY(-45px) rotate(18deg)", opacity: 0 }
],
{ duration: 600, fill: "forwards" }
);
});
bow?.animate(
[
{ transform: "translateY(0) rotate(0)", opacity: 1 },
{ transform: "translateY(-55px) rotate(25deg)", opacity: 0 }
],
{ duration: 650, fill: "forwards" }
);
setTimeout(() => {
lid?.animate(
[
{ transform: "translateY(0) rotate(0)" },
{ transform: "translateY(-90px) rotate(-20deg)" }
],
{ duration: 800, fill: "forwards" }
);
}, 500);
setTimeout(() => {
state.giftOpened = true;
state.storyStage = "egg";
giftAnimationRunning = false;
saveGame();
showScreen("screen-egg");
load3DModels();
}, 1600);
}, 1200);
}
getElement("letter-object")?.addEventListener("click", openLetter);
getElement("letter-close")?.addEventListener("click", closeLetter);
getElement("gift-object")?.addEventListener("click", openGift);
getElement("gift-object")?.addEventListener("keydown", event => {
if (event.key === "Enter" || event.key === " ") {
event.preventDefault();
openGift();
}
});
/* ============================================================
10. SISTEMA DE MODELOS 3D
============================================================ */
const loader = new GLTFLoader();
/* Aquí se guardan todos los modelos cargados. */
const modelViewers = new Map();
/* Crea una escena 3D para cada contenedor. */
function createModelViewer(containerId, modelPath, type = "cat") {
const container = getElement(containerId);
if (!container) {
console.warn(`No se encontró el contenedor: ${containerId}`);
return;
}
// Evitar cargar dos veces el mismo modelo.
if (modelViewers.has(containerId)) return;
const width = container.clientWidth || 300;
const height = container.clientHeight || 300;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
35,
width / height,
0.1,
100
);
camera.position.set(0, 0.4, 4);
camera.lookAt(0, 0, 0);
const renderer = new THREE.WebGLRenderer({
alpha: true,
antialias: true
});
renderer.setPixelRatio(
Math.min(window.devicePixelRatio || 1, 2)
);
renderer.setSize(width, height);
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.domElement.style.width = "100%";
renderer.domElement.style.height = "100%";
renderer.domElement.style.display = "block";
container.querySelector(".model-loading")?.remove();
container.appendChild(renderer.domElement);
// Iluminación.
const ambientLight = new THREE.AmbientLight(
0xffffff,
2
);
scene.add(ambientLight);
const mainLight = new THREE.DirectionalLight(
0xffffff,
2
);
mainLight.position.set(3, 5, 5);
scene.add(mainLight);
const fillLight = new THREE.DirectionalLight(
0xffe8d0,
0.8
);
fillLight.position.set(-4, 2, 3);
scene.add(fillLight);
const clock = new THREE.Clock();
const viewer = {
scene,
camera,
renderer,
model: null,
mixer: null,
actions: [],
clock,
loading: true,
type,
pendingAnimation: "idle",
motion: "idle",
motionStartedAt: performance.now(),
basePosition: null,
baseRotation: null
};
modelViewers.set(containerId, viewer);
/* Ajustar el tamaño cuando cambia el contenedor. */
function resizeViewer() {
const newWidth = container.clientWidth || 300;
const newHeight = container.clientHeight || 300;
camera.aspect = newWidth / newHeight;
camera.updateProjectionMatrix();
renderer.setSize(newWidth, newHeight);
}
if (typeof ResizeObserver !== "undefined") {
const observer = new ResizeObserver(resizeViewer);
observer.observe(container);
viewer.resizeObserver = observer;
} else {
window.addEventListener("resize", resizeViewer);
}
/* Cargar el archivo GLB. */
loader.load(
modelPath,
(gltf) => {
const model = gltf.scene;
// Normalizar tamaño y centrar el modelo.
const initialBox = new THREE.Box3().setFromObject(model);
const initialSize = initialBox.getSize(
new THREE.Vector3()
);
const maxDimension = Math.max(
initialSize.x,
initialSize.y,
initialSize.z
);
if (maxDimension > 0) {
const targetSize = type === "egg" ? 1.7 : 1.8;
const scale = targetSize / maxDimension;
model.scale.multiplyScalar(scale);
}
const finalBox = new THREE.Box3().setFromObject(model);
const center = finalBox.getCenter(
new THREE.Vector3()
);
if (type === "cat") {
// El gato se apoya sobre el plano del suelo: centramos X/Z,
// pero usamos el punto más bajo del modelo como base vertical.
model.position.set(
-center.x,
-finalBox.min.y,
-center.z
);
} else {
model.position.sub(center);
}
if (type === "egg") {
// El GLB del huevo está compuesto por cinco piezas separadas
// y por eso se veía agrietado desde el primer momento.
// Lo ocultamos y mostramos un huevo liso hasta los clics.
model.visible = false;
scene.add(model);
const eggGeometry = new THREE.SphereGeometry(0.72, 48, 64);
const positions = eggGeometry.attributes.position;
for (let i = 0; i < positions.count; i++) {
const y = positions.getY(i) / 0.72;
const taper = 1 - (y * 0.19);
positions.setX(i, positions.getX(i) * 0.82 * taper);
positions.setY(i, positions.getY(i) * 1.12);
positions.setZ(i, positions.getZ(i) * 0.82 * taper);
}
eggGeometry.computeVertexNormals();
const smoothEgg = new THREE.Mesh(
eggGeometry,
new THREE.MeshStandardMaterial({
color: 0xf1e5ca,
roughness: 0.78,
metalness: 0
})
);
smoothEgg.name = "smooth-egg";
scene.add(smoothEgg);
viewer.model = smoothEgg;
} else {
scene.add(model);
viewer.model = model;
}
viewer.basePosition = model.position.clone();
viewer.baseRotation = model.rotation.clone();
viewer.loading = false;
// Crear el sistema de animaciones.
if (gltf.animations && gltf.animations.length > 0) {
viewer.mixer = new THREE.AnimationMixer(model);
viewer.actions = gltf.animations.map((clip) => ({
name: clip.name.toLowerCase(),
action: viewer.mixer.clipAction(clip)
}));
}
// Ajustar cámara.
const finalSize = finalBox.getSize(
new THREE.Vector3()
);
const cameraDistance = Math.max(
finalSize.x,
finalSize.y,
finalSize.z
) * 2.5;
const cameraTargetY = type === "egg"
? 0
: finalSize.y * 0.62;
camera.position.set(
0,
type === "egg" ? 0.1 : cameraTargetY + 0.25,
Math.max(cameraDistance, 3)
);
camera.lookAt(0, cameraTargetY, 0);
// Activar animación inicial.
if (type === "cat") {
viewer.motion = viewer.pendingAnimation || "idle";
viewer.motionStartedAt = performance.now();
playViewerAnimation(viewer, viewer.pendingAnimation);
}
console.log(`Modelo 3D cargado: ${containerId}`);
},
undefined,
(error) => {
console.error(
`Error cargando el modelo ${containerId}:`,
error
);
viewer.loading = false;
const message = document.createElement("p");
message.className = "model-loading";
message.textContent = "No se pudo cargar el modelo 3D.";
container.appendChild(message);
}
);
// Bucle de renderizado.
renderer.setAnimationLoop(() => {
const delta = clock.getDelta();
if (viewer.mixer) viewer.mixer.update(delta);

if (viewer.model && viewer.basePosition && viewer.baseRotation && type === "cat") {
const elapsed = (performance.now() - viewer.motionStartedAt) / 1000;
const wave = Math.sin(elapsed * 7);
const motion = viewer.motion || "idle";

// Movimientos suaves sobre el mismo modelo: no se reemplaza el GLB.
viewer.model.position.copy(viewer.basePosition);
viewer.model.rotation.copy(viewer.baseRotation);

if (motion === "walk") {
viewer.model.position.y += Math.abs(wave) * 0.045;
viewer.model.rotation.z += Math.sin(elapsed * 5) * 0.035;
viewer.model.rotation.y += Math.sin(elapsed * 3) * 0.035;
} else if (motion === "pet") {
viewer.model.position.y += 0.035 + Math.sin(elapsed * 3) * 0.018;
viewer.model.rotation.z -= 0.12;
viewer.model.rotation.x -= 0.10;
} else if (motion === "sit") {
viewer.model.position.y -= 0.045;
viewer.model.rotation.x -= 0.055;
} else if (motion === "drink" || motion === "eat") {
viewer.model.rotation.x += 0.10 + Math.sin(elapsed * 5) * 0.025;
viewer.model.position.y -= 0.025;
} else if (motion === "bath") {
viewer.model.rotation.z += Math.sin(elapsed * 4) * 0.045;
}
}
renderer.render(scene, camera);
});
return viewer;
}
/* ============================================================
ANIMACIONES DEL GATO
============================================================ */
function playViewerAnimation(viewer, animationName = "idle") {
if (!viewer || !viewer.mixer) return;
if (!viewer.actions.length) return;
const search = String(animationName).toLowerCase();
// Buscar una animación que coincida con la solicitada.
let selected = viewer.actions.find(item =>
item.name.includes(search)
);
// Si no existe, utilizar la animación idle.
if (!selected) {
selected = viewer.actions.find(item =>
item.name.includes("idle")
);
}
// Último recurso: primera animación disponible.
if (!selected) {
selected = viewer.actions[0];
}
if (!selected) return;
viewer.actions.forEach(item => {
if (item.action !== selected.action) {
item.action.fadeOut(0.2);
}
});
selected.action.reset();
selected.action.fadeIn(0.2);
selected.action.play();
}
/* Esta función puede ser llamada desde las acciones del juego. */
function animateCat(animation = "idle") {
const catContainers = [
"cat-3d-container",
"newborn-cat-preview"
];
catContainers.forEach(containerId => {
const viewer = modelViewers.get(containerId);
if (!viewer) return;
viewer.pendingAnimation = animation;
viewer.motion = animation;
viewer.motionStartedAt = performance.now();
if (viewer.mixer) {
playViewerAnimation(viewer, animation);
}
});
}
/* ============================================================
CARGAR LOS TRES MODELOS
============================================================ */
function load3DModels() {
// Crear el soporte del gato si el HTML todavía no lo incluye.
// Esto permite posicionarlo en el suelo y moverlo al escenario de paseo.
const catContainer = getElement("cat-3d-container");
if (catContainer && !getElement("cat-stage")) {
const parent = catContainer.parentNode;
if (parent) {
const stage = document.createElement("div");
stage.id = "cat-stage";
stage.className = "cat-stage";
parent.insertBefore(stage, catContainer);
stage.appendChild(catContainer);
const indicator = getElement("cat-action-indicator");
if (indicator && indicator.parentNode === parent) {
stage.appendChild(indicator);
}
}
}
// Huevo.
createModelViewer(
"egg-3d-container",
ASSETS.egg,
"egg"
);
// Gato en la pantalla de nacimiento.
createModelViewer(
"newborn-cat-preview",
ASSETS.cat,
"cat"
);
// Gato en el escenario principal.
createModelViewer(
"cat-3d-container",
ASSETS.cat,
"cat"
);
}
/* Cargar los modelos al iniciar el script. */
load3DModels();
/* ============================================================
11. HUEVO Y NACIMIENTO
============================================================ */
function crackEgg() {
if (eggHatching || state.eggClicks >= 4) return;
state.eggClicks++;
state.storyStage = "egg";
playCrackSound();
const cracks = $$(".egg-crack");
const crack = cracks[state.eggClicks - 1];
if (crack) crack.style.opacity = "1";
setText("egg-progress", `${state.eggClicks} / 4`);
const button = getElement("egg-model-button");
button?.animate(
[
{ transform: "translateX(0) rotate(0)" },
{ transform: "translateX(-4px) rotate(-2deg)" },
{ transform: "translateX(4px) rotate(2deg)" },
{ transform: "translateX(0) rotate(0)" }
],
{ duration: 220, easing: "ease-out" }
);
const viewer = modelViewers.get("egg-3d-container");
if (viewer?.model) viewer.model.rotation.z += 0.04;
if (state.eggClicks === 4) hatchEgg();
saveGame();
}
function hatchEgg() {
if (eggHatching) return;
eggHatching = true;
state.storyStage = "cat-name";
saveGame();
const eggButton = getElement("egg-model-button");
eggButton?.animate(
[
{ transform: "scale(1) rotate(0)", opacity: 1 },
{ transform: "scale(1.12) rotate(-5deg)", opacity: 1 },
{ transform: "scale(0.8) rotate(7deg)", opacity: 0 }
],
{ duration: 1200, fill: "forwards" }
);
setText("egg-title", "¡Ha nacido!");
setText("egg-instruction", "Un nuevo amigo está por conocerte.");
setTimeout(() => {
showScreen("screen-cat-name");
load3DModels();
eggHatching = false;
}, 1400);
}
getElement("egg-model-button")?.addEventListener("click", crackEgg);
/* ============================================================
12. NOMBRE DEL GATO
============================================================ */
function initializeCatNameForm() {
const form = getElement("cat-name-form");
form?.addEventListener("submit", event => {
event.preventDefault();
const input = getElement("cat-name-input");
const name = input?.value.trim() || "";
if (!name) {
setText("cat-name-error", "Escribe un nombre para tu gatito.");
input?.focus();
return;
}
state.catName = name;
state.storyStage = "game-tutorial";
state.money = CONFIG.initialMoney;
state.hunger = CONFIG.maxNeed;
state.hygiene = CONFIG.maxNeed;
state.sleep = CONFIG.maxNeed;
state.level = 1;
state.xp = 0;
state.normalFood = 0;
state.goldenFood = 0;
state.bowls = 1;
state.premiumBowl = false;
state.premiumBowlUses = 0;
state.started = false;
state.tutorialCompleted = false;
updatePlayerNames();
saveGame();
showScreen("screen-game-tutorial");
gameTutorialIndex = 0;
renderGameTutorial();
});
}
/* ============================================================
13. TUTORIAL DEL JUEGO
============================================================ */
const gameTutorialSteps = [
{
icon: "🐈",
title: "¡Este es tu gatito!",
text: "Tu compañero necesita comida, higiene, descanso y cariño. Tendrás que cuidar sus necesidades todos los días."
},
{
icon: "🍗",
title: "La comida",
text: "En la cocina puedes servir comida desde la encimera. Primero necesitas comprar alimento en la tienda del teléfono."
},
{
icon: "🛁",
title: "La higiene",
text: "En la habitación de higiene puedes bañarlo o dejar que use su caja de arena."
},
{
icon: "🛏️",
title: "El descanso",
text: "En el dormitorio puedes llevarlo a su cama. Dormir recupera su energía y avanza un día del juego."
},
{
icon: "📱",
title: "Tu teléfono",
text: "La tienda te permite comprar comida, ropa, accesorios y muebles. También recibirás mensajes y notificaciones."
},
{
icon: "♡",
title: "¡A disfrutar!",
text: "Puedes acariciarlo para ganar experiencia, salir de paseo y revisar tus suministros. ¡Cuídalo mucho!"
}
];
function renderGameTutorial() {
const step = gameTutorialSteps[gameTutorialIndex];
if (!step) return;
setText(
"game-tutorial-step",
`PASO ${gameTutorialIndex + 1} DE ${gameTutorialSteps.length}`
);
setText("game-tutorial-icon", step.icon);
setText("game-tutorial-title", step.title);
setText("game-tutorial-text", step.text);
setText(
"game-tutorial-next",
gameTutorialIndex === gameTutorialSteps.length - 1
? "¡Comenzar! →"
: "Siguiente →"
);
const back = getElement("game-tutorial-back");
if (back) back.disabled = gameTutorialIndex === 0;
}
function finishGameTutorial() {
state.tutorialCompleted = true;
state.started = true;
state.storyStage = "game";
state.scene = "home";
state.lastNeedTick = Date.now();
state.lastMessageTime = Date.now();
state.lastFoodReward = Date.now();
currentScene = "home";
showScreen("screen-game");
changeScene("home");
load3DModels();
updateHUD();
updateSupplies();
startGameSystems();
saveGame();
}
getElement("game-tutorial-next")?.addEventListener("click", () => {
if (gameTutorialIndex < gameTutorialSteps.length - 1) {
gameTutorialIndex++;
renderGameTutorial();
} else {
finishGameTutorial();
}
});
getElement("game-tutorial-back")?.addEventListener("click", () => {
if (gameTutorialIndex > 0) {
gameTutorialIndex--;
renderGameTutorial();
}
});
/* ============================================================
14. HUD Y NECESIDADES
============================================================ */
function animateNeedWater(fill) {
if (!fill || typeof fill.animate !== "function") return;
fill.animate(
[
{ transform: "translateY(0) skewY(0deg)", filter: "brightness(1)" },
{ transform: "translateY(-2px) skewY(-1.5deg)", filter: "brightness(1.12)" },
{ transform: "translateY(1px) skewY(1deg)", filter: "brightness(1.06)" },
{ transform: "translateY(0) skewY(0deg)", filter: "brightness(1)" }
],
{ duration: 620, easing: "ease-out" }
);
}
function updateNeedBar(id, value, animate = false) {
const fill = getElement(id);
if (!fill) return;
const percentage = (clamp(value) / CONFIG.maxNeed) * 100;
fill.style.width = `${percentage}%`;
fill.setAttribute("aria-valuenow", String(Math.round(percentage)));
fill.classList.toggle("need-low", percentage <= 25);
fill.classList.toggle("need-medium", percentage > 25 && percentage <= 50);
if (animate) animateNeedWater(fill);
}
function updateHUD() {
setText("hud-player-name", state.playerName || "Jugador");
setText("hud-cat-name", state.catName || "Tu gatito");
setText("hud-money", formatMoney(state.money));
setText("hud-level", state.level);
setText("hud-xp", `${state.xp}/${CONFIG.xpPerLevel} XP`);
updateNeedBar("need-hunger-fill", state.hunger);
updateNeedBar("need-hygiene-fill", state.hygiene);
updateNeedBar("need-sleep-fill", state.sleep);
setText("hud-cat-age", `Edad: ${getCatAgeText()}`);
setText("hud-game-day", `Día ${state.gameDay}`);
updateSupplies();
}
function getCatAgeText() {
const days = Math.max(0, state.catAgeDays);
if (days >= 365) {
const years = Math.floor(days / 365);
const remaining = days % 365;
return remaining > 0
? `${years} año${years > 1 ? "s" : ""} y ${remaining} días`
: `${years} año${years > 1 ? "s" : ""}`;
}
return `${days} días`;
}
function processNeeds() {
if (!state.started || state.dead) return;
const now = Date.now();
const elapsed = now - (state.lastNeedTick || now);
const ticks = Math.floor(elapsed / CONFIG.needInterval);
if (ticks <= 0) return;
const decrease = ticks * CONFIG.needDecrease;
state.hunger = clamp(state.hunger - decrease);
state.hygiene = clamp(state.hygiene - decrease);
state.sleep = clamp(state.sleep - decrease);
state.lastNeedTick += ticks * CONFIG.needInterval;
updateNeedBar("need-hunger-fill", state.hunger, true);
updateNeedBar("need-hygiene-fill", state.hygiene, true);
updateNeedBar("need-sleep-fill", state.sleep, true);
updateHUD();
checkCatDeath();
saveGame();
}
function checkCatDeath() {
if (
state.hunger <= 0 &&
state.hygiene <= 0 &&
state.sleep <= 0
) {
state.dead = true;
state.started = false;
stopGameSystems();
saveGame();
setText(
"game-over-title",
"Has sido descuidado con el gato, gato murió X-X"
);
showScreen("screen-game-over");
}
}
function addNeed(need, amount) {
if (!["hunger", "hygiene", "sleep"].includes(need)) return;
state[need] = clamp(state[need] + amount);
updateHUD();
checkCatDeath();
saveGame();
}
/* ============================================================
15. EXPERIENCIA Y NIVELES
============================================================ */
function addXP(amount) {
if (state.dead) return;
state.xp += amount;
while (state.xp >= CONFIG.xpPerLevel) {
state.xp -= CONFIG.xpPerLevel;
state.level++;
showNotice(
"¡Subiste de nivel!",
`¡Tu nivel ahora es ${state.level}!`,
"⭐"
);
}
updateHUD();
saveGame();
}
/* ============================================================
16. SISTEMAS AUTOMÁTICOS
============================================================ */
function stopGameSystems() {
gameIntervals.forEach(interval => clearInterval(interval));
gameIntervals = [];
if (catIdleTimer) {
clearTimeout(catIdleTimer);
catIdleTimer = null;
}
}
function startGameSystems() {
stopGameSystems();
if (!state.started || state.dead) return;
state.lastNeedTick ||= Date.now();
state.lastMessageTime ||= Date.now();
state.lastFoodReward ||= Date.now();
processNeeds();
if (!state.started || state.dead) return;
resetCatIdleTimer();
gameIntervals.push(
setInterval(() => {
processNeeds();
}, 1000)
);
gameIntervals.push(
setInterval(() => {
processMessageTimer();
}, 1000)
);
gameIntervals.push(
setInterval(() => {
processFoodReward();
}, 1000)
);
gameIntervals.push(
setInterval(() => {
updatePhoneClock();
}, 1000)
);
gameIntervals.push(
setInterval(() => {
saveGame();
}, CONFIG.saveInterval)
);
gameIntervals.push(
setInterval(() => {
randomCatSound();
}, 90000)
);
}
function processFoodReward() {
if (!state.started || state.dead) return;
if (document.visibilityState === "hidden") return;
const previousHours = Math.floor((state.gameTimePlayed || 0) / 3600);
state.gameTimePlayed = (state.gameTimePlayed || 0) + 1;
const currentHours = Math.floor(state.gameTimePlayed / 3600);
const earnedHours = currentHours - previousHours;
if (earnedHours <= 0) return;
// La comida normal se obtiene a razón de 2 unidades por hora jugada.
state.normalFood += earnedHours * 2;
updateSupplies();
saveGame();
}
/* ============================================================
COLOCAR AL GATO EN EL ESCENARIO ACTIVO
============================================================ */
function placeCatForScene(sceneName) {
const catStage = getElement("cat-stage");
const walkAnchor = getElement("walk-cat-anchor");
if (!catStage) return;
if (!catStageHomeParent && catStage.parentNode) {
catStageHomeParent = catStage.parentNode;
catStageHomeNextSibling = catStage.nextSibling;
}
if (sceneName === "walk" && walkAnchor) {
if (catStage.parentNode !== walkAnchor) {
walkAnchor.appendChild(catStage);
}
catStage.classList.remove("hidden");
Object.assign(catStage.style, {
position: "absolute",
left: "50%",
bottom: "0",
top: "auto",
width: "100%",
height: "100%",
transform: "translateX(-50%)",
zIndex: "8",
pointerEvents: "none"
});
if (petButton) petButton.style.display = "none";
return;
}
// Al salir del paseo, devuelve el escenario a su lugar original.
if (catStageHomeParent && catStage.parentNode !== catStageHomeParent) {
if (
catStageHomeNextSibling &&
catStageHomeNextSibling.parentNode === catStageHomeParent
) {
catStageHomeParent.insertBefore(
catStage,
catStageHomeNextSibling
);
} else {
catStageHomeParent.appendChild(catStage);
}
}
catStage.classList.remove("hidden");
[
"position", "left", "bottom", "top",
"width", "height", "transform", "z-index",
"pointer-events"
].forEach(property => catStage.style.removeProperty(property));
// En las habitaciones queda anclado abajo dentro del mundo,
// en lugar de usar una posición fija en mitad de la pantalla.
Object.assign(catStage.style, {
position: "absolute",
left: "50%",
bottom: "3%",
top: "auto",
width: "min(330px, 43vw)",
height: "min(390px, 65%)",
transform: "translateX(-50%)",
zIndex: "8",
pointerEvents: "none"
});
if (petButton) petButton.style.display = "inline-flex";
}
/* ============================================================
17. ESCENARIOS Y NAVEGACIÓN
============================================================ */
function changeScene(sceneName) {
if (!sceneName) return;
const scene = getElement(`scene-${sceneName}`);
if (!scene) return;
currentScene = sceneName;
state.scene = sceneName;
$$(".game-scene").forEach(item => {
item.classList.toggle("active", item === scene);
});
placeCatForScene(sceneName);
if (sceneName === "walk") {
updateWalkBackground();
}
updateSceneBackdrop();
saveGame();
}
$$("[data-go-scene]").forEach(button => {
button.addEventListener("click", () => {
if (currentAction) return;
const destination = button.dataset.goScene;
setVisible(getElement("more-menu"), false);
animateCat("walk");
setTimeout(() => {
if (!currentAction && state.started && !state.dead) {
changeScene(destination);
animateCat("idle");
resetCatIdleTimer();
}
}, 650);
});
});
getElement("nav-more")?.addEventListener("click", () => {
const menu = getElement("more-menu");
if (!menu) return;
const opening = menu.classList.contains("hidden");
setVisible(menu, opening);
getElement("nav-more")?.setAttribute(
"aria-expanded",
String(opening)
);
});
getElement("nav-walk")?.addEventListener("click", () => {
setVisible(getElement("more-menu"), false);
startWalk();
});
getElement("nav-supplies")?.addEventListener("click", () => {
setVisible(getElement("more-menu"), false);
updateSupplies();
setVisible(getElement("supplies-modal"), true);
});
getElement("nav-save")?.addEventListener("click", () => {
setVisible(getElement("more-menu"), false);
saveGame(true);
});
/* ============================================================
18. ACCIONES DEL GATO
============================================================ */
function beginCatAction({
duration,
label,
icon = "🐾",
animation = "idle",
onComplete
}) {
if (
currentAction ||
!state.started ||
state.dead
) {
return;
}
const overlay = getElement("action-lock-overlay");
const progress = getElement("action-lock-progress-fill");
currentAction = {
startedAt: Date.now(),
duration,
timer: null
};
setText("action-lock-icon", icon);
setText("action-lock-text", label);
setVisible(overlay, true);
animateCat(animation);
if (progress) {
progress.style.width = "0%";
progress.style.transition = "none";
}
requestAnimationFrame(() => {
if (progress) {
progress.style.transition = `width ${duration}ms linear`;
progress.style.width = "100%";
}
});
currentAction.timer = setTimeout(() => {
currentAction = null;
setVisible(overlay, false);
if (progress) {
progress.style.transition = "none";
progress.style.width = "0%";
}
if (typeof onComplete === "function") {
onComplete();
}
animateCat("idle");
resetCatIdleTimer();
updateHUD();
saveGame();
}, duration);
}
function cancelCatAction() {
if (!currentAction) return;
clearTimeout(currentAction.timer);
currentAction = null;
setVisible(getElement("action-lock-overlay"), false);
}
/* ============================================================
19. COCINA: AGUA Y COMIDA
============================================================ */
function serveWater() {
if (currentAction) return;
beginCatAction({
duration: 2500,
label: "Tu gatito está tomando agua...",
icon: "💧",
animation: "drink",
onComplete: () => {
addNeed("hunger", 3);
announce(`${state.catName} terminó de tomar agua.`);
}
});
}
function takeFood() {
if (currentAction) return;
if (
state.normalFood <= 0 &&
state.goldenFood <= 0 &&
!(state.premiumBowl && state.premiumBowlUses > 0)
) {
addNotification(
"🥫",
"Sin comida",
"No tienes comida, ve a la tienda a comprarle."
);
showNotice(
"No tienes comida",
"Ve a la tienda del teléfono a comprarle comida a tu gatito.",
"🥫"
);
return;
}
showFoodChoice();
}
function showFoodChoice() {
const useGolden = state.goldenFood > 0;
const hasPremiumServing = state.premiumBowl && state.premiumBowlUses > 0;
const title = "¿Qué comida quieres servir?";
let message;
if (useGolden) {
message = "La comida dorada ayuda a que tu gatito crezca más rápido.";
} else if (hasPremiumServing) {
message = `Quedan ${state.premiumBowlUses} usos de comida en el cuenco premium.`;
} else if (state.premiumBowl) {
message = "El cuenco premium está vacío. Una bolsa de comida normal lo rellena para 3 usos.";
} else {
message = "Tienes comida normal para tu gatito.";
}
showNotice(title, message, "🍗");
const confirm = getElement("notice-confirm");
if (!confirm) return;
const previousHandler = confirm.onclick;
confirm.onclick = () => {
confirm.onclick = previousHandler;
setVisible(getElement("notice-modal"), false);
if (useGolden) {
state.goldenFood--;
state.catAgeDays += 1;
} else if (state.premiumBowl) {
if (state.premiumBowlUses <= 0) {
if (state.normalFood <= 0) {
showNotice(
"Cuenco vacío",
"Necesitas comprar comida normal para rellenar el cuenco premium.",
"🥣"
);
return;
}
state.normalFood--;
state.premiumBowlUses = 3;
}
state.premiumBowlUses--;
} else if (state.normalFood > 0) {
state.normalFood--;
}
beginCatAction({
duration: 3500,
label: "Tu gatito está comiendo...",
icon: "🍗",
animation: "eat",
onComplete: () => {
addNeed("hunger", 35);
announce(`${state.catName} terminó de comer.`);
}
});
updateSupplies();
saveGame();
};
}
getElement("furniture-refrigerator")?.addEventListener(
"click",
serveWater
);
getElement("furniture-counter")?.addEventListener(
"click",
takeFood
);
/* ============================================================
20. HIGIENE
============================================================ */
function batheCat() {
if (currentAction) return;
beginCatAction({
duration: CONFIG.bathDuration,
label: "Tu gatito se está bañando...",
icon: "🛁",
animation: "bath",
onComplete: () => {
addNeed("hygiene", 30);
announce(`${state.catName} terminó de bañarse.`);
}
});
}
function useLitter() {
if (currentAction) return;
beginCatAction({
duration: CONFIG.litterDuration,
label: "Tu gatito está usando su caja de arena...",
icon: "🐾",
animation: "toilet",
onComplete: () => {
addNeed("hygiene", 36);
announce(`${state.catName} terminó de usar su caja.`);
}
});
}
getElement("furniture-bathtub")?.addEventListener("click", batheCat);
getElement("furniture-litter")?.addEventListener("click", useLitter);
/* ============================================================
21. DORMITORIO
============================================================ */
function sleepCat() {
if (currentAction) return;
beginCatAction({
duration: CONFIG.sleepDuration,
label: "Tu gatito está durmiendo...",
icon: "🌙",
animation: "sleep",
onComplete: () => {
state.sleep = CONFIG.maxNeed;
state.gameDay++;
state.catAgeDays++;
updateHUD();
announce(
`${state.catName} despertó. Comienza el día ${state.gameDay}.`
);
}
});
}
getElement("furniture-bed")?.addEventListener("click", sleepCat);
getElement("furniture-wardrobe")?.addEventListener(
"click",
openWardrobe
);
/* ============================================================
22. TELÉFONO
============================================================ */
function openPhone(page = "home") {
currentPhonePage = page;
setVisible(getElement("phone-overlay"), true);
showPhonePage(page);
updatePhoneClock();
}
function closePhone() {
setVisible(getElement("phone-overlay"), false);
}
function showPhonePage(page) {
const pages = ["home", "shop", "messages", "weather"];
pages.forEach(name => {
const element = getElement(`phone-${name}`);
if (element) {
element.classList.toggle("active", name === page);
}
});
currentPhonePage = page;
const titles = {
home: "Aplicaciones",
shop: "La tiendita",
messages: "Mensajes y avisos",
weather: "Hora y clima"
};
setText("phone-screen-title", titles[page] || "Teléfono");
if (page === "shop") renderShop(currentShopCategory);
if (page === "messages") {
renderNotifications();
renderChat();
}
if (page === "weather") updateWeather();
}
getElement("phone-open-button")?.addEventListener(
"click",
() => openPhone("home")
);
getElement("phone-close-button")?.addEventListener(
"click",
closePhone
);
$$("[data-open-app]").forEach(button => {
button.addEventListener("click", () => {
showPhonePage(button.dataset.openApp);
});
});
$$("[data-phone-back]").forEach(button => {
button.addEventListener("click", () => {
showPhonePage("home");
});
});
/* ============================================================
23. TIENDA
============================================================ */
const shopCatalog = {
food: [
{
id: "normalFood",
name: "Comida normal",
description: "Alimento para tu gatito.",
icon: "🥫",
price: CONFIG.prices.normalFood
},
{
id: "goldenFood",
name: "Comida dorada",
description: "Ayuda a que tu gatito crezca más rápido.",
icon: "✨",
price: CONFIG.prices.goldenFood
}
],
clothes: [
{
id: "sharkCostume",
name: "Disfraz de tiburón",
description: "Un disfraz adorable.",
icon: "🦈",
price: CONFIG.prices.sharkCostume
},
{
id: "beeCostume",
name: "Disfraz de abeja",
description: "Tu gatito será una abejita.",
icon: "🐝",
price: CONFIG.prices.beeCostume
},
{
id: "sunglasses",
name: "Gafas de sol",
description: "Un accesorio para tu gatito.",
icon: "🕶️",
price: CONFIG.prices.sunglasses
},
{
id: "nameCollar",
name: "Collar con su nombre",
description: "Un collar personalizado.",
icon: "📿",
price: CONFIG.prices.nameCollar
}
],
furniture: [
{
id: "premiumBowl",
name: "Cuenco premium",
description: "Un cuenco con tres usos antes de rellenarlo.",
icon: "🥣",
price: CONFIG.prices.premiumBowl
}
]
};
function renderShop(category = "food") {
currentShopCategory = category;
const container = getElement("shop-products");
if (!container) return;
container.innerHTML = "";
$$("[data-shop-category]").forEach(button => {
button.classList.toggle(
"active",
button.dataset.shopCategory === category
);
});
const products = shopCatalog[category] || [];
products.forEach(product => {
const card = document.createElement("article");
card.className = "shop-product";
const icon = document.createElement("span");
icon.className = "shop-product-icon";
icon.textContent = product.icon;
const info = document.createElement("div");
info.className = "shop-product-info";
const name = document.createElement("strong");
name.textContent = product.name;
const description = document.createElement("small");
description.textContent = `${product.description} ${formatMoney(product.price)}`;
info.append(name, description);
const buy = document.createElement("button");
buy.type = "button";
buy.className = "shop-product-buy";
buy.textContent = "Comprar";
buy.addEventListener("click", () => purchaseProduct(product.id));
card.append(icon, info, buy);
container.appendChild(card);
});
}
$$("[data-shop-category]").forEach(button => {
button.addEventListener("click", () => {
renderShop(button.dataset.shopCategory);
});
});
function purchaseProduct(id) {
let product = null;
for (const category of Object.values(shopCatalog)) {
product = category.find(item => item.id === id);
if (product) break;
}
if (!product) return;
if (state.money < product.price) {
showNotice(
"Dinero insuficiente",
"No tienes suficiente dinero para comprar este producto.",
"🪙"
);
return;
}
if (id === "premiumBowl" && state.premiumBowl) {
showNotice(
"Ya tienes este cuenco",
"Ya compraste el cuenco premium.",
"🥣"
);
return;
}
if (
(["sharkCostume", "beeCostume"].includes(id) && state.clothes.includes(id)) ||
(["sunglasses", "nameCollar"].includes(id) && state.accessories.includes(id))
) {
showNotice(
"Ya tienes este objeto",
"Ese objeto ya está en tu armario.",
"🎀"
);
return;
}
state.money -= product.price;
switch (id) {
case "normalFood":
state.normalFood++;
break;
case "goldenFood":
state.goldenFood++;
break;
case "premiumBowl":
state.premiumBowl = true;
state.bowls++;
state.premiumBowlUses = 0;
break;
case "sharkCostume":
case "beeCostume":
if (!state.clothes.includes(id)) state.clothes.push(id);
break;
case "sunglasses":
case "nameCollar":
if (!state.accessories.includes(id)) {
state.accessories.push(id);
}
break;
}
updateHUD();
updateSupplies();
renderShop(currentShopCategory);
saveGame();
showNotice(
"¡Compra realizada!",
`Has comprado ${product.name}.`,
"🛍️"
);
}
/* ============================================================
24. MENSAJES Y NOTIFICACIONES
============================================================ */
const randomMessages = [
"Te extraño 💕",
"Eres la mejor persona que conocí, qué lástima que seas la más lejana también 😔",
"Te quiero mucho, [PLAYER]",
"Acuérdate que es importante tomar agua, es sana, toma agua, cuídate que si no no tendré a nadie para joder jaja",
"¿Seguís en el juego? ¿Te gustó? Me costó mucho hacerlo, aunque un pequeño secretito... me demoré 2 días en realidad. Tal vez 3, no lo sé, no veo el futuro xd",
"Me alegra que hayas aparecido de nuevo <3",
"Recuerda que alimentarte e hidratarte es bueno pa tu salud",
"Zip zub zip",
"Bip bip, solo venía a recordarte que te quiero muchoo",
"¿Sabías que en idioma alien 'zip zub zip' significa 'me gustas'? Curioso, ¿no?"
];
function addNotification(icon, title, message) {
state.notifications.unshift({
id: Date.now() + Math.random(),
icon,
title,
message,
read: false,
date: Date.now()
});
updateNotificationDots();
renderNotifications();
saveGame();
}
function renderNotifications() {
const container = getElement("phone-notification-list");
if (!container) return;
container.innerHTML = "";
const gift = getElement("gift-notification");
if (gift) {
gift.classList.toggle(
"hidden",
!state.giftOpened && !state.phoneTutorialCompleted
);
}
state.notifications.forEach(notification => {
const card = document.createElement("article");
card.className = "notification-card";
const icon = document.createElement("span");
icon.className = "notification-card-icon";
icon.textContent = notification.icon;
const content = document.createElement("div");
const title = document.createElement("strong");
title.textContent = notification.title;
const message = document.createElement("p");
message.textContent = notification.message;
const date = document.createElement("small");
date.textContent = new Date(notification.date).toLocaleString("es-UY");
content.append(title, message, date);
const read = document.createElement("button");
read.type = "button";
read.textContent = notification.read ? "✓" : "Marcar leído";
read.addEventListener("click", () => {
notification.read = true;
renderNotifications();
updateNotificationDots();
saveGame();
});
card.append(icon, content, read);
container.appendChild(card);
});
const unread = state.notifications.some(item => !item.read);
setVisible(
getElement("no-notifications"),
state.notifications.length === 0
);
updateNotificationDots(unread);
}
function updateNotificationDots(forceUnread = null) {
const unread = forceUnread === null
? state.notifications.some(item => !item.read)
: forceUnread;
setVisible(getElement("phone-unread-dot"), unread);
setVisible(getElement("messages-app-dot"), unread);
setVisible(getElement("notification-tab-dot"), unread);
}
function renderChat() {
const container = getElement("chat-messages-list");
if (!container) return;
container.innerHTML = "";
if (!state.messages.length) {
const empty = document.createElement("p");
empty.className = "empty-state";
empty.textContent = "Todavía no hay mensajes. ¡Quizás llegue uno pronto!";
container.appendChild(empty);
return;
}
state.messages.forEach(message => {
const bubble = document.createElement("article");
bubble.className = "chat-message received";
const sender = document.createElement("strong");
sender.textContent = state.contactName;
const text = document.createElement("p");
text.textContent = message.text;
const time = document.createElement("small");
time.textContent = new Date(message.date).toLocaleTimeString(
"es-UY",
{ hour: "2-digit", minute: "2-digit" }
);
bubble.append(sender, text, time);
container.appendChild(bubble);
});
container.scrollTop = container.scrollHeight;
}
function processMessageTimer() {
if (!state.started || state.dead) return;
const now = Date.now();
if (now - state.lastMessageTime < CONFIG.messageInterval) {
return;
}
state.lastMessageTime = now;
const text = randomItem(randomMessages).replace(
"[PLAYER]",
state.playerName
);
state.messages.push({
text,
date: now
});
renderChat();
saveGame();
}
getElement("read-gift-notification")?.addEventListener("click", () => {
const gift = getElement("gift-notification");
gift?.classList.add("hidden");
const notification = state.notifications.find(
item => item.title === "Un regalo para ti"
);
if (notification) notification.read = true;
updateNotificationDots();
saveGame();
});
$$("[data-message-tab]").forEach(button => {
button.addEventListener("click", () => {
const tab = button.dataset.messageTab;
$$("[data-message-tab]").forEach(item => {
const active = item.dataset.messageTab === tab;
item.classList.toggle("active", active);
item.setAttribute("aria-selected", String(active));
});
const notifications = getElement("notifications-list");
const chat = getElement("chat-content");
notifications?.classList.toggle("active", tab === "notifications");
notifications?.classList.toggle("hidden", tab !== "notifications");
chat?.classList.toggle("active", tab === "chat");
chat?.classList.toggle("hidden", tab !== "chat");
if (tab === "notifications") {
state.notifications.forEach(item => {
item.read = true;
});
updateNotificationDots(false);
renderNotifications();
saveGame();
}
});
});
/* ============================================================
25. CAMBIAR NOMBRE DEL CONTACTO
============================================================ */
getElement("edit-contact-name")?.addEventListener("click", () => {
const editor = getElement("contact-name-editor");
const input = getElement("contact-name-input");
if (input) input.value = state.contactName;
setVisible(editor, editor?.classList.contains("hidden"));
});
getElement("save-contact-name")?.addEventListener("click", () => {
const input = getElement("contact-name-input");
const name = input?.value.trim();
if (!name) {
showNotice(
"Nombre no válido",
"Escribe un nombre para el contacto.",
"✏️"
);
return;
}
state.contactName = name;
updateContactName();
setVisible(getElement("contact-name-editor"), false);
saveGame();
});
/* ============================================================
26. ARMARIO
============================================================ */
function openWardrobe() {
renderWardrobe("clothes");
setVisible(getElement("wardrobe-modal"), true);
}
function renderWardrobe(category) {
currentWardrobeCategory = category;
const container = getElement("wardrobe-items");
if (!container) return;
container.innerHTML = "";
const items = category === "clothes"
? state.clothes
: state.accessories;
$$(".wardrobe-tab").forEach(tab => {
tab.classList.toggle(
"active",
tab.dataset.wardrobeTab === category
);
});
if (!items.length) {
const empty = document.createElement("p");
empty.className = "empty-state";
empty.textContent =
"Objeto no adquirido. Puedes comprarlo en la tienda.";
container.appendChild(empty);
return;
}
const catalog = {
sharkCostume: { name: "Disfraz de tiburón", icon: "🦈" },
beeCostume: { name: "Disfraz de abeja", icon: "🐝" },
sunglasses: { name: "Gafas de sol", icon: "🕶️" },
nameCollar: { name: `Collar de ${state.catName}`, icon: "📿" }
};
items.forEach(id => {
const item = catalog[id];
if (!item) return;
const button = document.createElement("button");
button.type = "button";
button.className = "wardrobe-item";
const icon = document.createElement("span");
icon.textContent = item.icon;
const name = document.createElement("strong");
name.textContent = item.name;
button.append(icon, name);
const equipped = category === "clothes"
? state.equippedClothes === id
: state.equippedAccessories === id;
button.classList.toggle("selected", equipped);
button.addEventListener("click", () => {
equipItem(id, category);
});
container.appendChild(button);
});
const preview = getElement("wardrobe-preview");
if (preview) {
preview.textContent =
state.equippedClothes || state.equippedAccessories
? "¡Tu gatito tiene un nuevo estilo! ♡"
: "Tu gatito está usando su aspecto normal.";
}
}
function equipItem(id, category) {
if (category === "clothes") {
state.equippedClothes =
state.equippedClothes === id ? null : id;
} else {
state.equippedAccessories =
state.equippedAccessories === id ? null : id;
}
renderWardrobe(category);
saveGame();
}
$$("[data-wardrobe-tab]").forEach(button => {
button.addEventListener("click", () => {
renderWardrobe(button.dataset.wardrobeTab);
});
});
/* ============================================================
27. SUMINISTROS
============================================================ */
function updateSupplies() {
setText("supplies-cat-name", state.catName || "Tu gatito");
setText("supplies-player-name", state.playerName || "Jugador");
setText("supplies-days", state.gameDay);
setText("supplies-age", getCatAgeText());
setText("supplies-level", state.level);
setText("inventory-normal-food", state.normalFood);
setText("inventory-golden-food", state.goldenFood);
setText("inventory-clothes", state.clothes.length);
setText("inventory-accessories", state.accessories.length);
setText("inventory-bowls", state.bowls);
}
/* ============================================================
28. MODALES Y AVISOS
============================================================ */
function showNotice(title, message, icon = "♡") {
setText("notice-title", title);
setText("notice-message", message);
setText("notice-icon", icon);
setVisible(getElement("notice-modal"), true);
}
getElement("notice-confirm")?.addEventListener("click", () => {
setVisible(getElement("notice-modal"), false);
});
getElement("save-confirm")?.addEventListener("click", () => {
setVisible(getElement("save-modal"), false);
});
$$("[data-close-modal]").forEach(button => {
button.addEventListener("click", () => {
setVisible(
getElement(button.dataset.closeModal),
false
);
});
});
/* ============================================================
29. CLIMA, ESTACIONES Y HORA
============================================================ */
function getSeason(date = new Date()) {
const month = date.getMonth() + 1;
if ([12, 1, 2].includes(month)) return "verano";
if ([3, 4, 5].includes(month)) return "otoño";
if ([6, 7, 8].includes(month)) return "invierno";
return "primavera";
}
function getWalkTime(date = new Date()) {
const hour = date.getHours();
if (hour >= 6 && hour < 18) return "day";
if (hour >= 18 && hour < 21) return "evening";
return "night";
}
function updateWeather() {
const now = new Date();
const season = getSeason(now);
const time = getWalkTime(now);
const labels = {
day: "Día",
evening: "Anochecer",
night: "Noche"
};
const icons = {
day: "☀️",
evening: "🌅",
night: "🌙"
};
let description = "Un día tranquilo para salir a pasear.";
if (time === "night") {
description = "Ya es de noche. Un paseo bajo las estrellas.";
} else if (time === "evening") {
description = "El sol se está escondiendo. ¡Qué lindo atardecer!";
} else if (season === "invierno") {
description = "Hace fresco. ¡Abrígate para salir!";
}
setText("weather-icon", icons[time]);
setText("weather-time-label", labels[time]);
setText(
"weather-season-label",
season.charAt(0).toUpperCase() + season.slice(1)
);
setText("weather-description", description);
}
function updatePhoneClock() {
const now = new Date();
setText(
"phone-clock-time",
now.toLocaleTimeString("es-UY", {
hour: "2-digit",
minute: "2-digit"
})
);
setText(
"phone-clock-date",
`Día de juego ${state.gameDay}`
);
updateWeather();
}
/* ============================================================
30. PASEOS
============================================================ */
function getWalkImage(area = "garden") {
const season = getSeason();
const time = getWalkTime();
const assetSeason = season === "invierno"
? "invierno"
: "primavera";
const suffix = time === "night"
? "-noche"
: time === "evening"
? "-anochecer"
: "";
if (area === "lake") {
if (assetSeason === "invierno") {
return `assets/escenario-paseos/paseo-lagoinvierno${suffix}.png`;
}
if (time === "evening") {
return "assets/escenario-paseos/paseo-lagoprimavera-anocher.png";
}
return `assets/escenario-paseos/paseo-lagoprimavera${suffix}.png`;
}
if (assetSeason === "invierno") {
return `assets/escenario-paseos/paseo-invierno${suffix}.png`;
}
if (time === "night") {
return "assets/escenario-paseos/paseo-primavera-noche.png";
}
if (time === "evening") {
return "assets/escenario-paseos/paseo-primavera-anochecer.png";
}
return ASSETS.springWalk;
}
function startWalk() {
if (currentAction) return;
walkArea = "garden";
animateCat("walk");
setTimeout(() => {
if (state.started && !state.dead) {
changeScene("walk");
updateWalkBackground();
}
}, 650);
}
function updateWalkBackground() {
const image = getElement("walk-background");
if (!image) return;
image.onerror = () => {
image.onerror = null;
image.src = ASSETS.springWalk;
};
image.src = getWalkImage(walkArea);
}
getElement("walk-back-home")?.addEventListener("click", () => {
if (currentAction) return;
walkArea = "garden";
animateCat("walk");
setTimeout(() => {
changeScene("home");
animateCat("idle");
resetCatIdleTimer();
}, 650);
});
getElement("walk-next-area")?.addEventListener("click", () => {
if (currentAction) return;
const anchor = getElement("walk-cat-anchor");
anchor?.animate(
[
{ transform: "translateX(-50%) translateX(0)" },
{ transform: "translateX(-50%) translateX(45px)" },
{ transform: "translateX(-50%) translateX(0)" }
],
{ duration: 800 }
);
walkArea = walkArea === "garden" ? "lake" : "garden";
updateWalkBackground();
setText(
"walk-next-area",
walkArea === "lake" ? "←" : "→"
);
if (walkArea === "lake") {
animateCat("walk");
} else {
animateCat("idle");
}
});
/* ============================================================
31. ACARICIAR AL GATO - BOTÓN VISIBLE Y RONRONEO
============================================================ */
let pettingActive = false;
let pettingStart = 0;
let pettingCooldown = false;
let petButton = null;
function createPettingButton() {
const parent = getElement("screen-game");
if (!parent || petButton) return;
// El escenario necesita ser referencia para el botón absoluto.
if (getComputedStyle(parent).position === "static") {
parent.style.position = "relative";
}
parent.style.overflow = "visible";
petButton = document.createElement("button");
petButton.id = "pet-cat-button";
petButton.type = "button";
petButton.textContent = "♡ Acariciar";
petButton.setAttribute(
"aria-label",
"Acariciar a tu gatito"
);
Object.assign(petButton.style, {
position: "absolute",
left: "51.1%",
top: "88%",
bottom: "auto",
transform: "translate(-50%, -50%)",
zIndex: "35",
display: "inline-flex",
alignItems: "center",
justifyContent: "center",
padding: "11px 23px",
minHeight: "42px",
border: "2px solid #ffffff",
borderRadius: "999px",
background: "#718d68",
color: "#ffffff",
fontSize: "14px",
fontWeight: "800",
fontFamily: "inherit",
boxShadow: "0 5px 15px rgba(40,35,25,.25)",
cursor: "pointer",
pointerEvents: "auto",
touchAction: "manipulation",
whiteSpace: "nowrap"
});
parent.appendChild(petButton);
petButton.addEventListener("click", event => {
event.preventDefault();
event.stopPropagation();
petCatNow();
});
}
function petCatNow() {
if (
currentAction ||
pettingCooldown ||
state.dead ||
!state.started
) {
return;
}
pettingCooldown = true;
// Reproducimos el sonido al pulsar el botón.
playAudio("sound-purr", 4000);
// Animación disponible en el modelo: usamos Idle como
// alternativa porque el GLB no incluye una animación Pet.
animateCat("pet");
addXP(CONFIG.petXP);
setTimeout(() => {
if (!currentAction && state.started && !state.dead) {
animateCat("idle");
resetCatIdleTimer();
}
}, 4000);
const indicator = getElement("cat-action-indicator");
if (indicator) {
indicator.textContent = "♡ Prrrr...";
indicator.classList.remove("hidden");
setTimeout(() => {
if (indicator.textContent === "♡ Prrrr...") {
indicator.textContent = "";
}
}, 4000);
}
if (petButton) {
petButton.disabled = true;
petButton.textContent = "♡ Prrrr...";
petButton.style.opacity = "0.75";
}
setTimeout(() => {
pettingCooldown = false;
if (petButton) {
petButton.disabled = false;
petButton.textContent = "♡ Acariciar";
petButton.style.opacity = "1";
}
}, 4000);
announce(
`Has acariciado a ${state.catName}. ¡Ganaste ${CONFIG.petXP} XP!`
);
}
// Conservamos la posibilidad de acariciar tocando directamente al gato.
function startPetting(event) {
if (event.target.closest("#pet-cat-button")) return;
if (
currentAction ||
pettingActive ||
pettingCooldown ||
state.dead ||
!state.started
) {
return;
}
pettingActive = true;
pettingStart = Date.now();
}
function stopPetting() {
if (!pettingActive) return;
pettingActive = false;
const duration = Date.now() - pettingStart;
if (duration >= 450) {
petCatNow();
}
}
const pettingArea = getElement("petting-interaction");
pettingArea?.addEventListener("pointerdown", startPetting);
pettingArea?.addEventListener("pointerup", stopPetting);
pettingArea?.addEventListener("pointercancel", stopPetting);
createPettingButton();
/* ============================================================
32. SONIDOS ESPONTÁNEOS
============================================================ */
function randomCatSound() {
if (!state.started || state.dead || currentAction) return;
if (Math.random() < 0.12) {
playAudio("sound-meow");
}
}
/* ============================================================
33. RESTAURAR PARTIDA
============================================================ */
function restoreGiftState() {
const gift = getElement("gift-object");
if (!gift) return;
if (state.letterRead) {
gift.classList.remove("gift-locked");
gift.style.opacity = "1";
gift.style.cursor = "pointer";
gift.setAttribute("role", "button");
gift.setAttribute("tabindex", "0");
gift.setAttribute("aria-label", "Abrir regalo");
setText("gift-caption", "¡Ahora puedes abrir tu regalo!");
} else {
gift.classList.add("gift-locked");
gift.style.cursor = "not-allowed";
gift.removeAttribute("role");
gift.removeAttribute("tabindex");
gift.removeAttribute("aria-label");
setText("gift-caption", "Primero debes leer la carta.");
}
}
function restoreEggCracks() {
$$(".egg-crack").forEach((crack, index) => {
crack.style.opacity = index < state.eggClicks ? "1" : "0";
});
setText("egg-progress", `${state.eggClicks} / 4`);
}
function restoreVisualState() {
updatePlayerNames();
updateHUD();
updateSupplies();
updateContactName();
renderNotifications();
renderChat();
restoreGiftState();
restoreEggCracks();
if (state.giftOpened && !state.catName) {
showScreen("screen-cat-name");
load3DModels();
}
if (state.giftOpened && state.catName && !state.started) {
showScreen("screen-game-tutorial");
renderGameTutorial();
}
}
/* ============================================================
34. FONDO EXTENDIDO DE ESCENARIOS
============================================================ */
function updateSceneBackdrop() {
const world = getElement("world-container");
const activeScene = $(
"#world-container .game-scene.active"
);
if (!world || !activeScene) return;
const image = $(".scene-background", activeScene);
if (!image || !image.src) {
world.style.removeProperty("--scene-backdrop-image");
return;
}
world.style.setProperty(
"--scene-backdrop-image",
`url("${image.src}")`
);
}
function observeSceneChanges() {
const scenes = $$("#world-container .game-scene");
if (!scenes.length) return;
const observer = new MutationObserver(updateSceneBackdrop);
scenes.forEach(scene => {
observer.observe(scene, {
attributes: true,
attributeFilter: ["class"]
});
});
updateSceneBackdrop();
}
/* ============================================================
35. CIERRES Y VISIBILIDAD
============================================================ */
document.addEventListener("keydown", event => {
if (event.key !== "Escape") return;
closePhone();
if (!getElement("letter-modal")?.classList.contains("hidden")) {
closeLetter();
}
setVisible(getElement("wardrobe-modal"), false);
setVisible(getElement("supplies-modal"), false);
setVisible(getElement("notice-modal"), false);
setVisible(getElement("save-modal"), false);
setVisible(getElement("more-menu"), false);
});
getElement("phone-overlay")?.addEventListener("click", event => {
if (event.target === getElement("phone-overlay")) {
closePhone();
}
});
document.addEventListener("visibilitychange", () => {
if (document.visibilityState === "hidden") {
saveGame();
} else if (state.started) {
processNeeds();
updateHUD();
}
});
window.addEventListener("beforeunload", () => {
saveGame();
});
/* ============================================================
36. INICIALIZACIÓN FINAL
============================================================ */
function bootGame() {
initializeGame();
initializeCatNameForm();
const saved = loadSavedGame();
if (saved) {
restoreVisualState();
// Siempre se solicita el nombre al volver a entrar; al enviarlo,
// el formulario recupera la pantalla exacta de la partida.
showScreen("screen-intro");
} else {
showScreen("screen-intro");
}
updateContactName();
updateHUD();
updatePhoneClock();
observeSceneChanges();
placeCatForScene(currentScene);
console.log("Navidad de Tomás: juego inicializado.");
}
bootGame();
