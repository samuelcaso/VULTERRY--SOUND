let audioContext;
let currentBeat = null;
let currentBeatSource = null;
let isPlaying = false;
let visualizerAnimation;
let particles = [];
let analyser;
let dataArray;

const uploadArea = document.getElementById('uploadArea');
const fileInput = document.getElementById('fileInput');
const promptInput = document.getElementById('promptInput');
const generateBtn = document.getElementById('generateBtn');
const loading = document.getElementById('loading');
const beatControls = document.getElementById('beatControls');
const playPauseBtn = document.getElementById('playPauseBtn');
const shareBtn = document.getElementById('shareBtn');
const downloadBtn = document.getElementById('downloadBtn');
const beatDetails = document.getElementById('beatDetails');
const canvas = document.getElementById('visualizer');
const ctx = canvas.getContext('2d');

// Advanced controls
const advancedControls = document.getElementById('advancedControls');
const advancedToggleBtn = document.getElementById('advancedToggleBtn');
const genreSelect = document.getElementById('genreSelect');
const tempoSlider = document.getElementById('tempoSlider');
const tempoValue = document.getElementById('tempoValue');
const tempoDetectBtn = document.getElementById('tempoDetectBtn');

let uploadedFile = null;
let currentPrompt = '';
let detectedBPM = 120;
let selectedInstruments = {
    kick: true,
    snare: true,
    hihat: true,
    bass: false,
    pad: false,
    lead: false
};

// Initialize
function init() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    
    window.addEventListener('resize', () => {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
    });
    
    // Check for shared beat in URL
    checkForSharedBeat();
    
    // Setup advanced controls
    setupAdvancedControls();
}

// Advanced Controls Setup
function setupAdvancedControls() {
    // Toggle advanced controls
    advancedToggleBtn.addEventListener('click', () => {
        const isVisible = advancedControls.style.display === 'block';
        advancedControls.style.display = isVisible ? 'none' : 'block';
        advancedToggleBtn.textContent = isVisible ? 'Opciones Avanzadas' : 'Ocultar Opciones';
    });
    
    // Tempo slider
    tempoSlider.addEventListener('input', (e) => {
        detectedBPM = parseInt(e.target.value);
        tempoValue.textContent = detectedBPM;
    });
    
    // Auto-detect tempo
    tempoDetectBtn.addEventListener('click', async () => {
        if (uploadedFile) {
            tempoDetectBtn.textContent = 'Detectando...';
            try {
                const analysis = await analyzeAudio(uploadedFile);
                detectedBPM = analysis.bpm;
                tempoSlider.value = detectedBPM;
                tempoValue.textContent = detectedBPM;
                tempoDetectBtn.textContent = 'Detectado ✓';
                setTimeout(() => {
                    tempoDetectBtn.textContent = 'Auto-detectar';
                }, 2000);
            } catch (error) {
                tempoDetectBtn.textContent = 'Error';
                setTimeout(() => {
                    tempoDetectBtn.textContent = 'Auto-detectar';
                }, 2000);
            }
        }
    });
    
    // Instrument checkboxes
    const checkboxes = document.querySelectorAll('.instrument-checkbox input');
    checkboxes.forEach((checkbox, index) => {
        const instruments = ['kick', 'snare', 'hihat', 'bass', 'pad', 'lead'];
        checkbox.addEventListener('change', (e) => {
            selectedInstruments[instruments[index]] = e.target.checked;
        });
    });
}

// File upload handlers
uploadArea.addEventListener('click', () => fileInput.click());
uploadArea.addEventListener('dragover', (e) => {
    e.preventDefault();
    uploadArea.classList.add('dragover');
});
uploadArea.addEventListener('dragleave', () => {
    uploadArea.classList.remove('dragover');
});
uploadArea.addEventListener('drop', (e) => {
    e.preventDefault();
    uploadArea.classList.remove('dragover');
    handleFile(e.dataTransfer.files[0]);
});

fileInput.addEventListener('change', (e) => {
    handleFile(e.target.files[0]);
});

function handleFile(file) {
    if (file && file.type.includes('audio')) {
        uploadedFile = file;
        uploadArea.innerHTML = `
            <div class="upload-text">
                ✓ ${file.name}<br>
                <small style="opacity: 0.5;">Archivo cargado correctamente</small>
            </div>
        `;
        
        // Show advanced controls after file upload
        advancedControls.style.display = 'block';
        advancedToggleBtn.textContent = 'Ocultar Opciones';
        
        checkGenerateButton();
    }
}

promptInput.addEventListener('input', () => {
    currentPrompt = promptInput.value.trim();
    checkGenerateButton();
});

function checkGenerateButton() {
    generateBtn.disabled = !uploadedFile || !currentPrompt;
}

// Audio analysis
async function analyzeAudio(file) {
    if (!audioContext) {
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
    }
    
    const arrayBuffer = await file.arrayBuffer();
    const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
    
    // Simple BPM detection
    const channelData = audioBuffer.getChannelData(0);
    const sampleRate = audioBuffer.sampleRate;
    const bpm = detectBPM(channelData, sampleRate);
    
    return {
        bpm: bpm,
        duration: audioBuffer.duration,
        sampleRate: sampleRate
    };
}

function detectBPM(channelData, sampleRate) {
    const windowSize = Math.floor(sampleRate * 0.1); // 100ms windows
    const beats = [];
    
    for (let i = 0; i < channelData.length - windowSize; i += windowSize) {
        let energy = 0;
        for (let j = 0; j < windowSize; j++) {
            energy += Math.abs(channelData[i + j]);
        }
        beats.push(energy / windowSize);
    }
    
    // Find peaks and estimate BPM (simplified)
    const threshold = Math.max(...beats) * 0.7;
    const peaks = beats.map((energy, i) => energy > threshold ? i : -1).filter(i => i >= 0);
    
    if (peaks.length < 2) return 120; // Default BPM
    
    const intervals = [];
    for (let i = 1; i < peaks.length; i++) {
        intervals.push(peaks[i] - peaks[i-1]);
    }
    
    const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;
    const bpm = Math.round((60 * 10) / avgInterval); // 10 windows per second
    
    return Math.max(80, Math.min(180, bpm)); // Clamp between 80-180 BPM
}

// Beat generation
generateBtn.addEventListener('click', async () => {
    if (!uploadedFile || !currentPrompt) return;
    
    loading.style.display = 'flex';
    generateBtn.disabled = true;
    
    try {
        // Use manual BPM if set, otherwise auto-detect
        if (tempoSlider.value != 120 || uploadedFile) {
            const analysis = await analyzeAudio(uploadedFile);
            if (tempoSlider.value == 120) {
                detectedBPM = analysis.bpm;
                tempoSlider.value = detectedBPM;
                tempoValue.textContent = detectedBPM;
            } else {
                detectedBPM = parseInt(tempoSlider.value);
            }
        }
        
        const selectedGenre = genreSelect.value;
        await generateBeat(currentPrompt, detectedBPM, selectedGenre);
        
        loading.style.display = 'none';
        beatControls.style.display = 'flex';
        
        beatDetails.innerHTML = `
            BPM: ${detectedBPM} | Género: ${selectedGenre.toUpperCase()} | Estilo: ${currentPrompt.toUpperCase()}
        `;
        
    } catch (error) {
        console.error('Error:', error);
        loading.style.display = 'none';
        generateBtn.disabled = false;
    }
});

async function generateBeat(prompt, bpm, genre = 'auto') {
    if (!audioContext) {
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
    }
    
    const beatLength = 60 / bpm * 4; // 4 beats
    const sampleRate = audioContext.sampleRate;
    const bufferSize = Math.floor(sampleRate * beatLength);
    
    const buffer = audioContext.createBuffer(2, bufferSize, sampleRate); // Stereo
    const leftChannel = buffer.getChannelData(0);
    const rightChannel = buffer.getChannelData(1);
    
    // Generate beat based on prompt and genre
    const style = getStyleConfig(prompt.toLowerCase(), genre);
    
    // Add instruments based on selection
    if (selectedInstruments.kick) {
        for (let beat = 0; beat < 4; beat++) {
            const kickTime = beat * (60 / bpm);
            addKick(leftChannel, rightChannel, kickTime, sampleRate, style);
        }
    }
    
    if (selectedInstruments.hihat) {
        for (let beat = 0; beat < 8; beat++) {
            const hihatTime = beat * (60 / bpm / 2);
            addHiHat(leftChannel, rightChannel, hihatTime, sampleRate, style);
        }
    }
    
    if (selectedInstruments.snare) {
        addSnare(leftChannel, rightChannel, 60/bpm, sampleRate, style);
        addSnare(leftChannel, rightChannel, 60/bpm * 3, sampleRate, style);
    }
    
    if (selectedInstruments.bass) {
        addBass(leftChannel, rightChannel, bpm, sampleRate, style);
    }
    
    if (selectedInstruments.pad) {
        addPad(leftChannel, rightChannel, bpm, sampleRate, style);
    }
    
    if (selectedInstruments.lead) {
        addLead(leftChannel, rightChannel, bpm, sampleRate, style);
    }
    
    currentBeat = buffer;
    setupVisualizer();
}

function getStyleConfig(prompt, genre = 'auto') {
    const genreConfigs = {
        trap: { kickFreq: 50, kickDecay: 0.4, hihatBrightness: 0.7, bassFreq: 40 },
        house: { kickFreq: 65, kickDecay: 0.3, hihatBrightness: 0.5, bassFreq: 60 },
        techno: { kickFreq: 70, kickDecay: 0.2, hihatBrightness: 0.8, bassFreq: 65 },
        ambient: { kickFreq: 45, kickDecay: 0.8, hihatBrightness: 0.3, bassFreq: 35 },
        drill: { kickFreq: 55, kickDecay: 0.3, hihatBrightness: 0.6, bassFreq: 45 },
        lofi: { kickFreq: 60, kickDecay: 0.5, hihatBrightness: 0.4, bassFreq: 50 },
        dubstep: { kickFreq: 80, kickDecay: 0.2, hihatBrightness: 0.9, bassFreq: 30 }
    };
    
    const promptConfigs = {
        oscuro: { kickFreq: 60, kickDecay: 0.3, hihatBrightness: 0.3, bassFreq: 35 },
        cielo: { kickFreq: 80, kickDecay: 0.5, hihatBrightness: 0.8, bassFreq: 70 },
        etéreo: { kickFreq: 70, kickDecay: 0.7, hihatBrightness: 0.6, bassFreq: 55 },
        limbo: { kickFreq: 50, kickDecay: 0.2, hihatBrightness: 0.4, bassFreq: 40 },
        default: { kickFreq: 65, kickDecay: 0.4, hihatBrightness: 0.5, bassFreq: 50 }
    };
    
    // Priority: genre > prompt > default
    let config = promptConfigs.default;
    
    if (genre !== 'auto' && genreConfigs[genre]) {
        config = { ...config, ...genreConfigs[genre] };
    }
    
    for (const key in promptConfigs) {
        if (prompt.includes(key)) {
            config = { ...config, ...promptConfigs[key] };
            break;
        }
    }
    
    return config;
}

function addKick(leftChannel, rightChannel, startTime, sampleRate, style) {
    const startSample = Math.floor(startTime * sampleRate);
    const duration = 0.15;
    const samples = Math.floor(duration * sampleRate);
    
    for (let i = 0; i < samples && startSample + i < leftChannel.length; i++) {
        const t = i / sampleRate;
        const envelope = Math.exp(-t / style.kickDecay);
        const freq = style.kickFreq * (1 - t * 2);
        const sample = Math.sin(2 * Math.PI * freq * t) * envelope * 0.3;
        leftChannel[startSample + i] += sample;
        rightChannel[startSample + i] += sample;
    }
}

function addHiHat(leftChannel, rightChannel, startTime, sampleRate, style) {
    const startSample = Math.floor(startTime * sampleRate);
    const duration = 0.05;
    const samples = Math.floor(duration * sampleRate);
    
    for (let i = 0; i < samples && startSample + i < leftChannel.length; i++) {
        const t = i / sampleRate;
        const envelope = Math.exp(-t / 0.02);
        const noise = (Math.random() - 0.5) * 2;
        const filtered = noise * style.hihatBrightness;
        const sample = filtered * envelope * 0.1;
        
        // Pan hi-hats slightly
        leftChannel[startSample + i] += sample * 0.8;
        rightChannel[startSample + i] += sample * 1.2;
    }
}

function addSnare(leftChannel, rightChannel, startTime, sampleRate, style) {
    const startSample = Math.floor(startTime * sampleRate);
    const duration = 0.1;
    const samples = Math.floor(duration * sampleRate);
    
    for (let i = 0; i < samples && startSample + i < leftChannel.length; i++) {
        const t = i / sampleRate;
        const envelope = Math.exp(-t / 0.05);
        const tone = Math.sin(2 * Math.PI * 200 * t);
        const noise = (Math.random() - 0.5) * 2;
        const sample = (tone * 0.3 + noise * 0.7) * envelope * 0.2;
        leftChannel[startSample + i] += sample;
        rightChannel[startSample + i] += sample;
    }
}

function addBass(leftChannel, rightChannel, bpm, sampleRate, style) {
    const beatLength = 60 / bpm;
    for (let beat = 0; beat < 4; beat++) {
        const startTime = beat * beatLength;
        const startSample = Math.floor(startTime * sampleRate);
        const duration = beatLength * 0.8;
        const samples = Math.floor(duration * sampleRate);
        
        for (let i = 0; i < samples && startSample + i < leftChannel.length; i++) {
            const t = i / sampleRate;
            const envelope = Math.exp(-t / 0.3);
            const sample = Math.sin(2 * Math.PI * style.bassFreq * t) * envelope * 0.15;
            leftChannel[startSample + i] += sample;
            rightChannel[startSample + i] += sample;
        }
    }
}

function addPad(leftChannel, rightChannel, bpm, sampleRate, style) {
    const beatLength = 60 / bpm * 4; // Full loop
    const samples = Math.floor(beatLength * sampleRate);
    
    for (let i = 0; i < samples && i < leftChannel.length; i++) {
        const t = i / sampleRate;
        const freq1 = 220; // A3
        const freq2 = 330; // E4
        const envelope = 0.5 + 0.3 * Math.sin(2 * Math.PI * t / beatLength);
        
        const pad1 = Math.sin(2 * Math.PI * freq1 * t) * 0.05;
        const pad2 = Math.sin(2 * Math.PI * freq2 * t) * 0.05;
        
        leftChannel[i] += pad1 * envelope;
        rightChannel[i] += pad2 * envelope;
    }
}

function addLead(leftChannel, rightChannel, bpm, sampleRate, style) {
    const beatLength = 60 / bpm;
    const melody = [440, 523, 659, 523]; // A4, C5, E5, C5
    
    for (let beat = 0; beat < 4; beat++) {
        const startTime = beat * beatLength;
        const startSample = Math.floor(startTime * sampleRate);
        const duration = beatLength * 0.6;
        const samples = Math.floor(duration * sampleRate);
        
        const freq = melody[beat];
        
        for (let i = 0; i < samples && startSample + i < leftChannel.length; i++) {
            const t = i / sampleRate;
            const envelope = Math.exp(-t / 0.2);
            const sample = Math.sin(2 * Math.PI * freq * t) * envelope * 0.08;
            
            // Pan lead slightly to right
            leftChannel[startSample + i] += sample * 0.7;
            rightChannel[startSample + i] += sample * 1.0;
        }
    }
}

// Playback controls
playPauseBtn.addEventListener('click', () => {
    if (isPlaying) {
        stopBeat();
    } else {
        playBeat();
    }
});

function playBeat() {
    if (!currentBeat) return;
    
    const source = audioContext.createBufferSource();
    source.buffer = currentBeat;
    source.connect(audioContext.destination);
    source.loop = true;
    source.start();
    
    currentBeatSource = source;
    isPlaying = true;
    playPauseBtn.textContent = '⏸';
    
    startVisualizer();
}

function stopBeat() {
    if (currentBeatSource) {
        currentBeatSource.stop();
        currentBeatSource = null;
    }
    isPlaying = false;
    playPauseBtn.textContent = '▶';
    stopVisualizer();
}

// Visualizer
function setupVisualizer() {
    analyser = audioContext.createAnalyser();
    analyser.fftSize = 256;
    dataArray = new Uint8Array(analyser.frequencyBinCount);
}

function startVisualizer() {
    if (!analyser) return;
    
    if (currentBeatSource) {
        currentBeatSource.connect(analyser);
    }
    
    visualizerAnimation = requestAnimationFrame(drawVisualizer);
}

function stopVisualizer() {
    if (visualizerAnimation) {
        cancelAnimationFrame(visualizerAnimation);
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
}

function drawVisualizer() {
    if (!isPlaying) return;
    
    analyser.getByteFrequencyData(dataArray);
    
    ctx.fillStyle = 'rgba(0, 0, 0, 0.1)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // Draw geometric shapes based on audio data
    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2;
    
    // Get style colors based on prompt
    const colors = getVisualizerColors(currentPrompt.toLowerCase());
    
    for (let i = 0; i < dataArray.length; i += 4) {
        const value = dataArray[i] / 255;
        const angle = (i / dataArray.length) * Math.PI * 2;
        const radius = 50 + value * 200;
        
        const x = centerX + Math.cos(angle) * radius;
        const y = centerY + Math.sin(angle) * radius;
        
        ctx.beginPath();
        ctx.arc(x, y, value * 10 + 2, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${colors.r}, ${colors.g}, ${colors.b}, ${value})`;
        ctx.fill();
    }
    
    // Add central pulsing circle
    const avgValue = dataArray.reduce((a, b) => a + b) / dataArray.length / 255;
    ctx.beginPath();
    ctx.arc(centerX, centerY, 20 + avgValue * 50, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(${colors.r}, ${colors.g}, ${colors.b}, 0.8)`;
    ctx.lineWidth = 2;
    ctx.stroke();
    
    visualizerAnimation = requestAnimationFrame(drawVisualizer);
}

function getVisualizerColors(prompt) {
    const colorSchemes = {
        oscuro: { r: 100, g: 50, b: 200 },
        cielo: { r: 100, g: 200, b: 255 },
        etéreo: { r: 200, g: 150, b: 255 },
        limbo: { r: 255, g: 100, b: 100 },
        default: { r: 255, g: 255, b: 255 }
    };
    
    for (const key in colorSchemes) {
        if (prompt.includes(key)) return colorSchemes[key];
    }
    return colorSchemes.default;
}

// Download functionality
downloadBtn.addEventListener('click', () => {
    if (!currentBeat) return;
    
    downloadBtn.textContent = 'Generando...';
    
    try {
        // Convert AudioBuffer to WAV
        const wavBuffer = audioBufferToWav(currentBeat);
        const blob = new Blob([wavBuffer], { type: 'audio/wav' });
        
        // Create download link
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `vulterry_beat_${currentPrompt}_${detectedBPM}bpm.wav`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        
        downloadBtn.textContent = 'Descargado ✓';
        setTimeout(() => {
            downloadBtn.textContent = 'Descargar WAV';
        }, 3000);
        
    } catch (error) {
        console.error('Error downloading:', error);
        downloadBtn.textContent = 'Error';
        setTimeout(() => {
            downloadBtn.textContent = 'Descargar WAV';
        }, 2000);
    }
});

// Convert AudioBuffer to WAV format
function audioBufferToWav(buffer) {
    const length = buffer.length;
    const numberOfChannels = buffer.numberOfChannels;
    const sampleRate = buffer.sampleRate;
    const bytesPerSample = 2;
    const blockAlign = numberOfChannels * bytesPerSample;
    const byteRate = sampleRate * blockAlign;
    const dataSize = length * blockAlign;
    const bufferSize = 44 + dataSize;
    
    const arrayBuffer = new ArrayBuffer(bufferSize);
    const view = new DataView(arrayBuffer);
    
    // WAV header
    const writeString = (offset, string) => {
        for (let i = 0; i < string.length; i++) {
            view.setUint8(offset + i, string.charCodeAt(i));
        }
    };
    
    writeString(0, 'RIFF');
    view.setUint32(4, bufferSize - 8, true);
    writeString(8, 'WAVE');
    writeString(12, 'fmt ');
    view.setUint32(16, 16, true); // PCM format
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, numberOfChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, byteRate, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, bytesPerSample * 8, true);
    writeString(36, 'data');
    view.setUint32(40, dataSize, true);
    
    // Convert float samples to 16-bit PCM
    let offset = 44;
    for (let i = 0; i < length; i++) {
        for (let channel = 0; channel < numberOfChannels; channel++) {
            const sample = Math.max(-1, Math.min(1, buffer.getChannelData(channel)[i]));
            view.setInt16(offset, sample * 0x7FFF, true);
            offset += 2;
        }
    }
    
    return arrayBuffer;
}

// Share functionality
shareBtn.addEventListener('click', () => {
    const beatData = {
        prompt: currentPrompt,
        bpm: detectedBPM,
        genre: genreSelect.value,
        instruments: selectedInstruments,
        timestamp: Date.now()
    };
    
    const shareId = btoa(JSON.stringify(beatData));
    const shareUrl = `${window.location.origin}${window.location.pathname}?beat=${shareId}`;
    
    navigator.clipboard.writeText(shareUrl).then(() => {
        shareBtn.textContent = 'Copiado!';
        setTimeout(() => {
            shareBtn.textContent = 'Share Beat';
        }, 2000);
    });
});

function checkForSharedBeat() {
    const urlParams = new URLSearchParams(window.location.search);
    const beatParam = urlParams.get('beat');
    
    if (beatParam) {
        try {
            const beatData = JSON.parse(atob(beatParam));
            // Load shared beat configuration
            promptInput.value = beatData.prompt;
            currentPrompt = beatData.prompt;
            detectedBPM = beatData.bpm;
            
            if (beatData.genre) {
                genreSelect.value = beatData.genre;
            }
            
            if (beatData.instruments) {
                selectedInstruments = beatData.instruments;
                // Update checkboxes
                const checkboxes = document.querySelectorAll('.instrument-checkbox input');
                const instruments = ['kick', 'snare', 'hihat', 'bass', 'pad', 'lead'];
                checkboxes.forEach((checkbox, index) => {
                    checkbox.checked = selectedInstruments[instruments[index]] || false;
                });
            }
            
            tempoSlider.value = beatData.bpm;
            tempoValue.textContent = beatData.bpm;
            
            document.querySelector('.main-text').innerHTML = 
                `Beat compartido: "${beatData.prompt.toUpperCase()}"<br>
                <small style="opacity: 0.6;">BPM: ${beatData.bpm} | Género: ${beatData.genre || 'Auto'}</small>`;
                
            // Show advanced controls with shared data
            advancedControls.style.display = 'block';
            advancedToggleBtn.textContent = 'Ocultar Opciones';
                
        } catch (error) {
            console.error('Error loading shared beat:', error);
        }
    }
}

// Initialize the app
init();