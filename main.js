import { setupCanvas, startAnimation, createVisualNote, releaseVisualNote, removeVisualNote } from './cool_feature.js';

let audioCtx;
let globalGain;
let compressor;

let currentMode = 'additive';

let additivePartialCount = 4;
let additivePartialAmplitudes = [1.0, 0.5, 0.25, 0.12];

let amModFreq = 8;
let amModDepth = 0.5;

let fmModFreq = 200;
let fmModIndex = 300;

let attackTime = 0.01;
let decayTime = 0.08;
let sustainLevel = 0.35;
let releaseTime = 0.15;
const basePeak = 0.35;

let lfoRate = 4;
let lfoDepth = 0.3;
let lfoEnabled = true;
let lfoNode = null;
let lfoGainNode = null;

document.addEventListener("DOMContentLoaded", function () {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();

    compressor = audioCtx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-24, audioCtx.currentTime);
    compressor.knee.setValueAtTime(30, audioCtx.currentTime);
    compressor.ratio.setValueAtTime(12, audioCtx.currentTime);
    compressor.attack.setValueAtTime(0.003, audioCtx.currentTime);
    compressor.release.setValueAtTime(0.25, audioCtx.currentTime);
    compressor.connect(audioCtx.destination);

    globalGain = audioCtx.createGain();
    globalGain.gain.setValueAtTime(0.8, audioCtx.currentTime);
    globalGain.connect(compressor);

    initLFO();
    bindControls();
    setupCanvas();
    startAnimation();
});

function initLFO() {
    lfoNode = audioCtx.createOscillator();
    lfoNode.type = 'sine';
    lfoNode.frequency.setValueAtTime(lfoRate, audioCtx.currentTime);

    lfoGainNode = audioCtx.createGain();
    lfoGainNode.gain.setValueAtTime(lfoEnabled ? lfoDepth : 0, audioCtx.currentTime);

    lfoNode.connect(lfoGainNode);
    lfoGainNode.connect(globalGain.gain);
    lfoNode.start();
}

function bindControls() {
    var modeSelect = document.getElementById('synthMode');
    if (modeSelect) {
        modeSelect.addEventListener('change', function (e) {
            currentMode = e.target.value;
        });
    }

    bindSlider('additivePartials', function (v) {
        additivePartialCount = parseInt(v);
        var defaultAmps = [1.0, 0.5, 0.25, 0.12, 0.08, 0.06, 0.04, 0.03];
        additivePartialAmplitudes = defaultAmps.slice(0, additivePartialCount);
    });
    bindSlider('amModFreqSlider', function (v) { amModFreq = parseFloat(v); });
    bindSlider('amModDepthSlider', function (v) { amModDepth = parseFloat(v); });
    bindSlider('fmModFreqSlider', function (v) { fmModFreq = parseFloat(v); });
    bindSlider('fmModIndexSlider', function (v) { fmModIndex = parseFloat(v); });
    bindSlider('attackSlider', function (v) { attackTime = parseFloat(v); });
    bindSlider('decaySlider', function (v) { decayTime = parseFloat(v); });
    bindSlider('sustainSlider', function (v) { sustainLevel = parseFloat(v); });
    bindSlider('releaseSlider', function (v) { releaseTime = parseFloat(v); });
    bindSlider('lfoRateSlider', function (v) {
        lfoRate = parseFloat(v);
        if (lfoNode) lfoNode.frequency.setValueAtTime(lfoRate, audioCtx.currentTime);
    });
    bindSlider('lfoDepthSlider', function (v) {
        lfoDepth = parseFloat(v);
        if (lfoGainNode) lfoGainNode.gain.setValueAtTime(lfoEnabled ? lfoDepth : 0, audioCtx.currentTime);
    });

    var lfoToggle = document.getElementById('lfoToggle');
    if (lfoToggle) {
        lfoToggle.addEventListener('change', function (e) {
            lfoEnabled = e.target.checked;
            if (lfoGainNode) lfoGainNode.gain.setValueAtTime(lfoEnabled ? lfoDepth : 0, audioCtx.currentTime);
        });
    }

    var volumeSlider = document.getElementById('volumeSlider');
    if (volumeSlider) {
        volumeSlider.addEventListener('input', function (e) {
            var val = parseFloat(e.target.value);
            if (globalGain) globalGain.gain.setValueAtTime(val, audioCtx.currentTime);
            updateLabel('volumeSlider', val);
        });
    }
}

function bindSlider(id, callback) {
    var el = document.getElementById(id);
    if (el) {
        el.addEventListener('input', function (e) {
            callback(e.target.value);
            updateLabel(id, e.target.value);
        });
    }
}

function updateLabel(id, value) {
    var label = document.getElementById(id + 'Val');
    if (label) label.textContent = value;
}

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

const activeNotes = {};

function keyDown(event) {
    if (event.repeat) return;
    if (audioCtx?.state === "suspended") audioCtx.resume();

    const key = (event.detail || event.which).toString();

    if (keyboardFrequencyMap[key]) {
        if (activeNotes[key]) {
            stopNote(key);
        }
        playNote(key);
    }
}

function keyUp(event) {
    const key = (event.detail || event.which).toString();
    if (keyboardFrequencyMap[key] && activeNotes[key]) {
        releaseNote(key);
    }
}

function stopNote(key) {
    const note = activeNotes[key];
    if (!note) return;
    note.oscillators.forEach(function (o) {
        o.onended = null;
        o.stop();
    });
    note.gainNode.disconnect();
    removeVisualNote(key);
    delete activeNotes[key];
}

function releaseNote(key) {
    const note = activeNotes[key];
    if (!note) return;

    const now = audioCtx.currentTime;
    note.gainNode.gain.cancelScheduledValues(now);
    note.gainNode.gain.setValueAtTime(note.gainNode.gain.value, now);
    note.gainNode.gain.setTargetAtTime(0.0001, now, releaseTime / 3);

    note.oscillators.forEach(function (o) {
        o.stop(now + releaseTime * 3);
    });

    releaseVisualNote(key);

    var firstOsc = note.oscillators[0];
    firstOsc.onended = function () {
        delete activeNotes[key];
        removeVisualNote(key);
    };
}

function updateGains() {
    var N = Object.keys(activeNotes).length;
    if (N === 0) return;
    var scaled = basePeak / N;
    var now = audioCtx.currentTime;
    for (var k in activeNotes) {
        var note = activeNotes[k];
        note.gainNode.gain.cancelScheduledValues(now);
        note.gainNode.gain.setValueAtTime(note.gainNode.gain.value, now);
        note.gainNode.gain.exponentialRampToValueAtTime(scaled * sustainLevel, now + 0.05);
    }
}

function playNote(key) {
    var freq = keyboardFrequencyMap[key];
    var now = audioCtx.currentTime;
    var N = Object.keys(activeNotes).length + 1;
    var scaledPeak = basePeak / N;

    var noteGain = audioCtx.createGain();
    noteGain.gain.setValueAtTime(0.00001, now);
    noteGain.gain.exponentialRampToValueAtTime(scaledPeak, now + attackTime);
    noteGain.gain.exponentialRampToValueAtTime(Math.max(scaledPeak * sustainLevel, 0.0001), now + attackTime + decayTime);
    noteGain.connect(globalGain);

    var oscillators = [];

    if (currentMode === 'additive') {
        oscillators = createAdditiveSynth(freq, noteGain, now);
    } else if (currentMode === 'am') {
        oscillators = createAMSynth(freq, noteGain, now);
    } else if (currentMode === 'fm') {
        oscillators = createFMSynth(freq, noteGain, now);
    }

    activeNotes[key] = { oscillators: oscillators, gainNode: noteGain };
    updateGains();
    createVisualNote(key, freq);
}

function createAdditiveSynth(freq, noteGain, now) {
    var oscillators = [];
    var totalAmp = additivePartialAmplitudes.reduce(function (sum, a) { return sum + a; }, 0);

    for (var i = 0; i < additivePartialCount; i++) {
        var osc = audioCtx.createOscillator();
        var partialGain = audioCtx.createGain();

        var amp = (additivePartialAmplitudes[i] || (1.0 / (i + 1))) / totalAmp;
        partialGain.gain.setValueAtTime(amp, now);

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq * (i + 1), now);
        osc.connect(partialGain);
        partialGain.connect(noteGain);
        osc.start(now);
        oscillators.push(osc);
    }

    return oscillators;
}

function createAMSynth(freq, noteGain, now) {
    var carrier = audioCtx.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(freq, now);

    var carrierAmpGain = audioCtx.createGain();
    carrierAmpGain.gain.setValueAtTime(1.0 - amModDepth, now);

    carrier.connect(carrierAmpGain);
    carrierAmpGain.connect(noteGain);

    var modulator = audioCtx.createOscillator();
    modulator.type = 'sine';
    modulator.frequency.setValueAtTime(amModFreq, now);

    var modGain = audioCtx.createGain();
    modGain.gain.setValueAtTime(amModDepth, now);

    modulator.connect(modGain);
    modGain.connect(carrierAmpGain.gain);

    carrier.start(now);
    modulator.start(now);

    return [carrier, modulator];
}

function createFMSynth(freq, noteGain, now) {
    var carrier = audioCtx.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(freq, now);

    carrier.connect(noteGain);

    var modulator = audioCtx.createOscillator();
    modulator.type = 'sine';
    modulator.frequency.setValueAtTime(fmModFreq, now);

    var modGain = audioCtx.createGain();
    modGain.gain.setValueAtTime(fmModIndex, now);

    modulator.connect(modGain);
    modGain.connect(carrier.frequency);

    carrier.start(now);
    modulator.start(now);

    return [carrier, modulator];
}
