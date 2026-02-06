# Build stage
FROM node:18-alpine AS builder

# Set working directory
WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci --only=production

# Copy all source files
COPY . .

# Build the React app
RUN npm run build

# The build output will be in /app/build
```

## Deployment Settings:
- **Build strategy**: Dockerfile
- **Output directory**: `/app/build`



