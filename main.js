import { setupCanvas, startAnimation, createVisualNote, releaseVisualNote, removeVisualNote } from './cool_feature.js';


let audioCtx;
let globalGain;
let currentWaveform = document.getElementById("waveform").value;

document.addEventListener("DOMContentLoaded", function(event) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    globalGain = audioCtx.createGain();
    globalGain.gain.setValueAtTime(0.8, audioCtx.currentTime);
    globalGain.connect(audioCtx.destination);

    document.getElementById("waveform").addEventListener("change", function(e) {
        currentWaveform = e.target.value;
    });

    setupCanvas();
    startAnimation();
});

const keyboardFrequencyMap = {
    '90': 261.625565300598634,  //Z - C
    '83': 277.182630976872096, //S - C#
    '88': 293.664767917407560,  //X - D
    '68': 311.126983722080910, //D - D#
    '67': 329.627556912869929,  //C - E
    '86': 349.228231433003884,  //V - F
    '71': 369.994422711634398, //G - F#
    '66': 391.995435981749294,  //B - G
    '72': 415.304697579945138, //H - G#
    '78': 440.000000000000000,  //N - A
    '74': 466.163761518089916, //J - A#
    '77': 493.883301256124111,  //M - B
    '81': 523.251130601197269,  //Q - C
    '50': 554.365261953744192, //2 - C#
    '87': 587.329535834815120,  //W - D
    '51': 622.253967444161821, //3 - D#
    '69': 659.255113825739859,  //E - E
    '82': 698.456462866007768,  //R - F
    '53': 739.988845423268797, //5 - F#
    '84': 783.990871963498588,  //T - G
    '54': 830.609395159890277, //6 - G#
    '89': 880.000000000000000,  //Y - A
    '55': 932.327523036179832, //7 - A#
    '85': 987.766602512248223,  //U - B
};

window.addEventListener('keydown', keyDown, false);
window.addEventListener('keyup', keyUp, false);

const activeOscillators = {}
const releaseTime = 0.15; //seconds
const attackTime = 0.01; 
const decayTime = 0.08;
const sustainLevel = 0.35;
const basePeak = 0.35;

/**
 * Handles keydown events to start playing a note.
 * @param {object} event The event object from the keydown event.
 */
function keyDown(event) {
    if (event.repeat){
        return;
    }
    if (audioCtx?.state === "suspended"){
        audioCtx.resume();
    }
    const key = (event.detail || event.which).toString();
    
    if (keyboardFrequencyMap[key]) {
        // If note is already playing, stop it first
        if (activeOscillators[key]) {
            const { osc, gain } = activeOscillators[key];
            osc.onended = null; // Prevent cleanup from happening
            osc.stop();
            gain.disconnect();
            removeVisualNote(key); // Clean up visualization too
            delete activeOscillators[key];
        }
        playNote(key);
    }
}

function keyUp(event) {
    const key = (event.detail || event.which).toString();
    if (keyboardFrequencyMap[key] && activeOscillators[key]) {
        const now = audioCtx.currentTime;
        const { osc, gain } = activeOscillators[key];
        gain.gain.cancelScheduledValues(now);
        gain.gain.setTargetAtTime(0.0001, now, releaseTime / 3);
        osc.stop(now + releaseTime * 3);
        
        releaseVisualNote(key);
        osc.onended = () => {
            delete activeOscillators[key];
            removeVisualNote(key);
        };
    }
}

// function keyUp(event) {
//     const key = (event.detail || event.which).toString();
//     if (keyboardFrequencyMap[key] && activeOscillators[key]) {
//         const now = audioCtx.currentTime;
//         const { osc, gain } = activeOscillators[key];
//         gain.gain.cancelScheduledValues(now);
//         gain.gain.setTargetAtTime(0.0001, now, releaseTime / 3);
//         osc.stop(now + releaseTime + 0.02);
//         // Defer delete until after release completes
//         // osc.onended = () => {
//         //     osc.disconnect();
//         //     gain.disconnect();
//         //     delete activeOscillators[key];
//         // };
//         delete activeOscillators[key];
//     }
// }

function updateGains(){
    let N = Object.keys(activeOscillators).length;
    if (N === 0){
        return;
    }
    const Scaled = basePeak / N;
    const now = audioCtx.currentTime;
    for (const key in activeOscillators){
        const {gain} = activeOscillators[key];
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(gain.gain.value, now);
        gain.gain.exponentialRampToValueAtTime(Scaled * sustainLevel, now + 0.05);
    }
}
function playNote(key) {
    const osc = audioCtx.createOscillator();
    const noteGain = audioCtx.createGain();

    const N = Object.keys(activeOscillators).length + 1; // +1 for the note we're adding
    const scaledPeak = basePeak / N;

    const now = audioCtx.currentTime;

    noteGain.gain.setValueAtTime(0.00001, now); // Increased gain value
    noteGain.gain.exponentialRampToValueAtTime(scaledPeak, now + attackTime);
    noteGain.gain.exponentialRampToValueAtTime(scaledPeak * sustainLevel, now + attackTime + decayTime);
    

    noteGain.connect(globalGain);
    osc.connect(noteGain);

    osc.frequency.setValueAtTime(keyboardFrequencyMap[key], now);
    osc.type = currentWaveform; // Choose your favorite waveform
    osc.start();
    activeOscillators[key] = { osc: osc, gain: noteGain };

    updateGains();
    createVisualNote(key, keyboardFrequencyMap[key]);

}
