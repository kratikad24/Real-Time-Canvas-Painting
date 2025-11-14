/**
 * Drawing State Management Module
 * Handles canvas state, history, and synchronization across rooms
 */

class DrawingState {
    constructor() {
        this.roomStates = new Map();
        this.maxHistorySize = 100; // Maximum number of strokes to keep
        this.syncBatchSize = 50; // Maximum points to send in one batch
    }
    
    /**
     * Initialize room state
     * @param {string} roomId - Room identifier
     */
    initializeRoom(roomId) {
        if (!this.roomStates.has(roomId)) {
            this.roomStates.set(roomId, {
                roomId: roomId,
                strokes: [],
                currentStroke: null,
                historyStep: -1,
                lastUpdate: Date.now(),
                version: 0,
                activeCursors: new Map()
            });
        }
    }
    
    /**
     * Add a single drawing point to current stroke
     * @param {string} roomId - Room identifier
     * @param {Object} pointData - Point data with coordinates and drawing info
     */
    addPoint(roomId, pointData) {
        this.initializeRoom(roomId);
        const roomState = this.roomStates.get(roomId);
        
        // Check if this is a new stroke or continuation
        if (!roomState.currentStroke || roomState.currentStroke.strokeId !== pointData.strokeId) {
            // Save previous stroke if exists
            if (roomState.currentStroke && roomState.currentStroke.points.length > 0) {
                this.saveStroke(roomId, roomState.currentStroke);
            }
            
            // Start new stroke
            roomState.currentStroke = {
                strokeId: pointData.strokeId,
                userId: pointData.userId,
                userName: pointData.userName,
                userColor: pointData.userColor,
                tool: pointData.tool,
                color: pointData.color,
                size: pointData.size,
                points: [pointData.point],
                timestamp: pointData.timestamp,
                isComplete: false
            };
        } else {
            // Add point to current stroke
            roomState.currentStroke.points.push(pointData.point);
            roomState.currentStroke.timestamp = pointData.timestamp;
        }
        
        roomState.lastUpdate = Date.now();
    }
    
    /**
     * Add a complete stroke
     * @param {string} roomId - Room identifier
     * @param {Object} strokeData - Complete stroke data
     */
    addStroke(roomId, strokeData) {
        this.initializeRoom(roomId);
        
        const stroke = {
            strokeId: strokeData.strokeId || this.generateStrokeId(),
            userId: strokeData.userId,
            userName: strokeData.userName,
            userColor: strokeData.userColor,
            tool: strokeData.tool,
            color: strokeData.color,
            size: strokeData.size,
            points: strokeData.points || [],
            timestamp: strokeData.timestamp,
            isComplete: true
        };
        
        this.saveStroke(roomId, stroke);
    }
    
    /**
     * Save a stroke to the history
     * @param {string} roomId - Room identifier
     * @param {Object} stroke - Stroke to save
     */
    saveStroke(roomId, stroke) {
        const roomState = this.roomStates.get(roomId);
        
        // Remove any strokes after current step (for undo functionality)
        if (roomState.historyStep < roomState.strokes.length - 1) {
            roomState.strokes = roomState.strokes.slice(0, roomState.historyStep + 1);
        }
        
        // Add the new stroke
        roomState.strokes.push(stroke);
        roomState.historyStep = roomState.strokes.length - 1;
        
        // Limit history size
        if (roomState.strokes.length > this.maxHistorySize) {
            roomState.strokes.shift();
            roomState.historyStep--;
        }
        
        roomState.version++;
        roomState.lastUpdate = Date.now();
        roomState.currentStroke = null;
        
        console.log(`Stroke saved for room ${roomId}. Total strokes: ${roomState.strokes.length}`);
    }
    
    /**
     * Complete the current stroke
     * @param {string} roomId - Room identifier
     */
    completeStroke(roomId) {
        const roomState = this.roomStates.get(roomId);
        if (roomState && roomState.currentStroke) {
            roomState.currentStroke.isComplete = true;
            this.saveStroke(roomId, roomState.currentStroke);
        }
    }
    
    /**
     * Clear all drawings in a room
     * @param {string} roomId - Room identifier
     */
    clearRoom(roomId) {
        this.initializeRoom(roomId);
        const roomState = this.roomStates.get(roomId);
        
        roomState.strokes = [];
        roomState.currentStroke = null;
        roomState.historyStep = -1;
        roomState.version++;
        roomState.lastUpdate = Date.now();
        
        console.log(`Room ${roomId} cleared`);
    }
    
    /**
     * Perform undo operation
     * @param {string} roomId - Room identifier
     * @param {string} userId - User ID requesting undo
     * @returns {Object} Undo result
     */
    undo(roomId, userId) {
        const roomState = this.roomStates.get(roomId);
        if (!roomState) {
            return { success: false, message: 'Room not found' };
        }
        
        if (roomState.historyStep > 0) {
            roomState.historyStep--;
            roomState.version++;
            roomState.lastUpdate = Date.now();
            
            return {
                success: true,
                historyStep: roomState.historyStep,
                history: this.getRoomHistory(roomId)
            };
        }
        
        return { success: false, message: 'Nothing to undo' };
    }
    
    /**
     * Perform redo operation
     * @param {string} roomId - Room identifier
     * @param {string} userId - User ID requesting redo
     * @returns {Object} Redo result
     */
    redo(roomId, userId) {
        const roomState = this.roomStates.get(roomId);
        if (!roomState) {
            return { success: false, message: 'Room not found' };
        }
        
        if (roomState.historyStep < roomState.strokes.length - 1) {
            roomState.historyStep++;
            roomState.version++;
            roomState.lastUpdate = Date.now();
            
            return {
                success: true,
                historyStep: roomState.historyStep,
                history: this.getRoomHistory(roomId)
            };
        }
        
        return { success: false, message: 'Nothing to redo' };
    }
    
    /**
     * Get current room state for synchronization
     * @param {string} roomId - Room identifier
     * @returns {Object} Room state
     */
    getRoomState(roomId) {
        const roomState = this.roomStates.get(roomId);
        if (!roomState) {
            return {
                roomId: roomId,
                strokes: [],
                historyStep: -1,
                version: 0
            };
        }
        
        return {
            roomId: roomState.roomId,
            strokes: this.getVisibleStrokes(roomId),
            historyStep: roomState.historyStep,
            version: roomState.version,
            currentStroke: roomState.currentStroke,
            lastUpdate: roomState.lastUpdate
        };
    }
    
    /**
     * Get visible strokes (up to current history step)
     * @param {string} roomId - Room identifier
     * @returns {Array} Array of visible strokes
     */
    getVisibleStrokes(roomId) {
        const roomState = this.roomStates.get(roomId);
        if (!roomState) {
            return [];
        }
        
        return roomState.strokes.slice(0, roomState.historyStep + 1);
    }
    
    /**
     * Get complete room history
     * @param {string} roomId - Room identifier
     * @returns {Object} Room history
     */
    getRoomHistory(roomId) {
        const roomState = this.roomStates.get(roomId);
        if (!roomState) {
            return {
                history: [],
                currentStep: -1
            };
        }
        
        return {
            history: roomState.strokes,
            currentStep: roomState.historyStep
        };
    }
    
    /**
     * Set room history (for synchronization)
     * @param {string} roomId - Room identifier
     * @param {Object} historyData - History data to set
     */
    setRoomHistory(roomId, historyData) {
        this.initializeRoom(roomId);
        const roomState = this.roomStates.get(roomId);
        
        roomState.strokes = historyData.history || [];
        roomState.historyStep = historyData.currentStep || -1;
        roomState.version++;
        roomState.lastUpdate = Date.now();
        
        console.log(`Room ${roomId} history synchronized. Strokes: ${roomState.strokes.length}`);
    }
    
    /**
     * Update cursor position for a user
     * @param {string} roomId - Room identifier
     * @param {string} userId - User identifier
     * @param {Object} position - Cursor position {x, y}
     * @param {Object} userInfo - User information
     */
    updateCursor(roomId, userId, position, userInfo) {
        this.initializeRoom(roomId);
        const roomState = this.roomStates.get(roomId);
        
        roomState.activeCursors.set(userId, {
            userId: userId,
            ...userInfo,
            position: position,
            lastUpdate: Date.now()
        });
        
        // Clean up old cursors (older than 5 seconds)
        this.cleanupCursors(roomId);
    }
    
    /**
     * Hide cursor for a user
     * @param {string} roomId - Room identifier
     * @param {string} userId - User identifier
     */
    hideCursor(roomId, userId) {
        const roomState = this.roomStates.get(roomId);
        if (roomState) {
            roomState.activeCursors.delete(userId);
        }
    }
    
    /**
     * Clean up inactive cursors
     * @param {string} roomId - Room identifier
     */
    cleanupCursors(roomId) {
        const roomState = this.roomStates.get(roomId);
        if (!roomState) return;
        
        const now = Date.now();
        const cursorsToRemove = [];
        
        for (const [userId, cursor] of roomState.activeCursors.entries()) {
            if (now - cursor.lastUpdate > 5000) { // 5 seconds timeout
                cursorsToRemove.push(userId);
            }
        }
        
        cursorsToRemove.forEach(userId => {
            roomState.activeCursors.delete(userId);
        });
    }
    
    /**
     * Get active cursors in a room
     * @param {string} roomId - Room identifier
     * @returns {Array} Array of active cursors
     */
    getActiveCursors(roomId) {
        const roomState = this.roomStates.get(roomId);
        if (!roomState) {
            return [];
        }
        
        this.cleanupCursors(roomId);
        return Array.from(roomState.activeCursors.values());
    }
    
    /**
     * Get room statistics
     * @param {string} roomId - Room identifier
     * @returns {Object} Room statistics
     */
    getRoomStats(roomId) {
        const roomState = this.roomStates.get(roomId);
        if (!roomState) {
            return null;
        }
        
        return {
            roomId: roomId,
            totalStrokes: roomState.strokes.length,
            visibleStrokes: roomState.historyStep + 1,
            activeCursors: roomState.activeCursors.size,
            version: roomState.version,
            lastUpdate: roomState.lastUpdate,
            hasActiveStroke: roomState.currentStroke !== null
        };
    }
    
    /**
     * Clean up inactive room states
     * @param {number} maxAge - Maximum age in milliseconds
     */
    cleanup(maxAge = 60 * 60 * 1000) { // 1 hour default
        const now = Date.now();
        const roomsToRemove = [];
        
        for (const [roomId, roomState] of this.roomStates.entries()) {
            if (now - roomState.lastUpdate > maxAge) {
                roomsToRemove.push(roomId);
            }
        }
        
        roomsToRemove.forEach(roomId => {
            this.roomStates.delete(roomId);
            console.log(`Cleaned up inactive room state: ${roomId}`);
        });
        
        return roomsToRemove.length;
    }
    
    /**
     * Generate a unique stroke ID
     * @returns {string} Unique stroke identifier
     */
    generateStrokeId() {
        return `stroke_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }
    
    /**
     * Export room state as JSON
     * @param {string} roomId - Room identifier
     * @returns {string} JSON representation of room state
     */
    exportRoom(roomId) {
        const roomState = this.getRoomState(roomId);
        return JSON.stringify(roomState, null, 2);
    }
    
    /**
     * Import room state from JSON
     * @param {string} roomId - Room identifier
     * @param {string} jsonData - JSON data to import
     */
    importRoom(roomId, jsonData) {
        try {
            const data = JSON.parse(jsonData);
            
            if (data.roomId !== roomId) {
                throw new Error('Room ID mismatch');
            }
            
            this.initializeRoom(roomId);
            const roomState = this.roomStates.get(roomId);
            
            roomState.strokes = data.strokes || [];
            roomState.historyStep = data.historyStep || -1;
            roomState.version = (data.version || 0) + 1;
            roomState.lastUpdate = Date.now();
            roomState.currentStroke = null;
            
            console.log(`Room ${roomId} state imported. Strokes: ${roomState.strokes.length}`);
            
        } catch (error) {
            console.error('Failed to import room state:', error);
            throw error;
        }
    }
    
    /**
     * Get all room states (for admin/monitoring)
     * @returns {Array} Array of all room states
     */
    getAllRoomStates() {
        const states = [];
        
        for (const roomId of this.roomStates.keys()) {
            states.push(this.getRoomStats(roomId));
        }
        
        return states;
    }
}

module.exports = DrawingState;