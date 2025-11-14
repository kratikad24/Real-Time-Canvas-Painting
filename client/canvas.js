/**
 * Professional Canvas Drawing Engine
 * Enhanced with smooth animations, better performance, and visual feedback
 */

class DrawingCanvas {
    constructor(canvasId) {
        this.canvas = document.getElementById(canvasId);
        this.ctx = this.canvas.getContext('2d');
        
        // Drawing state
        this.isDrawing = false;
        this.currentTool = 'brush';
        this.currentColor = '#000000';
        this.currentSize = 5;
        
        // Enhanced drawing state
        this.isSmoothDrawing = true;
        this.smoothingFactor = 0.85;
        this.lastPoint = null;
        this.currentPath = [];
        
        // Drawing history for undo/redo
        this.history = [];
        this.historyStep = -1;
        this.maxHistorySteps = 50;
        
        // Current stroke data
        this.currentStroke = [];
        this.strokeId = null;
        
        // Performance tracking
        this.lastDrawTime = 0;
        this.fps = 60;
        this.frameCount = 0;
        this.performanceInterval = null;
        
        // Event system
        this.eventHandlers = {};
        
        // Visual effects
        this.showCursorTrail = true;
        this.cursorTrail = [];
        this.maxTrailLength = 10;
        
        this.init();
    }
    
    init() {
        this.setupCanvas();
        this.bindEvents();
        this.saveState();
        this.startPerformanceMonitoring();
        this.setupCursorTracking();
    }
    
    setupCanvas() {
        // High DPI support
        const dpr = window.devicePixelRatio || 1;
        const rect = this.canvas.getBoundingClientRect();
        
        this.canvas.width = 800 * dpr;
        this.canvas.height = 600 * dpr;
        this.canvas.style.width = '800px';
        this.canvas.style.height = '600px';
        
        // Scale context for high DPI
        this.ctx.scale(dpr, dpr);
        
        // Set default drawing styles
        this.ctx.lineCap = 'round';
        this.ctx.lineJoin = 'round';
        this.ctx.imageSmoothingEnabled = true;
        this.ctx.imageSmoothingQuality = 'high';
        
        // Clear canvas with white background
        this.clearCanvas();
        
        console.log(`🎨 Canvas initialized with ${dpr}x DPI scaling`);
    }
    
    bindEvents() {
        // Mouse events
        this.canvas.addEventListener('mousedown', this.startDrawing.bind(this));
        this.canvas.addEventListener('mousemove', this.draw.bind(this));
        this.canvas.addEventListener('mouseup', this.stopDrawing.bind(this));
        this.canvas.addEventListener('mouseout', this.handleMouseOut.bind(this));
        
        // Touch events for mobile
        this.canvas.addEventListener('touchstart', this.handleTouch.bind(this), { passive: false });
        this.canvas.addEventListener('touchmove', this.handleTouch.bind(this), { passive: false });
        this.canvas.addEventListener('touchend', this.stopDrawing.bind(this));
        
        // Prevent context menu on canvas
        this.canvas.addEventListener('contextmenu', e => e.preventDefault());
        
        // Wheel event for brush size
        this.canvas.addEventListener('wheel', this.handleWheel.bind(this));
        
        // Keyboard events
        this.canvas.addEventListener('keydown', this.handleKeyDown.bind(this));
        this.canvas.setAttribute('tabindex', '0'); // Make focusable
    }
    
    handleTouch(e) {
        e.preventDefault();
        const touch = e.touches[0];
        const rect = this.canvas.getBoundingClientRect();
        const mouseEvent = new MouseEvent(e.type === 'touchstart' ? 'mousedown' : 'mousemove', {
            clientX: touch.clientX,
            clientY: touch.clientY
        });
        
        if (e.type === 'touchstart') {
            this.startDrawing(mouseEvent);
        } else if (e.type === 'touchmove') {
            this.draw(mouseEvent);
        }
    }
    
    handleMouseOut(e) {
        if (this.isDrawing) {
            this.stopDrawing();
        }
        this.clearCursorTrail();
    }
    
    handleWheel(e) {
        e.preventDefault();
        // Change brush size with scroll wheel
        const delta = e.deltaY > 0 ? -1 : 1;
        const newSize = Math.max(1, Math.min(50, this.currentSize + delta));
        this.setSize(newSize);
        
        // Update UI if it exists
        const sizeSlider = document.getElementById('brush-size');
        const sizeDisplay = document.getElementById('size-display');
        if (sizeSlider) sizeSlider.value = newSize;
        if (sizeDisplay) sizeDisplay.textContent = `${newSize}px`;
    }
    
    handleKeyDown(e) {
        // Space bar to temporarily switch to pan mode (future feature)
        if (e.key === ' ' && !this.isDrawing) {
            e.preventDefault();
            this.canvas.style.cursor = 'grab';
        }
    }
    
    startDrawing(e) {
        this.isDrawing = true;
        this.currentStroke = [];
        this.strokeId = this.generateStrokeId();
        
        const point = this.getMousePos(e);
        this.lastPoint = point;
        this.currentStroke.push(point);
        
        // Start a new path
        this.ctx.beginPath();
        this.ctx.moveTo(point.x, point.y);
        
        // Setup drawing style
        this.applyDrawingStyle();
        
        // Add initial point for smooth curves
        this.currentPath = [point];
        
        // Trigger event
        this.triggerEvent('stroke-start', { tool: this.currentTool, color: this.currentColor });
    }
    
    draw(e) {
        if (!this.isDrawing) {
            // Update cursor trail even when not drawing
            if (this.showCursorTrail) {
                this.updateCursorTrail(e);
            }
            return;
        }
        
        const point = this.getMousePos(e);
        this.currentStroke.push(point);
        
        // Smooth drawing algorithm
        if (this.isSmoothDrawing && this.lastPoint) {
            const smoothedPoint = this.smoothPoint(this.lastPoint, point);
            this.drawSmoothLine(this.lastPoint, smoothedPoint);
            this.lastPoint = smoothedPoint;
        } else {
            this.ctx.lineTo(point.x, point.y);
            this.ctx.stroke();
            this.lastPoint = point;
        }
        
        // Add to path for smoothing
        this.currentPath.push(point);
        
        // Track performance
        this.updateFPS();
        this.frameCount++;
        
        // Emit drawing event for real-time sync - EVERY POINT for true real-time
        if (window.websocketManager) {
            window.websocketManager.emitDrawPoint({
                tool: this.currentTool,
                color: this.currentColor,
                size: this.currentSize,
                point: point,
                strokeId: this.strokeId,
                isStart: this.currentStroke.length === 1
            });
        }
    }
    
    stopDrawing() {
        if (!this.isDrawing) return;
        
        this.isDrawing = false;
        
        // Finalize the stroke
        if (this.currentStroke.length > 0) {
            console.log('🎨 Stroke completed:', this.currentStroke.length, 'points');
            
            // Emit the complete stroke
            if (window.websocketManager) {
                window.websocketManager.emitDrawStroke({
                    strokeId: this.strokeId,
                    tool: this.currentTool,
                    color: this.currentColor,
                    size: this.currentSize,
                    points: [...this.currentStroke],
                    timestamp: Date.now()
                });
                console.log('📤 Stroke emitted to WebSocket');
            }
            
            // Save the completed stroke to history
            this.saveStroke({
                strokeId: this.strokeId,
                tool: this.currentTool,
                color: this.currentColor,
                size: this.currentSize,
                points: [...this.currentStroke],
                timestamp: Date.now()
            });
        }
        
        this.currentStroke = [];
        this.currentPath = [];
        this.lastPoint = null;
        
        // Trigger event
        this.triggerEvent('stroke-end', { points: this.currentStroke.length });
    }
    
    smoothPoint(lastPoint, currentPoint) {
        // Simple smoothing algorithm
        const smoothedX = lastPoint.x + (currentPoint.x - lastPoint.x) * this.smoothingFactor;
        const smoothedY = lastPoint.y + (currentPoint.y - lastPoint.y) * this.smoothingFactor;
        
        return { x: smoothedX, y: smoothedY };
    }
    
    drawSmoothLine(fromPoint, toPoint) {
        this.ctx.beginPath();
        this.ctx.moveTo(fromPoint.x, fromPoint.y);
        
        // Use quadratic curve for smoother lines
        const controlX = (fromPoint.x + toPoint.x) / 2;
        const controlY = (fromPoint.y + toPoint.y) / 2;
        
        this.ctx.quadraticCurveTo(fromPoint.x, fromPoint.y, controlX, controlY);
        this.ctx.stroke();
    }
    
    getMousePos(e) {
        const rect = this.canvas.getBoundingClientRect();
        const scaleX = this.canvas.width / rect.width;
        const scaleY = this.canvas.height / rect.height;
        
        return {
            x: (e.clientX - rect.left) * (800 / rect.width),
            y: (e.clientY - rect.top) * (600 / rect.height)
        };
    }
    
    applyDrawingStyle() {
        if (this.currentTool === 'eraser') {
            this.ctx.globalCompositeOperation = 'destination-out';
        } else {
            this.ctx.globalCompositeOperation = 'source-over';
            this.ctx.strokeStyle = this.currentColor;
        }
        
        this.ctx.lineWidth = this.currentSize;
        
        // Add subtle shadow for depth
        if (this.currentTool !== 'eraser') {
            this.ctx.shadowColor = 'rgba(0, 0, 0, 0.1)';
            this.ctx.shadowBlur = Math.max(1, this.currentSize / 10);
            this.ctx.shadowOffsetX = 0;
            this.ctx.shadowOffsetY = 1;
        } else {
            this.ctx.shadowColor = 'transparent';
            this.ctx.shadowBlur = 0;
        }
    }
    
    setTool(tool) {
        this.currentTool = tool;
        
        // Update cursor with visual feedback
        if (tool === 'eraser') {
            this.canvas.classList.add('eraser-mode');
            this.canvas.style.cursor = 'grab';
        } else {
            this.canvas.classList.remove('eraser-mode');
            this.canvas.style.cursor = 'crosshair';
        }
        
        console.log(`🛠️ Tool changed to: ${tool}`);
    }
    
    setColor(color) {
        this.currentColor = color;
        console.log(`🎨 Color changed to: ${color}`);
    }
    
    setSize(size) {
        this.currentSize = parseInt(size);
        console.log(`📏 Size changed to: ${size}px`);
    }
    
    clearCanvas() {
        this.ctx.save();
        this.ctx.setTransform(1, 0, 0, 1, 0, 0);
        this.ctx.fillStyle = '#ffffff';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        this.ctx.restore();
        
        this.clearCursorTrail();
    }
    
    saveStroke(strokeData) {
        // Remove any states after current step
        if (this.historyStep < this.history.length - 1) {
            this.history = this.history.slice(0, this.historyStep + 1);
        }
        
        // Add new stroke
        this.history.push(strokeData);
        this.historyStep++;
        
        // Limit history size
        if (this.history.length > this.maxHistorySteps) {
            this.history.shift();
            this.historyStep--;
        }
        
        // Save canvas state
        this.saveState();
        
        console.log(`💾 Stroke saved. History: ${this.history.length} strokes`);
    }
    
    saveState() {
        // Save current canvas state for undo/redo
        this.canvasState = this.ctx.getImageData(0, 0, this.canvas.width, this.canvas.height);
    }
    
    undo() {
        if (this.historyStep > 0) {
            this.historyStep--;
            this.redrawFromHistory();
            console.log(`↶ Undo performed. Current step: ${this.historyStep}`);
            return true;
        }
        return false;
    }
    
    redo() {
        if (this.historyStep < this.history.length - 1) {
            this.historyStep++;
            this.redrawFromHistory();
            console.log(`↷ Redo performed. Current step: ${this.historyStep}`);
            return true;
        }
        return false;
    }
    
    redrawFromHistory() {
        // Clear and redraw canvas
        this.clearCanvas();
        
        // Redraw all strokes up to current step
        for (let i = 0; i <= this.historyStep; i++) {
            const stroke = this.history[i];
            this.drawStroke(stroke);
        }
        
        this.saveState();
    }
    
    drawStroke(strokeData) {
        if (!strokeData.points || strokeData.points.length < 2) return;
        
        // Apply stroke style
        this.ctx.save();
        
        if (strokeData.tool === 'eraser') {
            this.ctx.globalCompositeOperation = 'destination-out';
        } else {
            this.ctx.globalCompositeOperation = 'source-over';
            this.ctx.strokeStyle = strokeData.color;
        }
        
        this.ctx.lineWidth = strokeData.size;
        this.ctx.lineCap = 'round';
        this.ctx.lineJoin = 'round';
        
        // Add shadow if not eraser
        if (strokeData.tool !== 'eraser') {
            this.ctx.shadowColor = 'rgba(0, 0, 0, 0.1)';
            this.ctx.shadowBlur = Math.max(1, strokeData.size / 10);
            this.ctx.shadowOffsetY = 1;
        }
        
        // Draw the stroke with smoothing
        this.ctx.beginPath();
        this.ctx.moveTo(strokeData.points[0].x, strokeData.points[0].y);
        
        if (strokeData.points.length === 2) {
            // Simple line for two points
            this.ctx.lineTo(strokeData.points[1].x, strokeData.points[1].y);
        } else {
            // Smooth curves for multiple points
            for (let i = 1; i < strokeData.points.length - 1; i++) {
                const xc = (strokeData.points[i].x + strokeData.points[i + 1].x) / 2;
                const yc = (strokeData.points[i].y + strokeData.points[i + 1].y) / 2;
                this.ctx.quadraticCurveTo(strokeData.points[i].x, strokeData.points[i].y, xc, yc);
            }
            
            // Last point
            const lastPoint = strokeData.points[strokeData.points.length - 1];
            this.ctx.lineTo(lastPoint.x, lastPoint.y);
        }
        
        this.ctx.stroke();
        this.ctx.restore();
    }
    
    // Remote drawing methods - CRITICAL FOR REAL-TIME SYNC
    drawRemoteStroke(strokeData) {
        console.log('🎨 Drawing remote stroke:', strokeData.userName, strokeData.points.length, 'points');
        
        // Don't draw our own strokes (avoid duplication)
        if (strokeData.userId === this.getUserId()) {
            console.log('⏭️ Skipping own stroke');
            return;
        }
        
        // Draw the stroke
        this.drawStroke(strokeData);
        
        // Save to history if not already present
        const lastStroke = this.history[this.history.length - 1];
        if (!lastStroke || lastStroke.strokeId !== strokeData.strokeId) {
            this.saveStroke(strokeData);
        }
    }
    
    drawRemotePoint(pointData) {
        console.log('🎨 Drawing remote point from:', pointData.userName);
        
        // Don't draw our own points (avoid duplication)
        if (pointData.userId === this.getUserId()) {
            console.log('⏭️ Skipping own point');
            return;
        }
        
        // Apply drawing style from the remote user
        this.ctx.save();
        
        if (pointData.tool === 'eraser') {
            this.ctx.globalCompositeOperation = 'destination-out';
        } else {
            this.ctx.globalCompositeOperation = 'source-over';
            this.ctx.strokeStyle = pointData.color;
        }
        
        this.ctx.lineWidth = pointData.size;
        this.ctx.lineCap = 'round';
        this.ctx.lineJoin = 'round';
        
        // Draw the point
        if (pointData.isStart) {
            this.ctx.beginPath();
            this.ctx.moveTo(pointData.point.x, pointData.point.y);
        } else {
            this.ctx.lineTo(pointData.point.x, pointData.point.y);
            this.ctx.stroke();
        }
        
        this.ctx.restore();
    }
    
    generateStrokeId() {
        return `stroke_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }
    
    // Performance monitoring
    startPerformanceMonitoring() {
        this.performanceInterval = setInterval(() => {
            this.calculateFPS();
        }, 1000);
    }
    
    updateFPS() {
        const now = performance.now();
        const delta = now - this.lastDrawTime;
        
        if (delta > 0) {
            this.fps = Math.round(1000 / delta);
            this.lastDrawTime = now;
        }
    }
    
    calculateFPS() {
        // Update performance display if available
        const fpsElement = document.getElementById('performance-info');
        if (fpsElement) {
            fpsElement.textContent = `⚡ ${this.fps} FPS`;
            
            // Color code based on performance
            if (this.fps >= 50) {
                fpsElement.style.color = '#10b981';
            } else if (this.fps >= 30) {
                fpsElement.style.color = '#f59e0b';
            } else {
                fpsElement.style.color = '#ef4444';
            }
        }
        
        this.frameCount = 0;
    }
    
    // Cursor trail effects
    setupCursorTracking() {
        this.canvas.addEventListener('mousemove', (e) => {
            if (!this.isDrawing && this.showCursorTrail) {
                this.updateCursorTrail(e);
            }
        });
        
        this.canvas.addEventListener('mouseleave', () => {
            this.clearCursorTrail();
        });
    }
    
    updateCursorTrail(e) {
        const point = this.getMousePos(e);
        this.cursorTrail.push({
            x: point.x,
            y: point.y,
            time: Date.now(),
            size: this.currentSize
        });
        
        // Limit trail length
        if (this.cursorTrail.length > this.maxTrailLength) {
            this.cursorTrail.shift();
        }
        
        this.drawCursorTrail();
    }
    
    drawCursorTrail() {
        // Clear previous trail (this would need a separate layer for production)
        // For now, this is a placeholder for cursor trail effects
    }
    
    clearCursorTrail() {
        this.cursorTrail = [];
    }
    
    // Utility methods
    getCanvasData() {
        return this.canvas.toDataURL('image/png');
    }
    
    loadCanvasData(dataUrl) {
        const img = new Image();
        img.onload = () => {
            this.clearCanvas();
            this.ctx.drawImage(img, 0, 0, 800, 600);
            this.saveState();
        };
        img.src = dataUrl;
    }
    
    getHistory() {
        return {
            history: this.history,
            currentStep: this.historyStep
        };
    }
    
    setHistory(historyData) {
        this.history = historyData.history || [];
        this.historyStep = historyData.currentStep || -1;
        this.redrawFromHistory();
    }
    
    clearHistory() {
        this.history = [];
        this.historyStep = -1;
        this.saveState();
    }
    
    // Export functionality
    exportAsImage(format = 'png', quality = 1.0) {
        const mimeType = `image/${format}`;
        return this.canvas.toDataURL(mimeType, quality);
    }
    
    exportAsJSON() {
        return JSON.stringify({
            history: this.history,
            currentStep: this.historyStep,
            timestamp: Date.now(),
            canvasSize: { width: 800, height: 600 }
        }, null, 2);
    }
    
    // Event system
    on(event, handler) {
        if (!this.eventHandlers[event]) {
            this.eventHandlers[event] = [];
        }
        this.eventHandlers[event].push(handler);
    }
    
    off(event, handler) {
        if (this.eventHandlers[event]) {
            const index = this.eventHandlers[event].indexOf(handler);
            if (index > -1) {
                this.eventHandlers[event].splice(index, 1);
            }
        }
    }
    
    triggerEvent(event, data) {
        if (this.eventHandlers[event]) {
            this.eventHandlers[event].forEach(handler => {
                try {
                    handler(data);
                } catch (error) {
                    console.error(`Error in event handler for ${event}:`, error);
                }
            });
        }
    }
    
    // Get current user ID
    getUserId() {
        return window.websocketManager ? window.websocketManager.getUserInfo().id : null;
    }
    
    // Cleanup
    destroy() {
        if (this.performanceInterval) {
            clearInterval(this.performanceInterval);
        }
        
        // Remove all event listeners
        this.canvas.replaceWith(this.canvas.cloneNode());
        
        console.log('🧹 Canvas destroyed and cleaned up');
    }
}

// Global canvas instance
window.drawingCanvas = null;

// Initialize canvas when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    window.drawingCanvas = new DrawingCanvas('drawing-canvas');
    console.log('🎨 Professional Canvas Engine loaded');
});