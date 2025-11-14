# Collaborative Canvas - Architecture Documentation

## 🏗️ System Architecture Overview

Collaborative Canvas is a real-time multi-user drawing application built on a client-server architecture using WebSockets for instant communication. The system demonstrates advanced state synchronization, conflict resolution, and performance optimization techniques.

## 📊 Architecture Diagram

```
┌─────────────────┐    WebSocket     ┌─────────────────┐
│   Client A      ◄─────────────────►│                 │
│  (Canvas + UI)  │                   │   Server        │
├─────────────────┤                   │  (Node.js +     │
│   Client B      ◄─────────────────►│   Socket.io)    │
│  (Canvas + UI)  │    Real-time     ├─────────────────┤
├─────────────────┤   Synchronization│  Room Manager   │
│   Client C      ◄─────────────────►│ Drawing State   │
│  (Mobile Touch) │                   │   Management    │
└─────────────────┘                   └─────────────────┘
```

## 🔧 Data Flow Architecture

### 1. Client-Side Data Flow

```
User Input (Mouse/Touch)
        ↓
Canvas Event Handler
        ↓
Drawing Engine (canvas.js)
        ↓
Local Canvas Update
        ↓
WebSocket Emission (websocket.js)
        ↓
Server Processing
        ↓
Broadcast to Other Clients
        ↓
Remote Canvas Update
```

### 2. Server-Side Data Flow

```
WebSocket Event Receive
        ↓
Event Validation & Processing
        ↓
State Management Update
        ↓
Room Broadcasting
        ↓
Client Synchronization
```

## 🌐 WebSocket Protocol Specification

### Connection Events

#### Client → Server

**Join Room**
```javascript
socket.emit('join-room', {
    roomId: 'default',
    user: {
        id: 'user_1234567890_abc123',
        name: 'HappyArtist42',
        color: '#FF6B6B',
        socketId: 'socket_abc123'
    }
});
```

**Draw Point**
```javascript
socket.emit('draw-point', {
    tool: 'brush',
    color: '#000000',
    size: 5,
    point: { x: 150, y: 200 },
    strokeId: 'stroke_1234567890_abc123',
    userId: 'user_1234567890_abc123',
    roomId: 'default',
    timestamp: 1634567890123
});
```

**Draw Stroke**
```javascript
socket.emit('draw-stroke', {
    strokeId: 'stroke_1234567890_abc123',
    tool: 'brush',
    color: '#000000',
    size: 5,
    points: [
        { x: 150, y: 200 },
        { x: 152, y: 202 },
        { x: 154, y: 204 }
    ],
    userId: 'user_1234567890_abc123',
    roomId: 'default',
    timestamp: 1634567890123
});
```

**Clear Canvas**
```javascript
socket.emit('clear-canvas', {
    userId: 'user_1234567890_abc123',
    roomId: 'default',
    timestamp: 1634567890123
});
```

**Undo Operation**
```javascript
socket.emit('undo', {
    userId: 'user_1234567890_abc123',
    roomId: 'default',
    timestamp: 1634567890123
});
```

**Redo Operation**
```javascript
socket.emit('redo', {
    userId: 'user_1234567890_abc123',
    roomId: 'default',
    timestamp: 1634567890123
});
```

**Cursor Movement**
```javascript
socket.emit('cursor-move', {
    userId: 'user_1234567890_abc123',
    roomId: 'default',
    position: { x: 300, y: 400 },
    timestamp: 1634567890123
});
```

#### Server → Client

**Room Joined**
```javascript
socket.emit('room-joined', {
    roomId: 'default',
    users: [
        {
            id: 'user_1234567890_abc123',
            name: 'HappyArtist42',
            color: '#FF6B6B',
            joinedAt: 1634567890123,
            lastSeen: 1634567890123
        }
    ],
    canvasState: {
        roomId: 'default',
        strokes: [...],
        historyStep: 15,
        version: 16,
        lastUpdate: 1634567890123
    }
});
```

**User Joined**
```javascript
socket.emit('user-joined', {
    user: {
        id: 'user_1234567890_xyz789',
        name: 'CreativeDesigner15',
        color: '#4ECDC4'
    },
    timestamp: 1634567890123
});
```

**Remote Draw Point**
```javascript
socket.emit('draw-point', {
    tool: 'brush',
    color: '#FF0000',
    size: 8,
    point: { x: 250, y: 300 },
    strokeId: 'stroke_1234567890_xyz789',
    userId: 'user_1234567890_xyz789',
    userName: 'CreativeDesigner15',
    userColor: '#4ECDC4',
    timestamp: 1634567890123
});
```

**Canvas Sync**
```javascript
socket.emit('sync-canvas', {
    roomId: 'default',
    strokes: [...],
    historyStep: 20,
    version: 21,
    lastUpdate: 1634567890123
});
```

## 🔄 State Synchronization Strategy

### 1. Canvas State Management

#### Client-Side State
```javascript
class DrawingCanvas {
    constructor() {
        this.history = [];           // Complete stroke history
        this.historyStep = -1;       // Current position in history
        this.currentStroke = [];     // Currently drawing stroke
        this.maxHistorySteps = 50;   // Performance limit
    }
    
    // Local operations update immediately
    draw(point) {
        this.currentStroke.push(point);
        this.renderPoint(point);
        this.emitToServer(point);
    }
    
    // History management for undo/redo
    saveStroke(stroke) {
        this.history.push(stroke);
        this.historyStep++;
        this.limitHistorySize();
    }
}
```

#### Server-Side State
```javascript
class DrawingState {
    constructor() {
        this.roomStates = new Map();
        this.maxHistorySize = 100;
    }
    
    // Centralized state authority
    addPoint(roomId, pointData) {
        const roomState = this.getRoomState(roomId);
        roomState.currentStroke = this.updateStroke(roomState.currentStroke, pointData);
        roomState.version++;
        this.broadcastToRoom(roomId, pointData);
    }
    
    // Global undo/redo coordination
    undo(roomId, userId) {
        const roomState = this.getRoomState(roomId);
        if (roomState.historyStep > 0) {
            roomState.historyStep--;
            roomState.version++;
            this.broadcastHistoryUpdate(roomId);
        }
    }
}
```

### 2. Conflict Resolution Mechanisms

#### Simultaneous Drawing Handling
```javascript
// Strategy: Last-Writer-Wins with User Attribution
handleSimaneousStrokes(stroke1, stroke2) {
    // Both strokes are preserved
    // Order determined by timestamp
    // Visual overlap resolved by drawing order
    // User attribution maintains clarity
}
```

#### Undo/Redo Conflict Resolution
```javascript
// Strategy: Operation-Based History
class OperationHistory {
    constructor() {
        this.operations = [];
        this.globalStep = -1;
    }
    
    addOperation(operation) {
        // Remove operations after current step
        this.operations = this.operations.slice(0, this.globalStep + 1);
        // Add new operation
        this.operations.push(operation);
        this.globalStep++;
    }
    
    // All users share the same operation history
    // Undo/redo affects everyone simultaneously
}
```

## ⚡ Performance Optimizations

### 1. Canvas Rendering Optimizations

#### Path Optimization
```javascript
// Reduce point density for smooth curves
optimizePath(points, tolerance = 2.0) {
    if (points.length <= 2) return points;
    
    const optimized = [points[0]];
    let lastPoint = points[0];
    
    for (let i = 1; i < points.length; i++) {
        const distance = this.calculateDistance(lastPoint, points[i]);
        if (distance > tolerance) {
            optimized.push(points[i]);
            lastPoint = points[i];
        }
    }
    
    return optimized;
}
```

#### Efficient Redrawing
```javascript
// Minimize canvas operations
redrawCanvas() {
    // Clear only when necessary
    if (this.needsRedraw) {
        this.ctx.clearRect(0, 0, this.width, this.height);
        
        // Batch render operations
        this.ctx.save();
        this.visibleStrokes.forEach(stroke => this.renderStroke(stroke));
        this.ctx.restore();
        
        this.needsRedraw = false;
    }
}
```

### 2. Network Optimizations

#### Message Batching
```javascript
// Batch rapid events for efficiency
class MessageBatcher {
    constructor(batchSize = 10, flushInterval = 16) { // 60 FPS
        this.batch = [];
        this.batchSize = batchSize;
        this.flushInterval = flushInterval;
    }
    
    addMessage(message) {
        this.batch.push(message);
        
        if (this.batch.length >= this.batchSize) {
            this.flush();
        } else if (!this.flushTimer) {
            this.flushTimer = setTimeout(() => this.flush(), this.flushInterval);
        }
    }
    
    flush() {
        if (this.batch.length > 0) {
            this.socket.emit('batched-points', this.batch);
            this.batch = [];
        }
        clearTimeout(this.flushTimer);
        this.flushTimer = null;
    }
}
```

#### Delta Compression
```javascript
// Send only changes, not full state
compressStroke(stroke) {
    return {
        strokeId: stroke.strokeId,
        tool: stroke.tool,
        color: stroke.color,
        size: stroke.size,
        points: stroke.points.map(p => ({
            dx: p.x - (stroke.points[0].x || 0),
            dy: p.y - (stroke.points[0].y || 0)
        })),
        origin: stroke.points[0]
    };
}
```

### 3. Memory Management

#### History Bounding
```javascript
// Automatic cleanup to prevent memory leaks
manageHistory() {
    if (this.history.length > this.maxHistorySteps) {
        const excess = this.history.length - this.maxHistorySteps;
        this.history.splice(0, excess);
        this.historyStep -= excess;
    }
}
```

#### Cursor Cleanup
```javascript
// Remove inactive cursors
cleanupCursors() {
    const now = Date.now();
    const timeout = 5000; // 5 seconds
    
    for (const [userId, cursor] of this.activeCursors) {
        if (now - cursor.lastUpdate > timeout) {
            this.activeCursors.delete(userId);
        }
    }
}
```

## 🏛️ System Components Architecture

### 1. Client-Side Components

#### Drawing Engine (`canvas.js`)
```javascript
class DrawingCanvas {
    // Responsibilities:
    // - Canvas rendering and manipulation
    // - Drawing tool implementation
    // - Local history management
    // - Performance optimization
    
    // Key Methods:
    - startDrawing(event)
    - draw(event)
    - stopDrawing()
    - undo()
    - redo()
    - drawStroke(strokeData)
    - redrawFromHistory()
}
```

#### WebSocket Manager (`websocket.js`)
```javascript
class WebSocketManager {
    // Responsibilities:
    // - Real-time communication
    // - Connection management
    // - Event handling and emission
    // - Reconnection logic
    
    // Key Methods:
    - connect()
    - emitDrawPoint(data)
    - emitDrawStroke(data)
    - handleRemoteDrawPoint(data)
    - handleCanvasSync(data)
}
```

#### Application Controller (`main.js`)
```javascript
class CollaborativeCanvasApp {
    // Responsibilities:
    // - Component coordination
    // - UI event handling
    - User interaction management
    - Application lifecycle
    
    // Key Methods:
    - setupUI()
    - handleUndo()
    - handleRemoteDrawPoint(data)
    - showNotification()
}
```

### 2. Server-Side Components

#### HTTP Server (`server.js`)
```javascript
// Responsibilities:
// - HTTP request handling
// - Static file serving
// - WebSocket server setup
// - Health check endpoints

// Key Features:
// - Express.js framework
// - Socket.io integration
// - CORS configuration
// - Graceful shutdown
```

#### Room Manager (`rooms.js`)
```javascript
class RoomManager {
    // Responsibilities:
    // - Room creation and management
    // - User session tracking
    // - Room statistics
    // - Cleanup operations
    
    // Key Methods:
    - addUserToRoom(roomId, user)
    - removeUserFromRoom(roomId, userId)
    - getRoomInfo(roomId)
    - cleanup()
}
```

#### Drawing State (`drawing-state.js`)
```javascript
class DrawingState {
    // Responsibilities:
    // - Canvas state management
    - Stroke history tracking
    - Undo/redo coordination
    - State synchronization
    - Persistence management
    
    // Key Methods:
    - addPoint(roomId, pointData)
    - addStroke(roomId, strokeData)
    - undo(roomId, userId)
    - getRoomState(roomId)
    - cleanup()
}
```

## 🔐 Security Architecture

### 1. Input Validation
```javascript
// Client-side validation
validateDrawingData(data) {
    return {
        isValid: this.checkPointBounds(data.point) &&
                this.validateColor(data.color) &&
                this.checkTool(data.tool),
        sanitizedData: this.sanitize(data)
    };
}

// Server-side validation
socket.on('draw-point', (data) => {
    if (!this.isValidPoint(data.point)) {
        socket.emit('error', { message: 'Invalid drawing data' });
        return;
    }
    // Process valid data
});
```

### 2. Rate Limiting
```javascript
// Prevent spam and DoS attacks
class RateLimiter {
    constructor(maxEvents = 100, windowMs = 60000) {
        this.maxEvents = maxEvents;
        this.windowMs = windowMs;
        this.events = new Map();
    }
    
    checkLimit(userId) {
        const userEvents = this.events.get(userId) || [];
        const now = Date.now();
        
        // Remove old events
        const recentEvents = userEvents.filter(time => now - time < this.windowMs);
        
        if (recentEvents.length >= this.maxEvents) {
            return false; // Rate limit exceeded
        }
        
        recentEvents.push(now);
        this.events.set(userId, recentEvents);
        return true;
    }
}
```

### 3. Room Isolation
```javascript
// Ensure users can only access their assigned rooms
socket.on('join-room', (data) => {
    // Validate room access
    if (!this.isValidRoomId(data.roomId)) {
        socket.emit('error', { message: 'Invalid room ID' });
        return;
    }
    
    // Add user to room (isolated from other rooms)
    socket.join(data.roomId);
    // User can only send/receive events in their room
});
```

## 📈 Scaling Architecture

### Current Limitations
- Single server instance
- In-memory state storage
- Maximum 50 users per room
- Maximum 100 rooms total

### Scaling Strategies

#### 1. Horizontal Scaling
```javascript
// Redis adapter for multi-server deployment
const redis = require('socket.io-redis');
io.adapter(redis({ host: 'localhost', port: 6379 }));

// Load balancer configuration
// Multiple server instances behind nginx/haproxy
```

#### 2. Database Persistence
```javascript
// MongoDB integration for persistent storage
class PersistentDrawingState {
    async saveRoomState(roomId, state) {
        await RoomState.updateOne(
            { roomId: roomId },
            { $set: state },
            { upsert: true }
        );
    }
    
    async loadRoomState(roomId) {
        return await RoomState.findOne({ roomId: roomId });
    }
}
```

#### 3. Microservices Architecture
```
┌─────────────┐    ┌─────────────┐    ┌─────────────┐
│   API Gateway│────│ Auth Service│────│ Room Service │
└─────────────┘    └─────────────┘    └─────────────┘
        │                   │                   │
        └───────────────────┼───────────────────┘
                            │
               ┌─────────────┴─────────────┐
               │    Drawing State Service   │
               └───────────────────────────┘
```

## 🎯 Technical Decisions & Rationale

### 1. Vanilla JavaScript vs Frameworks
**Decision**: Vanilla JavaScript
**Rationale**:
- Demonstrates fundamental programming skills
- Better performance for canvas operations
- Reduced bundle size and complexity
- Direct control over DOM and canvas APIs
- No framework-specific abstractions

### 2. WebSocket vs HTTP Polling
**Decision**: WebSocket
**Rationale**:
- Real-time bidirectional communication
- Lower latency for drawing synchronization
- Reduced server overhead
- Better user experience
- Native support for collaborative features

### 3. Canvas API vs SVG
**Decision**: Canvas API
**Rationale**:
- Better performance for complex drawings
- Pixel-level control for drawing tools
- More suitable for freehand drawing
- Hardware acceleration support
- Established drawing application pattern

### 4. In-Memory Storage vs Database
**Decision**: In-Memory (for prototype)
**Rationale**:
- Faster access for real-time operations
- Simpler architecture for demonstration
- Lower infrastructure requirements
- Easier deployment and testing
- Adequate for prototype requirements

### 5. Event-Driven Architecture
**Decision**: Event-driven with pub/sub
**Rationale**:
- Natural fit for real-time collaboration
- Loose coupling between components
- Scalable communication pattern
- Easy to extend with new features
- Standard WebSocket communication model

## 🔄 Message Processing Flow

### 1. Drawing Point Processing
```
Client Draw Event
    ↓
Canvas Local Update
    ↓
WebSocket Emit (draw-point)
    ↓
Server Receive & Validate
    ↓
State Update
    ↓
Broadcast to Room
    ↓
Other Clients Update
```

### 2. Undo Operation Processing
```
Client Undo Request
    ↓
Local History Update
    ↓
WebSocket Emit (undo)
    ↓
Server Process Global Undo
    ↓
History State Update
    ↓
Broadcast New History
    ↓
All Clients Synchronize
```

### 3. User Join Processing
```
Client Connection
    ↓
Join Room Request
    ↓
Server Add User to Room
    ↓
Send Current Canvas State
    ↓
Notify Other Users
    ↓
Update User Interface
```

## 🎨 Future Architectural Enhancements

### 1. Advanced Drawing Features
- Layer system implementation
- Shape tools and vector graphics
- Text rendering and fonts
- Image upload and manipulation
- Advanced brush algorithms

### 2. Performance Optimizations
- WebGL rendering for complex scenes
- Web Workers for heavy computations
- Service worker for offline support
- Canvas virtualization for large drawings
- GPU acceleration for filters

### 3. Collaboration Features
- Voice/video chat integration
- User avatars and profiles
- Drawing permissions and roles
- Session recording and playback
- Collaborative cursors with labels

### 4. Infrastructure Improvements
- Container orchestration with Kubernetes
- CDN for static asset delivery
- Database clustering for persistence
- Monitoring and alerting systems
- Automated testing and deployment

---

**Architecture designed for scalability, performance, and maintainability while demonstrating advanced technical capabilities. 🏗️✨**