/**
 * Enhanced Express Server with WebSocket Support
 * FIXED for true real-time multi-user collaboration
 */

const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');

// Import modules
const RoomManager = require('./rooms');
const DrawingState = require('./drawing-state');

// Initialize Express app
const app = express();
const server = http.createServer(app);

// Configure Socket.IO with CORS
const io = socketIo(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    },
    transports: ['websocket', 'polling']
});

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../client')));

// Initialize managers
const roomManager = new RoomManager();
const drawingState = new DrawingState();

// Server configuration
const PORT = process.env.PORT || 3000;
const NODE_ENV = process.env.NODE_ENV || 'development';

// Health check endpoint
app.get('/health', (req, res) => {
    res.json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        environment: NODE_ENV,
        rooms: roomManager.getRoomCount(),
        totalUsers: roomManager.getTotalUserCount()
    });
});

// Room statistics endpoint
app.get('/api/stats', (req, res) => {
    res.json({
        rooms: roomManager.getRoomStats(),
        totalUsers: roomManager.getTotalUserCount(),
        serverTime: new Date().toISOString()
    });
});

// Socket.IO connection handling
io.on('connection', (socket) => {
    console.log(`🔌 New connection: ${socket.id}`);
    
    // Track user session
    let currentUser = null;
    let currentRoom = null;
    
    // Room management events
    socket.on('join-room', (data) => {
        try {
            const { roomId, user } = data;
            console.log(`🚪 User ${user.name} attempting to join room ${roomId}`);
            
            // Join the room
            socket.join(roomId);
            currentRoom = roomId;
            currentUser = { ...user, socketId: socket.id };
            
            // Add user to room
            const room = roomManager.addUserToRoom(roomId, currentUser);
            
            // Get current canvas state
            const canvasState = drawingState.getRoomState(roomId);
            
            console.log(`🎨 Canvas state has ${canvasState.strokes?.length || 0} strokes`);
            
            // Notify user they've joined
            socket.emit('room-joined', {
                roomId: roomId,
                users: room.users,
                canvasState: canvasState
            });
            
            // Notify other users in the room
            socket.to(roomId).emit('user-joined', {
                user: currentUser,
                timestamp: Date.now()
            });
            
            console.log(`✅ User ${currentUser.name} joined room ${roomId}`);
            
        } catch (error) {
            console.error('❌ Error joining room:', error);
            socket.emit('error', { message: 'Failed to join room' });
        }
    });
    
    socket.on('leave-room', (data) => {
        try {
            const { roomId, userId } = data;
            
            if (currentRoom === roomId) {
                // Remove user from room
                const room = roomManager.removeUserFromRoom(roomId, userId);
                
                // Notify other users
                socket.to(roomId).emit('user-left', {
                    userId: userId,
                    userName: currentUser ? currentUser.name : 'Unknown',
                    timestamp: Date.now()
                });
                
                // Leave the socket room
                socket.leave(roomId);
                currentRoom = null;
                currentUser = null;
                
                console.log(`👋 User ${userId} left room ${roomId}`);
            }
            
        } catch (error) {
            console.error('❌ Error leaving room:', error);
        }
    });
    
    // Drawing events - FIXED FOR REAL-TIME SYNC
    socket.on('draw-point', (data) => {
        try {
            if (!currentRoom || !currentUser) {
                console.warn('⚠️ Draw point received but no room/user set');
                return;
            }
            
            // Add user info to data
            const pointData = {
                ...data,
                userId: currentUser.id,
                userName: currentUser.name,
                userColor: currentUser.color
            };
            
            console.log(`📨 Draw point received from ${currentUser.name} in room ${currentRoom}`);
            
            // Store in drawing state
            drawingState.addPoint(currentRoom, pointData);
            
            // Broadcast to other users in the room (excluding sender)
            console.log(`📡 Broadcasting draw point to room ${currentRoom} from ${currentUser.name}`);
            socket.to(currentRoom).emit('draw-point', pointData);
            
        } catch (error) {
            console.error('❌ Error handling draw point:', error);
        }
    });
    
    socket.on('draw-stroke', (data) => {
        try {
            if (!currentRoom || !currentUser) {
                console.warn('⚠️ Draw stroke received but no room/user set');
                return;
            }
            
            // Add user info to data
            const strokeData = {
                ...data,
                userId: currentUser.id,
                userName: currentUser.name,
                userColor: currentUser.color
            };
            
            console.log(`📨 Draw stroke received from ${currentUser.name} in room ${currentRoom}: ${strokeData.points?.length || 0} points`);
            
            // Store in drawing state
            drawingState.addStroke(currentRoom, strokeData);
            
            // Broadcast to other users in the room (excluding sender)
            console.log(`📡 Broadcasting draw stroke to room ${currentRoom} from ${currentUser.name}`);
            socket.to(currentRoom).emit('draw-stroke', strokeData);
            
        } catch (error) {
            console.error('❌ Error handling draw stroke:', error);
        }
    });
    
    socket.on('clear-canvas', (data) => {
        try {
            if (!currentRoom || !currentUser) {
                console.warn('⚠️ Clear canvas received but no room/user set');
                return;
            }
            
            // Clear drawing state for room
            drawingState.clearRoom(currentRoom);
            
            // Broadcast to all users in room (including sender)
            const clearData = {
                ...data,
                userId: currentUser.id,
                userName: currentUser.name
            };
            
            console.log(`📡 Broadcasting canvas clear to room ${currentRoom} from ${currentUser.name}`);
            io.to(currentRoom).emit('clear-canvas', clearData);
            
            console.log(`🗑️ Canvas cleared in room ${currentRoom} by ${currentUser.name}`);
            
        } catch (error) {
            console.error('❌ Error clearing canvas:', error);
        }
    });
    
    // Undo/Redo events
    socket.on('undo', (data) => {
        try {
            if (!currentRoom || !currentUser) {
                console.warn('⚠️ Undo received but no room/user set');
                return;
            }
            
            // Perform undo in drawing state
            const undoResult = drawingState.undo(currentRoom, currentUser.id);
            
            if (undoResult.success) {
                // Broadcast to all users in room
                const undoData = {
                    ...data,
                    userId: currentUser.id,
                    userName: currentUser.name,
                    newHistory: undoResult.history
                };
                
                console.log(`📡 Broadcasting undo to room ${currentRoom} from ${currentUser.name}`);
                io.to(currentRoom).emit('undo', undoData);
                
                console.log(`↶ Undo performed in room ${currentRoom} by ${currentUser.name}`);
            }
            
        } catch (error) {
            console.error('❌ Error handling undo:', error);
        }
    });
    
    socket.on('redo', (data) => {
        try {
            if (!currentRoom || !currentUser) {
                console.warn('⚠️ Redo received but no room/user set');
                return;
            }
            
            // Perform redo in drawing state
            const redoResult = drawingState.redo(currentRoom, currentUser.id);
            
            if (redoResult.success) {
                // Broadcast to all users in room
                const redoData = {
                    ...data,
                    userId: currentUser.id,
                    userName: currentUser.name,
                    newHistory: redoResult.history
                };
                
                console.log(`📡 Broadcasting redo to room ${currentRoom} from ${currentUser.name}`);
                io.to(currentRoom).emit('redo', redoData);
                
                console.log(`↷ Redo performed in room ${currentRoom} by ${currentUser.name}`);
            }
            
        } catch (error) {
            console.error('❌ Error handling redo:', error);
        }
    });
    
    // Cursor events
    socket.on('cursor-move', (data) => {
        try {
            if (!currentRoom || !currentUser) return;
            
            const cursorData = {
                ...data,
                user: currentUser
            };
            
            // Broadcast to other users in the room
            socket.to(currentRoom).emit('cursor-move', cursorData);
            
        } catch (error) {
            console.error('❌ Error handling cursor move:', error);
        }
    });
    
    socket.on('cursor-hide', (data) => {
        try {
            if (!currentRoom || !currentUser) return;
            
            socket.to(currentRoom).emit('cursor-hide', {
                userId: currentUser.id
            });
            
        } catch (error) {
            console.error('❌ Error handling cursor hide:', error);
        }
    });
    
    socket.on('cursor-show', (data) => {
        try {
            if (!currentRoom || !currentUser) return;
            
            socket.to(currentRoom).emit('cursor-show', {
                userId: currentUser.id,
                user: currentUser
            });
            
        } catch (error) {
            console.error('❌ Error handling cursor show:', error);
        }
    });
    
    // Sync events
    socket.on('sync-request', (data) => {
        try {
            if (!currentRoom) return;
            
            // Get current room state
            const canvasState = drawingState.getRoomState(currentRoom);
            
            console.log(`📤 Sending canvas sync to ${currentUser.name}: ${canvasState.strokes?.length || 0} strokes`);
            
            // Send current state to requesting user
            socket.emit('sync-canvas', canvasState);
            
        } catch (error) {
            console.error('❌ Error handling sync request:', error);
        }
    });
    
    // Handle disconnection
    socket.on('disconnect', () => {
        try {
            console.log(`🔌 User disconnected: ${socket.id}`);
            
            if (currentUser && currentRoom) {
                // Remove user from room
                roomManager.removeUserFromRoom(currentRoom, currentUser.id);
                
                // Notify other users
                socket.to(currentRoom).emit('user-left', {
                    userId: currentUser.id,
                    userName: currentUser.name,
                    timestamp: Date.now()
                });
                
                console.log(`👋 User ${currentUser.name} disconnected from room ${currentRoom}`);
            }
            
        } catch (error) {
            console.error('❌ Error handling disconnect:', error);
        }
    });
    
    // Error handling
    socket.on('error', (error) => {
        console.error(`❌ Socket error for ${socket.id}:`, error);
    });
});

// Graceful shutdown
process.on('SIGTERM', () => {
    console.log('🛑 SIGTERM received, shutting down gracefully');
    server.close(() => {
        console.log('✅ Server closed');
        process.exit(0);
    });
});

process.on('SIGINT', () => {
    console.log('🛑 SIGINT received, shutting down gracefully');
    server.close(() => {
        console.log('✅ Server closed');
        process.exit(0);
    });
});

// Start server
server.listen(PORT, () => {
    console.log(`\n🚀 Collaborative Canvas Server started successfully!`);
    console.log(`📍 Environment: ${NODE_ENV}`);
    console.log(`🌐 Server running on: http://localhost:${PORT}`);
    console.log(`📊 Health check: http://localhost:${PORT}/health`);
    console.log(`📈 Statistics: http://localhost:${PORT}/api/stats`);
    console.log(`\n🎨 REAL-TIME COLLABORATION ENABLED! ✨`);
    console.log(`👥 Ready for multi-user drawing sessions!\n`);
});

// Export for testing
module.exports = { app, server, io };