/**
 * Enhanced WebSocket Manager for True Real-time Collaboration
 * Fixed to ensure proper multi-user synchronization
 */

class WebSocketManager {
    constructor() {
        this.socket = null;
        this.isConnected = false;
        this.reconnectAttempts = 0;
        this.maxReconnectAttempts = 10;
        this.reconnectDelay = 1000;
        
        // User information
        this.userId = this.generateUserId();
        this.userName = this.generateUserName();
        this.userColor = this.generateUserColor();
        
        // Room information
        this.currentRoom = 'default';
        
        // Event handlers
        this.eventHandlers = {};
        
        this.init();
    }
    
    init() {
        this.connect();
        this.bindConnectionEvents();
    }
    
    connect() {
        try {
            // Get server URL
            const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
            const wsUrl = `${protocol}//${window.location.host}`;
            
            console.log(`🔌 Connecting to WebSocket: ${wsUrl}`);
            
            // Create Socket.io connection
            this.socket = io(wsUrl, {
                transports: ['websocket', 'polling'],
                upgrade: true
            });
            
            this.bindSocketEvents();
            
        } catch (error) {
            console.error('❌ WebSocket connection error:', error);
            this.handleConnectionError();
        }
    }
    
    bindSocketEvents() {
        // Connection events
        this.socket.on('connect', () => {
            console.log('✅ Connected to server');
            this.isConnected = true;
            this.reconnectAttempts = 0;
            this.updateConnectionStatus('connected');
            
            // Join room immediately after connection
            this.joinRoom(this.currentRoom);
        });
        
        this.socket.on('disconnect', () => {
            console.log('🔌 Disconnected from server');
            this.isConnected = false;
            this.updateConnectionStatus('disconnected');
            this.handleReconnect();
        });
        
        this.socket.on('connect_error', (error) => {
            console.error('❌ Connection error:', error);
            this.handleConnectionError();
        });
        
        // Room events
        this.socket.on('room-joined', (data) => {
            console.log('🏠 Joined room:', data);
            this.handleRoomJoined(data);
        });
        
        this.socket.on('user-joined', (data) => {
            console.log(`👋 User joined: ${data.user.name}`);
            this.handleUserJoined(data);
        });
        
        this.socket.on('user-left', (data) => {
            console.log(`👋 User left: ${data.userName || 'Unknown'}`);
            this.handleUserLeft(data);
        });
        
        // Drawing events - CRITICAL FOR REAL-TIME SYNC
        this.socket.on('draw-point', (data) => {
            console.log(`🎨 Received draw point from ${data.userName}`);
            this.handleRemoteDrawPoint(data);
        });
        
        this.socket.on('draw-stroke', (data) => {
            console.log(`🎨 Received draw stroke from ${data.userName}`);
            this.handleRemoteStroke(data);
        });
        
        this.socket.on('clear-canvas', (data) => {
            console.log(`🗑️ Canvas cleared by ${data.userName}`);
            this.handleRemoteClear(data);
        });
        
        this.socket.on('undo', (data) => {
            console.log(`↶ Undo performed by ${data.userName}`);
            this.handleRemoteUndo(data);
        });
        
        this.socket.on('redo', (data) => {
            console.log(`↷ Redo performed by ${data.userName}`);
            this.handleRemoteRedo(data);
        });
        
        // Canvas sync for new users
        this.socket.on('sync-canvas', (data) => {
            console.log('🔄 Canvas sync received');
            this.handleCanvasSync(data);
        });
        
        // Error handling
        this.socket.on('error', (error) => {
            console.error('❌ Socket error:', error);
        });
    }
    
    bindConnectionEvents() {
        // Handle page visibility changes
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                this.emitCursorHide();
            } else {
                this.emitCursorShow();
            }
        });
        
        // Handle window close
        window.addEventListener('beforeunload', () => {
            this.disconnect();
        });
    }
    
    // Room management
    joinRoom(roomId) {
        this.currentRoom = roomId;
        
        if (this.isConnected) {
            const userData = {
                roomId: roomId,
                user: {
                    id: this.userId,
                    name: this.userName,
                    color: this.userColor
                }
            };
            
            console.log('🚪 Joining room:', userData);
            this.socket.emit('join-room', userData);
        } else {
            // Queue the join request for when we reconnect
            console.log('⏳ Queued room join for:', roomId);
        }
    }
    
    leaveRoom() {
        if (this.isConnected) {
            this.socket.emit('leave-room', {
                roomId: this.currentRoom,
                userId: this.userId
            });
        }
    }
    
    // Drawing events - CRITICAL FOR REAL-TIME FUNCTIONALITY
    emitDrawPoint(data) {
        if (this.isConnected) {
            const pointData = {
                tool: data.tool,
                color: data.color,
                size: data.size,
                point: data.point,
                strokeId: data.strokeId,
                isStart: data.isStart || false,
                userId: this.userId,
                roomId: this.currentRoom,
                timestamp: Date.now()
            };
            
            console.log('📤 Emitting draw point');
            this.socket.emit('draw-point', pointData);
        } else {
            console.warn('⚠️ Cannot emit draw point - not connected');
        }
    }
    
    emitDrawStroke(data) {
        if (this.isConnected) {
            const strokeData = {
                strokeId: data.strokeId,
                tool: data.tool,
                color: data.color,
                size: data.size,
                points: data.points,
                userId: this.userId,
                roomId: this.currentRoom,
                timestamp: Date.now()
            };
            
            console.log('📤 Emitting draw stroke:', strokeData.points.length, 'points');
            this.socket.emit('draw-stroke', strokeData);
        } else {
            console.warn('⚠️ Cannot emit draw stroke - not connected');
        }
    }
    
    emitClearCanvas() {
        if (this.isConnected) {
            this.socket.emit('clear-canvas', {
                userId: this.userId,
                roomId: this.currentRoom,
                timestamp: Date.now()
            });
            console.log('📤 Emitting clear canvas');
        }
    }
    
    emitUndo() {
        if (this.isConnected) {
            this.socket.emit('undo', {
                userId: this.userId,
                roomId: this.currentRoom,
                timestamp: Date.now()
            });
            console.log('📤 Emitting undo');
        }
    }
    
    emitRedo() {
        if (this.isConnected) {
            this.socket.emit('redo', {
                userId: this.userId,
                roomId: this.currentRoom,
                timestamp: Date.now()
            });
            console.log('📤 Emitting redo');
        }
    }
    
    // Cursor events
    emitCursorMove(position) {
        if (this.isConnected) {
            this.socket.emit('cursor-move', {
                userId: this.userId,
                roomId: this.currentRoom,
                position: position,
                timestamp: Date.now()
            });
        }
    }
    
    emitCursorHide() {
        if (this.isConnected) {
            this.socket.emit('cursor-hide', {
                userId: this.userId,
                roomId: this.currentRoom
            });
        }
    }
    
    emitCursorShow() {
        if (this.isConnected) {
            this.socket.emit('cursor-show', {
                userId: this.userId,
                roomId: this.currentRoom
            });
        }
    }
    
    // Event handlers - CRITICAL FOR SYNCING
    handleRoomJoined(data) {
        console.log('🏠 Handling room joined:', data);
        
        // Update UI with room information
        const roomElement = document.getElementById('room-id');
        if (roomElement) {
            roomElement.textContent = `🏠 Room: ${data.roomId}`;
        }
        
        // Update users list
        this.updateUsersList(data.users);
        
        // Update user count
        this.updateUserCount(data.users.length);
        
        // Trigger canvas sync if there's existing data
        if (data.canvasState && data.canvasState.strokes && data.canvasState.strokes.length > 0) {
            console.log('🔄 Syncing existing canvas:', data.canvasState.strokes.length, 'strokes');
            this.triggerEvent('canvas-sync', data.canvasState);
        }
        
        this.triggerEvent('room-joined', data);
    }
    
    handleUserJoined(data) {
        console.log('👋 Handling user joined:', data.user);
        
        // Add user to list
        this.addUserToList(data.user);
        
        // Update user count
        const currentCount = parseInt(document.getElementById('user-count').textContent.split(': ')[1]);
        this.updateUserCount(currentCount + 1);
        
        // Trigger event
        this.triggerEvent('user-joined', data.user);
    }
    
    handleUserLeft(data) {
        console.log('👋 Handling user left:', data);
        
        // Remove user from list
        this.removeUserFromList(data.userId);
        
        // Update user count
        const currentCount = parseInt(document.getElementById('user-count').textContent.split(': ')[1]);
        this.updateUserCount(currentCount - 1);
        
        // Trigger event
        this.triggerEvent('user-left', data);
    }
    
    handleRemoteDrawPoint(data) {
        console.log('🎨 Handling remote draw point from:', data.userName);
        
        // CRITICAL: Process all remote drawing events
        this.triggerEvent('remote-draw-point', {
            tool: data.tool,
            color: data.color,
            size: data.size,
            point: data.point,
            isStart: data.isStart,
            strokeId: data.strokeId,
            userId: data.userId,
            userName: data.userName
        });
    }
    
    handleRemoteStroke(data) {
        console.log('🎨 Handling remote stroke from:', data.userName);
        
        // Process complete remote strokes
        this.triggerEvent('remote-draw-stroke', data);
    }
    
    handleRemoteClear(data) {
        console.log('🗑️ Handling remote clear from:', data.userName);
        
        // Process remote clear event
        this.triggerEvent('remote-clear', data);
    }
    
    handleRemoteUndo(data) {
        console.log('↶ Handling remote undo from:', data.userName);
        
        // Process remote undo event
        this.triggerEvent('remote-undo', data);
    }
    
    handleRemoteRedo(data) {
        console.log('↷ Handling remote redo from:', data.userName);
        
        // Process remote redo event
        this.triggerEvent('remote-redo', data);
    }
    
    handleCanvasSync(data) {
        console.log('🔄 Handling canvas sync:', data.strokes?.length || 0, 'strokes');
        
        // Sync canvas state for new users
        this.triggerEvent('canvas-sync', data);
    }
    
    // UI helper methods
    updateConnectionStatus(status) {
        const statusElement = document.getElementById('connection-status');
        
        if (statusElement) {
            statusElement.className = `status-indicator ${status}`;
            
            const statusText = {
                'connected': '🟢 Connected',
                'disconnected': '🔴 Disconnected',
                'connecting': '🟡 Connecting'
            };
            
            statusElement.textContent = statusText[status] || '❓ Unknown';
        }
        
        this.triggerEvent('connection-changed', status);
    }
    
    updateUsersList(users) {
        const usersList = document.getElementById('users-list');
        if (!usersList) return;
        
        usersList.innerHTML = '';
        
        users.forEach(user => {
            this.addUserToList(user);
        });
    }
    
    addUserToList(user) {
        const usersList = document.getElementById('users-list');
        if (!usersList) return;
        
        // Skip if this user already exists
        const existingUser = document.getElementById(`user-${user.id}`);
        if (existingUser) return;
        
        const userElement = document.createElement('div');
        userElement.className = 'user-item';
        userElement.id = `user-${user.id}`;
        userElement.innerHTML = `
            <span class="user-color" style="background-color: ${user.color}; box-shadow: 0 0 8px ${user.color}"></span>
            <span class="user-name">${user.name}</span>
            <span class="user-cursor" style="background-color: ${user.color}; box-shadow: 0 0 6px ${user.color}"></span>
        `;
        
        usersList.appendChild(userElement);
        
        // Animate entry
        requestAnimationFrame(() => {
            userElement.style.opacity = '1';
            userElement.style.transform = 'translateX(0)';
        });
    }
    
    removeUserFromList(userId) {
        const userElement = document.getElementById(`user-${userId}`);
        if (userElement) {
            userElement.style.transition = 'all 0.3s ease';
            userElement.style.opacity = '0';
            userElement.style.transform = 'translateX(20px)';
            setTimeout(() => userElement.remove(), 300);
        }
    }
    
    updateUserCount(count) {
        const countElement = document.getElementById('user-count');
        if (countElement) {
            countElement.textContent = `👥 Users: ${count}`;
            
            // Animate the change
            countElement.style.transform = 'scale(1.1)';
            setTimeout(() => {
                countElement.style.transform = 'scale(1)';
            }, 200);
        }
    }
    
    // Connection management
    handleConnectionError() {
        this.updateConnectionStatus('disconnected');
        this.handleReconnect();
    }
    
    handleReconnect() {
        if (this.reconnectAttempts < this.maxReconnectAttempts) {
            this.reconnectAttempts++;
            const delay = Math.min(this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1), 30000);
            
            console.log(`🔄 Reconnecting... Attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts}`);
            
            setTimeout(() => {
                this.connect();
            }, delay);
        } else {
            console.error('❌ Max reconnection attempts reached');
        }
    }
    
    disconnect() {
        if (this.socket) {
            this.socket.disconnect();
            this.socket = null;
        }
        this.isConnected = false;
        this.updateConnectionStatus('disconnected');
    }
    
    // Utility methods
    generateUserId() {
        return `user_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }
    
    generateUserName() {
        const adjectives = ['Creative', 'Artistic', 'Happy', 'Bold', 'Smart', 'Quick', 'Calm', 'Bright'];
        const nouns = ['Artist', 'Painter', 'Designer', 'Creator', 'Sketcher', 'Drawer', 'Master', 'Ninja'];
        
        const adj = adjectives[Math.floor(Math.random() * adjectives.length)];
        const noun = nouns[Math.floor(Math.random() * nouns.length)];
        const number = Math.floor(Math.random() * 100);
        
        return `${adj}${noun}${number}`;
    }
    
    generateUserColor() {
        const colors = [
            '#ef4444', '#f97316', '#eab308', '#22c55e', '#06b6d4',
            '#3b82f6', '#8b5cf6', '#ec4899', '#f43f5e', '#10b981'
        ];
        
        return colors[Math.floor(Math.random() * colors.length)];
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
                    console.error(`❌ Error in event handler for ${event}:`, error);
                }
            });
        }
    }
    
    // Getters
    getUserInfo() {
        return {
            id: this.userId,
            name: this.userName,
            color: this.userColor
        };
    }
    
    getConnectionStatus() {
        return this.isConnected ? 'connected' : 'disconnected';
    }
}

// Global WebSocket manager instance
window.websocketManager = null;

// Initialize WebSocket manager when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    window.websocketManager = new WebSocketManager();
    console.log('🌐 WebSocket Manager initialized - REAL-TIME READY!');
});