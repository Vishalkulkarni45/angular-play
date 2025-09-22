# Go Backend

A simple Go backend server with a health check endpoint.

## Features

- Health check endpoint at `/health`
- JSON response with status, message, timestamp, and version
- Environment variable configuration for port
- Easy to build and run with Makefile

## Prerequisites

- Go 1.21 or higher

## Running the Server

### Option 1: Using Go directly
```bash
go run main.go
```

### Option 2: Using Makefile
```bash
make run
```

### Option 3: Using specific port
```bash
make run-port
# or
PORT=8081 go run main.go
```

## Building

```bash
make build
```

This creates a binary at `bin/go-backend`

## API Endpoints

### Health Check
- **URL**: `/health`
- **Method**: GET
- **Response**:
```json
{
  "status": "OK",
  "message": "Go backend server is running",
  "timestamp": "2025-09-22T12:45:21.413789586+05:30",
  "version": "1.0.0"
}
```

## Configuration

- **PORT**: Server port (default: 8081)
- Set via environment variable: `PORT=8081 go run main.go`

## Makefile Commands

- `make build` - Build the application
- `make run` - Run the application
- `make run-port` - Run with port 8080
- `make clean` - Clean build artifacts
- `make test` - Run tests
- `make fmt` - Format code
- `make vet` - Vet code
- `make help` - Show help

## Project Structure

```
├── main.go           # Main Go server file
├── go.mod            # Go module file
├── Makefile          # Build automation
└── README-Go-Backend.md # This file
```
