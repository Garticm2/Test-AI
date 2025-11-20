/*
    GARTIC PRO ENGINE v2.0
    Features: Layers, Pen Pressure, Smooth Sliders, Dark UI
*/

(function() {
    // --- STYLES ---
    const styles = `
        #gpro-panel {
            position: fixed; top: 50px; left: 20px; width: 220px;
            background: #1e1e1e; color: #ccc;
            border: 1px solid #333; border-radius: 8px;
            box-shadow: 0 10px 30px rgba(0,0,0,0.5);
            font-family: sans-serif; font-size: 12px;
            z-index: 10000; user-select: none;
        }
        #gpro-header {
            background: #2d2d2d; padding: 8px; border-radius: 8px 8px 0 0;
            font-weight: bold; cursor: move; display: flex; justify-content: space-between;
        }
        .gpro-content { padding: 10px; }
        .gpro-row { margin-bottom: 12px; }
        .gpro-label { display: flex; justify-content: space-between; margin-bottom: 4px; color: #888; }
        input[type=range] { width: 100%; cursor: pointer; accent-color: #3b82f6; }
        .gpro-btn {
            width: 100%; background: #333; border: 1px solid #444; color: white;
            padding: 6px; border-radius: 4px; cursor: pointer; margin-bottom: 5px;
            transition: 0.2s;
        }
        .gpro-btn:hover { background: #444; }
        .gpro-btn.active { background: #2563eb; border-color: #1d4ed8; }
        .gpro-btn.danger { background: #7f1d1d; border-color: #991b1b; opacity: 0.8; }
        
        /* The invisible draft layer */
        #gpro-draft-layer {
            position: absolute; pointer-events: none; touch-action: none; z-index: 50;
        }
    `;
    const styleSheet = document.createElement("style");
    styleSheet.innerText = styles;
    document.head.appendChild(styleSheet);

    // --- STATE ---
    const state = {
        brushSize: 10,
        opacity: 1,
        pressureEnabled: false,
        draftMode: false,
        gameCanvas: null
    };

    let draftCtx = null;
    let draftCanvas = null;

    // --- MAIN INIT ---
    function init() {
        createUI();
        
        // Continuous check for Game Canvas (since Gartic re-creates it every round)
        setInterval(() => {
            const canvas = document.querySelector('canvas');
            if (canvas && canvas !== draftCanvas) {
                if (state.gameCanvas !== canvas) {
                    state.gameCanvas = canvas;
                    attachDraftLayer(canvas);
                    console.log("Gartic Pro: Hooked into new Game Canvas");
                }
            }
        }, 1000);

        setupInputListeners();
    }

    // --- UI BUILDER ---
    function createUI() {
        if (document.getElementById('gpro-panel')) return;

        const panel = document.createElement('div');
        panel.id = 'gpro-panel';
        panel.innerHTML = `
            <div id="gpro-header"><span>Gartic Pro Tools</span> <span>v2</span></div>
            <div class="gpro-content">
                <!-- Size Slider -->
                <div class="gpro-row">
                    <div class="gpro-label"><span>Size</span> <span id="val-size">10px</span></div>
                    <input type="range" id="in-size" min="1" max="100" value="10">
                </div>

                <!-- Opacity Slider -->
                <div class="gpro-row">
                    <div class="gpro-label"><span>Opacity</span> <span id="val-op">100%</span></div>
                    <input type="range" id="in-op" min="0.05" max="1" step="0.01" value="1">
                </div>

                <!-- Toggles -->
                <button class="gpro-btn" id="btn-pressure">🖊️ Enable Pen Pressure</button>
                
                <hr style="border-color:#333; margin: 10px 0;">
                
                <!-- Layers -->
                <div class="gpro-label">Drafting Layer</div>
                <button class="gpro-btn" id="btn-draft">👁️ Toggle Draft Mode</button>
                <div id="draft-tools" style="display:none">
                    <button class="gpro-btn danger" id="btn-clear-draft">🗑️ Clear Draft</button>
                    <small style="color:#555; display:block; margin-top:5px; text-align:center">
                        Draw here to plan. Others cannot see this layer.
                    </small>
                </div>
            </div>
        `;
        document.body.appendChild(panel);

        // Make Draggable
        const header = panel.querySelector('#gpro-header');
        let isDragging = false, startX, startY, initLeft, initTop;
        header.onmousedown = (e) => {
            isDragging = true;
            startX = e.clientX; startY = e.clientY;
            initLeft = panel.offsetLeft; initTop = panel.offsetTop;
            document.onmouseup = () => isDragging = false;
            document.onmousemove = (e) => {
                if (!isDragging) return;
                panel.style.left = (initLeft + e.clientX - startX) + "px";
                panel.style.top = (initTop + e.clientY - startY) + "px";
            };
        };
    }

    // --- CORE FUNCTIONS ---

    function setGameBrushSize(size) {
        // Locate Gartic's internal range slider
        // This selector is generic to catch most versions of the game
        const rangeInput = document.querySelector('input[type="range"]'); 
        if (rangeInput) {
            // Hack React state by overriding value setter
            const nativeInputValueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
            nativeInputValueSetter.call(rangeInput, size);
            rangeInput.dispatchEvent(new Event('input', { bubbles: true }));
        }
    }

    function attachDraftLayer(gameCanvas) {
        // Remove old if exists
        const old = document.getElementById('gpro-draft-layer');
        if (old) old.remove();

        draftCanvas = document.createElement('canvas');
        draftCanvas.id = 'gpro-draft-layer';
        
        // Sync geometry
        const rect = gameCanvas.getBoundingClientRect();
        draftCanvas.width = gameCanvas.width || rect.width;
        draftCanvas.height = gameCanvas.height || rect.height;
        
        // CSS positioning to match perfectly
        draftCanvas.style.width = gameCanvas.style.width;
        draftCanvas.style.height = gameCanvas.style.height;
        draftCanvas.style.top = gameCanvas.style.top;
        draftCanvas.style.left = gameCanvas.style.left;
        
        // Insert immediately after game canvas
        gameCanvas.parentElement.appendChild(draftCanvas);
        draftCtx = draftCanvas.getContext('2d');
    }

    function setupInputListeners() {
        const sizeIn = document.getElementById('in-size');
        const opIn = document.getElementById('in-op');
        const pressureBtn = document.getElementById('btn-pressure');
        const draftBtn = document.getElementById('btn-draft');
        const clearDraftBtn = document.getElementById('btn-clear-draft');
        const draftTools = document.getElementById('draft-tools');

        // 1. Size Slider
        sizeIn.oninput = (e) => {
            state.brushSize = e.target.value;
            document.getElementById('val-size').innerText = state.brushSize + "px";
            setGameBrushSize(state.brushSize);
        };

        // 2. Opacity Slider
        opIn.oninput = (e) => {
            state.opacity = e.target.value;
            document.getElementById('val-op').innerText = Math.round(state.opacity * 100) + "%";
            // Note: Gartic doesn't always support transparency on the main canvas.
            // This will definitely affect the Draft layer, and we try to affect game context if exposed.
            if (state.gameCanvas) {
                const ctx = state.gameCanvas.getContext('2d');
                ctx.globalAlpha = state.opacity;
            }
        };

        // 3. Pressure Toggle
        pressureBtn.onclick = () => {
            state.pressureEnabled = !state.pressureEnabled;
            pressureBtn.classList.toggle('active');
            pressureBtn.innerText = state.pressureEnabled ? "🖊️ Pressure ON" : "🖊️ Enable Pen Pressure";
        };

        // 4. Draft Toggle
        draftBtn.onclick = () => {
            state.draftMode = !state.draftMode;
            draftBtn.classList.toggle('active');
            draftTools.style.display = state.draftMode ? 'block' : 'none';
            
            if (state.draftMode) {
                if(draftCanvas) {
                    draftCanvas.style.pointerEvents = 'auto'; // Capture clicks
                    draftCanvas.style.background = 'rgba(0, 255, 0, 0.05)'; // Visual indicator
                    startDrafting();
                }
            } else {
                if(draftCanvas) {
                    draftCanvas.style.pointerEvents = 'none'; // Pass clicks to game
                    draftCanvas.style.background = 'transparent';
                }
            }
        };
        
        // 5. Clear Draft
        clearDraftBtn.onclick = () => {
            if(draftCtx && draftCanvas) draftCtx.clearRect(0,0, draftCanvas.width, draftCanvas.height);
        }
    }

    // --- DRAWING LOGIC ---

    // Handle Global Pen Pressure
    window.addEventListener('pointermove', function(e) {
        if (!state.pressureEnabled || state.draftMode) return;
        
        if (e.pressure > 0 && e.pointerType === 'pen') {
            // Calculate dynamic size based on pressure (0.0 to 1.0)
            // We use the slider value as the MAXIMUM size
            const dynamics = Math.max(1, state.brushSize * e.pressure);
            setGameBrushSize(dynamics);
        }
    });

    // Handle Draft Layer Drawing
    function startDrafting() {
        let isDrawing = false;

        draftCanvas.onpointerdown = (e) => {
            isDrawing = true;
            draftCtx.beginPath();
            draftCtx.moveTo(e.offsetX, e.offsetY);
            draftCtx.strokeStyle = `rgba(0, 255, 0, ${state.opacity})`; // Drafts are green
            draftCtx.lineWidth = state.pressureEnabled && e.pointerType==='pen' 
                ? state.brushSize * e.pressure 
                : state.brushSize;
            draftCtx.lineCap = 'round';
            draftCtx.lineJoin = 'round';
        };

        draftCanvas.onpointermove = (e) => {
            if (!isDrawing) return;
            // Update width if pressure changes mid-stroke
            if (state.pressureEnabled && e.pointerType==='pen') {
                 // To make variable width lines in canvas, you essentially have to draw many small segments
                 // For simplicity here, we just draw.
            }
            draftCtx.lineTo(e.offsetX, e.offsetY);
            draftCtx.stroke();
        };

        draftCanvas.onpointerup = () => isDrawing = false;
        draftCanvas.onpointerout = () => isDrawing = false;
    }

    // Run
    init();

})();
