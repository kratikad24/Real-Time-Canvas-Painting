# Deployment Guide

## 🚀 Quick Deployment

### Option 1: Local Development
```bash
git clone <repository-url>
cd collaborative-canvas
npm install
npm start
```
Access at: `http://localhost:3000`

### Option 2: Production Deployment

#### Using PM2 (Recommended)
```bash
# Install PM2 globally
npm install -g pm2

# Set environment variables
export NODE_ENV=production
export PORT=3000

# Start the application
pm2 start server/server.js --name collaborative-canvas

# Monitor the application
pm2 monit

# View logs
pm2 logs collaborative-canvas
```

#### Using Docker
```bash
# Build the image
docker build -t collaborative-canvas .

# Run the container
docker run -d -p 3000:3000 --name collaborative-canvas collaborative-canvas
```

#### Using Docker Compose
```yaml
version: '3.8'
services:
  app:
    build: .
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
    restart: unless-stopped
```

### Option 3: Cloud Deployment

#### Heroku
```bash
# Create Heroku app
heroku create your-app-name

# Set buildpack
heroku buildpacks:set heroku/nodejs

# Deploy
git push heroku main
```

#### Vercel
```bash
# Install Vercel CLI
npm i -g vercel

# Deploy
vercel --prod
```

#### DigitalOcean App Platform
1. Connect your GitHub repository
2. Set build command: `npm install`
3. Set run command: `npm start`
4. Set port: 3000

## 🔧 Environment Configuration

### Required Environment Variables
- `NODE_ENV`: Set to `production` for production deployment
- `PORT`: Server port (default: 3000)

### Optional Environment Variables
- `MAX_ROOMS`: Maximum concurrent rooms (default: 100)
- `MAX_USERS_PER_ROOM`: Maximum users per room (default: 50)
- `REDIS_URL`: Redis URL for multi-server deployment

## 🔒 Security Considerations

### Production Checklist
- [ ] Use HTTPS with SSL/TLS certificates
- [ ] Configure firewall rules
- [ ] Set up rate limiting
- [ ] Implement user authentication
- [ ] Use environment variables for secrets
- [ ] Enable logging and monitoring
- [ ] Set up backup procedures

### Nginx Configuration Example
```nginx
server {
    listen 80;
    server_name your-domain.com;
    
    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
```

## 📊 Monitoring & Maintenance

### Health Checks
- Health endpoint: `GET /health`
- Statistics endpoint: `GET /api/stats`

### Log Management
```bash
# PM2 logs
pm2 logs collaborative-canvas

# Docker logs
docker logs collaborative-canvas

# System logs
tail -f /var/log/nginx/error.log
```

### Performance Monitoring
- Monitor memory usage
- Track WebSocket connections
- Measure response times
- Check error rates

## 🔧 Scaling

### Vertical Scaling
- Increase server resources (CPU, RAM)
- Optimize Node.js heap size
- Use clustering for multi-core CPUs

### Horizontal Scaling
- Use load balancer (nginx, HAProxy)
- Deploy multiple app instances
- Add Redis for session sharing
- Implement database for persistence

### Multi-Server Deployment
```bash
# Install Redis adapter
npm install socket.io-redis

# Update server configuration
const redis = require('socket.io-redis');
io.adapter(redis({ host: 'localhost', port: 6379 }));
```

## 🚨 Troubleshooting

### Common Issues

#### WebSocket Connection Failed
- Check firewall settings
- Verify port configuration
- Ensure HTTPS is properly configured
- Check CORS settings

#### High Memory Usage
- Monitor room and user counts
- Implement cleanup routines
- Add memory limits
- Consider adding swap space

#### Performance Issues
- Enable compression
- Use CDN for static assets
- Implement caching
- Optimize database queries

### Debug Commands
```bash
# Check running processes
ps aux | grep node

# Monitor resource usage
htop

# Check network connections
netstat -tulpn | grep :3000

# Test WebSocket connection
wscat -c ws://localhost:3000
```

---

**For support, check the main README.md or review the server logs.**