.PHONY: build run clean test mod-tidy help

# Build the Go application
build:
	go build -o bin/go-backend main.go

# Run the Go application
run:
	go run main.go

# Run with specific port
run-port:
	PORT=8080 go run main.go

# Clean build artifacts
clean:
	rm -rf bin/

# Tidy up go.mod
mod-tidy:
	go mod tidy

# Download dependencies
mod-download:
	go mod download

# Run tests
test:
	go test -v ./...

# Format code
fmt:
	go fmt ./...

# Vet code
vet:
	go vet ./...

# Build and run in one command
dev:
	go run main.go

# Show help
help:
	@echo "Available commands:"
	@echo "  build       - Build the Go application"
	@echo "  run         - Run the Go application"
	@echo "  run-port    - Run with specific port (8080)"
	@echo "  clean       - Clean build artifacts"
	@echo "  mod-tidy    - Tidy up go.mod"
	@echo "  mod-download- Download dependencies"
	@echo "  test        - Run tests"
	@echo "  fmt         - Format code"
	@echo "  vet         - Vet code"
	@echo "  dev         - Build and run in one command"
	@echo "  help        - Show this help message"
