/**
 * Room Management Module
 * Handles room creation, user management, and room state
 */

class RoomManager {
    constructor() {
        this.rooms = new Map();
        this.userRoomMap = new Map(); // Maps userId to roomId
    }
    
    /**
     * Add a user to a room (creates room if it doesn't exist)
     * @param {string} roomId - Room identifier
     * @param {Object} user - User object with id, name, color, socketId
     * @returns {Object} Room object
     */
    addUserToRoom(roomId, user) {
        // Create room if it doesn't exist
        if (!this.rooms.has(roomId)) {
            this.rooms.set(roomId, {
                id: roomId,
                createdAt: Date.now(),
                users: new Map(),
                userCount: 0,
                lastActivity: Date.now()
            });
        }
        
        const room = this.rooms.get(roomId);
        
        // Check if user is already in a room
        if (this.userRoomMap.has(user.id)) {
            const oldRoomId = this.userRoomMap.get(user.id);
            if (oldRoomId !== roomId) {
                this.removeUserFromRoom(oldRoomId, user.id);
            }
        }
        
        // Add user to room
        room.users.set(user.id, {
            ...user,
            joinedAt: Date.now(),
            lastSeen: Date.now()
        });
        
        room.userCount = room.users.size;
        room.lastActivity = Date.now();
        
        // Map user to room
        this.userRoomMap.set(user.id, roomId);
        
        console.log(`User ${user.name} added to room ${roomId}. Total users: ${room.userCount}`);
        
        return this.getRoomInfo(roomId);
    }
    
    /**
     * Remove a user from a room
     * @param {string} roomId - Room identifier
     * @param {string} userId - User identifier
     * @returns {Object|null} Room object or null if room doesn't exist
     */
    removeUserFromRoom(roomId, userId) {
        const room = this.rooms.get(roomId);
        if (!room) {
            return null;
        }
        
        // Remove user from room
        room.users.delete(userId);
        room.userCount = room.users.size;
        room.lastActivity = Date.now();
        
        // Remove user-room mapping
        this.userRoomMap.delete(userId);
        
        // Clean up empty rooms (optional - keep rooms for persistence)
        if (room.users.size === 0) {
            console.log(`Room ${roomId} is now empty`);
            // Could delete room here if desired: this.rooms.delete(roomId);
        }
        
        console.log(`User ${userId} removed from room ${roomId}. Total users: ${room.userCount}`);
        
        return this.getRoomInfo(roomId);
    }
    
    /**
     * Get room information
     * @param {string} roomId - Room identifier
     * @returns {Object|null} Room object or null if room doesn't exist
     */
    getRoomInfo(roomId) {
        const room = this.rooms.get(roomId);
        if (!room) {
            return null;
        }
        
        return {
            id: room.id,
            createdAt: room.createdAt,
            userCount: room.userCount,
            lastActivity: room.lastActivity,
            users: Array.from(room.users.values()).map(user => ({
                id: user.id,
                name: user.name,
                color: user.color,
                joinedAt: user.joinedAt,
                lastSeen: user.lastSeen
            }))
        };
    }
    
    /**
     * Get user information
     * @param {string} userId - User identifier
     * @returns {Object|null} User object or null if user not found
     */
    getUserInfo(userId) {
        const roomId = this.userRoomMap.get(userId);
        if (!roomId) {
            return null;
        }
        
        const room = this.rooms.get(roomId);
        if (!room) {
            return null;
        }
        
        return room.users.get(userId) || null;
    }
    
    /**
     * Update user's last seen timestamp
     * @param {string} userId - User identifier
     * @returns {boolean} True if updated successfully
     */
    updateUserLastSeen(userId) {
        const roomId = this.userRoomMap.get(userId);
        if (!roomId) {
            return false;
        }
        
        const room = this.rooms.get(roomId);
        if (!room) {
            return false;
        }
        
        const user = room.users.get(userId);
        if (!user) {
            return false;
        }
        
        user.lastSeen = Date.now();
        room.lastActivity = Date.now();
        
        return true;
    }
    
    /**
     * Get all rooms
     * @returns {Array} Array of room objects
     */
    getAllRooms() {
        return Array.from(this.rooms.keys()).map(roomId => 
            this.getRoomInfo(roomId)
        );
    }
    
    /**
     * Get room count
     * @returns {number} Number of active rooms
     */
    getRoomCount() {
        return this.rooms.size;
    }
    
    /**
     * Get total user count across all rooms
     * @returns {number} Total number of connected users
     */
    getTotalUserCount() {
        let totalUsers = 0;
        for (const room of this.rooms.values()) {
            totalUsers += room.users.size;
        }
        return totalUsers;
    }
    
    /**
     * Get room statistics
     * @returns {Object} Room statistics
     */
    getRoomStats() {
        const stats = {
            totalRooms: this.rooms.size,
            totalUsers: 0,
            activeRooms: 0,
            averageUsersPerRoom: 0,
            roomDetails: []
        };
        
        let usersInActiveRooms = 0;
        
        for (const room of this.rooms.values()) {
            const roomInfo = this.getRoomInfo(room.id);
            stats.roomDetails.push({
                id: room.id,
                userCount: room.userCount,
                createdAt: room.createdAt,
                lastActivity: room.lastActivity
            });
            
            stats.totalUsers += room.userCount;
            
            // Consider room active if it had activity in the last 5 minutes
            if (Date.now() - room.lastActivity < 5 * 60 * 1000) {
                stats.activeRooms++;
                usersInActiveRooms += room.userCount;
            }
        }
        
        stats.averageUsersPerRoom = stats.totalRooms > 0 ? 
            Math.round(stats.totalUsers / stats.totalRooms * 100) / 100 : 0;
        
        return stats;
    }
    
    /**
     * Clean up inactive rooms and users
     * @param {number} maxInactiveTime - Maximum inactive time in milliseconds
     * @returns {Object} Cleanup statistics
     */
    cleanup(maxInactiveTime = 30 * 60 * 1000) { // 30 minutes default
        const cleanupStats = {
            roomsRemoved: 0,
            usersRemoved: 0,
            roomsCleaned: 0
        };
        
        const now = Date.now();
        const roomsToRemove = [];
        
        for (const [roomId, room] of this.rooms.entries()) {
            let usersToRemove = [];
            
            // Check for inactive users
            for (const [userId, user] of room.users.entries()) {
                if (now - user.lastSeen > maxInactiveTime) {
                    usersToRemove.push(userId);
                }
            }
            
            // Remove inactive users
            usersToRemove.forEach(userId => {
                room.users.delete(userId);
                this.userRoomMap.delete(userId);
                cleanupStats.usersRemoved++;
            });
            
            // Update room stats
            room.userCount = room.users.size;
            
            // Mark empty rooms for removal (optional)
            if (room.users.size === 0 && now - room.lastActivity > maxInactiveTime) {
                roomsToRemove.push(roomId);
            } else if (usersToRemove.length > 0) {
                cleanupStats.roomsCleaned++;
            }
        }
        
        // Remove empty rooms
        roomsToRemove.forEach(roomId => {
            this.rooms.delete(roomId);
            cleanupStats.roomsRemoved++;
        });
        
        if (cleanupStats.roomsRemoved > 0 || cleanupStats.usersRemoved > 0) {
            console.log(`Cleanup completed: ${cleanupStats.roomsRemoved} rooms removed, ${cleanupStats.usersRemoved} users removed, ${cleanupStats.roomsCleaned} rooms cleaned`);
        }
        
        return cleanupStats;
    }
    
    /**
     * Get users in a specific room
     * @param {string} roomId - Room identifier
     * @returns {Array} Array of user objects
     */
    getRoomUsers(roomId) {
        const room = this.rooms.get(roomId);
        if (!room) {
            return [];
        }
        
        return Array.from(room.users.values());
    }
    
    /**
     * Check if a room exists
     * @param {string} roomId - Room identifier
     * @returns {boolean} True if room exists
     */
    roomExists(roomId) {
        return this.rooms.has(roomId);
    }
    
    /**
     * Check if a user is in a room
     * @param {string} userId - User identifier
     * @returns {string|null} Room ID or null if user not in any room
     */
    getUserRoom(userId) {
        return this.userRoomMap.get(userId) || null;
    }
    
    /**
     * Generate a unique room ID
     * @returns {string} Unique room identifier
     */
    generateRoomId() {
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
        let roomId = '';
        
        // Generate 6-character room ID
        for (let i = 0; i < 6; i++) {
            roomId += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        
        // Ensure uniqueness
        if (this.rooms.has(roomId)) {
            return this.generateRoomId();
        }
        
        return roomId;
    }
    
    /**
     * Create a new room with optional settings
     * @param {Object} options - Room options
     * @returns {Object} Room information
     */
    createRoom(options = {}) {
        const roomId = options.roomId || this.generateRoomId();
        
        if (this.rooms.has(roomId)) {
            throw new Error(`Room ${roomId} already exists`);
        }
        
        const room = {
            id: roomId,
            createdAt: Date.now(),
            users: new Map(),
            userCount: 0,
            lastActivity: Date.now(),
            settings: {
                maxUsers: options.maxUsers || 50,
                isPrivate: options.isPrivate || false,
                ...options.settings
            }
        };
        
        this.rooms.set(roomId, room);
        
        console.log(`Room ${roomId} created with settings:`, room.settings);
        
        return this.getRoomInfo(roomId);
    }
}

module.exports = RoomManager;