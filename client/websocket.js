/**
 * Enhanced WebSocket Manager
 * Professional real-time communication with improved connection handling and visual feedback
 */

class WebSocketManager {
    constructor() {
        this.socket = null;
        this.isConnected = false;
        this.reconnectAttempts = 0;
        this.maxReconnectAttempts = 10;
        this.reconnectDelay = 1000;
        this.reconnectTimer = null;
        
        // User information
        this.userId = this.generateUserId();
        this.userName = this.generateUserName();
        this.userColor = this.generateUserColor();
        
        // Room information
        this.currentRoom = 'default';
        
        // Event handlers
        this.eventHandlers = {};
        
        // Connection status tracking
        this.connectionStatus = 'disconnected';
        this.lastConnectionTime = 0;
        this.connectionHistory = [];
        
        // Performance tracking
        this.messageQueue = [];
        this.queueProcessingTimer = null;
        this.maxQueueSize = 100;
        
        // Heartbeat for connection monitoring
        this.heartbeatInterval = null;
        this.heartbeatTimer = null;
        
        this.init();
    }
    
    init() {
        this.connect();
        this.bindConnectionEvents();
        this.startHeartbeat();
    }
    
    connect() {
        try {
            // Show connecting status
            this.updateConnectionStatus('connecting');
            
            // Get server URL
            const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
            const wsUrl = `${protocol}//${window.location.host}`;
            
            console.log(`🔌 Connecting to WebSocket server: ${wsUrl}`);
            
            // Create Socket.io connection with enhanced options
            this.socket = io(wsUrl, {
                transports: ['websocket', 'polling'],
                upgrade: true,
                rememberUpgrade: true,
                timeout: 10000,
                forceNew: true,
                reconnection: false, // We'll handle reconnection manually
                autoConnect: true
            });
            
            this.bindSocketEvents();
            
        } catch (error) {
            console.error('❌ WebSocket connection error:', error);
            this.handleConnectionError(error);
        }
    }
    
    bindSocketEvents() {
        // Connection events
        this.socket.on('connect', () => {
            console.log('✅ Connected to server successfully');
            this.isConnected = true;
            this.reconnectAttempts = 0;
            this.lastConnectionTime = Date.now();
            this.updateConnectionStatus('connected');
            this.recordConnectionEvent('connected');
            
            // Join room after connection
            this.joinRoom(this.currentRoom);
            
            // Start queue processing
            this.startQueueProcessing();
            
            // Clear any reconnect timer
            if (this.reconnectTimer) {
                clearTimeout(this.reconnectTimer);
                this.reconnectTimer = null;
            }
        });
        
        this.socket.on('disconnect', (reason) => {
            console.log(`🔌 Disconnected from server: ${reason}`);
            this.isConnected = false;
            this.updateConnectionStatus('disconnected');
            this.recordConnectionEvent('disconnected', reason);
            this.stopQueueProcessing();
            this.handleReconnect();
        });
        
        this.socket.on('connect_error', (error) => {
            console.error('❌ Connection error:', error.message);
            this.handleConnectionError(error);
        });
        
        // Room events
        this.socket.on('room-joined', (data) => {
            console.log('🏠 Joined room:', data.roomId);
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
        
        // Drawing events
        this.socket.on('draw-point', (data) => {
            this.handleRemoteDrawPoint(data);
        });
        
        this.socket.on('draw-stroke', (data) => {
            this.handleRemoteStroke(data);
        });
        
        this.socket.on('clear-canvas', (data) => {
            this.handleRemoteClear(data);
        });
        
        this.socket.on('undo', (data) => {
            this.handleRemoteUndo(data);
        });
        
        this.socket.on('redo', (data) => {
            this.handleRemoteRedo(data);
        });
        
        // Cursor events
        this.socket.on('cursor-move', (data) => {
            this.handleRemoteCursorMove(data);
        });
        
        // Sync events
        this.socket.on('sync-canvas', (data) => {
            this.handleCanvasSync(data);
        });
        
        // Error handling
        this.socket.on('error', (error) => {
            console.error('❌ Socket error:', error);
            this.triggerEvent('error', error);
        });
    }
    
    bindConnectionEvents() {
        // Handle page visibility changes
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                this.emitCursorHide();
                this.pauseHeartbeat();
            } else {
                this.emitCursorShow();
                this.resumeHeartbeat();
            }
        });
        
        // Handle window close
        window.addEventListener('beforeunload', () => {
            this.disconnect();
        });
        
        // Handle online/offline events
        window.addEventListener('online', () => {
            console.log('🌐 Network connection restored');
            if (!this.isConnected) {
                this.connect();
            }
        });
        
        window.addEventListener('offline', () => {
            console.log('📵 Network connection lost');
            this.updateConnectionStatus('disconnected');
        });
    }
    
    // Heartbeat system for connection monitoring
    startHeartbeat() {
        this.heartbeatInterval = setInterval(() => {
            if (this.isConnected) {
                this.heartbeatTimer = setTimeout(() => {
                    console.log('💓 Heartbeat timeout - connection may be lost');
                    this.socket.disconnect();
                }, 5000); // 5 second timeout
                
                this.socket.emit('heartbeat', { timestamp: Date.now() });
            }
        }, 30000); // Send heartbeat every 30 seconds
        
        // Listen for heartbeat response
        this.socket?.on('heartbeat-response', () => {
            if (this.heartbeatTimer) {
                clearTimeout(this.heartbeatTimer);
                this.heartbeatTimer = null;
            }
        });
    }
    
    pauseHeartbeat() {
        if (this.heartbeatTimer) {
            clearTimeout(this.heartbeatTimer);
            this.heartbeatTimer = null;
        }
    }
    
    resumeHeartbeat() {
        // Heartbeat will resume automatically on next interval
    }
    
    // Message queue for offline/reconnecting states
    startQueueProcessing() {
        if (this.queueProcessingTimer) return;
        
        this.queueProcessingTimer = setInterval(() => {
            this.processMessageQueue();
        }, 100);
    }
    
    stopQueueProcessing() {
        if (this.queueProcessingTimer) {
            clearInterval(this.queueProcessingTimer);
            this.queueProcessingTimer = null;
        }
    }
    
    queueMessage(event, data) {
        if (this.messageQueue.length >= this.maxQueueSize) {
            // Remove oldest messages if queue is full
            this.messageQueue.shift();
        }
        
        this.messageQueue.push({ event, data, timestamp: Date.now() });
    }
    
    processMessageQueue() {
        if (this.isConnected && this.messageQueue.length > 0) {
            const messages = [...this.messageQueue];
            this.messageQueue = [];
            
            messages.forEach(({ event, data }) => {
                this.socket.emit(event, data);
            });
            
            if (messages.length > 0) {
                console.log(`📤 Processed ${messages.length} queued messages`);
            }
        }
    }
    
    // Room management
    joinRoom(roomId) {
        this.currentRoom = roomId;
        
        if (this.isConnected) {
            this.socket.emit('join-room', {
                roomId: roomId,
                user: {
                    id: this.userId,
                    name: this.userName,
                    color: this.userColor,
                    browser: this.getBrowserInfo(),
                    timestamp: Date.now()
                }
            });
        } else {
            // Queue the join room request
            this.queueMessage('join-room', {
                roomId: roomId,
                user: {
                    id: this.userId,
                    name: this.userName,
                    color: this.userColor,
                    browser: this.getBrowserInfo(),
                    timestamp: Date.now()
                }
            });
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
    
    // Drawing events with queuing support
    emitDrawPoint(data) {
        const eventData = {
            ...data,
            userId: this.userId,
            roomId: this.currentRoom,
            timestamp: Date.now()
        };
        
        if (this.isConnected) {
            this.socket.emit('draw-point', eventData);
        } else {
            this.queueMessage('draw-point', eventData);
        }
    }
    
    emitDrawStroke(data) {
        const eventData = {
            ...data,
            userId: this.userId,
            roomId: this.currentRoom,
            timestamp: Date.now()
        };
        
        if (this.isConnected) {
            this.socket.emit('draw-stroke', eventData);
        } else {
            this.queueMessage('draw-stroke', eventData);
        }
    }
    
    emitClearCanvas() {
        const eventData = {
            userId: this.userId,
            roomId: this.currentRoom,
            timestamp: Date.now()
        };
        
        if (this.isConnected) {
            this.socket.emit('clear-canvas', eventData);
        } else {
            this.queueMessage('clear-canvas', eventData);
        }
    }
    
    emitUndo() {
        const eventData = {
            userId: this.userId,
            roomId: this.currentRoom,
            timestamp: Date.now()
        };
        
        if (this.isConnected) {
            this.socket.emit('undo', eventData);
        } else {
            this.queueMessage('undo', eventData);
        }
    }
    
    emitRedo() {
        const eventData = {
            userId: this.userId,
            roomId: this.currentRoom,
            timestamp: Date.now()
        };
        
        if (this.isConnected) {
            this.socket.emit('redo', eventData);
        } else {
            this.queueMessage('redo', eventData);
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
    
    // Event handlers
    handleRoomJoined(data) {
        // Update UI with room information
        const roomElement = document.getElementById('room-id');
        if (roomElement) {
            roomElement.textContent = `🏠 Room: ${data.roomId}`;
        }
        
        // Update users list
        this.updateUsersList(data.users);
        
        // Update user count
        this.updateUserCount(data.users.length);
        
        // Trigger canvas sync
        if (data.canvasState) {
            this.triggerEvent('canvas-sync', data.canvasState);
        }
        
        this.triggerEvent('room-joined', data);
    }
    
    handleUserJoined(data) {
        // Add user to list
        this.addUserToList(data.user);
        
        // Update user count
        const currentCount = parseInt(document.getElementById('user-count').textContent.split(': ')[1]);
        this.updateUserCount(currentCount + 1);
        
        // Play notification sound (optional)
        this.playNotificationSound('join');
        
        // Trigger event
        this.triggerEvent('user-joined', data.user);
    }
    
    handleUserLeft(data) {
        // Remove user from list
        this.removeUserFromList(data.userId);
        
        // Update user count
        const currentCount = parseInt(document.getElementById('user-count').textContent.split(': ')[1]);
        this.updateUserCount(currentCount - 1);
        
        // Remove cursor
        this.removeUserCursor(data.userId);
        
        // Play notification sound (optional)
        this.playNotificationSound('leave');
        
        // Trigger event
        this.triggerEvent('user-left', data);
    }
    
    handleRemoteDrawPoint(data) {
        // Don't process own drawing events
        if (data.userId === this.userId) return;
        
        // Trigger drawing on canvas
        this.triggerEvent('remote-draw-point', {
            tool: data.tool,
            color: data.color,
            size: data.size,
            point: data.point,
            isStart: data.isStart,
            strokeId: data.strokeId,
            userId: data.userId
        });
    }
    
    handleRemoteStroke(data) {
        // Don't process own drawing events
        if (data.userId === this.userId) return;
        
        // Trigger stroke drawing on canvas
        this.triggerEvent('remote-draw-stroke', data);
    }
    
    handleRemoteClear(data) {
        // Don't process own clear events
        if (data.userId === this.userId) return;
        
        // Trigger canvas clear
        this.triggerEvent('remote-clear', data);
    }
    
    handleRemoteUndo(data) {
        // Don't process own undo events
        if (data.userId === this.userId) return;
        
        // Trigger undo on canvas
        this.triggerEvent('remote-undo', data);
    }
    
    handleRemoteRedo(data) {
        // Don't process own redo events
        if (data.userId === this.userId) return;
        
        // Trigger redo on canvas
        this.triggerEvent('remote-redo', data);
    }
    
    handleRemoteCursorMove(data) {
        // Don't process own cursor events
        if (data.userId === this.userId) return;
        
        // Update cursor position
        this.updateUserCursor(data.userId, data.user, data.position);
    }
    
    handleCanvasSync(data) {
        // Sync canvas state
        this.triggerEvent('canvas-sync', data);
    }
    
    // UI helper methods
    updateConnectionStatus(status) {
        this.connectionStatus = status;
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
        
        // Trigger connection change event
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
    
    updateUserCursor(userId, user, position) {
        // This would be implemented to show cursor positions on canvas
        // For now, we'll just update the user list indicator
        const userElement = document.getElementById(`user-${userId}`);
        if (userElement) {
            const cursorIndicator = userElement.querySelector('.user-cursor');
            if (cursorIndicator) {
                cursorIndicator.style.opacity = '1';
                cursorIndicator.style.transform = 'scale(1.2)';
                setTimeout(() => {
                    cursorIndicator.style.transform = 'scale(1)';
                }, 200);
            }
        }
    }
    
    removeUserCursor(userId) {
        const userElement = document.getElementById(`user-${userId}`);
        if (userElement) {
            const cursorIndicator = userElement.querySelector('.user-cursor');
            if (cursorIndicator) {
                cursorIndicator.style.opacity = '0.3';
            }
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
    handleConnectionError(error) {
        this.updateConnectionStatus('disconnected');
        this.recordConnectionEvent('error', error.message);
        this.handleReconnect();
    }
    
    handleReconnect() {
        if (this.reconnectAttempts < this.maxReconnectAttempts) {
            this.reconnectAttempts++;
            const delay = Math.min(this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1), 30000);
            
            console.log(`🔄 Attempting to reconnect (${this.reconnectAttempts}/${this.maxReconnectAttempts}) in ${delay}ms`);
            
            this.updateConnectionStatus('connecting');
            
            this.reconnectTimer = setTimeout(() => {
                this.connect();
            }, delay);
        } else {
            console.error('❌ Max reconnection attempts reached');
            this.updateConnectionStatus('disconnected');
            this.triggerEvent('reconnect-failed');
        }
    }
    
    disconnect() {
        // Clear all timers
        if (this.reconnectTimer) {
            clearTimeout(this.reconnectTimer);
            this.reconnectTimer = null;
        }
        
        if (this.heartbeatInterval) {
            clearInterval(this.heartbeatInterval);
            this.heartbeatInterval = null;
        }
        
        if (this.heartbeatTimer) {
            clearTimeout(this.heartbeatTimer);
            this.heartbeatTimer = null;
        }
        
        this.stopQueueProcessing();
        
        if (this.socket) {
            this.socket.disconnect();
            this.socket = null;
        }
        
        this.isConnected = false;
        this.updateConnectionStatus('disconnected');
        
        console.log('🔌 WebSocket disconnected manually');
    }
    
    // Utility methods
    generateUserId() {
        return `user_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }
    
    generateUserName() {
        const adjectives = ['Creative', 'Artistic', 'Happy', 'Bold', 'Smart', 'Quick', 'Calm', 'Bright', 'Cool', 'Epic'];
        const nouns = ['Artist', 'Painter', 'Designer', 'Creator', 'Sketcher', 'Drawer', 'Master', 'Genius', 'Ninja', 'Wizard'];
        const colors = ['Red', 'Blue', 'Green', 'Purple', 'Orange', 'Pink', 'Yellow', 'Cyan', 'Magenta', 'Gold'];
        
        const adj = adjectives[Math.floor(Math.random() * adjectives.length)];
        const noun = nouns[Math.floor(Math.random() * nouns.length)];
        const color = colors[Math.floor(Math.random() * colors.length)];
        const number = Math.floor(Math.random() * 100);
        
        return `${adj}${color}${noun}${number}`;
    }
    
    generateUserColor() {
        const colors = [
            '#ef4444', '#f97316', '#eab308', '#22c55e', '#06b6d4',
            '#3b82f6', '#8b5cf6', '#ec4899', '#f43f5e', '#10b981'
        ];
        
        return colors[Math.floor(Math.random() * colors.length)];
    }
    
    getBrowserInfo() {
        const ua = navigator.userAgent;
        if (ua.includes('Chrome')) return 'Chrome';
        if (ua.includes('Firefox')) return 'Firefox';
        if (ua.includes('Safari')) return 'Safari';
        if (ua.includes('Edge')) return 'Edge';
        return 'Unknown';
    }
    
    recordConnectionEvent(event, reason = '') {
        this.connectionHistory.push({
            event,
            reason,
            timestamp: Date.now(),
            attempt: this.reconnectAttempts
        });
        
        // Keep only last 50 events
        if (this.connectionHistory.length > 50) {
            this.connectionHistory.shift();
        }
    }
    
    playNotificationSound(type) {
        // Optional: Add sound effects for user join/leave
        // This would require audio files to be included
        if (window.app && window.app.enableSounds) {
            // Sound implementation would go here
        }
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
            color: this.userColor,
            browser: this.getBrowserInfo()
        };
    }
    
    getConnectionStatus() {
        return this.connectionStatus;
    }
    
    getConnectionHistory() {
        return [...this.connectionHistory];
    }
    
    getStats() {
        return {
            isConnected: this.isConnected,
            connectionStatus: this.connectionStatus,
            reconnectAttempts: this.reconnectAttempts,
            queueSize: this.messageQueue.length,
            uptime: this.isConnected ? Date.now() - this.lastConnectionTime : 0,
            historyLength: this.connectionHistory.length
        };
    }
}

// Global WebSocket manager instance
window.websocketManager = null;

// Initialize WebSocket manager when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    window.websocketManager = new WebSocketManager();
    console.log('🌐 Enhanced WebSocket Manager initialized');
});