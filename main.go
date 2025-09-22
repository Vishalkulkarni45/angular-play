package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"time"

	"angular-playground-backend/server-go/handler"
)

type HealthResponse struct {
	Status    string    `json:"status"`
	Message   string    `json:"message"`
	Timestamp time.Time `json:"timestamp"`
	Version   string    `json:"version"`
}

type DualVerifyResponse struct {
	Status           string      `json:"status"`
	Message          string      `json:"message"`
	TypeScriptResult interface{} `json:"typescriptResult"`
	GoResult         interface{} `json:"goResult"`
	Timestamp        time.Time   `json:"timestamp"`
}

// Simple in-memory storage for verification results
var latestResults = make(map[string]DualVerifyResponse)
var resultsMutex = make(map[string]bool)

func healthHandler(w http.ResponseWriter, r *http.Request) {
	// Add CORS headers
	w.Header().Set("Access-Control-Allow-Origin", "*")
	w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
	w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")

	response := HealthResponse{
		Status:    "OK",
		Message:   "Go backend server is running",
		Timestamp: time.Now(),
		Version:   "1.0.0",
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(response)
}

// Webhook endpoint that forwards to both backends and returns combined results
func dualVerifyHandler(w http.ResponseWriter, r *http.Request) {
	// Add CORS headers
	w.Header().Set("Access-Control-Allow-Origin", "*")
	w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
	w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")

	// Handle preflight OPTIONS request
	if r.Method == http.MethodOptions {
		w.WriteHeader(http.StatusOK)
		return
	}

	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	// Read the request body
	body, err := io.ReadAll(r.Body)
	if err != nil {
		log.Printf("Failed to read request body: %v", err)
		http.Error(w, "Failed to read request", http.StatusBadRequest)
		return
	}

	log.Printf("Received verification request: %s", string(body))

	// Forward to both backends simultaneously
	goResultChan := make(chan interface{}, 1)
	tsResultChan := make(chan interface{}, 1)

	// Call Go backend
	go func() {
		goResultChan <- callGoBackend(body)
	}()

	// Call TypeScript backend
	go func() {
		tsResultChan <- callTypeScriptBackend(body)
	}()

	// Wait for both results
	goResult := <-goResultChan
	tsResult := <-tsResultChan

	// Create combined response
	response := DualVerifyResponse{
		Status:           "success",
		Message:          "Dual verification completed",
		TypeScriptResult: tsResult,
		GoResult:         goResult,
		Timestamp:        time.Now(),
	}

	// Store results for frontend polling (use timestamp as key for simplicity)
	resultKey := fmt.Sprintf("%d", response.Timestamp.Unix())
	latestResults[resultKey] = response

	log.Printf("Sending dual response: %+v", response)
	log.Printf("Stored result with key: %s", resultKey)

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(response)
}

func callGoBackend(body []byte) interface{} {
	// Create a mock request for the Go handler
	req, err := http.NewRequest("POST", "/api/verify", bytes.NewBuffer(body))
	if err != nil {
		log.Printf("Failed to create Go request: %v", err)
		return map[string]interface{}{
			"status":  "error",
			"message": "Failed to create request to Go backend",
		}
	}

	req.Header.Set("Content-Type", "application/json")

	// Create a response recorder to capture the handler's output
	recorder := &responseRecorder{
		header: make(http.Header),
		body:   &bytes.Buffer{},
	}

	// Call the Go verify handler directly
	handler.VerifyHandler(recorder, req)

	var result interface{}
	if recorder.body.Len() == 0 {
		return map[string]interface{}{
			"status":  "error",
			"message": "Go backend returned empty response",
		}
	}

	if err := json.Unmarshal(recorder.body.Bytes(), &result); err != nil {
		log.Printf("Failed to parse Go response: %v", err)
		return map[string]interface{}{
			"status":  "error",
			"message": "Failed to parse Go backend response",
			"raw":     recorder.body.String(),
		}
	}

	return result
}

// replace with new ngrok ep
func callTypeScriptBackend(body []byte) interface{} {
	// Create request to TypeScript backend via ngrok
	req, err := http.NewRequest("POST", "https://8e252df08be5.ngrok-free.app/api/verify", bytes.NewBuffer(body))
	if err != nil {
		log.Printf("Failed to create TS request: %v", err)
		return map[string]interface{}{
			"status":  "error",
			"message": "Failed to create request to TypeScript backend",
		}
	}

	req.Header.Set("Content-Type", "application/json")

	client := &http.Client{Timeout: 30 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		log.Printf("Failed to call TS backend: %v", err)
		return map[string]interface{}{
			"status":  "error",
			"message": "TypeScript backend unreachable (ngrok offline?)",
		}
	}
	defer resp.Body.Close()

	respBody, err := io.ReadAll(resp.Body)
	if err != nil {
		log.Printf("Failed to read TS response: %v", err)
		return map[string]interface{}{
			"status":  "error",
			"message": "Failed to read TypeScript backend response",
		}
	}

	var result interface{}
	if err := json.Unmarshal(respBody, &result); err != nil {
		log.Printf("Failed to parse TS response: %v", err)
		return map[string]interface{}{
			"status":  "error",
			"message": "Failed to parse TypeScript backend response",
			"raw":     string(respBody),
		}
	}

	return result
}

// Simple response recorder to capture handler output
type responseRecorder struct {
	statusCode int
	header     http.Header
	body       *bytes.Buffer
}

func (r *responseRecorder) Header() http.Header {
	return r.header
}

func (r *responseRecorder) Write(data []byte) (int, error) {
	return r.body.Write(data)
}

func (r *responseRecorder) WriteHeader(statusCode int) {
	r.statusCode = statusCode
}

// Get latest verification results
func getLatestResultsHandler(w http.ResponseWriter, r *http.Request) {
	// Add CORS headers
	w.Header().Set("Access-Control-Allow-Origin", "*")
	w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
	w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")

	if r.Method != http.MethodGet {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	// Get the most recent result
	var latestResult *DualVerifyResponse
	var latestTime time.Time

	for _, result := range latestResults {
		if result.Timestamp.After(latestTime) {
			latestTime = result.Timestamp
			latestResult = &result
		}
	}

	w.Header().Set("Content-Type", "application/json")
	if latestResult != nil {
		w.WriteHeader(http.StatusOK)
		json.NewEncoder(w).Encode(latestResult)
	} else {
		w.WriteHeader(http.StatusNotFound)
		json.NewEncoder(w).Encode(map[string]string{"message": "No results found"})
	}
}

func main() {
	port := os.Getenv("PORT")
	if port == "" {
		port = "8081"
	}

	fmt.Printf("Go backend server starting on port %s\n", port)
	fmt.Printf("Health check available at http://localhost:%s/health\n", port)
	fmt.Printf("Verify endpoint available at http://localhost:%s/api/verify\n", port)

	// Five endpoints: health, verify, dual-verify, results, and saveOptions
	http.HandleFunc("/health", healthHandler)
	http.HandleFunc("/api/verify", handler.VerifyHandler)
	http.HandleFunc("/api/saveOptions", handler.GoSaveOptions)
	http.HandleFunc("/api/dual-verify", dualVerifyHandler)
	http.HandleFunc("/api/latest-results", getLatestResultsHandler)

	// Default handler for root
	http.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
		fmt.Fprintf(w, "Go Backend Server is Running!\nAvailable endpoints:\n- GET /health\n- POST /api/verify\n- POST /api/saveOptions\n- POST /api/dual-verify\n- GET /api/latest-results")
	})

	fmt.Printf("Server about to start listening on :%s...\n", port)
	log.Fatal(http.ListenAndServe(":"+port, nil))
}
